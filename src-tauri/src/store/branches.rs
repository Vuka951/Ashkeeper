// Project-local, immutable campaign checkpoints. Separate the small previews
// from the world so listing branches never loads their inline artwork.
use super::{err, Store};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::State;

fn read(db: &Connection, scope: &str, kind: &str) -> Result<Option<String>, String> {
    db.query_row(
        "SELECT data FROM work WHERE scope=?1 AND kind=?2",
        params![scope, kind],
        |r| r.get(0),
    )
    .optional()
    .map_err(err)
}

fn parse(data: &str) -> Result<Value, String> {
    serde_json::from_str(data).map_err(|_| "Unreadable campaign record.".into())
}
fn key(data: &str) -> String {
    format!("branch-world:{:x}", Sha256::digest(data.as_bytes()))
}
fn checkpoint(db: &Connection, scope: &str, entry: Option<&str>, undo: bool) -> Result<(), String> {
    let world = read(db, scope, "world")?.unwrap_or_else(|| r#"{"value":[]}"#.into());
    let data = parse(&world)?;
    let records = data["value"]
        .as_array()
        .ok_or("Invalid campaign entries.")?;
    let selected = records
        .iter()
        .find(|r| entry.is_some() && r["id"].as_str() == entry)
        .or_else(|| records.last());
    let title = selected
        .and_then(|r| r["name"].as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Campaign");
    let calendar = read(db, scope, "calendar")?
        .as_deref()
        .map(parse)
        .transpose()?;
    let digest = key(&world);
    let id = uuid::Uuid::new_v4().to_string();
    let time: i64 = db
        .query_row("SELECT unixepoch()", [], |r| r.get(0))
        .map_err(err)?;
    let preview = json!({
        "id":id, "name":title.chars().take(100).collect::<String>(), "time":time,"undo":undo,
        "world":digest, "calendar":calendar, "count":records.len(),
        "entries":records.iter().take(12).filter_map(|r|r["name"].as_str()).map(|n|n.chars().take(100).collect::<String>()).collect::<Vec<_>>(),
    });
    let inserted = db
        .execute(
            "INSERT OR IGNORE INTO work VALUES(?1,?2,?3)",
            params![scope, digest, world],
        )
        .map_err(err)?;
    if inserted == 0 && read(db, scope, &digest)?.as_deref() != Some(&world) {
        return Err("The existing campaign copy is damaged.".into());
    }
    db.execute(
        "INSERT INTO work VALUES(?1,?2,?3)",
        params![scope, format!("campaign-branch:{id}"), preview.to_string()],
    )
    .map_err(err)?;
    Ok(())
}

fn restore(db: &Connection, scope: &str, id: &str) -> Result<(), String> {
    let branch = parse(
        &read(db, scope, &format!("campaign-branch:{id}"))?
            .ok_or("Branch unavailable in this project.")?,
    )?;
    let digest = branch["world"].as_str().ok_or("Missing branch data.")?;
    let world = read(db, scope, digest)?.ok_or("Missing campaign entries.")?;
    if key(&world) != digest || branch["id"] != id || !parse(&world)?["value"].is_array() {
        return Err("Damaged campaign branch.".into());
    }
    let calendar = &branch["calendar"];
    if !calendar.is_null() && !calendar["value"]["months"].is_string() {
        return Err("Damaged campaign calendar.".into());
    }
    // Even an empty campaign can be recovered after switching branches.
    checkpoint(db, scope, None, true)?;
    db.execute(
        "DELETE FROM work WHERE scope=?1 AND kind='campaign-undo'",
        [scope],
    )
    .map_err(err)?;
    db.execute("INSERT INTO work VALUES(?1,'world',?2) ON CONFLICT(scope,kind) DO UPDATE SET data=excluded.data",params![scope,world]).map_err(err)?;
    if calendar.is_null() {
        db.execute(
            "DELETE FROM work WHERE scope=?1 AND kind='calendar'",
            [scope],
        )
        .map_err(err)?;
    } else {
        db.execute("INSERT INTO work VALUES(?1,'calendar',?2) ON CONFLICT(scope,kind) DO UPDATE SET data=excluded.data",params![scope,calendar.to_string()]).map_err(err)?;
    }
    Ok(())
}

fn run(
    db: &mut Connection,
    scope: &str,
    action: &str,
    id: Option<&str>,
) -> Result<Vec<Value>, String> {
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
    match action {
        "save" => checkpoint(&tx, scope, id, false)?,
        "restore" => restore(&tx, scope, id.ok_or("Choose a branch.")?)?,
        "list" => (),
        _ => return Err("Unknown branch action.".into()),
    }
    let mut list = Vec::new();
    {
        let mut stmt=tx.prepare("SELECT data FROM work WHERE scope=?1 AND kind GLOB 'campaign-branch:*' ORDER BY rowid DESC").map_err(err)?;
        let rows = stmt
            .query_map([scope], |r| r.get::<_, String>(0))
            .map_err(err)?;
        for row in rows {
            list.push(parse(&row.map_err(err)?)?);
        }
    }
    tx.commit().map_err(err)?;
    Ok(list)
}

#[tauri::command]
pub async fn campaign_branches(
    store: State<'_, Store>,
    scope: String,
    action: String,
    id: Option<String>,
) -> Result<Vec<Value>, String> {
    let s = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || {
        run(&mut s.open()?, &scope, &action, id.as_deref())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn branches_preserve_links_dates_and_the_state_before_switching() {
        let d = tempfile::tempdir().unwrap();
        let store = Store(d.path().into());
        store.init().unwrap();
        let mut db = store.open().unwrap();
        db.execute_batch(r#"INSERT INTO projects VALUES('p','{}'),('other','{}');
            INSERT INTO work VALUES('p','world','{"value":[{"name":"Ivy","id":"i","links":["s"],"image":12},{"name":"Sea","id":"s","music":7}]}');
            INSERT INTO work VALUES('p','calendar','{"value":{"months":"Red","days":20,"day":40}}');"#).unwrap();
        let before = read(&db, "p", "world").unwrap();
        let list = run(&mut db, "p", "save", Some("i")).unwrap();
        assert_eq!(list[0]["name"], "Ivy");
        let id = list[0]["id"].as_str();
        assert!(run(&mut db, "other", "restore", id).is_err());
        db.execute_batch(r#"UPDATE work SET data='{"value":[]}' WHERE kind='world'; DELETE FROM work WHERE kind='calendar';"#).unwrap();
        let undo = run(&mut db, "p", "restore", id).unwrap();
        assert_eq!(read(&db, "p", "world").unwrap(), before);
        assert!(read(&db, "p", "calendar").unwrap().unwrap().contains("Red"));
        assert_eq!(undo[0]["undo"], true);
        run(&mut db, "p", "restore", undo[0]["id"].as_str()).unwrap();
        assert!(read(&db, "p", "calendar").unwrap().is_none());
        assert_eq!(
            read(&db, "p", "world").unwrap().as_deref(),
            Some(r#"{"value":[]}"#)
        );
        db.execute(
            "UPDATE work SET data='{}' WHERE kind=?1",
            [list[0]["world"].as_str().unwrap()],
        )
        .unwrap();
        assert!(run(&mut db, "p", "restore", id).is_err());
        assert_eq!(run(&mut db, "p", "list", None).unwrap().len(), 3);
    }
}
