pub mod incremental;
pub mod media_recovery;
pub mod sharing;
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
    db.execute("ATTACH ?1 AS copy KEY ''", [path(dest)?])
        .map_err(err)?;
    let tx = db.transaction().map_err(err)?;
    sharing::verify(&tx)?;
    tx.execute_batch("CREATE TABLE copy.ashkeeper_backup(version INTEGER);INSERT INTO copy.ashkeeper_backup VALUES(1);").map_err(err)?;
    for table in TABLES {
        let filter = match *table {
            "chats" => " WHERE id NOT IN (SELECT id FROM main.chat_trash)",
            "chat_images" | "chat_audio" => " WHERE chat IN (SELECT id FROM copy.chats)",
            _ => "",
        };
        tx.execute_batch(&format!(
            "CREATE TABLE copy.{table} AS SELECT * FROM main.{}{filter}",
            sharing::source(table)
        ))
        .map_err(err)?;
    }
    tx.execute_batch("CREATE TABLE copy.revisions AS SELECT * FROM main.revisions;CREATE TABLE copy.work AS SELECT * FROM main.work WHERE kind!='private-drafts';CREATE TABLE copy.pages AS SELECT * FROM main.pages;CREATE TABLE copy.memory_tags AS SELECT * FROM main.memory_tags;CREATE TABLE copy.fingerprints AS SELECT * FROM main.fingerprints")
        .map_err(err)?;
    crate::paint_store::portable(&tx, "copy.work")?;
    crate::paint_store::portable(&tx, "copy.revisions")?;
    tx.commit().map_err(err)?;
    if db
        .query_row("PRAGMA copy.integrity_check", [], |r| r.get::<_, String>(0))
        .map_err(err)?
        != "ok"
    {
        return Err("Backup verification failed.".into());
    }
    Ok(())
}
pub(crate) fn backup(store: &Store, dest: &Path, pass: String) -> Result<(), String> {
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
pub(crate) fn checked_copy(
    store: &Store,
    src: &Path,
    pass: String,
) -> Result<(NamedTempFile, Connection), String> {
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
    let db = store.open()?;
    db.execute_batch("PRAGMA trusted_schema=OFF").map_err(err)?;
    db.execute("ATTACH ?1 AS copy KEY ''", [path(temp.path())?])
        .map_err(|_| "Choose a valid backup and supply its passphrase if encrypted.")?;
    validate_snapshot(&db, "copy")?;
    Ok((temp, db))
}

fn validate_snapshot(db: &Connection, schema: &str) -> Result<(), String> {
    let unsafe_objects = measure(
        db,
        &format!("SELECT count(*) FROM {schema}.sqlite_master WHERE type!='table' OR upper(sql) LIKE 'CREATE VIRTUAL%'"),
    )?;
    if unsafe_objects != 0
        || measure(
            db,
            &format!("SELECT version FROM {schema}.ashkeeper_backup"),
        )? != 1
        || db
            .query_row(&format!("PRAGMA {schema}.integrity_check"), [], |r| {
                r.get::<_, String>(0)
            })
            .map_err(err)?
            != "ok"
    {
        return Err("Invalid or incompatible Ashkeeper backup.".into());
    }
    Ok(())
}

fn restore(store: &Store, src: &Path, pass: String) -> Result<PathBuf, String> {
    let (_temp, db) = checked_copy(store, src, pass)?;
    restore_verified(store, db, &src.display().to_string())
}

fn restore_verified(store: &Store, mut db: Connection, _name: &str) -> Result<PathBuf, String> {
    #[cfg(not(test))]
    {
        let details=format!("{}\n{} chats · {} projects · {} documents · {} images · {} recordings\nReplace current saved work and clear drafts?",_name,measure(&db,"SELECT count(*) FROM copy.chats")?,measure(&db,"SELECT count(*) FROM copy.projects")?,measure(&db,"SELECT count(*) FROM copy.books")?,measure(&db,"SELECT count(*) FROM copy.canvas_images")?,measure(&db,"SELECT count(*) FROM copy.takes")?);
        if rfd::MessageDialog::new()
            .set_title("Review backup")
            .set_description(details)
            .set_buttons(rfd::MessageButtons::OkCancel)
            .show()
            != rfd::MessageDialogResult::Ok
        {
            return Err("Restore cancelled. No data changed.".into());
        }
    }
    let _lease = crate::store::notepad::guard_restore()?;
    let recovery = store
        .0
        .join(format!("before-restore-{}.ashkeeper", uuid::Uuid::new_v4()));
    backup(store, &recovery, crate::privacy::password(store))?;
    let tx = db.transaction().map_err(err)?;
    tx.execute_batch(
        "DELETE FROM paint_pixels;DELETE FROM revisions;DELETE FROM work;DELETE FROM pages;DELETE FROM folder_link;DELETE FROM memory_tags",
    )
    .map_err(err)?;
    for table in TABLES {
        tx.execute_batch(&format!(
            "DELETE FROM main.{table}; INSERT INTO main.{table} SELECT * FROM copy.{table};"
        ))
        .map_err(err)?;
    }
    for name in ["work", "pages", "revisions"] {
        if measure(
            &tx,
            &format!("SELECT count(*) FROM copy.sqlite_master WHERE name='{name}'"),
        )? > 0
        {
            tx.execute_batch(&format!(
                "INSERT INTO main.{name} SELECT * FROM copy.{name}"
            ))
            .map_err(err)?;
        }
    }
    crate::store::migrate_pages(&tx)?;
    if measure(
        &tx,
        "SELECT count(*) FROM copy.sqlite_master WHERE name='fingerprints'",
    )? > 0
    {
        tx.execute_batch("INSERT INTO main.fingerprints SELECT book,digest FROM copy.fingerprints")
            .map_err(err)?;
    }
    if measure(
        &tx,
        "SELECT count(*) FROM copy.sqlite_master WHERE name='memory_tags'",
    )? > 0
    {
        tx.execute_batch(
            "INSERT INTO main.memory_tags SELECT id,tag,expires FROM copy.memory_tags",
        )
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
    automatic: Option<String>,
) -> Result<Option<String>, String> {
    if let Some(name) = automatic {
        if !restore_file || !backups(&store)?.iter().any(|b| b["name"] == name) {
            return Err("Backup unavailable.".into());
        }
        let root = Store(store.0.clone());
        let target = root.0.join("backups").join(name);
        return tauri::async_runtime::spawn_blocking(move || {
            restore(&root, &target, pass).map(|p| Some(p.display().to_string()))
        })
        .await
        .map_err(err)?;
    }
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
        (
            "Chat images",
            "chat_images",
            "CASE WHEN typeof(png)='blob' THEN length(png) ELSE 0 END",
        ),
        (
            "Chat audio",
            "chat_audio",
            "CASE WHEN typeof(wav)='blob' THEN length(wav) ELSE 0 END",
        ),
        (
            "Library",
            "passages",
            "length(cast(content as blob))+length(vector)",
        ),
        (
            "Canvas",
            "canvas_images",
            "CASE WHEN typeof(png)='blob' THEN length(png) ELSE 0 END + length(thumbnail)",
        ),
        (
            "Studio",
            "takes",
            "CASE WHEN typeof(wav)='blob' THEN length(wav) ELSE 0 END",
        ),
    ] {
        sizes.insert(
            name.into(),
            json!(measure(
                &db,
                &format!("SELECT coalesce(sum({expression}),0) FROM {table}")
            )?),
        );
    }
    let sharing = sharing::stats(&db)?;
    if sharing["count"].as_u64().unwrap_or_default() > 0 {
        sizes.insert("Shared media".into(), sharing["bytes"].clone());
    }
    let models = crate::models::inventory(&store)?
        .iter()
        .map(|m| m.size)
        .sum::<u64>();
    sizes.insert("Chat models".into(), json!(models));
    Ok(
        json!({"sharing":sharing,"trash":measure(&db,"SELECT trash FROM cleanup")?,"keep":measure(&db,"SELECT keep FROM cleanup")?,"deleted":deleted(&db)?,"backups":backups(&store)?,"free":fs2::available_space(&store.0).ok(),"protected":!crate::privacy::password(&store).is_empty(),"sizes":sizes,"root":store.0,"folder":crate::models::folder(&store),"database":fs::metadata(store.0.join("ashkeeper.sqlite")).map_err(err)?.len(),"days":measure(&db,"SELECT coalesce((SELECT days FROM storage_policy WHERE id=1),0)")?,"interval":measure(&db,"SELECT coalesce((SELECT interval FROM storage_policy WHERE id=1),0)")?}),
    )
}
#[tauri::command]
pub fn storage_policy(
    store: State<Store>,
    days: u32,
    interval: u32,
    trash: u32,
    keep: u32,
) -> Result<(), String> {
    if ![1, 7, 30, 90].contains(&trash)
        || ![0, 3, 7, 14, 30].contains(&keep)
        || ![0, 30, 90, 365].contains(&days)
        || ![0, 1, 7, 30].contains(&interval)
    {
        return Err("Invalid retention period.".into());
    }
    let mut db = store.open()?;
    let tx = db.transaction().map_err(err)?;
    tx.execute("UPDATE cleanup SET trash=?1,keep=?2", [trash, keep])
        .map_err(err)?;
    tx.execute("INSERT INTO storage_policy(id,days,interval) VALUES(1,?1,?2) ON CONFLICT(id) DO UPDATE SET days=?1,interval=?2",rusqlite::params![days,interval]).map_err(err)?;
    tx.commit().map_err(err)
}
fn deleted(db: &Connection) -> Result<Vec<Value>, String> {
    let mut st=db.prepare("SELECT t.id,c.title,t.expires FROM chat_trash t JOIN chat_list c ON t.id=c.id ORDER BY t.expires DESC").map_err(err)?;
    let rows=st.query_map([],|r|Ok(json!({"id":r.get::<_,String>(0)?,"title":r.get::<_,String>(1)?,"expires":r.get::<_,i64>(2)?}))).map_err(err)?;
    rows.collect::<Result<_, _>>().map_err(err)
}
#[tauri::command]
pub fn trash_action(store: State<Store>, id: String, erase: bool) -> Result<(), String> {
    let db = store.open()?;
    if erase {
        db.execute(
            "DELETE FROM chats WHERE id=?1 AND id IN (SELECT id FROM chat_trash)",
            [id],
        )
        .map_err(err)?;
    } else {
        let mut db = db;
        let tx = db.transaction().map_err(err)?;
        tx.execute("UPDATE chats SET updated=unixepoch()*1000 WHERE id=?1 AND id IN (SELECT id FROM chat_trash)",[&id]).map_err(err)?;
        tx.execute("DELETE FROM chat_trash WHERE id=?1", [id])
            .map_err(err)?;
        tx.commit().map_err(err)?;
    }
    Ok(())
}
fn backups(s: &Store) -> Result<Vec<Value>, String> {
    let dir = s.0.join("backups");
    if !dir.exists() {
        return Ok(vec![]);
    }
    let mut files = vec![];
    for item in fs::read_dir(dir).map_err(err)? {
        let file = item.map_err(err)?;
        if !file.file_type().map_err(err)?.is_file() {
            continue;
        }
        let name = file.file_name().to_string_lossy().to_string();
        if let Some(time) = name
            .strip_prefix("auto-")
            .and_then(|n| n.strip_suffix(".ashkeeper"))
            .and_then(|n| n.parse::<u64>().ok())
        {
            files.push(json!({"name":name,"time":time,"size":file.metadata().map_err(err)?.len()}));
        }
    }
    files.sort_by_key(|r| std::cmp::Reverse(r["time"].as_u64()));
    Ok(files)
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
            crate::privacy::password(store),
        )?;
        let keep = measure(&db, "SELECT keep FROM cleanup")? as usize;
        if keep > 0 {
            for old in backups(store)?.iter().skip(keep) {
                fs::remove_file(dir.join(old["name"].as_str().ok_or("Invalid backup")?))
                    .map_err(err)?;
            }
        }
        db.execute("UPDATE storage_policy SET last=?1", [stamp])
            .map_err(err)?;
    }
    db.execute("INSERT OR IGNORE INTO chat_trash SELECT id,unixepoch()+86400*(SELECT trash FROM cleanup) FROM chat_list WHERE pinned=0 AND archived=0 AND updated>0 AND updated < (unixepoch()-86400*(SELECT days FROM storage_policy WHERE days>0))*1000",[]).map_err(err)?;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn protected_snapshot_and_trash() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store(dir.path().into());
        s.init().unwrap();
        maintain(&s).unwrap();
        s.open().unwrap().execute_batch(r#"INSERT INTO storage_policy VALUES(1,30,1,0); INSERT INTO chats VALUES('old','{"id":"old","title":"A","messages":[]}',1000);INSERT INTO books VALUES(1,'a','b');INSERT INTO fingerprints VALUES(1,'abc');"#).unwrap();
        crate::privacy::convert(&s, "", "example secure pass").unwrap();
        maintain(&s).unwrap();
        s.init().unwrap();
        assert_eq!(deleted(&s.open().unwrap()).unwrap().len(), 1);
        let files = backups(&s).unwrap();
        let file = s.0.join("backups").join(files[0]["name"].as_str().unwrap());
        restore(&s, &file, "example secure pass".into()).unwrap();
        let db = s.open().unwrap();
        assert_eq!(
            measure(&db, "SELECT count(*) FROM fingerprints").unwrap(),
            1
        );
        assert!(deleted(&db).unwrap().is_empty());
    }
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

// A chooser grants access to one path. Never accept a path from the webview.
static BROWSED: std::sync::Mutex<Option<(String, PathBuf)>> = std::sync::Mutex::new(None);
#[tauri::command]
pub async fn browse_backup(store: State<'_, Store>, pass: String) -> Result<Option<Value>, String> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title("Browse a trusted Ashkeeper backup")
        .add_filter("Ashkeeper", &["ashkeeper"])
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let path = file.path().to_owned();
    let root = Store(store.0.clone());
    tokio::task::spawn_blocking(move || {
        let (_verified, db) = checked_copy(&root, &path, pass)?;
        let token = uuid::Uuid::new_v4().to_string();
        let chats = db
            .prepare("SELECT id,data->>'title' FROM copy.chats ORDER BY updated DESC")
            .map_err(err)?
            .query_map([], |r| {
                Ok(json!({"id":r.get::<_,String>(0)?,"title":r.get::<_,String>(1)?}))
            })
            .map_err(err)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(err)?;
        let projects = db
            .prepare("SELECT data->>'name' FROM copy.projects")
            .map_err(err)?
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(err)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(err)?;
        let media = media_recovery::catalog(&db)?;
        *BROWSED.lock().map_err(err)? = Some((token.clone(), path));
        Ok(Some(
            json!({"token":token,"chats":chats,"projects":projects,"media":media}),
        ))
    })
    .await
    .map_err(err)?
}
fn copy_chat(db: &mut Connection, id: &str) -> Result<String, String> {
    let tx = db.transaction().map_err(err)?;
    let raw = tx
        .query_row("SELECT data FROM copy.chats WHERE id=?1", [id], |r| {
            r.get::<_, String>(0)
        })
        .map_err(err)?;
    let mut c: Value = serde_json::from_str(&raw).map_err(err)?;
    let new = uuid::Uuid::new_v4().to_string();
    let title = format!(
        "Recovered · {}",
        c["title"].as_str().ok_or("Missing chat title")?
    );
    for m in c
        .get_mut("messages")
        .and_then(Value::as_array_mut)
        .ok_or("Missing chat messages")?
    {
        let msg = m.as_object_mut().ok_or("Invalid message")?;
        for k in [
            "parent",
            "branchAt",
            "books",
            "memoryIds",
            "preferences",
            "projectSources",
        ] {
            msg.remove(k);
        }
        if let Some(pics) = msg.get_mut("images").and_then(Value::as_array_mut) {
            for pic in pics {
                if let Some(scene) = pic
                    .pointer_mut("/canvas/scene")
                    .and_then(Value::as_object_mut)
                {
                    scene.remove("project");
                }
            }
        }
    }
    c["id"] = json!(new);
    c["title"] = json!(title);
    c["project"] = Value::Null;
    c["archived"] = json!(false);
    c["pinned"] = json!(false);
    let parsed: crate::store::Chat = serde_json::from_value(c.clone()).map_err(err)?;
    tx.execute(
        "INSERT INTO main.chats VALUES(?1,?2,unixepoch('subsec')*1000)",
        rusqlite::params![new, c.to_string()],
    )
    .map_err(err)?;
    for (table, col) in [("chat_images", "png"), ("chat_audio", "wav")] {
        tx.execute(
            &format!("INSERT INTO main.{table} SELECT ?1,id,{col} FROM copy.{table} WHERE chat=?2"),
            [new.as_str(), id],
        )
        .map_err(err)?;
    }
    crate::store::index_text(&tx, &parsed)?;
    tx.commit().map_err(err)?;
    Ok(title)
}
#[tauri::command]
pub async fn recover_chat(
    store: State<'_, Store>,
    token: String,
    id: String,
    pass: String,
) -> Result<String, String> {
    let path = BROWSED
        .lock()
        .map_err(err)?
        .as_ref()
        .filter(|(k, _)| k == &token)
        .map(|(_, p)| p.clone())
        .ok_or("Browse the backup again.")?;
    let root = Store(store.0.clone());
    tokio::task::spawn_blocking(move || {
        let (_verified, mut db) = checked_copy(&root, &path, pass)?;
        copy_chat(&mut db, &id)
    })
    .await
    .map_err(err)?
}
#[test]
fn single_chat_recovery() {
    let tmp = tempfile::tempdir().unwrap();
    let s = Store(tmp.path().into());
    s.init().unwrap();
    let db = s.open().unwrap();
    db.execute("INSERT INTO chats VALUES('one',?1,1)",[json!({"id":"one","title":"Old","messages":[{"role":"user","content":"hello"}],"project":"work"}).to_string()]).unwrap();
    db.execute("INSERT INTO chat_audio VALUES('one',1,X'33')", [])
        .unwrap();
    let file = tmp.path().join("test.ashkeeper");
    backup(&s, &file, String::new()).unwrap();
    let (_temp, mut check) = checked_copy(&s, &file, String::new()).unwrap();
    copy_chat(&mut check, "one").unwrap();
    assert_eq!(
        db.query_row("SELECT count(*) FROM chat_audio", [], |r| r
            .get::<_, usize>(0))
            .unwrap(),
        2
    );
    assert_eq!(
        db.query_row(
            "SELECT count(*) FROM chat_list WHERE project IS NULL",
            [],
            |r| r.get::<_, usize>(0)
        )
        .unwrap(),
        1
    );
}
