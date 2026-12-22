// Paint data stays inside the same (optionally encrypted) database. Portable
// copies expand these private references before leaving the transaction.
use crate::store::Store;
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
const HEADER: &str = "{\"ashkeeper_pixels_v1\":";
const MAX: usize = 192 * 1024 * 1024;
type Result<T> = std::result::Result<T, String>;
fn err(e: impl ToString) -> String {
    e.to_string()
}
pub fn paint(kind: &str) -> bool {
    kind == "sketchbook" || kind.starts_with("paint:")
}
pub fn limit(kind: &str) -> usize {
    if paint(kind) {
        MAX
    } else {
        64 * 1024 * 1024
    }
}
fn visit(v: &mut Value, action: &mut impl FnMut(&mut Value) -> Result<()>) -> Result<()> {
    match v {
        Value::Array(a) => {
            for item in a {
                visit(item, action)?
            }
        }
        Value::Object(o) if !o.contains_key("$pixels") => {
            for item in o.values_mut() {
                visit(item, action)?
            }
        }
        _ => action(v)?,
    }
    Ok(())
}
pub fn pack(db: &Connection, kind: &str, raw: String) -> Result<String> {
    if !paint(kind) {
        return Ok(raw);
    }
    let mut data: Value = serde_json::from_str(&raw).map_err(err)?;
    if data.get("ashkeeper_pixels_v1").is_some() {
        return Err("Reserved Paint metadata".into());
    }
    let mut changed = false;
    visit(&mut data, &mut |v| {
        if v.get("$pixels").is_some() {
            return Err("Invalid layer reference".into());
        }
        if let Some(s) = v
            .as_str()
            .filter(|s| s.len() > 4096 && s.starts_with("data:image/png;base64,"))
        {
            let key = format!("{:x}", Sha256::digest(s.as_bytes()));
            db.execute(
                "INSERT OR IGNORE INTO paint_pixels VALUES(?1,?2)",
                params![key, s],
            )
            .map_err(err)?;
            *v = json!({"$pixels":key});
            changed = true
        }
        Ok(())
    })?;
    if !changed {
        return Ok(raw);
    }
    // Older builds must refuse to edit a database containing encoded layers.
    if db
        .pragma_query_value(None, "user_version", |r| r.get::<_, u32>(0))
        .map_err(err)?
        < 3
    {
        db.execute_batch("PRAGMA user_version=3").map_err(err)?;
    }
    Ok(format!("{HEADER}{data}}}"))
}
pub fn expand(db: &Connection, raw: String) -> Result<String> {
    if !raw.starts_with(HEADER) {
        return Ok(raw);
    }
    let mut doc: Value = serde_json::from_str(&raw).map_err(err)?;
    let mut data = doc["ashkeeper_pixels_v1"].take();
    let mut total = 0;
    visit(&mut data, &mut |v| {
        if let Some(key) = v["$pixels"].as_str() {
            let s: String = db
                .query_row(
                    "SELECT data FROM paint_pixels WHERE digest=?1",
                    [key],
                    |r| r.get(0),
                )
                .map_err(err)?;
            total += s.len();
            if total > MAX || format!("{:x}", Sha256::digest(s.as_bytes())) != key {
                return Err("Missing or damaged Paint layer".into());
            }
            *v = Value::String(s);
        }
        Ok(())
    })?;
    Ok(data.to_string())
}
pub fn portable(db: &Connection, table: &str) -> Result<()> {
    let mut stmt = db
        .prepare(&format!(
            "SELECT rowid FROM {table} WHERE substr(data,1,?1)=?2"
        ))
        .map_err(err)?;
    let ids = stmt
        .query_map(params![HEADER.len(), HEADER], |r| r.get::<_, i64>(0))
        .map_err(err)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(err)?;
    for id in ids {
        let raw = db
            .query_row(
                &format!("SELECT data FROM {table} WHERE rowid=?1"),
                [id],
                |r| r.get::<_, String>(0),
            )
            .map_err(err)?;
        db.execute(
            &format!("UPDATE {table} SET data=?1 WHERE rowid=?2"),
            params![expand(db, raw)?, id],
        )
        .map_err(err)?;
    }
    Ok(())
}
fn inspect(store: &Store, clean: bool) -> Result<Value> {
    let mut db = store.open()?;
    let tx = db.transaction().map_err(err)?;
    let status: String = tx
        .query_row("PRAGMA quick_check", [], |r| r.get(0))
        .map_err(err)?;
    if status != "ok" {
        return Err(status);
    }
    tx.execute_batch("CREATE TEMP TABLE live(digest TEXT PRIMARY KEY);")
        .map_err(err)?;
    for table in ["work", "revisions"] {
        tx.execute(&format!("INSERT OR IGNORE INTO live SELECT p.atom FROM {table} w,json_tree(CASE WHEN substr(w.data,1,?1)=?2 THEN w.data END) p WHERE p.key='$pixels'"),params![HEADER.len(),HEADER]).map_err(err)?;
    }
    let missing: i64 = tx
        .query_row(
            "SELECT count(*) FROM live WHERE digest NOT IN(SELECT digest FROM paint_pixels)",
            [],
            |r| r.get(0),
        )
        .map_err(err)?;
    if missing > 0 {
        return Err("Missing Paint layers. Keep your backups.".into());
    }
    let bytes:i64=tx.query_row("SELECT coalesce(sum(length(data)),0) FROM paint_pixels WHERE digest NOT IN(SELECT digest FROM live)",[],|r|r.get(0)).map_err(err)?;
    if clean {
        tx.execute(
            "DELETE FROM paint_pixels WHERE digest NOT IN (SELECT digest FROM live)",
            [],
        )
        .map_err(err)?;
    }
    let projects=tx.prepare("SELECT p.data->>'name',coalesce((SELECT sum(length(png)) FROM resolved_canvas_images WHERE settings->>'project'=p.id),0)+coalesce((SELECT sum(length(wav)) FROM resolved_takes WHERE settings->>'project'=p.id),0) FROM projects p ORDER BY 2 DESC").map_err(err)?.query_map([],|r|Ok(json!({"name":r.get::<_,String>(0)?,"bytes":r.get::<_,i64>(1)?}))).map_err(err)?.collect::<rusqlite::Result<Vec<_>>>().map_err(err)?;
    tx.commit().map_err(err)?;
    Ok(json!({"unused":bytes,"projects":projects}))
}
#[tauri::command]
pub async fn inspect_storage(store: tauri::State<'_, Store>, clean: bool) -> Result<Value> {
    let root = Store(store.0.clone());
    tokio::task::spawn_blocking(move || inspect(&root, clean))
        .await
        .map_err(err)?
}
#[test]
fn shared_layers_survive_backup_and_cleanup() {
    let tmp = tempfile::tempdir().unwrap();
    let s = Store(tmp.path().into());
    s.init().unwrap();
    let db = s.open().unwrap();
    let layer = "data:image/png;base64,".to_owned() + &"a".repeat(9000);
    let source = json!({"mask":layer,"copy":layer}).to_string();
    let raw = pack(&db, "paint:512", source.clone()).unwrap();
    assert!(raw.len() < 512);
    db.execute("INSERT INTO work VALUES('','paint:512',?1)", [&raw])
        .unwrap();
    db.execute("UPDATE work SET data='{}' WHERE kind='paint:512'", [])
        .unwrap();
    assert_eq!(inspect(&s, true).unwrap()["unused"], 0);
    assert_eq!(expand(&db, raw).unwrap(), source);
    let backup = tmp.path().join("test.ashkeeper");
    crate::data::backup(&s, &backup, String::new()).unwrap();
    let copy = Connection::open(backup).unwrap();
    assert_eq!(
        copy.query_row("SELECT data FROM revisions WHERE owner=0", [], |r| r
            .get::<_, String>(0))
            .unwrap(),
        source
    );
    db.execute("DELETE FROM work WHERE kind='paint:512'", [])
        .unwrap();
    assert_eq!(inspect(&s, true).unwrap()["unused"], layer.len());
    assert_eq!(inspect(&s, false).unwrap()["unused"], 0);
}
