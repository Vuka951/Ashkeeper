//! Sharing is an explicit, reversible storage operation. Metadata and media
//! records stay in their original tables. A BLOB contains inline bytes. Only
//! an INTEGER in the same column can reference a verified local payload.
//! Portable copies always use the resolved views and contain only BLOBs.
use super::{err, measure};
use crate::store::Store;
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use tauri::State;

// Keep projections in the original order for positional backup imports.
const MEDIA: [(&str, &str, &str); 4] = [
    (
        "canvas_images",
        "png",
        "id,created,seconds,settings,thumbnail,{},favourite,groups_json",
    ),
    (
        "takes",
        "wav",
        "id,created,elapsed,settings,{},favourite,groups_json",
    ),
    ("chat_images", "png", "chat,id,{}"),
    ("chat_audio", "wav", "chat,id,{}"),
];
const DAMAGED: &str = "A shared media file is missing or damaged. Keep your backups.";

pub(crate) fn source(table: &str) -> String {
    if MEDIA.iter().any(|(t, _, _)| *t == table) {
        format!("resolved_{table}")
    } else {
        table.to_owned()
    }
}

pub(crate) fn init(db: &mut Connection) -> Result<(), String> {
    let tx = db.transaction().map_err(err)?;
    tx.execute_batch("CREATE TABLE IF NOT EXISTS media_pool(id INTEGER PRIMARY KEY,digest BLOB NOT NULL UNIQUE,data BLOB NOT NULL)").map_err(err)?;
    // Partial indexes keep the final-owner test cheap even for a large library.
    let unreferenced = MEDIA
        .iter()
        .map(|(table, col, _)| {
            format!(
        "NOT EXISTS(SELECT 1 FROM {table} WHERE typeof({col})='integer' AND {col}=media_pool.id)"
    )
        })
        .collect::<Vec<_>>()
        .join(" AND ");
    for (table, col, projection) in MEDIA {
        let columns=projection.replace("{}", &format!(
            "CASE WHEN typeof({col})='integer' THEN (SELECT data FROM media_pool WHERE id={table}.{col}) ELSE {col} END AS {col}"
        ));
        tx.execute_batch(&format!(
            "CREATE VIEW IF NOT EXISTS resolved_{table} AS SELECT {columns} FROM {table};
             CREATE INDEX IF NOT EXISTS refs_{table} ON {table}({col}) WHERE typeof({col})='integer';
             CREATE TRIGGER IF NOT EXISTS inline_{table} BEFORE INSERT ON {table}
                WHEN typeof(new.{col})!='blob'
                BEGIN SELECT RAISE(ABORT,'Expected portable media bytes.'); END;
             CREATE TRIGGER IF NOT EXISTS match_{table} BEFORE UPDATE OF {col} ON {table}
                WHEN typeof(new.{col})!='blob' AND
                 (typeof(new.{col})!='integer' OR NOT EXISTS(
                    SELECT 1 FROM media_pool WHERE id=new.{col} AND data=old.{col}))
                BEGIN SELECT RAISE(ABORT,'Shared media mismatch.'); END;"
        )).map_err(err)?;
        // This runs for chat deletion, history pruning and full restores too.
        for (name, event) in [
            ("delete", "DELETE".to_owned()),
            ("change", format!("UPDATE OF {col}")),
        ] {
            tx.execute_batch(&format!(
                "CREATE TRIGGER IF NOT EXISTS release_{table}_{name} AFTER {event} ON {table}
                 WHEN typeof(old.{col})='integer'
                 BEGIN DELETE FROM media_pool WHERE id=old.{col} AND {unreferenced}; END;"
            ))
            .map_err(err)?;
        }
    }
    tx.commit().map_err(err)
}

pub(crate) fn verify(db: &Connection) -> Result<(), String> {
    let mut stmt = db
        .prepare("SELECT digest,data FROM media_pool")
        .map_err(err)?;
    let mut rows = stmt.query([]).map_err(err)?;
    while let Some(row) = rows.next().map_err(err)? {
        let bytes = row.get_ref(1).map_err(err)?.as_blob().map_err(err)?;
        if &Sha256::digest(bytes)[..] != row.get_ref(0).map_err(err)?.as_blob().map_err(err)? {
            return Err(DAMAGED.into());
        }
    }
    for (table, col, _) in MEDIA {
        if measure(db,&format!("SELECT EXISTS(SELECT 1 FROM {table} WHERE typeof({col})='integer' AND {col} NOT IN(SELECT id FROM media_pool))"))? != 0 {
            return Err(DAMAGED.into());
        }
    }
    Ok(())
}

pub(super) fn stats(db: &Connection) -> Result<Value, String> {
    let mut count = 0u64;
    let mut expanded = 0u64;
    for (table, col, _) in MEDIA {
        let (refs,bytes)=db.query_row(&format!(
            "SELECT count(*),coalesce(sum(length(m.data)),0) FROM {table} t JOIN media_pool m ON m.id=t.{col} WHERE typeof(t.{col})='integer'"
        ),[],|r|Ok((r.get::<_,u64>(0)?,r.get::<_,u64>(1)?))).map_err(err)?;
        count += refs;
        expanded += bytes;
    }
    let bytes = measure(db, "SELECT coalesce(sum(length(data)),0) FROM media_pool")?;
    Ok(
        json!({"count":count,"saved":expanded.saturating_sub(bytes),"bytes":bytes,
        "enabled":measure(db,"PRAGMA user_version")?==4}),
    )
}

fn pack(db: &Connection) -> Result<usize, String> {
    // Retain row addresses and digests only. An IMMEDIATE transaction pins
    // these addresses until all replacements have been verified and committed.
    let mut groups = HashMap::<[u8; 32], Vec<(usize, i64)>>::new();
    for (index, (table, col, _)) in MEDIA.iter().enumerate() {
        let mut stmt = db
            .prepare(&format!(
                "SELECT rowid,{col} FROM {table} WHERE typeof({col})='blob' AND length({col})>0"
            ))
            .map_err(err)?;
        let mut rows = stmt.query([]).map_err(err)?;
        while let Some(row) = rows.next().map_err(err)? {
            let hash = Sha256::digest(row.get_ref(1).map_err(err)?.as_blob().map_err(err)?);
            groups
                .entry(hash.into())
                .or_default()
                .push((index, row.get(0).map_err(err)?));
        }
    }
    let mut changed = 0;
    for (hash, items) in groups {
        let existing = db
            .query_row(
                "SELECT id FROM media_pool WHERE digest=?1",
                [&hash[..]],
                |r| r.get::<_, i64>(0),
            )
            .optional()
            .map_err(err)?;
        let key = if let Some(id) = existing {
            id
        } else {
            if items.len() < 2 {
                continue;
            }
            let (index, row) = items[0];
            let (table, col, _) = MEDIA[index];
            db.execute(&format!("INSERT INTO media_pool(digest,data) SELECT ?1,{col} FROM {table} WHERE rowid=?2"),params![&hash[..],row]).map_err(err)?;
            db.last_insert_rowid()
        };
        for (index, row) in items {
            let (table, col, _) = MEDIA[index];
            // The match trigger compares every byte, including on hash hits.
            if db
                .execute(
                    &format!("UPDATE {table} SET {col}=?1 WHERE rowid=?2"),
                    params![key, row],
                )
                .map_err(err)?
                != 1
            {
                return Err("Media changed during sharing.".into());
            }
            changed += 1;
        }
    }
    if changed > 0 {
        // Older versions cannot interpret shared records. Opting out restores
        // inline values before lowering the compatibility marker.
        db.execute_batch("PRAGMA user_version=4").map_err(err)?;
    }
    Ok(changed)
}

fn unpack(db: &Connection) -> Result<usize, String> {
    let mut changed = 0;
    for (table, col, _) in MEDIA {
        changed+=db.execute(&format!(
            "UPDATE {table} SET {col}=(SELECT data FROM media_pool WHERE id={table}.{col}) WHERE typeof({col})='integer'"
        ),[]).map_err(err)?;
    }
    if measure(db, "SELECT count(*) FROM media_pool")? != 0 {
        return Err(DAMAGED.into());
    }
    if measure(db, "PRAGMA user_version")? == 4 {
        db.execute_batch("PRAGMA user_version=3").map_err(err)?;
    }
    Ok(changed)
}

pub(crate) fn change(store: &Store, action: &str) -> Result<Value, String> {
    let mut db = store.open()?;
    let size = || {
        std::fs::metadata(store.0.join("ashkeeper.sqlite"))
            .map(|m| m.len())
            .map_err(err)
    };
    let before = size()?;
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(err)?;
    verify(&tx)?;
    let changed = match action {
        "share" => pack(&tx)?,
        "unpack" => unpack(&tx)?,
        "compact" => 0,
        _ => return Err("Unknown storage action.".into()),
    };
    verify(&tx)?;
    tx.commit().map_err(err)?;
    // VACUUM is atomic but cannot run inside a transaction. The database
    // already owns reusable pages if another reader prevents shrinking it.
    let compacted = action == "unpack"
        || (fs2::available_space(&store.0).unwrap_or_default() > size()?
            && db.execute_batch("VACUUM").is_ok());
    Ok(json!({"changed":changed,"compacted":compacted,"freed":before.saturating_sub(size()?)}))
}

#[tauri::command]
pub async fn share_media(store: State<'_, Store>, action: String) -> Result<Value, String> {
    let s = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || change(&s, &action))
        .await
        .map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::{backup, restore};

    fn setup() -> (tempfile::TempDir, Store) {
        let dir = tempfile::tempdir().unwrap();
        let store = Store(dir.path().into());
        store.init().unwrap();
        let db = store.open().unwrap();
        db.execute_batch(r#"INSERT INTO chats VALUES('a','{"id":"a","title":"Test","messages":[]}',1);
        INSERT INTO chat_images VALUES('a','img',zeroblob(524288));
        INSERT INTO chat_audio VALUES('a',1,zeroblob(262144));
        INSERT INTO canvas_images(id,created,seconds,settings,thumbnail,png,favourite,groups_json) VALUES(1,1,1,'{}',X'00',zeroblob(524288),1,'["maps"]');
        INSERT INTO takes(id,created,elapsed,settings,wav) VALUES(1,1,1,'{}',zeroblob(262144)),(2,1,1,'{}',X'0001');"#).unwrap();
        (dir, store)
    }

    #[test]
    fn one_payload_per_group_until_the_last_owner_is_deleted() {
        let (_dir, s) = setup();
        let db = s.open().unwrap();
        assert_eq!(stats(&db).unwrap()["count"], 0);
        let change = change(&s, "share").unwrap();
        assert_eq!(change["changed"], 4);
        if change["compacted"] == true {
            assert!(change["freed"].as_u64().unwrap() > 500_000);
        }
        let info = stats(&db).unwrap();
        assert_eq!(info["count"], 4);
        assert_eq!(info["saved"], 786432);
        assert_eq!(
            crate::canvas::gallery::read(&s, 1).unwrap(),
            vec![0; 524288]
        );
        assert_eq!(crate::studio::read_take(&s, 1).unwrap(), vec![0; 262144]);
        assert_eq!(crate::studio::read_take(&s, 2).unwrap(), vec![0, 1]);
        assert_eq!(
            measure(
                &db,
                "SELECT count(*) FROM canvas_images WHERE favourite=1 AND groups_json->>0='maps'"
            )
            .unwrap(),
            1
        );
        db.execute_batch("DELETE FROM canvas_images;DELETE FROM takes;")
            .unwrap();
        assert_eq!(
            measure(&db, "SELECT length(png) FROM resolved_chat_images").unwrap(),
            524288
        );
        assert_eq!(
            measure(&db, "SELECT length(wav) FROM resolved_chat_audio").unwrap(),
            262144
        );
        assert_eq!(measure(&db, "SELECT count(*) FROM media_pool").unwrap(), 2);
        db.execute_batch("DELETE FROM chats").unwrap();
        assert_eq!(measure(&db, "SELECT count(*) FROM media_pool").unwrap(), 0);
    }

    #[test]
    fn backup_round_trip_unpacks_shared_data_and_preserves_owned_records() {
        let (_dir, s) = setup();
        change(&s, "share").unwrap();
        assert_eq!(change(&s, "share").unwrap()["changed"], 0);
        let path = s.0.join("portable.ashkeeper");
        backup(&s, &path, String::new()).unwrap();
        let copy = Connection::open(&path).unwrap();
        assert_eq!(
            measure(&copy, "SELECT length(png) FROM chat_images").unwrap(),
            524288
        );
        assert_eq!(
            measure(&copy, "SELECT length(wav) FROM takes WHERE id=1").unwrap(),
            262144
        );
        assert_eq!(
            measure(
                &copy,
                "SELECT count(*) FROM sqlite_master WHERE name='media_pool'"
            )
            .unwrap(),
            0
        );
        drop(copy);
        let db = s.open().unwrap();
        db.execute_batch("DELETE FROM chats").unwrap();
        let recovery = restore(&s, &path, String::new()).unwrap();
        assert!(recovery.exists());
        assert_eq!(
            measure(&db, "SELECT length(wav) FROM chat_audio").unwrap(),
            262144
        );
        assert_eq!(measure(&db, "SELECT count(*) FROM media_pool").unwrap(), 0);
        change(&s, "share").unwrap();
        assert_eq!(change(&s, "unpack").unwrap()["changed"], 4);
        assert_eq!(measure(&db, "PRAGMA user_version").unwrap(), 3);
        assert_eq!(
            measure(&db, "SELECT length(png) FROM canvas_images").unwrap(),
            524288
        );
        assert_eq!(measure(&db, "SELECT count(*) FROM media_pool").unwrap(), 0);
    }

    #[test]
    fn shared_records_survive_protection_and_reject_corrupt_or_imported_pointers() {
        let (_dir, s) = setup();
        change(&s, "share").unwrap();
        crate::privacy::convert(&s, "", "protected media").unwrap();
        s.init().unwrap();
        let db = s.open().unwrap();
        let layer = "data:image/png;base64,".to_owned() + &"a".repeat(9000);
        crate::paint_store::pack(&db, "paint:512", json!({"layer":layer}).to_string()).unwrap();
        assert_eq!(measure(&db, "PRAGMA user_version").unwrap(), 4);
        assert_eq!(
            measure(&db, "SELECT length(png) FROM resolved_chat_images").unwrap(),
            524288
        );
        assert!(db
            .execute("INSERT INTO chat_images VALUES('a','fake',1)", [])
            .is_err());
        assert!(db.execute("UPDATE takes SET wav=1 WHERE id=2", []).is_err());
        db.execute("UPDATE media_pool SET data=X'00'", []).unwrap();
        assert!(change(&s, "unpack").is_err());
        assert!(backup(&s, &s.0.join("bad.ashkeeper"), String::new()).is_err());
        assert_eq!(stats(&db).unwrap()["count"], 4);
    }
}
