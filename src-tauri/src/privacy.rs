use crate::store::Store;
use rusqlite::Connection;
use std::{
    collections::HashMap,
    fs,
    io::Read,
    path::PathBuf,
    sync::{LazyLock, Mutex},
};
use tauri::State;
use tempfile::NamedTempFile;

static KEYS: LazyLock<Mutex<HashMap<PathBuf, String>>> = LazyLock::new(Default::default);
static SCREEN_LOCKED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
#[tauri::command]
pub fn lock_screen(app: tauri::AppHandle) {
    SCREEN_LOCKED.store(true, std::sync::atomic::Ordering::SeqCst);
    crate::store::notepad::lock(&app, true);
}
pub fn screen_locked() -> bool {
    SCREEN_LOCKED.load(std::sync::atomic::Ordering::SeqCst)
}
static WARNING: Mutex<Option<String>> = Mutex::new(None);
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn path(s: &Store) -> PathBuf {
    s.0.join("ashkeeper.sqlite")
}
fn encrypted(s: &Store) -> Result<bool, String> {
    let mut file = match fs::File::open(path(s)) {
        Ok(f) => f,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(e) => return Err(err(e)),
    };
    let mut header = [0; 16];
    if file.metadata().map_err(err)?.len() == 0 {
        return Ok(false);
    }
    file.read_exact(&mut header).map_err(err)?;
    Ok(&header != b"SQLite format 3\0")
}
pub fn password(s: &Store) -> String {
    KEYS.lock().unwrap().get(&s.0).cloned().unwrap_or_default()
}
fn connect(s: &Store, key: &str) -> Result<Connection, String> {
    let db = Connection::open(path(s)).map_err(err)?;
    if !key.is_empty() {
        db.pragma_update(None, "key", key).map_err(err)?;
    }
    db.query_row("SELECT count(*) FROM sqlite_master", [], |_| Ok(()))
        .map_err(|_| {
            "Cannot open the database. Check your password or database file.".to_string()
        })?;
    Ok(db)
}
pub fn open(s: &Store) -> Result<Connection, String> {
    let keys = KEYS.lock().unwrap();
    connect(s, keys.get(&s.0).map(String::as_str).unwrap_or_default())
}
fn initialise(s: &Store) -> Result<(), String> {
    s.init()?;
    crate::examples::install(s).map_err(err)?;
    *WARNING.lock().unwrap() = crate::data::maintain(s).err();
    Ok(())
}
pub fn start(s: &Store) -> Result<(), String> {
    if !encrypted(s)? {
        initialise(s)?
    }
    Ok(())
}
#[tauri::command]
pub fn vault_status(store: State<Store>) -> Result<serde_json::Value, String> {
    let protected = encrypted(&store)?;
    Ok(
        serde_json::json!({"protected":protected,"locked":protected&&(password(&store).is_empty()||SCREEN_LOCKED.load(std::sync::atomic::Ordering::SeqCst)),"warning":WARNING.lock().unwrap().clone(),"free":fs2::available_space(&store.0).ok()}),
    )
}
#[tauri::command]
pub async fn unlock(
    app: tauri::AppHandle,
    store: State<'_, Store>,
    pass: String,
) -> Result<(), String> {
    let s = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || {
        connect(&s, &pass)?;
        if password(&s).is_empty() && encrypted(&s)? {
            KEYS.lock().unwrap().insert(s.0.clone(), pass);
            if let Err(e) = initialise(&s) {
                KEYS.lock().unwrap().remove(&s.0);
                return Err(e);
            }
        }
        Ok(())
    })
    .await
    .map_err(err)??;
    SCREEN_LOCKED.store(false, std::sync::atomic::Ordering::SeqCst);
    crate::store::notepad::lock(&app, false);
    Ok(())
}
pub(crate) fn convert(s: &Store, current: &str, next: &str) -> Result<(), String> {
    if !next.is_empty() && (next.chars().count() < 10 || next.contains('\0')) {
        return Err("Use at least 10 characters.".into());
    }
    let mut keys = KEYS.lock().unwrap();
    if keys.get(&s.0).map(String::as_str).unwrap_or_default() != current {
        return Err("Check the current password.".into());
    }
    let db = connect(s, current)?;
    let temp = NamedTempFile::new_in(&s.0).map_err(err)?;
    db.execute(
        "ATTACH DATABASE ?1 AS converted KEY ?2",
        rusqlite::params![temp.path().to_str().ok_or("Unsupported path")?, next],
    )
    .map_err(err)?;
    db.execute_batch("BEGIN EXCLUSIVE; SELECT sqlcipher_export('converted');")
        .map_err(err)?;
    let version: u32 = db
        .pragma_query_value(None, "user_version", |r| r.get(0))
        .map_err(err)?;
    db.execute_batch(&format!("PRAGMA converted.user_version={version}"))
        .map_err(err)?;
    let check: String = db
        .query_row("PRAGMA converted.integrity_check", [], |r| r.get(0))
        .map_err(err)?;
    if check != "ok" {
        return Err("Database verification failed.".into());
    }
    db.execute_batch("COMMIT; DETACH DATABASE converted")
        .map_err(err)?;
    drop(db);
    let verify = Connection::open(temp.path()).map_err(err)?;
    if !next.is_empty() {
        verify.pragma_update(None, "key", next).map_err(err)?;
    }
    verify
        .query_row("SELECT count(*) FROM chats", [], |_| Ok(()))
        .map_err(err)?;
    drop(verify);
    temp.as_file().sync_all().map_err(err)?;
    temp.persist(path(s)).map_err(err)?;
    keys.insert(s.0.clone(), next.into());
    Ok(())
}
#[tauri::command]
pub async fn protect(store: State<'_, Store>, current: String, next: String) -> Result<(), String> {
    let s = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || convert(&s, &current, &next))
        .await
        .map_err(err)?
}
#[test]
fn vault_roundtrip() {
    let dir = tempfile::tempdir().unwrap();
    let s = Store(dir.path().into());
    s.init().unwrap();
    s.open()
        .unwrap()
        .execute("INSERT INTO collections VALUES('abc','example')", [])
        .unwrap();
    convert(&s, "", "example secure pass").unwrap();
    assert!(encrypted(&s).unwrap());
    assert!(connect(&s, "wrong").is_err());
    assert_eq!(
        s.open()
            .unwrap()
            .query_row("SELECT data FROM collections", [], |r| r
                .get::<_, String>(0))
            .unwrap(),
        "example"
    );
    convert(&s, "example secure pass", "").unwrap();
    assert!(!encrypted(&s).unwrap());
    assert!(connect(&s, "").is_ok());
}
