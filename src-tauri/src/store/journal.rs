use super::{err, Store};
use base64::{engine::general_purpose::STANDARD, Engine};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::State;

#[derive(Clone, Copy, Deserialize)]
pub enum Shelf {
    Chats,
    Projects,
    Maps,
    Pictures,
    Audio,
}

#[derive(Serialize)]
pub struct Page {
    items: Vec<Value>,
    more: bool,
}

// The first visit indexes existing maps inside one transaction. Keep only links
// and short captions. A chat edit or deletion also replaces its links, even
// when made in an older build. Opening the app never scans the full archive.
fn ensure_maps(db: &mut Connection) -> Result<(), String> {
    if db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='journal_maps')",
            [],
            |row| row.get::<_, bool>(0),
        )
        .map_err(err)?
    {
        return Ok(());
    }
    let tx = db
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(err)?;
    tx.execute_batch(r#"
 CREATE TABLE IF NOT EXISTS journal_maps(chat TEXT NOT NULL,position INTEGER NOT NULL,caption TEXT NOT NULL,PRIMARY KEY(chat,position));
 CREATE TRIGGER IF NOT EXISTS journal_map_delete AFTER DELETE ON chats BEGIN
   DELETE FROM journal_maps WHERE chat=old.id;
 END;
 CREATE TRIGGER IF NOT EXISTS journal_map_clear BEFORE UPDATE OF data ON chats BEGIN
   DELETE FROM journal_maps WHERE chat=old.id;
 END;
 INSERT OR IGNORE INTO journal_maps
 SELECT c.id,m.key,substr(coalesce(m.value->>'content','Map'),1,160)
 FROM chats c, json_each(c.data,'$.messages') m
 WHERE instr(c.data,'"map"') AND json_type(m.value,'$.map')='object' AND m.value->>'role'='assistant';
 "#).map_err(err)?;
    for event in ["INSERT", "UPDATE OF data"] {
        let name = if event == "INSERT" {
            "insert"
        } else {
            "update"
        };
        tx.execute_batch(&format!(r#"
 CREATE TRIGGER IF NOT EXISTS journal_map_{name} AFTER {event} ON chats WHEN instr(new.data,'"map"') BEGIN
   INSERT OR REPLACE INTO journal_maps
   SELECT new.id,m.key,substr(coalesce(m.value->>'content','Map'),1,160)
   FROM json_each(new.data,'$.messages') m
   WHERE json_type(m.value,'$.map')='object' AND m.value->>'role'='assistant';
 END;
 "#)).map_err(err)?;
    }
    tx.commit().map_err(err)
}

fn page(db: &mut Connection, shelf: Shelf, query: &str, index: u32) -> Result<Page, String> {
    const SIZE: usize = 12;
    let needle = query.trim().to_lowercase();
    if needle.chars().count() > 256 {
        return Err("Shorten the journal search.".into());
    }
    // Match the chat index for non-ASCII names and prompts, too.
    use rusqlite::functions::FunctionFlags;
    db.create_scalar_function(
        "journal_lower",
        1,
        FunctionFlags::SQLITE_UTF8
            | FunctionFlags::SQLITE_DETERMINISTIC
            | FunctionFlags::SQLITE_DIRECTONLY,
        |ctx| Ok(ctx.get::<Option<String>>(0)?.map(|s| s.to_lowercase())),
    )
    .map_err(err)?;
    let sql = match shelf {
        Shelf::Chats => {
            "SELECT c.id,c.title,c.archived,CASE WHEN ?1<>'' THEN
  (SELECT min(position) FROM chat_search s WHERE s.chat=c.id AND instr(s.body,?1)) END AS hit
  FROM chat_list c WHERE c.id NOT IN (SELECT id FROM chat_trash)
  AND (?1='' OR instr(journal_lower(c.title),?1) OR hit IS NOT NULL)
  ORDER BY c.pinned DESC,c.updated DESC,c.id LIMIT ?2 OFFSET ?3"
        }
        Shelf::Projects => {
            "SELECT id,data->>'name' AS name FROM projects WHERE ?1='' OR instr(journal_lower(name),?1)
 ORDER BY name COLLATE NOCASE,id LIMIT ?2 OFFSET ?3"
        }
        Shelf::Maps => {
            ensure_maps(db)?;
            "SELECT c.id,c.title,c.archived,m.position,m.caption FROM journal_maps m JOIN chat_list c ON c.id=m.chat
 WHERE c.id NOT IN (SELECT id FROM chat_trash) AND (?1='' OR instr(journal_lower(m.caption),?1) OR instr(journal_lower(c.title),?1))
 ORDER BY c.updated DESC,c.id,m.position DESC LIMIT ?2 OFFSET ?3"
        }
        Shelf::Pictures => {
            "SELECT id,created,seconds,settings,thumbnail FROM canvas_images
 WHERE ?1='' OR instr(journal_lower(settings->>'description'),?1) OR instr(journal_lower(settings->>'prompt'),?1)
 ORDER BY id DESC LIMIT ?2 OFFSET ?3"
        }
        Shelf::Audio => {
            "SELECT id,created,elapsed,settings FROM takes
 WHERE ?1='' OR instr(journal_lower(settings->>'prompt'),?1)
 ORDER BY id DESC LIMIT ?2 OFFSET ?3"
        }
    };
    let mut stmt = db.prepare(sql).map_err(err)?;
    let mut rows = stmt
        .query(params![needle, SIZE + 1, u64::from(index) * SIZE as u64])
        .map_err(err)?;
    let mut items = Vec::new();
    while let Some(row) = rows.next().map_err(err)? {
        if items.len() == SIZE {
            return Ok(Page { items, more: true });
        }
        let item = match shelf {
            Shelf::Chats | Shelf::Maps => json!({
            "id":row.get::<_,String>(0).map_err(err)?,
            "title":row.get::<_,String>(1).map_err(err)?,
            "archived":row.get::<_,bool>(2).map_err(err)?,
            "hit":row.get::<_,Option<usize>>(3).map_err(err)?,
            "caption":if matches!(shelf,Shelf::Maps){row.get::<_,String>(4).map_err(err)?}else{String::new()}
            }),
            Shelf::Projects => {
                json!({"id":row.get::<_,String>(0).map_err(err)?,"name":row.get::<_,String>(1).map_err(err)?})
            }
            Shelf::Pictures => {
                let request: crate::canvas::Request =
                    serde_json::from_str(&row.get::<_, String>(3).map_err(err)?)
                        .map_err(|e| e.to_string())?;
                json!({"id":row.get::<_,i64>(0).map_err(err)?,"created":row.get::<_,i64>(1).map_err(err)?,"seconds":row.get::<_,f64>(2).map_err(err)?,
 "thumbnail":STANDARD.encode(row.get::<_,Vec<u8>>(4).map_err(err)?),"request":request})
            }
            Shelf::Audio => {
                let request: crate::studio::Request =
                    serde_json::from_str(&row.get::<_, String>(3).map_err(err)?)
                        .map_err(|e| e.to_string())?;
                let mut take = json!(request);
                take["id"] = row.get::<_, i64>(0).map_err(err)?.into();
                take["created"] = row.get::<_, i64>(1).map_err(err)?.into();
                take["elapsed"] = row.get::<_, f64>(2).map_err(err)?.into();
                take
            }
        };
        items.push(item);
    }
    Ok(Page { items, more: false })
}

#[tauri::command]
pub async fn journal_page(
    store: State<'_, Store>,
    shelf: Shelf,
    query: String,
    index: u32,
) -> Result<Page, String> {
    let mut db = store.open()?;
    page(&mut db, shelf, &query, index)
}

#[test]
fn journal_searches_every_saved_page_and_follows_edits() {
    let root = tempfile::tempdir().unwrap();
    let store = Store(root.path().to_owned());
    store.init().unwrap();
    let mut db = store.open().unwrap();
    for i in 0..55 {
        let id = format!("c{i:02}");
        let chat = json!({"id":id,"title":"Šuma Junction","archived":i==0,"messages":[{"role":"user","content":"road"},{"role":"assistant","content":format!("House {i}"),"map":{}}]});
        db.execute(
            "INSERT INTO chats VALUES(?1,?2,?3)",
            params![id, chat.to_string(), i],
        )
        .unwrap();
        db.execute("INSERT INTO chat_search VALUES(?1,0,'road')", [&id])
            .unwrap();
    }
    db.execute("INSERT INTO chat_trash VALUES('c01',9999999999)", [])
        .unwrap();
    for shelf in [Shelf::Chats, Shelf::Maps] {
        assert!(page(&mut db, shelf, "šUMA", 0).unwrap().more);
    }
    let first = page(&mut db, Shelf::Chats, "road", 0).unwrap();
    assert!(first.more);
    assert_eq!(first.items.len(), 12);
    assert_eq!(first.items[0]["hit"], 0);
    let final_page = page(&mut db, Shelf::Maps, "", 4).unwrap();
    assert!(!final_page.more);
    assert_eq!(final_page.items.len(), 6);
    assert_eq!(final_page.items[5]["id"], "c00");
    assert_eq!(final_page.items[5]["archived"], true);
    assert_eq!(final_page.items[5]["hit"], 1);
    assert_eq!(
        page(&mut db, Shelf::Maps, "HOUSE 0", 0)
            .unwrap()
            .items
            .len(),
        1
    );
    db.execute(
        "UPDATE chats SET data=json_remove(data,'$.messages[1]') WHERE id='c00'",
        [],
    )
    .unwrap();
    assert!(page(&mut db, Shelf::Maps, "House 0", 0)
        .unwrap()
        .items
        .is_empty());
    db.execute("DELETE FROM chats WHERE id='c20'", []).unwrap();
    assert_eq!(
        db.query_row(
            "SELECT count(*) FROM journal_maps WHERE chat='c20'",
            [],
            |r| r.get::<_, usize>(0)
        )
        .unwrap(),
        0
    );
}

#[test]
fn journal_returns_only_thumbnails_and_playback_metadata() {
    let root = tempfile::tempdir().unwrap();
    let store = Store(root.path().to_owned());
    store.init().unwrap();
    let mut db = store.open().unwrap();
    db.execute_batch(r#"
 INSERT INTO projects VALUES('p','{"name":"Harbour"}');
 INSERT INTO canvas_images(created,seconds,settings,thumbnail,png) VALUES(1,2,'{"description":"Lantern","variant":"turbo","prompt":"Yellow","seed":44}',X'010203',X'00');
 INSERT INTO takes(created,elapsed,settings,wav) VALUES(1,2,'{"kind":"sfx","prompt":"Forest","seed":8,"seconds":4}',X'00');
 "#).unwrap();
    let projects = page(&mut db, Shelf::Projects, "harb", 0).unwrap();
    assert_eq!(projects.items[0]["id"], "p");
    let pics = page(&mut db, Shelf::Pictures, "lantern", 0).unwrap();
    assert_eq!(pics.items[0]["request"]["seed"], 44);
    assert_eq!(pics.items[0]["thumbnail"], "AQID");
    assert!(pics.items[0].get("png").is_none());
    assert_eq!(
        page(&mut db, Shelf::Pictures, "yellow", 0)
            .unwrap()
            .items
            .len(),
        1
    );
    let sounds = page(&mut db, Shelf::Audio, "Forest", 0).unwrap();
    assert_eq!(sounds.items[0]["seconds"], 4);
    assert!(sounds.items[0].get("wav").is_none());
}
