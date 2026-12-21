use crate::store::Store;
use rusqlite::params;
use serde::Serialize;
use tauri::State;

#[derive(Serialize, Debug)]
pub struct Memory {
    id: i64,
    project: Option<String>,
    text: String,
    tag: Option<String>,
    expires: Option<i64>,
}
fn err(e: rusqlite::Error) -> String {
    e.to_string()
}
fn list(store: &Store, project: Option<&str>) -> Result<Vec<Memory>, String> {
    let db = store.open()?;
    let mut q=db.prepare("SELECT m.id,m.project,m.text,t.tag,t.expires FROM memories m LEFT JOIN memory_tags t ON t.id=m.id WHERE (m.project IS NULL OR m.project = ?1) AND (t.expires IS NULL OR t.expires>unixepoch()) ORDER BY m.id DESC").map_err(err)?;
    let rows = q
        .query_map([project], |r| {
            Ok(Memory {
                id: r.get(0)?,
                project: r.get(1)?,
                text: r.get(2)?,
                tag: r.get(3)?,
                expires: r.get(4)?,
            })
        })
        .map_err(err)?;
    rows.collect::<Result<_, _>>().map_err(err)
}
#[tauri::command]
pub fn memories(store: State<Store>, project: Option<String>) -> Result<Vec<Memory>, String> {
    list(&store, project.as_deref())
}

#[derive(serde::Deserialize)]
pub struct ImportedMemory {
    text: String,
    tag: Option<String>,
    expires: Option<i64>,
}
#[tauri::command]
pub fn import_memories(
    store: State<Store>,
    project: Option<String>,
    notes: Vec<ImportedMemory>,
) -> Result<usize, String> {
    merge(&store, project, notes)
}
fn merge(
    store: &Store,
    project: Option<String>,
    notes: Vec<ImportedMemory>,
) -> Result<usize, String> {
    let mut db = store.open()?;
    let tx = db.transaction().map_err(err)?;
    if project.is_some()
        && !tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM projects WHERE id=?1)",
                [&project],
                |r| r.get::<_, bool>(0),
            )
            .map_err(err)?
    {
        return Err("Project unavailable.".into());
    }
    let mut count = 0;
    for note in notes {
        let text = note.text.trim();
        if text.is_empty()
            || text.contains('\0')
            || note.tag.as_ref().is_some_and(|s| s.chars().count() > 40)
        {
            return Err("Invalid memory.".into());
        }
        let inserted=tx.execute("INSERT INTO memories(project,text) SELECT ?1,?2 WHERE (?3 IS NULL OR ?3>unixepoch()) AND NOT EXISTS(SELECT 1 FROM memories m LEFT JOIN memory_tags t ON m.id=t.id WHERE m.project IS ?1 AND m.text=?2 AND (t.expires IS NULL OR t.expires>unixepoch()))",params![project,text,note.expires]).map_err(err)?;
        if inserted > 0 {
            tx.execute(
                "INSERT INTO memory_tags VALUES(?1,?2,?3)",
                params![tx.last_insert_rowid(), note.tag, note.expires],
            )
            .map_err(err)?;
            count += 1;
        }
    }
    let size:i64=tx.query_row("SELECT coalesce(sum(length(m.text)+1),0) FROM memories m LEFT JOIN memory_tags t ON m.id=t.id WHERE m.project IS ?1 AND (t.expires IS NULL OR t.expires>unixepoch())",[project],|r|r.get(0)).map_err(err)?;
    if size > 801 {
        return Err("Import would exceed the 800 character limit. No memories changed.".into());
    }
    tx.commit().map_err(err)?;
    Ok(count)
}
#[test]
fn memory_merge() {
    let folder = tempfile::tempdir().unwrap();
    let s = Store(folder.path().into());
    s.init().unwrap();
    let note = |text: String| ImportedMemory {
        text,
        expires: None,
        tag: None,
    };
    assert_eq!(
        merge(&s, None, vec![note("a".into()), note("a".into())]).unwrap(),
        1
    );
    assert!(merge(&s, None, vec![note("b".repeat(800))]).is_err());
    assert_eq!(list(&s, None).unwrap().len(), 1);
}
#[cfg(test)]
fn write(store: &Store, project: Option<&str>, id: Option<i64>, text: &str) -> Result<(), String> {
    write_tagged(store, project, id, text, None, None)
}
fn write_tagged(
    store: &Store,
    project: Option<&str>,
    id: Option<i64>,
    text: &str,
    tag: Option<String>,
    days: Option<u32>,
) -> Result<(), String> {
    let text = text.trim();
    if text.is_empty() || text.contains('\0') {
        return Err("Write a memory first.".into());
    }
    let mut db = store.open()?;
    let tx = db.transaction().map_err(err)?;
    if let Some(key) = project {
        if !tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM projects WHERE id=?1)",
                [key],
                |r| r.get::<_, bool>(0),
            )
            .map_err(err)?
        {
            return Err("This project no longer exists.".into());
        }
    }
    tx.execute_batch(
        "DELETE FROM memories WHERE id IN (SELECT id FROM memory_tags WHERE expires<=unixepoch())",
    )
    .map_err(err)?;
    let used:usize=tx.query_row("SELECT COALESCE(SUM(length(text)+1),0) FROM memories WHERE project IS ?1 AND id IS NOT ?2",params![project,id],|r|r.get(0)).map_err(err)?;
    if used + text.chars().count() > 800 {
        return Err(
            "This set of memories is full. Shorten a note or remove one to make space.".into(),
        );
    }
    match id {
        Some(key) => {
            if tx
                .execute(
                    "UPDATE memories SET text=?1 WHERE id=?2 AND project IS ?3",
                    params![text, key, project],
                )
                .map_err(err)?
                == 0
            {
                return Err("Memory no longer available.".into());
            }
        }
        None => {
            tx.execute(
                "INSERT INTO memories(project,text) VALUES(?1,?2)",
                params![project, text],
            )
            .map_err(err)?;
        }
    }
    let saved = id.unwrap_or_else(|| tx.last_insert_rowid());
    tx.execute("INSERT OR REPLACE INTO memory_tags VALUES(?1,?2,CASE WHEN ?3>0 THEN unixepoch()+86400*?3 END)",params![saved,tag,days]).map_err(err)?;
    tx.commit().map_err(err)
}
#[tauri::command]
pub fn save_memory(
    store: State<Store>,
    project: Option<String>,
    id: Option<i64>,
    text: String,
    tag: Option<String>,
    days: Option<u32>,
) -> Result<(), String> {
    write_tagged(&store, project.as_deref(), id, &text, tag, days)
}
fn erase(store: &Store, project: Option<&str>, id: i64) -> Result<(), String> {
    store
        .open()?
        .execute(
            "DELETE FROM memories WHERE id=?1 AND project IS ?2",
            params![id, project],
        )
        .map_err(err)?;
    Ok(())
}
#[tauri::command]
pub fn delete_memory(store: State<Store>, project: Option<String>, id: i64) -> Result<(), String> {
    erase(&store, project.as_deref(), id)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn scoped_edits_and_deletions() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store(dir.path().into());
        s.init().unwrap();
        s.open()
            .unwrap()
            .execute_batch("INSERT INTO projects VALUES('a','{}'),('b','{}')")
            .unwrap();
        write(&s, None, None, "Global").unwrap();
        write(&s, Some("a"), None, "One").unwrap();
        write(&s, Some("b"), None, "Two").unwrap();
        s.init().unwrap();
        assert_eq!(list(&s, None).unwrap().len(), 1);
        assert_eq!(list(&s, Some("b")).unwrap()[0].text, "Two");
        let a = list(&s, Some("a")).unwrap();
        assert_eq!(a.len(), 2);
        let id = a[0].id;
        assert!(write(&s, None, Some(id), "Wrong scope").is_err());
        assert!(write(&s, Some("missing"), None, "Missing").is_err());
        assert!(write(&s, None, None, &"x".repeat(800)).is_err());
        write(&s, Some("a"), Some(id), "Edited").unwrap();
        erase(&s, None, id).unwrap();
        assert_eq!(list(&s, Some("a")).unwrap()[0].text, "Edited");
        erase(&s, Some("a"), id).unwrap();
        assert_eq!(list(&s, Some("a")).unwrap().len(), 1);
        erase(&s, None, a[1].id).unwrap();
        assert!(list(&s, None).unwrap().is_empty());
    }
}
