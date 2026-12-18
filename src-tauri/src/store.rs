use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::State;

pub struct Store(pub PathBuf);
impl Store {
    pub fn open(&self) -> Result<Connection, String> {
        Connection::open(self.0.join("ashkeeper.sqlite")).map_err(|e| e.to_string())
    }
    pub fn init(&self) -> Result<(), String> {
        std::fs::create_dir_all(self.0.join("models")).map_err(|e| e.to_string())?;
        let mut db = self.open()?;
        db.execute_batch(
            "CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS books(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, shelf TEXT NOT NULL, UNIQUE(shelf,name));
            CREATE TABLE IF NOT EXISTS passages(book INTEGER NOT NULL, part INTEGER NOT NULL, page INTEGER, content TEXT NOT NULL, vector BLOB NOT NULL, PRIMARY KEY(book,part));
            CREATE TABLE IF NOT EXISTS chat_audio(chat TEXT NOT NULL, id INTEGER NOT NULL, wav BLOB NOT NULL, PRIMARY KEY(chat,id));
            CREATE TABLE IF NOT EXISTS chat_images(chat TEXT NOT NULL, id TEXT NOT NULL, png BLOB NOT NULL, PRIMARY KEY(chat,id));
            CREATE TABLE IF NOT EXISTS collections (name TEXT PRIMARY KEY, data TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS canvas_images(id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, seconds REAL NOT NULL, settings TEXT NOT NULL, thumbnail BLOB NOT NULL, png BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS takes(id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, elapsed REAL NOT NULL, settings TEXT NOT NULL, wav BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS models (path TEXT PRIMARY KEY);"
        ).map_err(|e|e.to_string())?;
        crate::retention::init(&mut db).map_err(|e| e.to_string())
    }
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Chat {
    id: String,
    title: String,
    messages: Vec<serde_json::Value>,
}
#[tauri::command]
pub fn history(store: State<Store>) -> Result<Vec<Chat>, String> {
    list(&store)
}
fn list(store: &Store) -> Result<Vec<Chat>, String> {
    let db = store.open()?;
    let mut query = db
        .prepare("SELECT data FROM chats ORDER BY updated DESC")
        .map_err(|e| e.to_string())?;
    let rows = query
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?;
    rows.map(|row| {
        serde_json::from_str(&row.map_err(|e| e.to_string())?).map_err(|e| e.to_string())
    })
    .collect()
}
#[derive(Deserialize)]
pub struct Upload {
    id: String,
    png: String,
}

#[tauri::command]
pub fn chat_image(store: State<Store>, chat: String, id: String) -> Result<String, String> {
    use base64::Engine as _;
    let bytes: Vec<u8> = store
        .open()?
        .query_row(
            "SELECT png FROM chat_images WHERE chat=?1 AND id=?2",
            params![chat, id],
            |row| row.get(0),
        )
        .map_err(|_| "Saved image unavailable. Remove it or attach it again.")?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

fn save(store: &Store, chat: Chat, uploads: Vec<Upload>) -> Result<(), String> {
    let data = serde_json::to_string(&chat).map_err(|e| e.to_string())?;
    if uploads.len() > 4 {
        return Err("Choose up to four images.".into());
    }
    let mut db = store.open()?;
    let tx = db.transaction().map_err(|e| e.to_string())?;
    for id in chat
        .messages
        .iter()
        .filter_map(|m| m.get("audio")?.as_array())
        .flatten()
        .filter_map(|t| t.get("id")?.as_i64())
        .collect::<std::collections::HashSet<_>>()
    {
        if !tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM chat_audio WHERE chat=?1 AND id=?2)",
                params![chat.id, id],
                |row| row.get::<_, bool>(0),
            )
            .map_err(|e| e.to_string())?
        {
            let copied = tx
                .execute(
                    "INSERT INTO chat_audio SELECT ?1,id,wav FROM takes WHERE id=?2",
                    params![chat.id, id],
                )
                .map_err(|e| e.to_string())?;
            if copied == 0 {
                return Err("The original Studio take is no longer available.".into());
            }
        }
    }
    for upload in uploads {
        let bytes = crate::vision::decode(&upload.png)?;
        tx.execute(
            "INSERT OR IGNORE INTO chat_images VALUES (?1,?2,?3)",
            params![chat.id, upload.id, bytes],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.execute(
        "INSERT OR REPLACE INTO chats VALUES (?1,?2,unixepoch('subsec')*1000)",
        params![chat.id, data],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}
#[tauri::command]
pub fn save_chat(store: State<Store>, chat: Chat, uploads: Vec<Upload>) -> Result<(), String> {
    save(&store, chat, uploads)
}
#[tauri::command]
pub fn delete_chat(store: State<Store>, id: String) -> Result<(), String> {
    erase(&store, &id)
}
fn erase(store: &Store, id: &str) -> Result<(), String> {
    let mut db = store.open()?;
    let tx = db.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM chat_audio WHERE chat=?1", [id])
        .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM chat_images WHERE chat=?1", [id])
        .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM chats WHERE id=?1", [id])
        .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}
#[tauri::command]
pub fn load_cinders(store: State<Store>) -> Result<Vec<serde_json::Value>, String> {
    use rusqlite::OptionalExtension;
    let raw: Option<String> = store
        .open()?
        .query_row(
            "SELECT data FROM collections WHERE name = ?1",
            ["cinders"],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    serde_json::from_str(raw.as_deref().unwrap_or("[]")).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_cinders(store: State<Store>, items: Vec<serde_json::Value>) -> Result<(), String> {
    let raw = serde_json::to_string(&items).map_err(|e| e.to_string())?;
    if raw.len() > 2_000_000 {
        return Err("Your Cinders are too large to save.".into());
    }
    store
        .open()?
        .execute(
            "INSERT OR REPLACE INTO collections VALUES (?1,?2)",
            params!["cinders", raw],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn chat_audio_outlives_studio_history() {
        let dir = tempfile::tempdir().unwrap();
        let db = Store(dir.path().into());
        db.init().unwrap();
        let conn = db.open().unwrap();
        conn.execute_batch("INSERT INTO takes(id,created,elapsed,settings,wav) VALUES(1,0,1,'{}',X'00FF'),(2,0,1,'{}',X'01');").unwrap();
        let chat = || Chat {
            id: "a".into(),
            title: "test".into(),
            messages: vec![serde_json::json!({"audio":[{"id":1},{"id":2}]})],
        };
        save(&db, chat(), vec![]).unwrap();
        conn.execute("DELETE FROM takes", []).unwrap();
        save(&db, chat(), vec![]).unwrap();
        let count = || {
            conn.query_row("SELECT COUNT(*) FROM chat_audio", [], |row| {
                row.get::<_, usize>(0)
            })
            .unwrap()
        };
        assert_eq!(count(), 2);
        erase(&db, "a").unwrap();
        assert_eq!(count(), 0);
    }
    #[test]
    fn images_follow_chat_lifetime() {
        use base64::Engine as _;
        let store = Store(std::env::temp_dir().join(uuid::Uuid::new_v4().to_string()));
        store.init().unwrap();
        let chat = |id: &str| Chat {
            id: id.into(),
            title: "test".into(),
            messages: vec![],
        };
        let upload = || Upload {
            id: "one".into(),
            png: base64::engine::general_purpose::STANDARD
                .encode(include_bytes!("../../public/keeper.png")),
        };
        let count = || {
            store
                .open()
                .unwrap()
                .query_row("SELECT count(*) FROM chat_images", [], |row| {
                    row.get::<_, usize>(0)
                })
                .unwrap()
        };
        assert!(save(
            &store,
            chat("a"),
            vec![
                upload(),
                Upload {
                    id: "bad".into(),
                    png: "invalid".into()
                }
            ]
        )
        .is_err());
        assert_eq!(count(), 0);
        for id in ["a", "b"] {
            save(&store, chat(id), vec![upload()]).unwrap();
        }
        save(&store, chat("a"), vec![]).unwrap();
        assert_eq!(count(), 2);
        erase(&store, "a").unwrap();
        assert_eq!(count(), 1);
        std::fs::remove_dir_all(store.0).unwrap();
    }
    #[test]
    fn updates_same_chat_without_duplicates() {
        let store = Store(std::env::temp_dir().join(uuid::Uuid::new_v4().to_string()));
        store.init().unwrap();
        for title in ["first", "second"] {
            save(
                &store,
                Chat {
                    id: "a".into(),
                    title: title.into(),
                    messages: vec![],
                },
                vec![],
            )
            .unwrap();
        }
        let chats = list(&store).unwrap();
        assert_eq!(chats.len(), 1);
        assert_eq!(chats[0].title, "second");
        std::fs::remove_dir_all(store.0).unwrap();
    }
}
