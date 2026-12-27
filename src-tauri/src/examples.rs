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
    let sample = "Hearthside Tavern (example)";
    if tx.execute("INSERT OR IGNORE INTO starter_data VALUES(2)", [])? == 1 {
        let png = include_bytes!("../examples/tavern.png").as_slice();
        let thumb =
            crate::canvas::gallery::thumbnail(png).map_err(|_| rusqlite::Error::InvalidQuery)?;
        let groups = json!([sample]).to_string();
        tx.execute("INSERT INTO canvas_images(created,seconds,settings,thumbnail,png,favourite,groups_json)
                    VALUES(unixepoch('subsec')*1000,16.87,?1,?2,?3,1,?4)",
                    params![include_str!("../examples/tavern.json"),thumb,png,groups])?;
        tx.execute(
            "INSERT INTO takes(created,elapsed,settings,wav,favourite,groups_json)
                    VALUES(unixepoch('subsec')*1000,4.51,?1,?2,1,?3)",
            params![
                include_str!("../examples/piano.json"),
                include_bytes!("../examples/piano.wav").as_slice(),
                groups
            ],
        )?;
    }
    if tx.execute("INSERT OR IGNORE INTO starter_data VALUES(1)", [])? == 0 {
        // Refresh only an untouched bundled guide. Preserve replacements and deletions.
        if tx.execute("INSERT OR IGNORE INTO starter_data VALUES(30000)", [])? == 1 {
            use rusqlite::OptionalExtension;
            use sha2::{Digest, Sha256};
            let guide:Option<i64>=tx.query_row("SELECT id FROM books WHERE name='Ashkeeper guide' AND shelf='Getting started' AND id NOT IN(SELECT book FROM fingerprints)",[],|r|r.get(0)).optional()?;
            if let Some(book) = guide {
                let text:String=tx.query_row("SELECT coalesce(group_concat(content,char(10)||char(10)),'') FROM (SELECT content FROM passages WHERE book=?1 ORDER BY part)",[book],|r|r.get(0))?;
                // Each digest represents an unmodified guide bundled in a previous release.
                const PRIOR_GUIDES: &[&str] = &[
                    "3bd8c638a5ea63e16fc4e99123f27fd076edbbf6133bdc72eec4e8c27f950447",
                    "c829fcc9bc332250f9d114d80aee7375cedf3e6a85f8e39980b7eb1a55c7b3ff",
                    "da04eceefd862ae870a2a1d69171cc510cfde6fe7ebe60c5942e2a3e1c3556d3",
                    "e5018e75e9163aae6538625656cebb9ee2613e4f7311fd76915fc5f3214d19d6",
                    "ff9f2c63c9555c1c61949b390901988cb628b77273bee36bfa4ce5e5c2cef200",
                    "3218a53c12095edb41937883f2d8ded4602c44427620aff8fb4a2ecf9766feea",
                    "34bcc3fab44c58de91b8c5ebd472a8fad558cf56a5ee2fd1ae8c16005f0bbad6",
                    "3757a3e41a7f8d9c9448a68a056a2157f952bf66da744b275246199cafd73d18",
                    "3a5451a0aa11a3ff4f03b3bc8e593db2befd001cf6763003a037d4547493de0e",
                    "5f7b1c82843963ebefc5f5fb3a07c37f0eb027d7c610e7b44eab452b57e51919",
                    "671b51286c45c4199cd1532ddee9b8169eef4c165eb2228579d0c91ace396c5a",
                    "72976f3f3199108c73a7e38dd3af70b0148d124fad08a7f84d8d863ccc393a4f",
                    "8da05b7bb840325188ba429ba3629c80d611c16a2eb7bc14853be6b4db885205",
                    "8ef606ec3cd9ac72a5740c26a23021d35d7aaeb4699b3a0262caaf3ad2363a89",
                    "95d63236dd692739e1653ac94e2dfda0d92631fd3e01183c226fd4e10a34df5f",
                    "9bb8321b6d15d2ba56b1cbd6f46f9d243143cae45a6da577e314a5f290b38fe5",
                    "a093eee6a8b58a6a6d3102d616cf05e88a83109f956517f8d81f8b87ccee5eb0",
                    "bc2028b38f19006c866689dc38c1daa7c32bfb5f0e281499f1708dc9f141005d",
                    "c09273ccde9ff3d62179b3e085cf930574c72adb1c5ba42096fdc70c6f93f0de",
                    "c4e1c9f319c0ed8846f73972333b266a9ac2a545b4a0630be17cfaa504430eb1",
                    "ca8eb1fe43c101b7584e6949354cad6bdd478e4f33a597081986b70242060751",
                    "e4b7adf450accfcfe42516095a455960193807370370fd4f118a941282bca0a8",
                    "f686472a2978d76ecc1bcb95b723828adba28342fe7e4e1651c400d1eadcae06",
                    "f9c1d64b007e11d6a251eb8ff55241df114b808480bede217b3d89bb099f6086",
                    "e1b44b8e6ecc467c70f11ac2dcc48f63b6111de86de547bb7b81230f4dbe6149",
                    "c98fb7e6ea2f707c8a102262d7718f111a20c1e6612394eb7e7c74c033c21af8",
                    "129e7253973a659800f129e7706f77d6e84ad368f3d9c2ac1e4cb17ad1e3eb94",
                ];
                let digest = format!("{:x}", Sha256::digest(text.as_bytes()));
                if PRIOR_GUIDES.contains(&digest.as_str()) {
                    tx.execute("DELETE FROM passages WHERE book=?1", [book])?;
                    write_guide(&tx, book)?;
                }
            }
        }
        return tx.commit();
    }
    let id = uuid::Uuid::new_v4().to_string();
    let project = json!({"name":sample,"id":id,"instructions":"Help me plan a cosy mystery at the tavern. Offer a single clue at a time.","shelves":[],"canvas":sample,"studio":sample});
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
    tx.execute("INSERT INTO chat_search SELECT ?1,key,lower(value->>'content') FROM json_each(?2,'$.messages')",params![id,chat.to_string()])?;
    if tx.execute(
        "INSERT OR IGNORE INTO books(name,shelf) VALUES('Ashkeeper guide','Getting started')",
        [],
    )? == 1
    {
        let book = tx.last_insert_rowid();
        write_guide(&tx, book)?;
    }
    tx.commit()
}

fn write_guide(tx: &rusqlite::Transaction<'_>, book: i64) -> rusqlite::Result<()> {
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
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn legacy_guide_upgrades_without_overwriting_user_content() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store(dir.path().into());
        store.init().unwrap();
        install(&store).unwrap();
        let db = store.open().unwrap();
        let book: i64 = db
            .query_row(
                "SELECT id FROM books WHERE name='Ashkeeper guide'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        db.execute_batch("DELETE FROM passages; INSERT OR IGNORE INTO starter_data VALUES(9000); DELETE FROM starter_data WHERE version=30000;").unwrap();
        for (i, s) in include_str!("../examples/guide-030.txt")
            .replace("\r\n", "\n")
            .trim()
            .split("\n\n")
            .enumerate()
        {
            db.execute(
                "INSERT INTO passages(book,part,content,vector) VALUES(?1,?2,?3,x'01')",
                params![book, i + 1, s],
            )
            .unwrap();
        }
        let count = || {
            db.query_row("SELECT count(*) FROM passages WHERE book=?1", [book], |r| {
                r.get::<_, usize>(0)
            })
            .unwrap()
        };
        assert_eq!(count(), 14);
        db.execute("INSERT INTO fingerprints VALUES(?1,'owned')", [book])
            .unwrap();
        install(&store).unwrap();
        assert_eq!(count(), 14);
        db.execute_batch("DELETE FROM fingerprints; DELETE FROM starter_data WHERE version=30000;")
            .unwrap();
        install(&store).unwrap();
        assert_eq!(count(), VECTORS.len() / DIM);
        db.execute_batch("DELETE FROM starter_data WHERE version=30000; INSERT OR IGNORE INTO starter_data VALUES(20000); DELETE FROM passages WHERE part>130;").unwrap();
        assert_eq!(count(), 130);
        install(&store).unwrap();
        assert_eq!(count(), VECTORS.len() / DIM);
        db.execute_batch("DELETE FROM starter_data WHERE version=30000; INSERT OR IGNORE INTO starter_data VALUES(16000); DELETE FROM passages WHERE part>123;").unwrap();
        assert_eq!(count(), 123);
        install(&store).unwrap();
        assert_eq!(count(), VECTORS.len() / DIM);
        // Version 0.110 shipped the first 112 sections of this handbook.
        db.execute_batch("DELETE FROM starter_data WHERE version=30000; INSERT OR IGNORE INTO starter_data VALUES(11000); DELETE FROM passages WHERE part>112;").unwrap();
        assert_eq!(count(), 112);
        install(&store).unwrap();
        assert_eq!(count(), VECTORS.len() / DIM);
        db.execute_batch("DELETE FROM starter_data WHERE version=30000; UPDATE passages SET content='edited' WHERE part=1;").unwrap();
        install(&store).unwrap();
        assert_eq!(
            db.query_row(
                "SELECT content FROM passages WHERE book=?1 AND part=1",
                [book],
                |r| r.get::<_, String>(0)
            )
            .unwrap(),
            "edited"
        );
        db.execute_batch(
            "DELETE FROM starter_data WHERE version=30000; DELETE FROM books;DELETE FROM passages;",
        )
        .unwrap();
        install(&store).unwrap();
        assert_eq!(count(), 0);
    }
    #[test]
    fn examples_install_once() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store(dir.path().into());
        s.init().unwrap();
        install(&s).unwrap();
        let db = s.open().unwrap();
        assert_eq!(
            crate::canvas::gallery::read(&s, 1).unwrap(),
            include_bytes!("../examples/tavern.png").as_slice()
        );
        assert_eq!(
            crate::studio::read_take(&s, 1).unwrap(),
            include_bytes!("../examples/piano.wav").as_slice()
        );
        for table in ["takes", "canvas_images"] {
            let settings:String=db.query_row(&format!("SELECT settings FROM {table} WHERE favourite=1 AND json_extract(groups_json,'$[0]')='Hearthside Tavern (example)'"),[],|r|r.get(0)).unwrap();
            if table == "takes" {
                serde_json::from_str::<crate::studio::Request>(&settings).unwrap();
            } else {
                serde_json::from_str::<crate::canvas::Request>(&settings).unwrap();
            }
        }
        db.execute_batch("DELETE FROM takes;DELETE FROM canvas_images;")
            .unwrap();
        install(&s).unwrap();
        assert_eq!(
            db.query_row(
                "SELECT (SELECT count(*) FROM takes)+(SELECT count(*) FROM canvas_images)",
                [],
                |r| r.get::<_, usize>(0)
            )
            .unwrap(),
            0
        );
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
