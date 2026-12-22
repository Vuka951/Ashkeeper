// Project-local, opt-in and stored with the project in the vault. Never write
// history from the generic workspace command or accept client-built snapshots.
use super::{err, Project};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

pub(super) const KEY: &str = "project-undo-v1";
const CONFLICT: &str = "Undo history changed. Reopen this workspace before editing.";
const LIMIT: usize = 2_000_000;
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Op {
    Enable,
    Disable,
    Clear,
    Undo,
    Redo,
}
#[derive(Deserialize)]
pub struct Command {
    pub op: Op,
    pub token: Option<String>,
}
#[derive(Serialize, Deserialize, Default)]
struct Stack {
    token: String,
    past: Vec<Project>,
    present: Option<Project>,
    future: Vec<Project>,
}
fn load(db: &Connection, id: &str) -> Result<Option<Stack>, String> {
    let raw: Option<String> = db
        .query_row(
            "SELECT data FROM work WHERE scope=?1 AND kind=?2",
            params![id, KEY],
            |r| r.get(0),
        )
        .optional()
        .map_err(err)?;
    raw.map(|s| serde_json::from_str(&s).map_err(|_| CONFLICT.to_owned()))
        .transpose()
}
fn store(db: &Connection, id: &str, mut h: Stack) -> Result<(), String> {
    h.token = uuid::Uuid::new_v4().to_string();
    let data = loop {
        let json = serde_json::to_string(&h).map_err(|e| e.to_string())?;
        if json.len() <= LIMIT {
            break json;
        }
        if h.past.len() > h.future.len() {
            h.past.remove(0);
        } else if !h.future.is_empty() {
            h.future.pop();
        } else {
            h.present = None;
        }
    };
    db.execute("INSERT INTO work VALUES(?1,?2,?3) ON CONFLICT(scope,kind) DO UPDATE SET data=excluded.data",params![id,KEY,data]).map_err(err)?;
    Ok(())
}
pub(super) fn commit(
    db: &Connection,
    before: &Project,
    after: &Project,
    command: Option<Command>,
) -> Result<(), String> {
    let id = &before.id;
    if id != &after.id {
        return Err(CONFLICT.into());
    }
    let existing = load(db, id)?;
    if let Some(cmd) = command.as_ref() {
        if existing.as_ref().map(|h| &h.token) != cmd.token.as_ref() {
            return Err(CONFLICT.into());
        }
    }
    match command.map(|c| c.op) {
        Some(Op::Disable) if before == after => {
            db.execute(
                "DELETE FROM work WHERE scope=?1 AND kind=?2",
                params![id, KEY],
            )
            .map_err(err)?;
            Ok(())
        }
        Some(Op::Enable) if before == after && existing.is_none() => {
            store(db, id, Stack::default())
        }
        Some(Op::Clear) if before == after && existing.is_some() => store(db, id, Stack::default()),
        Some(op @ (Op::Undo | Op::Redo)) => {
            let mut h = existing.ok_or(CONFLICT)?;
            if h.present.as_ref() != Some(before) {
                return Err(CONFLICT.into());
            }
            if matches!(op, Op::Undo) {
                if h.past.last() != Some(after) {
                    return Err(CONFLICT.into());
                }
                h.present = h.past.pop();
                h.future.insert(0, before.clone());
            } else {
                if h.future.first() != Some(after) {
                    return Err(CONFLICT.into());
                }
                h.present = Some(h.future.remove(0));
                h.past.push(before.clone());
            }
            store(db, id, h)
        }
        Some(_) => Err(CONFLICT.into()),
        None => {
            let Some(mut h) = existing else {
                return Ok(());
            };
            if before == after {
                return Ok(());
            }
            if h.present.as_ref() != Some(before) {
                h.past.clear();
            }
            h.past.push(before.clone());
            if h.past.len() > 8 {
                h.past.remove(0);
            }
            // Preserve the native lease revision even when undoing a detached save.
            if after.notes_revision != before.notes_revision {
                for prev in &mut h.past {
                    prev.notes_revision = after.notes_revision.clone();
                }
            }
            h.present = Some(after.clone());
            h.future.clear();
            store(db, id, h)
        }
    }
}

pub(super) fn detached_before(db: &Connection, id: &str) -> Result<Option<Project>, String> {
    let enabled: bool = db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM work WHERE scope=?1 AND kind=?2)",
            params![id, KEY],
            |r| r.get(0),
        )
        .map_err(err)?;
    if enabled {
        super::project_by_id(db, id).map(Some)
    } else {
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::{project_by_id, put, put_history, ungroup, Store};
    fn sample(text: &str) -> Project {
        serde_json::from_value(serde_json::json!({"id":"p","name":"Oak","instructions":"","notes":text,"shelves":[],"canvas":"","studio":""})).unwrap()
    }
    #[test]
    fn restart_undo_bound_clear_conflicts_and_deletion() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store(dir.path().into());
        s.init().unwrap();
        put(&s, sample("first")).unwrap();
        let read = || load(&s.open().unwrap(), "p").unwrap();
        let save = |before: &str, after: &str, undo| {
            put_history(&s, sample(after), Some(sample(before)), undo)
        };
        save("first", "0", None).unwrap();
        assert!(read().is_none());
        save(
            "0",
            "0",
            Some(Command {
                op: Op::Enable,
                token: None,
            }),
        )
        .unwrap();
        for i in 1..=12 {
            save(&(i - 1).to_string(), &i.to_string(), None).unwrap();
        }
        let s2 = Store(dir.path().into());
        s2.init().unwrap();
        let undo = load(&s2.open().unwrap(), "p").unwrap().unwrap();
        assert_eq!(undo.past.len(), 8);
        let cmd = || {
            Some(Command {
                op: Op::Undo,
                token: Some(undo.token.clone()),
            })
        };
        assert!(save("11", "10", cmd()).is_err());
        assert!(save("12", "1", cmd()).is_err());
        save("12", "11", cmd()).unwrap();
        let action = |op| {
            Some(Command {
                op,
                token: Some(read().unwrap().token),
            })
        };
        save("11", "12", action(Op::Redo)).unwrap();
        assert!(save("12", "11", cmd()).is_err());
        assert_eq!(project_by_id(&s.open().unwrap(), "p").unwrap().notes, "12");
        save("12", "12", action(Op::Clear)).unwrap();
        assert!(read().unwrap().past.is_empty());
        save("12", "12", action(Op::Disable)).unwrap();
        assert!(read().is_none());
        save(
            "12",
            "12",
            Some(Command {
                op: Op::Enable,
                token: None,
            }),
        )
        .unwrap();
        save("12", "13", None).unwrap();
        ungroup(&s, "p").unwrap();
        assert!(read().is_none());
        assert!(save("13", "12", cmd()).is_err());
    }
}
