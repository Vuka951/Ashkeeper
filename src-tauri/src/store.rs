pub mod branches;
pub mod notepad;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::State;

pub struct Store(pub PathBuf);
impl Store {
    pub fn open(&self) -> Result<Connection, String> {
        crate::privacy::open(self)
    }
    pub fn init(&self) -> Result<(), String> {
        std::fs::create_dir_all(self.0.join("models")).map_err(|e| e.to_string())?;
        let mut db = self.open()?;
        let schema: u32 = db
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .map_err(err)?;
        if schema > 4 {
            return Err("This database requires a newer release of Ashkeeper.".into());
        }
        db.execute_batch(
            "CREATE TABLE IF NOT EXISTS cleanup(id INTEGER PRIMARY KEY,trash INTEGER,keep INTEGER);INSERT OR IGNORE INTO cleanup VALUES(1,30,0);CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS chat_trash(id TEXT PRIMARY KEY, expires INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS chat_search(chat TEXT NOT NULL,position INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(chat,position));
            CREATE TABLE IF NOT EXISTS chat_list(id TEXT PRIMARY KEY,title TEXT NOT NULL,project TEXT,pinned INTEGER NOT NULL,archived INTEGER NOT NULL,updated INTEGER NOT NULL);
            CREATE TRIGGER IF NOT EXISTS chat_cleanup AFTER DELETE ON chats BEGIN
                DELETE FROM chat_audio WHERE chat=old.id;
                DELETE FROM chat_images WHERE chat=old.id;
                DELETE FROM chat_search WHERE chat=old.id;
                DELETE FROM chat_list WHERE id=old.id;
                DELETE FROM chat_trash WHERE id=old.id;
            END;
            CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, data TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS memories(id INTEGER PRIMARY KEY AUTOINCREMENT,project TEXT,text TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS books(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, shelf TEXT NOT NULL, UNIQUE(shelf,name));
            CREATE TABLE IF NOT EXISTS folder_link(id INTEGER PRIMARY KEY,root TEXT,shelf TEXT,names TEXT);CREATE TABLE IF NOT EXISTS memory_tags(id INTEGER PRIMARY KEY,tag TEXT,expires INTEGER);CREATE TRIGGER IF NOT EXISTS forget_tag AFTER DELETE ON memories BEGIN DELETE FROM memory_tags WHERE id=old.id;END;CREATE TABLE IF NOT EXISTS fingerprints(book INTEGER PRIMARY KEY,digest TEXT NOT NULL);
            CREATE TRIGGER IF NOT EXISTS forget_fingerprint AFTER DELETE ON books BEGIN DELETE FROM fingerprints WHERE book=old.id; END;
            CREATE TABLE IF NOT EXISTS passages(book INTEGER NOT NULL, part INTEGER NOT NULL, page INTEGER, content TEXT NOT NULL, vector BLOB NOT NULL, PRIMARY KEY(book,part));
            CREATE TABLE IF NOT EXISTS chat_audio(chat TEXT NOT NULL, id INTEGER NOT NULL, wav BLOB NOT NULL, PRIMARY KEY(chat,id));
            CREATE TABLE IF NOT EXISTS chat_images(chat TEXT NOT NULL, id TEXT NOT NULL, png BLOB NOT NULL, PRIMARY KEY(chat,id));
            CREATE TABLE IF NOT EXISTS collections (name TEXT PRIMARY KEY, data TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS canvas_images(id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, seconds REAL NOT NULL, settings TEXT NOT NULL, thumbnail BLOB NOT NULL, png BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS takes(id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, elapsed REAL NOT NULL, settings TEXT NOT NULL, wav BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS models (path TEXT PRIMARY KEY);"
        ).map_err(|e|e.to_string())?;
        purge(&db)?;
        let tx = db.transaction().map_err(err)?;
        for event in ["INSERT", "UPDATE"] {
            tx.execute_batch(&format!("CREATE TRIGGER IF NOT EXISTS chat_list_{event} AFTER {event} ON chats BEGIN
             DELETE FROM chat_list WHERE id=new.id; INSERT INTO chat_list VALUES(new.id,new.data->>'title',new.data->>'project',coalesce(new.data->>'pinned',0),coalesce(new.data->>'archived',0),new.updated);
             END;")).map_err(err)?;
        }
        let missing = tx
            .prepare("SELECT id FROM chats WHERE id NOT IN (SELECT id FROM chat_list)")
            .map_err(err)?
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(err)?
            .collect::<Result<Vec<_>, _>>()
            .map_err(err)?;
        for id in missing {
            let chat = load(&tx, &id)?;
            index_text(&tx, &chat)?;
            tx.execute("UPDATE chats SET updated=updated WHERE id=?1", [chat.id])
                .map_err(err)?;
        }
        tx.execute_batch("CREATE TABLE IF NOT EXISTS paint_pixels(digest TEXT PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS work(scope TEXT NOT NULL,kind TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(scope,kind));
 CREATE TABLE IF NOT EXISTS pages(project TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project,id));
 CREATE TRIGGER IF NOT EXISTS clear_workspace AFTER DELETE ON projects BEGIN DELETE FROM work WHERE scope=old.id; DELETE FROM pages WHERE project=old.id; END;").map_err(err)?;
        tx.execute_batch("CREATE TABLE IF NOT EXISTS revisions(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,owner INTEGER NOT NULL,at INTEGER NOT NULL,data TEXT NOT NULL);
 CREATE TRIGGER IF NOT EXISTS memory_revision BEFORE UPDATE OF text ON memories WHEN old.text!=new.text BEGIN INSERT INTO revisions(kind,owner,at,data) VALUES('memory',old.id,unixepoch(),json_array(old.text));END;
 CREATE TRIGGER IF NOT EXISTS clear_revisions AFTER DELETE ON memories BEGIN DELETE FROM revisions WHERE kind='memory' AND owner=old.id;END;
 CREATE TRIGGER IF NOT EXISTS clear_versions AFTER DELETE ON books BEGIN DELETE FROM revisions WHERE kind='book' AND owner=old.id;END;
 CREATE TRIGGER IF NOT EXISTS trim_versions AFTER INSERT ON revisions BEGIN DELETE FROM revisions WHERE kind=new.kind AND owner=new.owner AND id NOT IN(SELECT id FROM revisions WHERE kind=new.kind AND owner=new.owner ORDER BY id DESC LIMIT 5);END;").map_err(err)?;
        tx.execute_batch("CREATE TRIGGER IF NOT EXISTS work_revision BEFORE UPDATE OF data ON work WHEN (old.kind IN ('world','mixes','sketchbook') OR old.kind LIKE 'paint:%') AND old.data!=new.data BEGIN
INSERT INTO revisions(kind,owner,at,data) VALUES(json_array(old.scope,old.kind),0,unixepoch(),old.data);END;
CREATE TRIGGER IF NOT EXISTS invalidate_campaign_undo AFTER UPDATE OF data ON work WHEN old.kind IN ('calendar','world') AND old.data!=new.data BEGIN DELETE FROM work WHERE scope=old.scope AND kind='campaign-undo'; END;
CREATE TRIGGER IF NOT EXISTS clear_campaign_undo AFTER DELETE ON work WHEN old.kind IN ('calendar','world') BEGIN DELETE FROM work WHERE scope=old.scope AND kind='campaign-undo'; END;
CREATE TRIGGER IF NOT EXISTS work_deleted AFTER DELETE ON work BEGIN DELETE FROM revisions WHERE kind=json_array(old.scope,old.kind) AND owner=0; END;").map_err(err)?;
        tx.execute_batch("CREATE TABLE IF NOT EXISTS search_vectors(digest TEXT PRIMARY KEY,embedding BLOB NOT NULL);").map_err(err)?;
        for table in [
            "chats",
            "projects",
            "pages",
            "books",
            "memories",
            "canvas_images",
            "takes",
            "collections",
        ] {
            tx.execute_batch(&format!("CREATE TRIGGER IF NOT EXISTS forget_search_{table} AFTER DELETE ON {table} BEGIN DELETE FROM search_vectors;END;")).map_err(err)?;
        }
        if schema == 0 {
            tx.execute_batch("CREATE INDEX IF NOT EXISTS recent_chats ON chat_list(pinned DESC,updated DESC); CREATE INDEX IF NOT EXISTS memory_scope ON memories(project); PRAGMA user_version=1;").map_err(err)?;
        }
        if schema < 2 {
            migrate_pages(&tx)?;
            tx.execute_batch("PRAGMA user_version=2").map_err(err)?;
        }
        tx.commit().map_err(err)?;
        crate::retention::init(&mut db).map_err(err)?;
        crate::data::sharing::init(&mut db)
    }
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Chat {
    id: String,
    title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    project: Option<String>,
    #[serde(default)]
    pinned: bool,
    #[serde(default)]
    archived: bool,
    messages: Vec<serde_json::Value>,
}
#[derive(Serialize, Debug)]
pub struct Summary {
    id: String,
    title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    project: Option<String>,
    pinned: bool,
    archived: bool,
    preview: Option<String>,
    hit: Option<usize>,
}
pub(crate) fn index_text(db: &Connection, chat: &Chat) -> Result<(), String> {
    db.execute("DELETE FROM chat_search WHERE chat=?1", [&chat.id])
        .map_err(err)?;
    let mut insert = db
        .prepare("INSERT INTO chat_search(chat,position,body) VALUES(?1,?2,?3)")
        .map_err(err)?;
    for (i, m) in chat.messages.iter().enumerate() {
        if let Some(text) = m["content"].as_str() {
            insert
                .execute(params![chat.id, i, text.to_lowercase()])
                .map_err(err)?;
        }
    }
    Ok(())
}
fn err(e: rusqlite::Error) -> String {
    e.to_string()
}
fn summaries(store: &Store, query: &str) -> Result<Vec<Summary>, String> {
    let db = store.open()?;
    let needle = query.trim().to_lowercase();
    let mut matches = std::collections::HashMap::new();
    if !needle.is_empty() {
        let mut stmt=db.prepare("SELECT chat,position,substr(body,max(1,instr(body,?1)-30),100) FROM chat_search WHERE instr(body,?1)>0 ORDER BY chat,position").map_err(err)?;
        let mut rows = stmt.query([&needle]).map_err(err)?;
        while let Some(row) = rows.next().map_err(err)? {
            matches
                .entry(row.get::<_, String>(0).map_err(err)?)
                .or_insert((
                    row.get::<_, usize>(1).map_err(err)?,
                    row.get::<_, String>(2).map_err(err)?,
                ));
        }
    }
    let mut stmt=db.prepare("SELECT c.id,c.title,c.project,c.pinned,c.archived FROM chat_list c WHERE c.id NOT IN (SELECT id FROM chat_trash) ORDER BY pinned DESC,updated DESC").map_err(err)?;
    let mut rows = stmt.query([]).map_err(err)?;
    let mut result = vec![];
    while let Some(row) = rows.next().map_err(err)? {
        let id: String = row.get(0).map_err(err)?;
        let title: String = row.get(1).map_err(err)?;
        let (hit, preview) = matches.remove(&id).unzip();
        if !needle.is_empty() && hit.is_none() && !title.to_lowercase().contains(&needle) {
            continue;
        }
        result.push(Summary {
            id,
            title,
            project: row.get(2).map_err(err)?,
            pinned: row.get(3).map_err(err)?,
            archived: row.get(4).map_err(err)?,
            preview,
            hit,
        });
    }
    Ok(result)
}
#[tauri::command]
pub async fn history(
    store: State<'_, Store>,
    query: Option<String>,
) -> Result<Vec<Summary>, String> {
    summaries(&store, &query.unwrap_or_default())
}
// No transcript bodies, file names, lyrics, thumbnails or tool instructions leave the store.
fn creation_notes(
    db: &Connection,
    project: Option<&str>,
    current: &str,
) -> Result<Vec<(String, String, String)>, String> {
    let mut stmt=db.prepare("WITH recent AS (
 SELECT id,updated,title FROM chat_list WHERE archived=0 AND project IS ?1 AND id<>?2
 AND id NOT IN(SELECT id FROM chat_trash) ORDER BY updated DESC LIMIT 20)
 SELECT substr(r.title,1,80), CASE WHEN json_type(m.value,'$.map')='object' THEN 'map'
 ELSE coalesce(m.value->>'$.audio[0].kind',m.value->>'$.media.kind') END,
 substr(coalesce(m.value->>'$.media.prompt',(m.value->>'$.map.theme')||' '||(m.value->>'$.map.layout'),''),1,180)
 FROM recent r JOIN chats c ON c.id=r.id, json_each(c.data,'$.messages') m
 WHERE m.value->>'role'='assistant' AND m.value->>'tool'=1
 AND m.value->>'shareCreation'=1 AND coalesce(m.value->>'ignoreMemory',0)=0 AND coalesce(m.value->>'interrupted',0)=0
 AND coalesce(m.value->>'stopped',0)=0
 AND (json_type(m.value,'$.map')='object' OR m.value->>'$.media.kind' IN ('image','audio'))
 ORDER BY r.updated DESC, m.key DESC LIMIT 18").map_err(err)?;
    let rows = stmt
        .query_map(params![project, current], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?))
        })
        .map_err(err)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(err)
}
#[tauri::command]
pub async fn creation_notes_for_chat(
    store: State<'_, Store>,
    project: Option<String>,
    current: String,
) -> Result<Vec<(String, String, String)>, String> {
    creation_notes(&store.open()?, project.as_deref(), &current)
}
#[test]
fn memory_filters_other_projects_and_private_turns() {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch(r#"CREATE TABLE chat_list(id TEXT,title TEXT,project TEXT,archived INTEGER,updated INTEGER);
 CREATE TABLE chat_trash(id TEXT); CREATE TABLE chats(id TEXT,data TEXT);
 INSERT INTO chat_list VALUES ('a','A','p',0,1),('b','B','p',1,2),('c','C','p',0,3),('d','D',null,0,4);
 INSERT INTO chat_trash VALUES('c');
 INSERT INTO chats SELECT id,'{"messages":[{"role":"assistant","tool":true,"ignoreMemory":true,"media":{"kind":"image","prompt":"private"}},{"role":"assistant","tool":true,"shareCreation":true,"media":{"kind":"image","prompt":"owl"}}]}' FROM chat_list;"#).unwrap();
    assert_eq!(
        creation_notes(&db, Some("p"), "z").unwrap(),
        vec![("A".to_owned(), "image".to_owned(), "owl".to_owned())]
    );
    assert!(creation_notes(&db, Some("p"), "a").unwrap().is_empty());
    assert!(creation_notes(&db, None, "d").unwrap().is_empty());
}
// Only inspect recent, visible chats on demand. Return links, never entire recipes.
fn recent_maps(db: &Connection) -> Result<Vec<(String, usize, String)>, String> {
    let mut stmt = db
        .prepare(
            "WITH recent AS (
 SELECT id,updated FROM chat_list WHERE archived=0 AND id NOT IN (SELECT id FROM chat_trash)
 ORDER BY updated DESC LIMIT 40)
 SELECT r.id, m.key, substr(coalesce(m.value->>'content',''),1,100)
 FROM recent r JOIN chats c ON c.id=r.id, json_each(c.data,'$.messages') m
 WHERE json_type(m.value,'$.map')='object' AND m.value->>'role'='assistant'
 ORDER BY r.updated DESC, m.key DESC LIMIT 12",
        )
        .map_err(err)?;
    let rows = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(err)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(err)
}
#[tauri::command]
pub async fn journal_maps(store: State<'_, Store>) -> Result<Vec<(String, usize, String)>, String> {
    recent_maps(&store.open()?)
}
#[test]
fn journal_omits_archived_and_trashed_maps() {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch(r#"CREATE TABLE chat_list(id TEXT,archived INTEGER,updated INTEGER);
 CREATE TABLE chat_trash(id TEXT); CREATE TABLE chats(id TEXT,data TEXT);
 INSERT INTO chat_list VALUES ('a',0,1),('b',1,2),('c',0,3);
 INSERT INTO chat_trash VALUES('c');
 INSERT INTO chats SELECT id,'{"messages":[{"role":"user","content":"make a map"},{"role":"assistant","content":"Castle","map":{}}]}' FROM chat_list;"#).unwrap();
    assert_eq!(
        recent_maps(&db).unwrap(),
        vec![("a".to_owned(), 1, "Castle".to_owned())]
    );
}
pub(crate) fn load(db: &Connection, id: &str) -> Result<Chat, String> {
    let data: String = db
        .query_row(
            "SELECT data FROM chats WHERE id=?1 AND id NOT IN (SELECT id FROM chat_trash)",
            [id],
            |r| r.get(0),
        )
        .map_err(err)?;
    serde_json::from_str(&data).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn load_chat(store: State<'_, Store>, id: String) -> Result<Chat, String> {
    load(&store.open()?, &id)
}
#[tauri::command]
pub fn organize_chat(
    store: State<Store>,
    id: String,
    title: String,
    pinned: bool,
    archived: bool,
) -> Result<(), String> {
    if title.trim().is_empty() {
        return Err("Enter a chat title.".into());
    }
    let updated=store.open()?.execute("UPDATE chats SET data=json_set(data,'$.title',?2,'$.pinned',json(?3),'$.archived',json(?4)) WHERE id=?1",params![id,title.trim(),pinned.to_string(),archived.to_string()]).map_err(err)?;
    if updated == 0 {
        return Err("Chat unavailable.".into());
    }
    Ok(())
}
#[tauri::command]
pub fn undo_delete(store: State<Store>, id: String) -> Result<(), String> {
    let restored = store
        .open()?
        .execute("DELETE FROM chat_trash WHERE id=?1", [id])
        .map_err(err)?;
    if restored == 0 {
        return Err("The undo period has ended.".into());
    }
    Ok(())
}
fn purge(db: &Connection) -> Result<(), String> {
    db.execute_batch(
        "DELETE FROM chats WHERE id IN (SELECT id FROM chat_trash WHERE expires<=unixepoch())",
    )
    .map_err(err)
}
#[cfg(test)]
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
            "SELECT png FROM resolved_chat_images WHERE chat=?1 AND id=?2",
            params![chat, id],
            |row| row.get(0),
        )
        .map_err(|_| "Saved image unavailable. Remove it or attach it again.")?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

#[cfg(test)]
fn save(store: &Store, chat: Chat, uploads: Vec<Upload>) -> Result<(), String> {
    write_chat(store, chat, uploads, None)
}
fn write_chat(
    store: &Store,
    chat: Chat,
    uploads: Vec<Upload>,
    source: Option<&str>,
) -> Result<(), String> {
    let data = serde_json::to_string(&chat).map_err(|e| e.to_string())?;
    if uploads.len() > 4 {
        return Err("Choose up to four images.".into());
    }
    let mut db = store.open()?;
    let tx = db.transaction().map_err(|e| e.to_string())?;
    if let Some(source) = source {
        // Only copy media referenced by the retained prefix. A branch owns its copies.
        for (field, table) in [("images", "chat_images"), ("audio", "chat_audio")] {
            let sql=format!("INSERT OR IGNORE INTO {table} SELECT ?1,id,{} FROM resolved_{table} WHERE chat=?2 AND id IN (SELECT item.value->>'id' FROM json_each(?3,'$.messages') m, json_each(m.value,?4) item)",if field=="images"{"png"}else{"wav"});
            tx.execute(&sql, params![chat.id, source, data, format!("$.{field}")])
                .map_err(err)?;
        }
    }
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
                    "INSERT INTO chat_audio SELECT ?1,id,wav FROM resolved_takes WHERE id=?2",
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
    index_text(&tx, &chat)?;
    tx.execute(
        "INSERT INTO chats VALUES (?1,?2,unixepoch('subsec')*1000) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=excluded.updated",
        params![chat.id, data],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}
#[tauri::command]
pub fn save_chat(
    store: State<Store>,
    chat: Chat,
    uploads: Vec<Upload>,
    source: Option<String>,
) -> Result<(), String> {
    write_chat(&store, chat, uploads, source.as_deref())
}
#[tauri::command]
pub async fn delete_chat(store: State<'_, Store>, id: String) -> Result<(), String> {
    store.open()?.execute("INSERT INTO chat_trash SELECT id,unixepoch()+86400*(SELECT trash FROM cleanup WHERE id=1) FROM chats WHERE id=?1",[id]).map_err(err)?;
    Ok(())
}
#[cfg(test)]
fn erase(store: &Store, id: &str) -> Result<(), String> {
    store
        .open()?
        .execute("DELETE FROM chats WHERE id=?1", [id])
        .map_err(err)?;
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
#[derive(Serialize, Deserialize)]
pub struct Project {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    notes_revision: Option<String>,
    id: String,
    name: String,
    instructions: String,
    shelves: Vec<String>,
    canvas: String,
    studio: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    notes: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    prompts: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    model: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    board: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    workspace: Option<Workspace>,
}
#[derive(Deserialize, Serialize, Default)]
#[serde(default)]
struct Workspace {
    icon: String,
    folder: String,
    cover: Option<i64>,
    pages: Vec<Page>,
    style: String,
    kind: String,
}
#[derive(Deserialize, Serialize)]
struct Page {
    id: String,
    title: String,
    text: String,
}
fn projects(s: &Store) -> Result<Vec<Project>, String> {
    let db = s.open()?;
    let mut q = db
        .prepare("SELECT CASE WHEN json_type(data,'$.workspace')='object' THEN json_set(data,'$.workspace.pages',json((SELECT json_group_array(json(data) ORDER BY rowid) FROM pages WHERE project=p.id))) ELSE data END FROM projects p ORDER BY rowid DESC")
        .map_err(|e| e.to_string())?;
    let rows = q
        .query_map([], |r| r.get::<_, String>(0))
        .map_err(|e| e.to_string())?;
    rows.map(|r| serde_json::from_str(&r.map_err(|e| e.to_string())?).map_err(|e| e.to_string()))
        .collect()
}
#[tauri::command]
pub fn load_projects(store: State<Store>) -> Result<Vec<Project>, String> {
    projects(&store)
}
pub(crate) fn migrate_pages(db: &Connection) -> Result<(), String> {
    db.execute_batch("INSERT OR REPLACE INTO pages SELECT p.id,j.value->>'id',j.value FROM projects p,json_each(p.data,'$.workspace.pages') j;UPDATE projects SET data=json_remove(data,'$.workspace.pages') WHERE json_type(data,'$.workspace.pages')='array';").map_err(err)
}
pub(crate) fn put_tx(db: &Connection, mut p: Project) -> Result<(), String> {
    let pages = p
        .workspace
        .as_mut()
        .map(|w| std::mem::take(&mut w.pages))
        .unwrap_or_default();
    let data = serde_json::to_string(&p).map_err(|e| e.to_string())?;
    if p.name.trim().is_empty() || p.id.is_empty() || data.len() > 100000 {
        return Err("Check your project name and settings.".into());
    }
    db.execute("INSERT INTO main.projects(id,data) VALUES(?1,?2) ON CONFLICT(id) DO UPDATE SET data=excluded.data",params![p.id,data]).map_err(err)?;
    db.execute("DELETE FROM main.pages WHERE project=?1", [&p.id])
        .map_err(err)?;
    for page in pages {
        db.execute(
            "INSERT INTO main.pages VALUES(?1,?2,?3)",
            params![
                p.id,
                page.id,
                serde_json::to_string(&page).map_err(|e| e.to_string())?
            ],
        )
        .map_err(err)?;
    }
    Ok(())
}
#[cfg(test)]
fn put(s: &Store, p: Project) -> Result<(), String> {
    put_checked(s, p, None)
}
fn put_checked(s: &Store, p: Project, expected: Option<Project>) -> Result<(), String> {
    let mut db = s.open()?;
    let tx = db
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(err)?;
    // Compare inside the same transaction as the write, including the full
    // notebook. Never resurrect a removed project with an undo operation.
    if let Some(expected) = expected {
        use rusqlite::OptionalExtension;
        let raw:Option<String>=tx.query_row("SELECT CASE WHEN json_type(data,'$.workspace')='object' THEN json_set(data,'$.workspace.pages',json((SELECT json_group_array(json(data) ORDER BY rowid) FROM pages WHERE project=p.id))) ELSE data END FROM projects p WHERE id=?1",[&p.id],|r|r.get(0)).optional().map_err(err)?;
        let current: Project = serde_json::from_str(&raw.ok_or("Project no longer exists.")?)
            .map_err(|e| e.to_string())?;
        if serde_json::to_value(current).map_err(|e| e.to_string())?
            != serde_json::to_value(expected).map_err(|e| e.to_string())?
        {
            return Err("Workspace changed. Reopen it before editing again.".into());
        }
        let taken:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM projects WHERE id!=?1 AND lower(trim(data->>'name'))=lower(trim(?2)))",params![&p.id,&p.name],|r|r.get(0)).map_err(err)?;
        if taken {
            return Err("Another project already uses this name.".into());
        }
    }
    // Reject stale project forms even after the detached editor closes.
    let revision: Option<String> = tx
        .query_row(
            "SELECT (SELECT data->>'notes_revision' FROM projects WHERE id=?1)",
            [&p.id],
            |r| r.get(0),
        )
        .map_err(err)?;
    if revision != p.notes_revision {
        return Err("Project notes changed. Reopen this project before saving.".into());
    }
    put_tx(&tx, p)?;
    tx.commit().map_err(err)
}
#[tauri::command]
pub async fn workspace_record(
    store: State<'_, Store>,
    scope: String,
    kind: String,
    data: Option<String>,
) -> Result<Option<String>, String> {
    let root = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || {
        use rusqlite::OptionalExtension;
        let mut db = root.open()?;
        if let Some(value) = data {
            if value.len() > crate::paint_store::limit(&kind)
                || serde_json::from_str::<serde_json::Value>(&value).is_err()
            {
                return Err(
                    "Invalid workspace record or size limit exceeded (192 MiB for Paint, 64 MiB otherwise).".into(),
                );
            }
            let tx=db.transaction().map_err(err)?;
            let value=crate::paint_store::pack(&tx,&kind,value)?;
            tx.execute(
                "INSERT INTO work VALUES(?1,?2,?3) ON CONFLICT(scope,kind) DO UPDATE SET data=excluded.data",
                params![scope, kind, value],
            )
            .map_err(err)?;tx.commit().map_err(err)?;
            Ok(None)
        } else {
            db.query_row(
                "SELECT data FROM work WHERE scope=?1 AND kind=?2",
                params![scope, kind],|r| r.get(0),
            ).optional().map_err(err)?.map(|s|crate::paint_store::expand(&db,s)).transpose()
        }
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn save_project(
    store: State<Store>,
    project: Project,
    expected: Option<Project>,
) -> Result<(), String> {
    let _lease = notepad::available(&project.id)?;
    put_checked(&store, project, expected)
}
fn ungroup(s: &Store, id: &str) -> Result<(), String> {
    let mut db = s.open()?;
    let tx = db.transaction().map_err(|e| e.to_string())?;
    tx.execute("UPDATE chats SET data=json_remove(data,'$.project') WHERE json_extract(data,'$.project')=?1",[id]).map_err(|e|e.to_string())?;
    tx.execute("DELETE FROM memories WHERE project=?1", [id])
        .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM projects WHERE id=?1", [id])
        .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}
#[tauri::command]
pub fn delete_project(store: State<Store>, id: String) -> Result<(), String> {
    let _lease = notepad::available(&id)?;
    ungroup(&store, &id)
}
pub(crate) fn markdown(chat: &Chat) -> String {
    let mut out = format!("# {}\n", chat.title);
    for m in &chat.messages {
        let label = if m["role"] == "user" {
            "You"
        } else {
            "Ashkeeper"
        };
        out.push_str(&format!(
            "\n## {label}\n\n{}\n",
            m["content"].as_str().unwrap_or_default()
        ));
        if let Some(hits) = m["passages"].as_array() {
            for (i, h) in hits.iter().enumerate() {
                out.push_str(&format!(
                    "\n[{}] {} · {}\n",
                    i + 1,
                    h["name"].as_str().unwrap_or_default(),
                    h["text"].as_str().unwrap_or_default()
                ));
            }
        }
    }
    out
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn undo_workspace_cannot_replace_newer_pages_or_deleted_projects() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store(dir.path().into());
        s.init().unwrap();
        let project = |text: &str| -> Project {
            serde_json::from_value(serde_json::json!({"id":"p","name":"Oak","instructions":"","shelves":[],"canvas":"","studio":"","workspace":{"pages":[{"id":"z","title":"Z","text":"First"},{"id":"a","title":"A","text":text}]}})).unwrap()
        };
        put(&s, project("old")).unwrap();
        put_checked(&s, project("new"), Some(project("old"))).unwrap();
        assert!(put_checked(&s, project("stale"), Some(project("old"))).is_err());
        put_checked(&s, project("old"), Some(project("new"))).unwrap();
        ungroup(&s, "p").unwrap();
        assert!(put_checked(&s, project("new"), Some(project("old"))).is_err());
        assert!(projects(&s).unwrap().is_empty());
    }
    #[test]
    fn project_lifetime() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store(dir.path().into());
        s.init().unwrap();
        let data = serde_json::json!({"id":"p","name":"Rules","instructions":"Be brief","shelves":["Books"],"canvas":"Maps","studio":"Songs"});
        put(&s, serde_json::from_value(data.clone()).unwrap()).unwrap();
        assert_eq!(
            serde_json::to_value(&projects(&s).unwrap()[0]).unwrap(),
            data
        );
        let mut updated = data.clone();
        updated["notes"] = "North".into();
        updated["prompts"] = "Draw a map".into();
        updated["model"] = "local".into();
        put(&s, serde_json::from_value(updated.clone()).unwrap()).unwrap();
        assert_eq!(
            serde_json::to_value(&projects(&s).unwrap()[0]).unwrap(),
            updated
        );
        for id in ["p", "other"] {
            save(
                &s,
                Chat {
                    id: id.into(),
                    project: Some(id.into()),
                    title: "chat".into(),
                    pinned: false,
                    archived: false,
                    messages: vec![],
                },
                vec![],
            )
            .unwrap();
        }
        s.open()
            .unwrap()
            .execute_batch("INSERT INTO memories(project,text) VALUES('p','remove'),(NULL,'keep')")
            .unwrap();
        ungroup(&s, "p").unwrap();
        assert_eq!(
            s.open()
                .unwrap()
                .query_row("SELECT group_concat(text) FROM memories", [], |row| row
                    .get::<_, String>(
                    0
                ))
                .unwrap(),
            "keep"
        );
        assert!(projects(&s).unwrap().is_empty());
        let chats = list(&s).unwrap();
        assert_eq!(chats.len(), 2);
        for c in chats {
            assert_eq!(
                c.project.as_deref(),
                if c.id == "p" { None } else { Some("other") }
            );
        }
    }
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
            project: None,
            pinned: false,
            archived: false,
            messages: vec![serde_json::json!({"audio":[{"id":1},{"id":2}]})],
        };
        save(&db, chat(), vec![]).unwrap();
        crate::data::sharing::change(&db, "share").unwrap();
        conn.execute("DELETE FROM takes", []).unwrap();
        save(&db, chat(), vec![]).unwrap();
        let count = || {
            conn.query_row("SELECT COUNT(*) FROM chat_audio", [], |row| {
                row.get::<_, usize>(0)
            })
            .unwrap()
        };
        assert_eq!(count(), 2);
        let mut branch = chat();
        branch.id = "fork".into();
        branch.messages[0]["audio"] = serde_json::json!([{"id":1}]);
        write_chat(&db, branch, vec![], Some("a")).unwrap();
        erase(&db, "a").unwrap();
        assert_eq!(
            conn.query_row("SELECT wav FROM chat_audio WHERE chat='fork'", [], |row| {
                row.get::<_, Vec<u8>>(0)
            })
            .unwrap(),
            vec![0, 255]
        );
        assert_eq!(count(), 1);
        erase(&db, "fork").unwrap();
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
            project: None,
            pinned: false,
            archived: false,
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
    fn upgrades_legacy_chats_without_losing_media_or_history() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store(dir.path().into());
        let db = store.open().unwrap();
        db.execute_batch(
            "CREATE TABLE chats(id TEXT PRIMARY KEY,data TEXT NOT NULL,updated INTEGER NOT NULL)",
        )
        .unwrap();
        let legacy = serde_json::json!({"id":"old","title":"Legacy","messages":[{"role":"user","content":"Étoile"}]});
        db.execute(
            "INSERT INTO chats VALUES('old',?1,10)",
            [legacy.to_string()],
        )
        .unwrap();
        store.init().unwrap();
        db.execute("INSERT INTO chat_images VALUES('old','img',X'00')", [])
            .unwrap();
        store.init().unwrap();
        assert_eq!(summaries(&store, "étoile").unwrap()[0].title, "Legacy");
        assert!(!load(&db, "old").unwrap().archived);
        assert_eq!(
            db.query_row("SELECT count(*) FROM chat_images", [], |row| row
                .get::<_, usize>(0))
                .unwrap(),
            1
        );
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
                    project: None,
                    pinned: false,
                    archived: false,
                    messages: vec![],
                },
                vec![],
            )
            .unwrap();
        }
        let chats = list(&store).unwrap();
        assert_eq!(chats.len(), 1);
        assert_eq!(chats[0].title, "second");
        let mut chat = load(&store.open().unwrap(), "a").unwrap();
        chat.messages
            .push(serde_json::json!({"content":"Straße TEST"}));
        chat.pinned = true;
        save(&store, chat, vec![]).unwrap();
        let hits = summaries(&store, "TeSt").unwrap();
        assert_eq!(hits[0].hit, Some(0));
        assert!(hits[0].pinned);
        let db = store.open().unwrap();
        db.execute_batch("INSERT INTO chat_trash VALUES ('a',0)")
            .unwrap();
        assert!(summaries(&store, "").unwrap().is_empty());
        db.execute_batch("DELETE FROM chat_trash").unwrap();
        assert_eq!(summaries(&store, "").unwrap().len(), 1);
        db.execute_batch("INSERT INTO chat_trash VALUES ('a',0)")
            .unwrap();
        purge(&db).unwrap();
        assert!(list(&store).unwrap().is_empty());
        std::fs::remove_dir_all(store.0).unwrap();
    }
}

#[test]
fn separate_notebooks() {
    let d = tempfile::tempdir().unwrap();
    let s = Store(d.path().into());
    s.init().unwrap();
    let p = Project {
        notes_revision: None,
        id: "id".into(),
        name: "Book".into(),
        instructions: String::new(),
        canvas: String::new(),
        studio: String::new(),
        shelves: vec![],
        notes: String::new(),
        prompts: String::new(),
        model: String::new(),
        board: vec![],
        workspace: Some(Workspace {
            pages: (0..7)
                .map(|id| Page {
                    id: id.to_string(),
                    title: "Plan".into(),
                    text: "x".repeat(20000),
                })
                .collect(),
            ..Default::default()
        }),
    };
    put(&s, p).unwrap();
    assert_eq!(
        projects(&s).unwrap()[0]
            .workspace
            .as_ref()
            .unwrap()
            .pages
            .len(),
        7
    );
    ungroup(&s, "id").unwrap();
    assert_eq!(
        s.open()
            .unwrap()
            .query_row("SELECT count(*) FROM pages", [], |r| r.get::<_, usize>(0))
            .unwrap(),
        0
    );
}

// Paint and world records can include large inline assets. List timestamps
// alone, then expand exactly one requested version after selection.
fn read_revisions(
    db: &Connection,
    kind: &str,
    id: i64,
    version: Option<i64>,
) -> Result<Vec<serde_json::Value>, String> {
    if let Some(version) = version {
        let data = db
            .query_row(
                "SELECT data FROM revisions WHERE id=?1 AND kind=?2 AND owner=?3",
                params![version, kind, id],
                |row| row.get::<_, String>(0),
            )
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    "Version unavailable. Reopen the list.".to_owned()
                }
                e => err(e),
            })?;
        let mut item = serde_json::json!({"version":version});
        item["text"] = serde_json::Value::String(crate::paint_store::expand(db, data)?);
        return Ok(vec![item]);
    }
    let mut stmt = db
        .prepare("SELECT id,at FROM revisions WHERE kind=?1 AND owner=?2 ORDER BY id DESC")
        .map_err(err)?;
    let rows = stmt
        .query_map(params![kind, id], |row| {
            Ok(serde_json::json!({"version":row.get::<_,i64>(0)?,"at":row.get::<_,i64>(1)?}))
        })
        .map_err(err)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(err)
}

#[tauri::command]
pub async fn revisions(
    store: State<'_, Store>,
    kind: String,
    id: i64,
    version: Option<i64>,
) -> Result<Vec<serde_json::Value>, String> {
    let store = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || read_revisions(&store.open()?, &kind, id, version))
        .await
        .map_err(|e| e.to_string())?
}

#[test]
fn revision_list_omits_payloads_and_loads_only_the_requested_owner() {
    let d = tempfile::tempdir().unwrap();
    let store = Store(d.path().into());
    store.init().unwrap();
    let db = store.open().unwrap();
    db.execute_batch(
        r#"INSERT INTO revisions VALUES(1,'book',10,1,'["old"]'),(2,'book',10,2,'["new"]');"#,
    )
    .unwrap();
    let index = read_revisions(&db, "book", 10, None).unwrap();
    assert_eq!(index.len(), 2);
    assert_eq!(index[0]["version"], 2);
    assert!(index.iter().all(|v| v.get("text").is_none()));
    assert_eq!(
        read_revisions(&db, "book", 10, Some(1)).unwrap()[0]["text"],
        r#"["old"]"#
    );
    assert!(read_revisions(&db, "book", 11, Some(1)).is_err());
    assert!(read_revisions(&db, "memory", 10, Some(1)).is_err());
}

#[test]
fn upgrade_notebook_once() {
    let d = tempfile::tempdir().unwrap();
    let s = Store(d.path().into());
    s.init().unwrap();
    s.open().unwrap().execute_batch(r#"INSERT INTO projects VALUES('old','{"id":"old","name":"Earlier","canvas":"","studio":"","instructions":"","shelves":[],"workspace":{"pages":[{"id":"a","title":"Note","text":"Keep"}]}}'); PRAGMA user_version=1;"#).unwrap();
    s.init().unwrap();
    s.init().unwrap();
    let pages = projects(&s).unwrap().remove(0).workspace.unwrap().pages;
    assert_eq!(pages.len(), 1);
    assert_eq!(pages[0].text, "Keep");
    s.open()
        .unwrap()
        .execute_batch("PRAGMA user_version=5")
        .unwrap();
    assert!(s.init().is_err());
}

fn commit_event(
    db: &mut Connection,
    scope: &str,
    changes: [(&str, Option<serde_json::Value>, serde_json::Value); 2],
) -> Result<String, String> {
    use rusqlite::OptionalExtension;
    let tx = db.transaction().map_err(err)?;
    if !tx
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM projects WHERE id=?1)",
            [scope],
            |r| r.get::<_, bool>(0),
        )
        .map_err(err)?
    {
        return Err("Project unavailable.".into());
    }
    let had_world = changes[0].1.is_some();
    let calendar = changes[1].1.clone();
    if changes[0].1.as_ref() == Some(&changes[0].2) {
        return Err("The event is already recorded.".into());
    }
    for (kind, before, after) in changes {
        let actual = tx
            .query_row(
                "SELECT data FROM work WHERE scope=?1 AND kind=?2",
                params![scope, kind],
                |r| r.get::<_, String>(0),
            )
            .optional()
            .map_err(err)?;
        if actual
            .map(|s| serde_json::from_str::<serde_json::Value>(&s))
            .transpose()
            .map_err(|e| e.to_string())?
            != before
        {
            return Err("Project changed. Review again before advancing.".into());
        }
        let data = after.to_string();
        if data.len() > 64 * 1024 * 1024 {
            return Err("World exceeds 64 MiB.".into());
        }
        tx.execute("INSERT INTO work VALUES(?1,?2,?3) ON CONFLICT(scope,kind) DO UPDATE SET data=excluded.data",params![scope,kind,data]).map_err(err)?;
    }
    // The existing trigger retained the previous world, including large inline artwork.
    // Keep only its revision id and previous calendar in this one-use undo record.
    let revision: Option<i64> = if had_world {
        Some(tx.query_row("SELECT id FROM revisions WHERE kind=json_array(?1,'world') AND owner=0 ORDER BY id DESC LIMIT 1",[scope], |r|r.get(0)).map_err(err)?)
    } else {
        None
    };
    let id = uuid::Uuid::new_v4().to_string();
    let data = serde_json::json!({"id":id, "revision":revision, "calendar":calendar});
    tx.execute(
        "INSERT OR REPLACE INTO work VALUES(?1,'campaign-undo',?2)",
        params![scope, data.to_string()],
    )
    .map_err(err)?;
    tx.commit().map_err(err)?;
    Ok(id)
}

fn undo_event(db: &mut Connection, scope: &str, id: &str) -> Result<(), String> {
    let tx = db.transaction().map_err(err)?;
    let (revision,calendar):(Option<i64>,Option<String>)=tx.query_row(
        "SELECT data->>'revision',data->>'calendar' FROM work WHERE scope=?1 AND kind='campaign-undo' AND data->>'id'=?2",
        params![scope,id],|row|Ok((row.get(0)?,row.get(1)?))).map_err(|_|"Only the latest advance can be undone, before further edits.".to_owned())?;
    let world = revision
        .map(|n| {
            tx.query_row(
        "SELECT data FROM revisions WHERE kind=json_array(?1,'world') AND owner=0 AND id=?2",
        params![scope,n],|row|row.get::<_,String>(0))
        })
        .transpose()
        .map_err(err)?;
    for (kind, old) in [("world", world), ("calendar", calendar)] {
        if let Some(data) = old {
            tx.execute(
                "UPDATE work SET data=?3 WHERE scope=?1 AND kind=?2",
                params![scope, kind, data],
            )
            .map_err(err)?;
        } else {
            tx.execute(
                "DELETE FROM work WHERE scope=?1 AND kind=?2",
                params![scope, kind],
            )
            .map_err(err)?;
        }
    }
    tx.execute(
        "DELETE FROM work WHERE scope=?1 AND kind='campaign-undo'",
        [scope],
    )
    .map_err(err)?;
    tx.commit().map_err(err)
}

#[tauri::command]
pub fn undo_advance_world(store: State<Store>, scope: String, id: String) -> Result<(), String> {
    undo_event(&mut store.open()?, &scope, &id)
}

#[tauri::command]
pub fn advance_world(
    store: State<Store>,
    scope: String,
    expected: Option<serde_json::Value>,
    calendar: Option<serde_json::Value>,
    world: serde_json::Value,
    next: serde_json::Value,
) -> Result<String, String> {
    commit_event(
        &mut store.open()?,
        &scope,
        [("world", expected, world), ("calendar", calendar, next)],
    )
}
#[test]
fn stale_event_cannot_partially_commit() {
    use serde_json::json;
    let d = tempfile::tempdir().unwrap();
    let s = Store(d.path().into());
    s.init().unwrap();
    let mut db = s.open().unwrap();
    db.execute("INSERT INTO projects VALUES('p','{}')", [])
        .unwrap();
    let first = json!({"value":[]});
    commit_event(
        &mut db,
        "p",
        [
            ("world", None, first.clone()),
            ("calendar", None, json!({"value":{"day":1}})),
        ],
    )
    .unwrap();
    assert!(commit_event(
        &mut db,
        "p",
        [
            ("world", Some(first.clone()), json!({"value":[1]})),
            ("calendar", None, json!({"value":{"day":2}}))
        ]
    )
    .is_err());
    assert_eq!(
        db.query_row("SELECT data FROM work WHERE kind='world'", [], |r| r
            .get::<_, String>(0))
            .unwrap(),
        first.to_string()
    );
}

#[test]
fn undo_campaign_event_is_atomic_scoped_and_invalidated_by_later_edits() {
    use serde_json::json;
    let d = tempfile::tempdir().unwrap();
    let store = Store(d.path().into());
    store.init().unwrap();
    let mut db = store.open().unwrap();
    db.execute("INSERT INTO projects VALUES('p','{}')", [])
        .unwrap();
    let first = json!({"value":["a"]});
    let date = json!({"value":{"day":1}});
    let add = |db: &mut Connection| {
        commit_event(
            db,
            "p",
            [
                ("world", None, first.clone()),
                ("calendar", None, date.clone()),
            ],
        )
        .unwrap()
    };
    let id = add(&mut db);
    assert!(undo_event(&mut db, "q", &id).is_err());
    undo_event(&mut db, "p", &id).unwrap();
    assert!(undo_event(&mut db, "p", &id).is_err());
    let latest = |db: &mut Connection| {
        commit_event(
            db,
            "p",
            [
                ("world", Some(first.clone()), json!({"value":["b"]})),
                ("calendar", Some(date.clone()), json!({"value":{"day":7}})),
            ],
        )
        .unwrap()
    };
    let old_id = add(&mut db);
    let id = latest(&mut db);
    assert!(undo_event(&mut db, "p", &old_id).is_err());
    undo_event(&mut db, "p", &id).unwrap();
    let stale = latest(&mut db);
    db.execute("UPDATE work SET data='{}' WHERE kind='world'", [])
        .unwrap();
    assert!(undo_event(&mut db, "p", &stale).is_err());
}
