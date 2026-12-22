use crate::store::Store;
use rusqlite::{Connection, Transaction};
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Library {
    Canvas,
    Studio,
}
impl Library {
    fn table(self) -> &'static str {
        match self {
            Self::Canvas => "canvas_images",
            Self::Studio => "takes",
        }
    }
    fn limit(self, db: &Connection) -> rusqlite::Result<u32> {
        db.query_row(
            "SELECT amount FROM history_limits WHERE library=?1",
            [self.table()],
            |r| r.get(0),
        )
    }
    // Run inside the insert transaction. A smaller limit never deletes work on its own.
    pub fn prune(self, tx: &Transaction) -> Result<(), String> {
        let limit = self.limit(tx).map_err(|e| e.to_string())?;
        if limit != 0 {
            let table = self.table();
            let kind = match self {
                Self::Canvas => "image",
                Self::Studio => "audio",
            };
            tx.execute(&format!("DELETE FROM {table} WHERE id IN (SELECT id FROM {table} WHERE favourite=0 ORDER BY id DESC LIMIT -1 OFFSET ?1) AND id NOT IN (SELECT result.value->>'$.media.id' FROM work w,json_tree(CASE WHEN w.kind='pending-plan' THEN w.data END) result WHERE w.kind='pending-plan' AND result.type='object' AND result.value->>'$.media.kind'=?2 AND result.value->>'$.media.id' IS NOT NULL)"),rusqlite::params![limit,kind]).map_err(|e|e.to_string())?;
        }
        Ok(())
    }
}
pub fn init(db: &mut Connection) -> rusqlite::Result<()> {
    let tx = db.transaction()?;
    tx.execute_batch("CREATE TABLE IF NOT EXISTS history_limits(library TEXT PRIMARY KEY, amount INTEGER NOT NULL DEFAULT 20)")?;
    for library in [Library::Canvas, Library::Studio] {
        let table = library.table();
        tx.execute(
            "INSERT OR IGNORE INTO history_limits(library) VALUES(?1)",
            [table],
        )?;
        let exists: bool = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info(?1) WHERE name='favourite')",
            [table],
            |row| row.get(0),
        )?;
        if !exists {
            tx.execute_batch(&format!(
                "ALTER TABLE {table} ADD COLUMN favourite INTEGER NOT NULL DEFAULT 0"
            ))?;
        }
        let grouped: bool = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info(?1) WHERE name='groups_json')",
            [table],
            |row| row.get(0),
        )?;
        if !grouped {
            tx.execute_batch(&format!(
                "ALTER TABLE {table} ADD COLUMN groups_json TEXT NOT NULL DEFAULT '[]'"
            ))?;
        }
    }
    tx.commit()
}
#[derive(Serialize)]
pub struct Preferences {
    limit: u32,
    favourites: Vec<i64>,
    groups: std::collections::BTreeMap<i64, Vec<String>>,
}
fn preferences(db: &Connection, library: Library) -> rusqlite::Result<Preferences> {
    let limit = library.limit(db)?;
    let mut stmt = db.prepare(&format!(
        "SELECT id,groups_json FROM {} WHERE favourite=1",
        library.table()
    ))?;
    let mut groups = std::collections::BTreeMap::new();
    let mut favourites = vec![];
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let id = row.get(0)?;
        favourites.push(id);
        let text: String = row.get(1)?;
        if text != "[]" {
            let names = serde_json::from_str(&text).map_err(|e| {
                rusqlite::Error::FromSqlConversionFailure(
                    1,
                    rusqlite::types::Type::Text,
                    Box::new(e),
                )
            })?;
            groups.insert(id, names);
        }
    }
    Ok(Preferences {
        limit,
        favourites,
        groups,
    })
}
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Change {
    Favourite { id: i64, value: bool },
    Collections { id: i64, names: Vec<String> },
    Limit { value: u32 },
}
fn update(db: &mut Connection, library: Library, change: Change) -> Result<Preferences, String> {
    let tx = db.transaction().map_err(|e| e.to_string())?;
    match change {
        Change::Favourite { id, value } => {
            let n = tx
                .execute(
                    &format!("UPDATE {} SET favourite=?1,groups_json=CASE WHEN ?1 THEN groups_json ELSE '[]' END WHERE id=?2", library.table()),
                    rusqlite::params![value, id],
                )
                .map_err(|e| e.to_string())?;
            if n == 0 {
                return Err("This item is no longer in history.".into());
            }
        }
        Change::Collections { id, names } => {
            let mut clean = Vec::new();
            for name in names {
                let name = name.trim();
                if name.is_empty()
                    || name.chars().count() > 60
                    || name.chars().any(char::is_control)
                {
                    return Err("Use 1 to 60 characters per collection name.".into());
                }
                if !clean.contains(&name.to_owned()) {
                    clean.push(name.to_owned())
                }
            }
            let json = serde_json::to_string(&clean).map_err(|e| e.to_string())?;
            let n = tx
                .execute(
                    &format!(
                        "UPDATE {} SET groups_json=?1 WHERE id=?2 AND favourite=1",
                        library.table()
                    ),
                    rusqlite::params![json, id],
                )
                .map_err(|e| e.to_string())?;
            if n == 0 {
                return Err("Star this item before organising it.".into());
            }
        }
        Change::Limit { value } => {
            if !matches!(value, 0 | 5 | 10 | 20 | 50 | 100 | 200) {
                return Err("Choose a history limit from the list.".into());
            }
            tx.execute(
                "UPDATE history_limits SET amount=?1 WHERE library=?2",
                rusqlite::params![value, library.table()],
            )
            .map_err(|e| e.to_string())?;
        }
    }
    let result = preferences(&tx, library).map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(result)
}
#[tauri::command]
pub fn history_preferences(store: State<Store>, library: Library) -> Result<Preferences, String> {
    preferences(&store.open()?, library).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn update_history(
    store: State<Store>,
    library: Library,
    change: Change,
) -> Result<Preferences, String> {
    update(&mut store.open()?, library, change)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn collections_survive_restart_and_stay_separate() {
        let mut db = Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE TABLE takes(id INTEGER PRIMARY KEY);CREATE TABLE canvas_images(id INTEGER PRIMARY KEY);INSERT INTO takes VALUES (1);INSERT INTO canvas_images VALUES (1);").unwrap();
        init(&mut db).unwrap();
        let c = Library::Canvas;
        let groups = || Change::Collections {
            id: 1,
            names: vec!["Game".into(), " Tavern ".into(), "Game".into()],
        };
        assert!(update(&mut db, c, groups()).is_err());
        update(&mut db, c, Change::Favourite { id: 1, value: true }).unwrap();
        update(&mut db, c, groups()).unwrap();
        init(&mut db).unwrap();
        assert_eq!(preferences(&db, c).unwrap().groups[&1], ["Game", "Tavern"]);
        assert!(preferences(&db, Library::Studio).unwrap().groups.is_empty());
        update(
            &mut db,
            c,
            Change::Favourite {
                id: 1,
                value: false,
            },
        )
        .unwrap();
        assert!(update(&mut db, c, Change::Favourite { id: 1, value: true })
            .unwrap()
            .groups
            .is_empty());
    }
    #[test]
    fn upgrade_preserves_rows_and_favourites_are_extra() {
        let mut db = Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE TABLE work(kind TEXT,data TEXT);CREATE TABLE takes(id INTEGER PRIMARY KEY); CREATE TABLE canvas_images(id INTEGER PRIMARY KEY);INSERT INTO takes VALUES (1); INSERT INTO canvas_images VALUES (1);").unwrap();
        init(&mut db).unwrap();
        for library in [Library::Canvas, Library::Studio] {
            assert_eq!(library.limit(&db).unwrap(), 20);
            update(&mut db, library, Change::Favourite { id: 1, value: true }).unwrap();
            update(&mut db, library, Change::Limit { value: 5 }).unwrap();
            init(&mut db).unwrap();
            let table = library.table();
            let count = |db: &Connection| {
                db.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| {
                    r.get::<_, usize>(0)
                })
                .unwrap()
            };
            let tx = db.transaction().unwrap();
            for id in 2..=30 {
                tx.execute(&format!("INSERT INTO {table}(id) VALUES (?1)"), [id])
                    .unwrap();
            }
            library.prune(&tx).unwrap();
            tx.commit().unwrap();
            assert_eq!(count(&db), 6);
            assert_eq!(preferences(&db, library).unwrap().favourites, vec![1]);
            update(
                &mut db,
                library,
                Change::Favourite {
                    id: 1,
                    value: false,
                },
            )
            .unwrap();
            assert_eq!(count(&db), 6);
            update(&mut db, library, Change::Limit { value: 0 }).unwrap();
            let tx = db.transaction().unwrap();
            library.prune(&tx).unwrap();
            tx.commit().unwrap();
            assert_eq!(count(&db), 6);
            update(&mut db, library, Change::Limit { value: 5 }).unwrap();
            let tx = db.transaction().unwrap();
            library.prune(&tx).unwrap();
            tx.commit().unwrap();
            assert_eq!(count(&db), 5);
            assert!(update(&mut db, library, Change::Favourite { id: 1, value: true }).is_err());
        }
    }
}
