use crate::store::Store;
use rusqlite::params;
use serde_json::json;

const GUIDE: &str = include_str!("../../docs/guide.txt");
const VECTORS: &[u8] = include_bytes!("../../docs/guide.f32");
const DIM: usize = 1024 * 4;

pub fn install(store: &Store) -> rusqlite::Result<()> {
    let mut db = store.open().map_err(|_| rusqlite::Error::InvalidQuery)?;
    let tx = db.transaction()?;
    tx.execute_batch("CREATE TABLE IF NOT EXISTS starter_data(version INTEGER PRIMARY KEY)")?;
    if tx.execute("INSERT OR IGNORE INTO starter_data VALUES(1)", [])? == 0 {
        return Ok(());
    }
    let id = uuid::Uuid::new_v4().to_string();
    let sample = "Hearthside Tavern (example)";
    let project = json!({"name":sample,"id":id,"instructions":"Help me plan a cosy mystery at the tavern. Offer a single clue at a time.","shelves":[],"canvas":"","studio":""});
    tx.execute(
        "INSERT INTO projects VALUES(?1,?2)",
        params![id, project.to_string()],
    )?;
    tx.execute(
        "INSERT INTO memories(project,text) VALUES(?1,?2)",
        params![
            id,
            "Mira runs the Hearthside Tavern. The brass key behind the bar opens the cellar."
        ],
    )?;
    let chat = json!({"id":id,"project":id,"title":"Example · The missing key","messages":[
    {"role":"user","content":"How could our mystery begin?"},
    {"role":"assistant","model":"Example","content":"Mira reaches behind the bar for the cellar key. In its place is a wet pine needle. Outside, the first snow of the year is still untouched."}
    ]});
    tx.execute(
        "INSERT INTO chats VALUES(?1,?2,0)",
        params![id, chat.to_string()],
    )?;
    if tx.execute(
        "INSERT OR IGNORE INTO books(name,shelf) VALUES('Ashkeeper guide','Getting started')",
        [],
    )? == 1
    {
        let book = tx.last_insert_rowid();
        for (i, (part, v)) in GUIDE
            .replace("\r\n", "\n")
            .trim()
            .split("\n\n")
            .zip(VECTORS.chunks(DIM))
            .enumerate()
        {
            tx.execute(
                "INSERT INTO passages(book,part,content,vector) VALUES(?1,?2,?3,?4)",
                params![book, i + 1, part, v],
            )?;
        }
    }
    tx.commit()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn examples_install_once() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store(dir.path().into());
        s.init().unwrap();
        install(&s).unwrap();
        let db = s.open().unwrap();
        let parts = GUIDE.replace("\r\n", "\n").trim().split("\n\n").count();
        assert_eq!(VECTORS.len(), parts * DIM);
        assert_eq!(
            db.query_row("SELECT count(*) FROM passages", [], |r| r
                .get::<_, usize>(0))
                .unwrap(),
            parts
        );
        db.execute("DELETE FROM memories", []).unwrap();
        install(&s).unwrap();
        assert_eq!(
            db.query_row("SELECT count(*) FROM memories", [], |r| r
                .get::<_, usize>(0))
                .unwrap(),
            0
        );
        assert_eq!(
            db.query_row("SELECT count(*) FROM projects", [], |r| r
                .get::<_, usize>(0))
                .unwrap(),
            1
        );
    }
}
