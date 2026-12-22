//! Append-only local histories. Each snapshot is a portable Ashkeeper backup.
//! Only the scratch copy is rewritten. Media references point at shared bytes
//! independent of table, id or snapshot. Other data is shared in fixed chunks.
use super::{err, measure, path, restore_verified, snapshot, validate_snapshot, Store};
use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::State;
use tempfile::NamedTempFile;

const CHUNK: usize = 64 * 1024;
const INVALID: &str = "Invalid backup history or incorrect passphrase.";
const CORRUPT: &str = "This snapshot is damaged. Try another snapshot.";
const SCHEMA: [&str; 3] = [
    "CREATE TABLE blocks(hash BLOB PRIMARY KEY,bytes BLOB NOT NULL) WITHOUT ROWID",
    "CREATE TABLE versions(id INTEGER PRIMARY KEY,stamp INTEGER NOT NULL,total INTEGER NOT NULL,added INTEGER NOT NULL,digest BLOB NOT NULL)",
    "CREATE TABLE parts(version INTEGER,part INTEGER,hash BLOB NOT NULL,PRIMARY KEY(version,part)) WITHOUT ROWID",
];

fn connect(file: &Path, pass: &str, create: bool, write: bool) -> Result<Connection, String> {
    let db = Connection::open_with_flags(
        file,
        if write {
            OpenFlags::SQLITE_OPEN_READ_WRITE
        } else {
            OpenFlags::SQLITE_OPEN_READ_ONLY
        },
    )
    .map_err(err)?;
    if !pass.is_empty() {
        db.pragma_update(None, "key", pass).map_err(err)?;
    }
    db.execute_batch("PRAGMA trusted_schema=OFF").map_err(err)?;
    if create {
        db.execute_batch("PRAGMA application_id=1095977032;PRAGMA user_version=1")
            .map_err(err)?;
        for sql in SCHEMA {
            db.execute_batch(sql).map_err(err)?;
        }
    }
    if measure(&db, "PRAGMA application_id").ok() != Some(1095977032)
        || measure(&db, "PRAGMA user_version").ok() != Some(1)
        || measure(&db, "SELECT count(*) FROM sqlite_master")? != SCHEMA.len() as u64
    {
        return Err(INVALID.into());
    }
    for sql in SCHEMA {
        if !db
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND sql=?1)",
                [sql],
                |r| r.get::<_, bool>(0),
            )
            .map_err(err)?
        {
            return Err(INVALID.into());
        }
    }
    Ok(db)
}

#[derive(Default)]
struct Usage {
    total: u64,
    added: u64,
}
impl Usage {
    fn save(&mut self, db: &Connection, bytes: &[u8]) -> Result<Vec<u8>, String> {
        let hash = Sha256::digest(bytes).to_vec();
        let inserted = db
            .execute(
                "INSERT OR IGNORE INTO blocks VALUES (?1,?2)",
                params![hash, bytes],
            )
            .map_err(err)?;
        if inserted == 1 {
            self.added += bytes.len() as u64;
        } else if !db
            .query_row(
                "SELECT bytes=?2 FROM blocks WHERE hash=?1",
                params![hash, bytes],
                |r| r.get::<_, bool>(0),
            )
            .map_err(err)?
        {
            return Err(CORRUPT.into());
        }
        self.total += bytes.len() as u64;
        Ok(hash)
    }
}

fn read_block(
    db: &Connection,
    hash: &[u8],
    remaining: &mut u64,
    limit: u64,
) -> Result<Vec<u8>, String> {
    let bytes = db
        .query_row(
            "SELECT bytes FROM blocks WHERE hash=?1 AND length(bytes)<=?2 AND typeof(bytes)='blob'",
            params![hash, limit.min(*remaining)],
            |r| r.get::<_, Vec<u8>>(0),
        )
        .map_err(|_| CORRUPT)?;
    if Sha256::digest(&bytes)[..] != *hash {
        return Err(CORRUPT.into());
    }
    *remaining -= bytes.len() as u64;
    Ok(bytes)
}

// Walk by rowid so each update completes before we read the next large value.
fn rewrite_media(
    db: &mut Connection,
    mut replace: impl FnMut(&[u8]) -> Result<Vec<u8>, String>,
) -> Result<(), String> {
    let tx = db.transaction().map_err(err)?;
    for (table, col) in [
        ("canvas_images", "png"),
        ("canvas_images", "thumbnail"),
        ("takes", "wav"),
        ("chat_audio", "wav"),
        ("chat_images", "png"),
    ] {
        let mut next = tx
            .prepare(&format!(
                "SELECT rowid,{col} FROM {table} WHERE rowid>?1 ORDER BY rowid LIMIT 1"
            ))
            .map_err(err)?;
        let mut update = tx
            .prepare(&format!("UPDATE {table} SET {col}=?1 WHERE rowid=?2"))
            .map_err(err)?;
        let mut last = 0i64;
        while let Some((id, data)) = next
            .query_row([last], |r| {
                Ok((r.get::<_, i64>(0)?, r.get::<_, Vec<u8>>(1)?))
            })
            .optional()
            .map_err(err)?
        {
            let replaced = replace(&data)?;
            if update.execute(params![replaced, id]).map_err(err)? != 1 {
                return Err(CORRUPT.into());
            }
            last = id;
        }
    }
    tx.commit().map_err(err)
}

fn append(store: &Store, archive: &mut Connection) -> Result<(), String> {
    let mut temp = NamedTempFile::new_in(&store.0).map_err(err)?;
    snapshot(store, temp.path())?;
    let tx = archive.transaction().map_err(err)?;
    let mut usage = Usage::default();
    {
        let mut db = Connection::open(temp.path()).map_err(err)?;
        rewrite_media(&mut db, |bytes| usage.save(&tx, bytes))?;
        // Never archive leftover media from free pages.
        db.execute_batch("VACUUM").map_err(err)?;
    }
    let id = measure(&tx, "SELECT coalesce(max(id),0)+1 FROM versions")?;
    let mut digest = Sha256::new();
    let mut buf = vec![0; CHUNK];
    let mut part = 0u64;
    let mut left = temp.as_file().metadata().map_err(err)?.len();
    while left > 0 {
        let n = left.min(CHUNK as u64) as usize;
        let bytes = &mut buf[..n];
        temp.read_exact(bytes).map_err(err)?;
        digest.update(&*bytes);
        let hash = usage.save(&tx, bytes)?;
        tx.execute(
            "INSERT INTO parts VALUES(?1,?2,?3)",
            params![id, part, hash],
        )
        .map_err(err)?;
        left -= n as u64;
        part += 1;
    }
    tx.execute(
        "INSERT INTO versions VALUES(?1,unixepoch(),?2,?3,?4)",
        params![id, usage.total, usage.added, digest.finalize().to_vec()],
    )
    .map_err(err)?;
    tx.commit().map_err(err)
}

// A dry run uses exactly the same hash and database checks as restoration,
// then drops the scratch copy without touching the application library.
fn materialize(
    store: &Store,
    archive: &mut Connection,
    id: u64,
) -> Result<(NamedTempFile, i64), String> {
    let tx = archive.transaction().map_err(err)?;
    let (mut remaining, expected, stamp) = tx
        .query_row(
            "SELECT total,digest,stamp FROM versions WHERE id=?1",
            [id],
            |r| {
                Ok((
                    r.get::<_, u64>(0)?,
                    r.get::<_, Vec<u8>>(1)?,
                    r.get::<_, i64>(2)?,
                ))
            },
        )
        .map_err(|_| CORRUPT)?;
    if remaining > fs2::available_space(&store.0).map_err(err)? {
        return Err("Free up space for this snapshot first.".into());
    }
    let mut temp = NamedTempFile::new_in(&store.0).map_err(err)?;
    let mut digest = Sha256::new();
    {
        let mut stmt = tx
            .prepare("SELECT hash FROM parts WHERE version=?1 ORDER BY part")
            .map_err(err)?;
        let parts = stmt
            .query_map([id], |r| r.get::<_, Vec<u8>>(0))
            .map_err(err)?;
        for part in parts {
            let bytes = read_block(&tx, &part.map_err(err)?, &mut remaining, CHUNK as u64)?;
            digest.update(&bytes);
            temp.write_all(&bytes).map_err(err)?;
        }
    }
    temp.flush().map_err(err)?;
    if digest.finalize()[..] != expected {
        return Err(CORRUPT.into());
    }
    {
        let mut db = Connection::open(temp.path()).map_err(err)?;
        db.execute_batch("PRAGMA trusted_schema=OFF").map_err(err)?;
        validate_snapshot(&db, "main")?;
        rewrite_media(&mut db, |hash| {
            read_block(&tx, hash, &mut remaining, 1_000_000_000)
        })?;
        if remaining != 0 {
            return Err(CORRUPT.into());
        }
        validate_snapshot(&db, "main")?;
    }
    tx.commit().map_err(err)?;
    Ok((temp, stamp))
}

fn recover(
    store: &Store,
    archive: &mut Connection,
    id: u64,
    name: &str,
) -> Result<PathBuf, String> {
    let (temp, stamp) = materialize(store, archive, id)?;
    let db = store.open()?;
    db.execute_batch("PRAGMA trusted_schema=OFF").map_err(err)?;
    db.execute("ATTACH ?1 AS copy KEY ''", [path(temp.path())?])
        .map_err(err)?;
    let date = db
        .query_row(
            "SELECT datetime(?1,'unixepoch','localtime')",
            [stamp],
            |r| r.get::<_, String>(0),
        )
        .map_err(err)?;
    restore_verified(store, db, &format!("{name} · #{id} · {date}"))
}

// As with Browse backup, the webview may only reuse a native picker selection.
static OPEN: Mutex<Option<(String, PathBuf)>> = Mutex::new(None);

fn create_history(store: &Store, file: &Path, pass: &str) -> Result<(), String> {
    let dir = file.parent().ok_or("Choose a backup folder.")?;
    if file.exists() {
        return Err("Open the existing history to add a snapshot, or choose a new name.".into());
    }
    let temp = NamedTempFile::new_in(dir).map_err(err)?;
    {
        let mut archive = connect(temp.path(), pass, true, true)?;
        append(store, &mut archive)?;
    }
    temp.as_file().sync_all().map_err(err)?;
    temp.persist_noclobber(file).map_err(err)?;
    Ok(())
}

#[tauri::command]
pub async fn incremental_backup(
    store: State<'_, Store>,
    action: String,
    pass: String,
    token: Option<String>,
    version: Option<u64>,
) -> Result<Option<Value>, String> {
    let file = match action.as_str() {
        "create" | "open" => {
            let picker =
                rfd::AsyncFileDialog::new().add_filter("Ashkeeper history", &["ashhistory"]);
            let selected = if action == "create" {
                picker
                    .set_file_name("Ashkeeper.ashhistory")
                    .save_file()
                    .await
            } else {
                picker
                    .set_title("Open a trusted Ashkeeper history")
                    .pick_file()
                    .await
            };
            let Some(file) = selected else {
                return Ok(None);
            };
            file.path().to_owned()
        }
        "append" | "restore" | "verify" => OPEN
            .lock()
            .map_err(err)?
            .as_ref()
            .filter(|(key, _)| Some(key) == token.as_ref())
            .map(|(_, file)| file.clone())
            .ok_or("Open the backup history again.")?,
        _ => return Err("Unknown history action.".into()),
    };
    if file.extension().is_none_or(|x| x != "ashhistory") {
        return Err("Use a .ashhistory file.".into());
    }
    let store = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || {
        if action == "create" {
            create_history(&store, &file, &pass)?;
        }
        let mut archive = connect(&file, &pass, false, action == "append")?;
        let name = path(&file)?;
        if action == "verify" {
            let id = version.ok_or("Choose a snapshot.")?;
            materialize(&store, &mut archive, id)?;
            return Ok(Some(json!({"verified":id})));
        }
        if action == "restore" {
            let recovery = recover(
                &store,
                &mut archive,
                version.ok_or("Choose a snapshot.")?,
                name,
            )?;
            return Ok(Some(json!({"recovery":recovery})));
        }
        if action == "append" {
            append(&store, &mut archive)?;
        }
        let mut stmt = archive
            .prepare("SELECT id,stamp,added,total FROM versions ORDER BY id DESC")
            .map_err(err)?;
        let versions = stmt
            .query_map([], |r| {
                Ok(json!({
                    "id":r.get::<_,u64>(0)?, "time":r.get::<_,u64>(1)?,
                    "added":r.get::<_,u64>(2)?, "total":r.get::<_,u64>(3)?
                }))
            })
            .map_err(err)?
            .collect::<Result<Vec<_>, _>>()
            .map_err(err)?;
        let token = uuid::Uuid::new_v4().to_string();
        *OPEN.lock().map_err(err)? = Some((token.clone(), file.clone()));
        Ok(Some(json!({"token":token,"name":name,"versions":versions})))
    })
    .await
    .map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;
    fn setup() -> (tempfile::TempDir, Store, PathBuf) {
        let dir = tempfile::tempdir().unwrap();
        let store = Store(dir.path().into());
        store.init().unwrap();
        crate::data::maintain(&store).unwrap();
        let db = store.open().unwrap();
        db.execute_batch(
            r#"INSERT INTO chats VALUES('a','{"id":"a","title":"Test","messages":[]}',1);
          INSERT INTO chat_images VALUES('a','img',zeroblob(131072));
          INSERT INTO canvas_images(id,created,seconds,settings,thumbnail,png) VALUES(1,1,1,'{}',X'00',zeroblob(131072));"#,
        )
        .unwrap();
        let file = store.0.join("test.ashhistory");
        (dir, store, file)
    }

    #[test]
    fn shares_media_and_restores_each_version() {
        let (_dir, store, file) = setup();
        super::super::sharing::change(&store, "share").unwrap();
        create_history(&store, &file, "").unwrap();
        assert!(create_history(&store, &file, "").is_err());
        let mut db = connect(&file, "", false, true).unwrap();
        append(&store, &mut db).unwrap();
        assert_eq!(
            measure(&db, "SELECT added FROM versions WHERE id=2").unwrap(),
            0
        );
        let live = store.open().unwrap();
        live.execute("DELETE FROM chat_images", []).unwrap();
        append(&store, &mut db).unwrap();
        assert_eq!(
            measure(
                &db,
                "SELECT count(*) FROM blocks WHERE length(bytes)=131072"
            )
            .unwrap(),
            1
        );
        materialize(&store, &mut db, 1).unwrap();
        assert_eq!(
            measure(&live, "SELECT count(*) FROM chat_images").unwrap(),
            0
        );
        let rollback = recover(&store, &mut db, 1, "test").unwrap();
        assert!(rollback.exists());
        assert_eq!(
            measure(&live, "SELECT length(png) FROM chat_images").unwrap(),
            131072
        );
        recover(&store, &mut db, 3, "test").unwrap();
        assert_eq!(
            measure(&live, "SELECT count(*) FROM chat_images").unwrap(),
            0
        );
        assert_eq!(
            measure(&live, "SELECT length(png) FROM canvas_images").unwrap(),
            131072
        );
    }

    #[test]
    fn rejects_wrong_password_and_corruption_before_restore() {
        let (_dir, store, file) = setup();
        create_history(&store, &file, "private history").unwrap();
        assert!(connect(&file, "", false, false).is_err());
        assert!(connect(&file, "wrong", false, false).is_err());
        let mut db = connect(&file, "private history", false, true).unwrap();
        db.execute(
            "UPDATE blocks SET bytes=randomblob(131072) WHERE length(bytes)=131072",
            [],
        )
        .unwrap();
        let live = store.open().unwrap();
        live.execute("DELETE FROM chat_images", []).unwrap();
        assert!(materialize(&store, &mut db, 1).is_err());
        assert!(recover(&store, &mut db, 1, "test").is_err());
        assert_eq!(
            measure(&live, "SELECT count(*) FROM chat_images").unwrap(),
            0
        );
        assert!(append(&store, &mut db).is_err());
        assert_eq!(measure(&db, "SELECT count(*) FROM versions").unwrap(), 1);
    }
}
