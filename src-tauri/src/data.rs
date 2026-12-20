use crate::store::Store;
use rusqlite::Connection;
use serde_json::{json, Value};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};
use tauri::State;
use tempfile::NamedTempFile;

const TABLES: &[&str] = &[
    "projects",
    "memories",
    "books",
    "passages",
    "collections",
    "canvas_images",
    "takes",
    "history_limits",
    "chats",
    "chat_images",
    "chat_audio",
];
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn path(p: &Path) -> Result<&str, String> {
    p.to_str().ok_or_else(|| "Use a Unicode file path.".into())
}
fn snapshot(store: &Store, dest: &Path) -> Result<(), String> {
    let mut db = store.open()?;
    db.execute("ATTACH ?1 AS copy", [path(dest)?])
        .map_err(err)?;
    let tx = db.transaction().map_err(err)?;
    tx.execute_batch("CREATE TABLE copy.ashkeeper_backup(version INTEGER);INSERT INTO copy.ashkeeper_backup VALUES(1);").map_err(err)?;
    for table in TABLES {
        let filter = match *table {
            "chats" => " WHERE id NOT IN (SELECT id FROM main.chat_trash)",
            "chat_images" | "chat_audio" => " WHERE chat IN (SELECT id FROM copy.chats)",
            _ => "",
        };
        tx.execute_batch(&format!(
            "CREATE TABLE copy.{table} AS SELECT * FROM main.{table}{filter}"
        ))
        .map_err(err)?;
    }
    tx.commit().map_err(err)
}
fn backup(store: &Store, dest: &Path, pass: String) -> Result<(), String> {
    let dir = dest.parent().ok_or("Choose a backup folder.")?;
    let temp = NamedTempFile::new_in(&store.0).map_err(err)?;
    snapshot(store, temp.path())?;
    let mut output = NamedTempFile::new_in(dir).map_err(err)?;
    let mut input = temp.reopen().map_err(err)?;
    if pass.is_empty() {
        io::copy(&mut input, &mut output).map_err(err)?;
    } else {
        let encryptor = age::Encryptor::with_user_passphrase(pass.into());
        let mut writer = encryptor.wrap_output(&mut output).map_err(err)?;
        io::copy(&mut input, &mut writer).map_err(err)?;
        writer.finish().map_err(err)?;
    }
    output.as_file().sync_all().map_err(err)?;
    output.persist(dest).map_err(err)?;
    Ok(())
}
fn restore(store: &Store, src: &Path, pass: String) -> Result<PathBuf, String> {
    let mut temp = NamedTempFile::new_in(&store.0).map_err(err)?;
    let mut input = fs::File::open(src).map_err(err)?;
    if pass.is_empty() {
        io::copy(&mut input, &mut temp).map_err(err)?;
    } else {
        let reader = age::Decryptor::new(input).map_err(err)?;
        let identity = age::scrypt::Identity::new(pass.into());
        let mut decrypted = reader
            .decrypt(std::iter::once(&identity as _))
            .map_err(|_| "Check your backup passphrase.")?;
        io::copy(&mut decrypted, &mut temp).map_err(err)?;
    }
    temp.flush().map_err(err)?;
    let mut db = store.open()?;
    db.execute_batch("PRAGMA trusted_schema=OFF").map_err(err)?;
    db.execute("ATTACH ?1 AS copy", [path(temp.path())?])
        .map_err(|_| "Choose a valid backup and supply its passphrase if encrypted.")?;
    let ok=db.query_row("SELECT count(*) FROM copy.sqlite_master WHERE type!='table' OR upper(sql) LIKE 'CREATE VIRTUAL%'",[],|r|r.get::<_,usize>(0)).map_err(err)?==0
        && db.query_row("SELECT version FROM copy.ashkeeper_backup",[],|r|r.get::<_,u32>(0)).ok()==Some(1)
        && db.query_row("PRAGMA copy.integrity_check",[],|r|r.get::<_,String>(0)).map_err(err)?=="ok";
    if !ok {
        return Err("Invalid or incompatible Ashkeeper backup.".into());
    }
    let recovery = store
        .0
        .join(format!("before-restore-{}.ashkeeper", uuid::Uuid::new_v4()));
    backup(store, &recovery, String::new())?;
    let tx = db.transaction().map_err(err)?;
    for table in TABLES {
        tx.execute_batch(&format!(
            "DELETE FROM main.{table}; INSERT INTO main.{table} SELECT * FROM copy.{table};"
        ))
        .map_err(err)?;
    }
    {
        let mut stmt = tx.prepare("SELECT data FROM main.chats").map_err(err)?;
        let mut rows = stmt.query([]).map_err(err)?;
        while let Some(row) = rows.next().map_err(err)? {
            let chat = serde_json::from_str(&row.get::<_, String>(0).map_err(err)?).map_err(err)?;
            crate::store::index_text(&tx, &chat)?;
        }
        let mut stmt = tx.prepare("SELECT data FROM main.projects").map_err(err)?;
        let mut rows = stmt.query([]).map_err(err)?;
        while let Some(row) = rows.next().map_err(err)? {
            serde_json::from_str::<crate::store::Project>(&row.get::<_, String>(0).map_err(err)?)
                .map_err(err)?;
        }
    }
    tx.commit().map_err(err)?;
    Ok(recovery)
}
#[tauri::command]
pub async fn backup_data(
    store: State<'_, Store>,
    pass: String,
    restore_file: bool,
) -> Result<Option<String>, String> {
    let picker = rfd::AsyncFileDialog::new().add_filter("Ashkeeper backup", &["ashkeeper"]);
    let selected = if restore_file {
        picker.pick_file().await
    } else {
        picker
            .set_file_name("Ashkeeper.ashkeeper")
            .save_file()
            .await
    };
    let Some(file) = selected else {
        return Ok(None);
    };
    let target = file.path().to_owned();
    if target.extension().is_none_or(|x| x != "ashkeeper") {
        return Err("Use a .ashkeeper backup file.".into());
    }
    let root = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || {
        if restore_file {
            restore(&root, &target, pass).map(|p| Some(p.display().to_string()))
        } else {
            backup(&root, &target, pass)?;
            Ok(Some(target.display().to_string()))
        }
    })
    .await
    .map_err(err)?
}
#[tauri::command]
pub async fn export_chat(
    store: State<'_, Store>,
    id: String,
    format: String,
) -> Result<bool, String> {
    let chat = crate::store::load(&store.open()?, &id)?;
    let data = match format.as_str() {
        "json" => serde_json::to_string_pretty(&chat).map_err(err)?,
        "md" => crate::store::markdown(&chat),
        _ => return Err("Unknown transcript format.".into()),
    };
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_file_name(format!("Conversation.{format}"))
        .save_file()
        .await
    else {
        return Ok(false);
    };
    if file.path().extension().is_none_or(|x| x != format.as_str()) {
        return Err(format!("Use a .{format} file."));
    }
    tokio::fs::write(file.path(), data).await.map_err(err)?;
    Ok(true)
}
fn measure(db: &Connection, sql: &str) -> Result<u64, String> {
    db.query_row(sql, [], |r| r.get(0)).map_err(err)
}
#[tauri::command]
pub async fn storage_info(store: State<'_, Store>) -> Result<Value, String> {
    let db = store.open()?;
    let mut sizes = serde_json::Map::new();
    for (name, table, expression) in [
        ("Chats", "chats", "length(cast(data as blob))"),
        ("Chat images", "chat_images", "length(png)"),
        ("Chat audio", "chat_audio", "length(wav)"),
        (
            "Library",
            "passages",
            "length(cast(content as blob))+length(vector)",
        ),
        ("Canvas", "canvas_images", "length(png)+length(thumbnail)"),
        ("Studio", "takes", "length(wav)"),
    ] {
        sizes.insert(
            name.into(),
            json!(measure(
                &db,
                &format!("SELECT coalesce(sum({expression}),0) FROM {table}")
            )?),
        );
    }
    let models = crate::models::inventory(&store)?
        .iter()
        .map(|m| m.size)
        .sum::<u64>();
    sizes.insert("Chat models".into(), json!(models));
    Ok(
        json!({"sizes":sizes,"root":store.0,"folder":crate::models::folder(&store),"database":fs::metadata(store.0.join("ashkeeper.sqlite")).map_err(err)?.len(),"days":measure(&db,"SELECT coalesce((SELECT days FROM storage_policy WHERE id=1),0)")?,"interval":measure(&db,"SELECT coalesce((SELECT interval FROM storage_policy WHERE id=1),0)")?}),
    )
}
#[tauri::command]
pub fn storage_policy(store: State<Store>, days: u32, interval: u32) -> Result<(), String> {
    if ![0, 30, 90, 365].contains(&days) || ![0, 1, 7, 30].contains(&interval) {
        return Err("Invalid retention period.".into());
    }
    store.open()?.execute("INSERT INTO storage_policy(id,days,interval) VALUES(1,?1,?2) ON CONFLICT(id) DO UPDATE SET days=?1,interval=?2",rusqlite::params![days,interval]).map_err(err)?;
    Ok(())
}
pub fn maintain(store: &Store) -> Result<(), String> {
    let db = store.open()?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS storage_policy(id INTEGER PRIMARY KEY,days INTEGER,interval INTEGER,last INTEGER DEFAULT 0);").map_err(err)?;
    if measure(
        &db,
        "SELECT count(*) FROM storage_policy WHERE interval>0 AND last+interval*86400<=unixepoch()",
    )? > 0
    {
        let dir = store.0.join("backups");
        fs::create_dir_all(&dir).map_err(err)?;
        let stamp = measure(&db, "SELECT unixepoch()")?;
        backup(
            store,
            &dir.join(format!("auto-{stamp}.ashkeeper")),
            String::new(),
        )?;
        db.execute("UPDATE storage_policy SET last=?1", [stamp])
            .map_err(err)?;
    }
    db.execute("DELETE FROM chats WHERE id IN (SELECT id FROM chat_list WHERE pinned=0 AND archived=0 AND updated>0 AND updated < (unixepoch()-86400*(SELECT days FROM storage_policy WHERE days>0))*1000)",[]).map_err(err)?;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn encrypted_roundtrip_and_rollback() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store(dir.path().into());
        s.init().unwrap();
        maintain(&s).unwrap();
        let db = s.open().unwrap();
        db.execute_batch(r#"INSERT INTO chats VALUES('a','{"id":"a","title":"Test","messages":[{"role":"user","content":"abc"}]}',1); INSERT INTO chat_images VALUES('a','img',X'00');"#).unwrap();
        let out = dir.path().join("test.ashkeeper");
        backup(&s, &out, "one pass".into()).unwrap();
        db.execute("DELETE FROM chats", []).unwrap();
        assert!(restore(&s, &out, "wrong".into()).is_err());
        assert_eq!(measure(&db, "SELECT count(*) FROM chats").unwrap(), 0);
        let original = restore(&s, &out, "one pass".into()).unwrap();
        assert_eq!(measure(&db, "SELECT count(*) FROM chat_images").unwrap(), 1);
        assert_eq!(measure(&db, "SELECT count(*) FROM chat_search").unwrap(), 1);
        restore(&s, &original, String::new()).unwrap();
        assert_eq!(measure(&db, "SELECT count(*) FROM chats").unwrap(), 0);
    }
}
