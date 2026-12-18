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
fn save(store: &Store, chat: Chat) -> Result<(), String> {
    let data = serde_json::to_string(&chat).map_err(|e| e.to_string())?;
    store
        .open()?
        .execute(
            "INSERT OR REPLACE INTO chats VALUES (?1,?2,unixepoch('subsec')*1000)",
            params![chat.id, data],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
pub fn save_chat(store: State<Store>, chat: Chat) -> Result<(), String> {
    save(&store, chat)
}
#[tauri::command]
pub fn delete_chat(store: State<Store>, id: String) -> Result<(), String> {
    store
        .open()?
        .execute("DELETE FROM chats WHERE id=?1", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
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
            )
            .unwrap();
        }
        let chats = list(&store).unwrap();
        assert_eq!(chats.len(), 1);
        assert_eq!(chats[0].title, "second");
        std::fs::remove_dir_all(store.0).unwrap();
    }
}
