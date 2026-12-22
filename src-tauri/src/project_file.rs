use crate::store::{index_text, Chat, Project, Store};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::{collections::HashMap, path::Path};
use uuid::Uuid;
type ResultFile<T> = Result<T, Box<dyn std::error::Error>>;
fn attach(db: &Connection, path: &Path) -> ResultFile<()> {
    db.execute_batch("PRAGMA trusted_schema=OFF")?;
    db.execute(
        "ATTACH ?1 AS pkg KEY ''",
        [path.to_str().ok_or("Unsupported filename")?],
    )?;
    Ok(())
}
fn export(db: &mut Connection, id: &str) -> ResultFile<()> {
    export_from(db, id, false)
}
// Backups contain independent media bytes, even when live media is shared.
fn export_from(db: &mut Connection, id: &str, portable: bool) -> ResultFile<()> {
    let tx = db.transaction()?;
    if !portable {
        crate::data::sharing::verify(&tx)?;
    }
    for (table,condition) in [
 ("projects","id=?1"),("chats","data->>'project'=?1 AND id NOT IN(SELECT id FROM main.chat_trash)"),
 ("memories","project=?1"),
 ("books","shelf IN(SELECT value FROM pkg.projects,json_each(data,'$.shelves'))"),
 ("passages","book IN(SELECT id FROM pkg.books)"),("fingerprints","book IN(SELECT id FROM pkg.books)"),
 ("memory_tags","id IN(SELECT id FROM pkg.memories)"),
 ("chat_images","chat IN(SELECT id FROM pkg.chats)"),("chat_audio","chat IN(SELECT id FROM pkg.chats)"),
 ("canvas_images","settings->>'project'=?1 OR EXISTS(SELECT 1 FROM json_each(groups_json) WHERE value=(SELECT data->>'canvas' FROM pkg.projects) AND value!='')"),
 ("takes","settings->>'project'=?1 OR EXISTS(SELECT 1 FROM json_each(groups_json) WHERE value=(SELECT data->>'studio' FROM pkg.projects) AND value!='')")]{
 let source=if portable {table.to_owned()}else{crate::data::sharing::source(table)};
 let sql=format!("CREATE TABLE pkg.{table} AS SELECT * FROM main.{source} WHERE {condition}");
 if condition.contains("?1"){tx.execute(&sql,[id])?;}else{tx.execute(&sql,[])?;}
 }
    tx.execute("CREATE TABLE pkg.work AS SELECT kind,data FROM main.work WHERE scope=?1 AND (kind IN('graph','calendar','world','adventures','workflows','snippets','mixes','references','sketchbook') OR (kind GLOB 'portrait-?*' AND data!='null' AND EXISTS (SELECT 1 FROM main.work AS w,json_each(w.data,'$.value') AS person WHERE w.scope=?1 AND w.kind='world' AND person.value->>'type'='Character' AND 'portrait-' || (person.value->>'id')=main.work.kind)))",[id])?;
    crate::paint_store::portable(&tx, "pkg.work")?;
    tx.query_row("SELECT id FROM pkg.projects", [], |_| Ok(()))?;
    tx.execute_batch("UPDATE pkg.projects SET data=json_set(data,'$.workspace.pages',json((SELECT json_group_array(json(data)) FROM main.pages WHERE project=pkg.projects.id))) WHERE json_type(data,'$.workspace')='object'; PRAGMA pkg.user_version=1")?;
    tx.commit()?;
    Ok(())
}
fn ids(db: &Connection, table: &str) -> rusqlite::Result<Vec<i64>> {
    let mut q = db.prepare(&format!("SELECT id FROM pkg.{table}"))?;
    let rows = q.query_map([], |r| r.get(0))?;
    rows.collect()
}
fn import(db: &mut Connection) -> ResultFile<String> {
    let tx = db.transaction()?;
    if tx.query_row("PRAGMA pkg.user_version",[],|r|r.get::<_,i64>(0))?!=1 || !tx.query_row("SELECT NOT EXISTS(SELECT 1 FROM pkg.sqlite_master WHERE type!='table' OR upper(sql) LIKE '%VIRTUAL TABLE%')",[],|r|r.get::<_,bool>(0))? || tx.query_row("PRAGMA pkg.quick_check",[],|r|r.get::<_,String>(0))?!="ok"{return Err("Invalid project file".into())}
    let raw: String = tx.query_row(
        "SELECT data FROM pkg.projects WHERE (SELECT count(*) FROM pkg.projects)=1",
        [],
        |r| r.get(0),
    )?;
    let mut p: Value = serde_json::from_str(&raw)?;
    let _: Project = serde_json::from_value(p.clone())?;
    let id = Uuid::new_v4().to_string();
    let suffix = format!(" · {}", &id[..8]);
    let name = format!("{}{suffix}", p["name"].as_str().unwrap_or_default());
    p["id"] = json!(id);
    p["name"] = json!(name);
    p["canvas"] = json!("");
    p["studio"] = json!("");
    for shelf in p["shelves"].as_array_mut().ok_or("Missing collections")? {
        *shelf = json!(format!(
            "{}{suffix}",
            shelf.as_str().ok_or("Invalid collection")?
        ));
    }
    let mut cards = HashMap::new();
    let mut books = HashMap::new();
    let mut memories = HashMap::new();
    for old in ids(&tx, "books")? {
        tx.execute(
            "INSERT INTO main.books(name,shelf) SELECT name,shelf||?1 FROM pkg.books WHERE id=?2",
            params![suffix, old],
        )?;
        let new = tx.last_insert_rowid();
        books.insert(old, new);
        cards.insert(format!("doc:{old}"), format!("doc:{new}"));
        tx.execute("INSERT INTO main.passages SELECT ?1,part,page,content,vector FROM pkg.passages WHERE book=?2",[new,old])?;
        tx.execute(
            "INSERT INTO main.fingerprints SELECT ?1,digest FROM pkg.fingerprints WHERE book=?2",
            [new, old],
        )?;
    }
    for old in ids(&tx, "memories")? {
        tx.execute(
            "INSERT INTO main.memories(project,text) SELECT ?1,text FROM pkg.memories WHERE id=?2",
            params![id, old],
        )?;
        let new = tx.last_insert_rowid();
        memories.insert(old, new);
        tx.execute(
            "INSERT INTO main.memory_tags SELECT ?1,tag,expires FROM pkg.memory_tags WHERE id=?2",
            [new, old],
        )?;
    }
    let cover = p["workspace"]["cover"].as_i64();
    if cover.is_some() {
        p["workspace"]["cover"] = Value::Null;
    }
    for (table, kind, time, media) in [
        ("canvas_images", "image", "seconds", "thumbnail,png"),
        ("takes", "audio", "elapsed", "wav"),
    ] {
        for old in ids(&tx, table)? {
            let settings: String = tx.query_row(
                &format!("SELECT settings FROM pkg.{table} WHERE id=?1"),
                [old],
                |r| r.get(0),
            )?;
            if kind == "image" {
                serde_json::from_str::<crate::canvas::Request>(&settings)?;
            } else {
                serde_json::from_str::<crate::studio::Request>(&settings)?;
            }
            tx.execute(&format!("INSERT INTO main.{table}(created,{time},settings,{media},favourite) SELECT created,{time},json_set(settings,'$.project',?1),{media},1 FROM pkg.{table} WHERE id=?2"),params![id,old])?;
            let new = tx.last_insert_rowid();
            cards.insert(format!("{kind}:{old}"), format!("{kind}:{new}"));
            if kind == "image" && cover == Some(old) {
                p["workspace"]["cover"] = json!(new);
            }
        }
    }
    let chats = tx
        .prepare("SELECT id,data,updated FROM pkg.chats")?
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                Uuid::new_v4().to_string(),
            ))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    for (old, _, _, new) in &chats {
        cards.insert(format!("chat:{old}"), format!("chat:{new}"));
    }
    for (old, data, updated, new) in chats {
        let mut c: Value = serde_json::from_str(&data)?;
        let _: Chat = serde_json::from_value(c.clone())?;
        c["id"] = json!(new);
        c["project"] = json!(id);
        for msg in c["messages"].as_array_mut().ok_or("Invalid messages")? {
            if let Some(pairs) = msg.get_mut("memoryConflicts").and_then(Value::as_array_mut) {
                pairs.retain_mut(|v| {
                    let Some((a, b)) = v.as_str().and_then(|s| s.split_once(" and ")) else {
                        return false;
                    };
                    let lookup = |s: &str| s.parse::<i64>().ok().and_then(|id| memories.get(&id));
                    let (Some(a), Some(b)) = (lookup(a), lookup(b)) else {
                        return false;
                    };
                    *v = json!(format!("{a} and {b}"));
                    a != b
                });
            }
            if let Some(excluded) = msg
                .pointer_mut("/preferences/excluded")
                .and_then(Value::as_array_mut)
            {
                excluded.retain_mut(|v| {
                    if let Some(new) = v.as_i64().and_then(|k| memories.get(&k)) {
                        *v = json!(new);
                        true
                    } else {
                        false
                    }
                })
            }
            if !msg.is_object() {
                return Err("Invalid chat message".into());
            }
            if let Some(pictures) = msg.get_mut("images").and_then(Value::as_array_mut) {
                for picture in pictures {
                    if let Some(scene) = picture
                        .pointer_mut("/canvas/scene")
                        .and_then(Value::as_object_mut)
                    {
                        scene.insert("project".into(), json!(id));
                    }
                }
            }
            if let Some(parent) = msg["parent"].as_str() {
                let dest = cards
                    .get(&format!("chat:{parent}"))
                    .and_then(|v| v.strip_prefix("chat:"));
                msg["parent"] = json!(dest);
            }
            for (key, map) in [("books", &books), ("memoryIds", &memories)] {
                if let Some(a) = msg.get_mut(key).and_then(Value::as_array_mut) {
                    a.retain_mut(|v| {
                        if let Some(n) = v.as_i64().and_then(|k| map.get(&k)) {
                            *v = json!(n);
                            true
                        } else {
                            false
                        }
                    });
                }
            }
            if let Some(a) = msg.get_mut("passages").and_then(Value::as_array_mut) {
                for v in a {
                    if let Some(k) = v["book"].as_i64() {
                        v["book"] = json!(books.get(&k));
                        if books.contains_key(&k) {
                            if let Some(source) = v["shelf"].as_str() {
                                v["shelf"] = json!(format!("{source}{suffix}"));
                            }
                        }
                    }
                }
            }
        }
        tx.execute(
            "INSERT INTO main.chats VALUES(?1,?2,?3)",
            params![new, c.to_string(), updated],
        )?;
        index_text(&tx, &serde_json::from_value(c)?)?;
        for (table, col) in [("chat_images", "png"), ("chat_audio", "wav")] {
            tx.execute(
                &format!(
                    "INSERT INTO main.{table} SELECT ?1,id,{col} FROM pkg.{table} WHERE chat=?2"
                ),
                [&new, &old],
            )?;
        }
    }
    if let Some(a) = p.get_mut("board").and_then(Value::as_array_mut) {
        a.retain_mut(|v| {
            let Some(k) = v.as_str() else { return false };
            if let Some(dest) = cards.get(k) {
                *v = json!(dest);
                true
            } else {
                !k.starts_with("doc:")
                    && !k.starts_with("chat:")
                    && !k.starts_with("image:")
                    && !k.starts_with("audio:")
            }
        });
    }
    if tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM pkg.sqlite_master WHERE name='work')",
        [],
        |r| r.get::<_, bool>(0),
    )? {
        let mut st = tx.prepare("SELECT kind,data FROM pkg.work")?;
        let rows = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
        let remap = |v: &Value, kind: &str| {
            v.as_i64()
                .and_then(|n| cards.get(&format!("{kind}:{n}")))
                .and_then(|s| s.split_once(':'))
                .and_then(|(_, n)| n.parse::<i64>().ok())
        };
        for row in rows {
            let (kind, raw) = row?;
            if raw.len() > crate::paint_store::limit(&kind) {
                return Err("Oversized workspace record".into());
            }
            let mut data: Value = serde_json::from_str(&raw)?;
            match kind.as_str() {
                "world" => {
                    for item in data["value"].as_array_mut().ok_or("Invalid world")? {
                        if !item["name"].is_string()
                            || !item["pins"].is_array()
                            || !item["links"].is_array()
                            || !item["description"].is_string()
                            || item["art"]
                                .as_str()
                                .is_some_and(|s| !s.starts_with("data:image/jpeg;base64,"))
                        {
                            return Err("Invalid scene".into());
                        }
                        for (field, media) in [
                            ("music", "audio"),
                            ("ambience", "audio"),
                            ("image", "image"),
                            ("book", "doc"),
                        ] {
                            item[field] = json!(remap(&item[field], media))
                        }
                        let cues = item["cues"]
                            .as_array()
                            .ok_or("Invalid soundboard")?
                            .iter()
                            .filter_map(|v| remap(v, "audio"))
                            .collect::<Vec<_>>();
                        item["cues"] = json!(cues);
                    }
                }
                "mixes" => {
                    for entry in data["value"].as_array_mut().ok_or("Invalid mix")? {
                        entry["tracks"]
                            .as_array_mut()
                            .ok_or("Invalid mix")?
                            .retain_mut(|t| {
                                if let Some(dest) = remap(&t["id"], "audio") {
                                    t["id"] = json!(dest);
                                    true
                                } else {
                                    t["missingSource"] = t["id"].clone();
                                    t["id"] = json!(-1);
                                    t["muted"] = json!(true);
                                    true
                                }
                            });
                    }
                }
                "adventures" => {
                    if !data["value"].as_array().is_some_and(|slots| {
                        !slots.is_empty()
                            && slots.iter().all(|v| {
                                [
                                    "name",
                                    "hero",
                                    "place",
                                    "inventory",
                                    "quests",
                                    "rules",
                                    "recap",
                                ]
                                .iter()
                                .all(|field| v[*field].is_string())
                                    && v["log"].as_array().is_some_and(|log| {
                                        log.iter().all(|t| {
                                            t["action"].is_string()
                                                && t["reply"].is_string()
                                                && t["scene"].is_string()
                                        })
                                    })
                            })
                    }) {
                        return Err("Invalid adventure journal".into());
                    }
                }
                "workflows" => {
                    if !data["value"].as_array().is_some_and(|items| {
                        !items.is_empty()
                            && items.iter().all(|f| {
                                f["name"].is_string()
                                    && f["input"].is_string()
                                    && ["steps", "output"].iter().all(|k| {
                                        f[*k]
                                            .as_array()
                                            .is_some_and(|a| a.iter().all(Value::is_string))
                                    })
                            })
                    }) {
                        return Err("Invalid workflow".into());
                    }
                }
                "calendar" => {
                    let c = &data["value"];
                    if !c["months"].is_string() || !c["days"].is_u64() || !c["day"].is_u64() {
                        return Err("Invalid calendar".into());
                    }
                }
                key if key.starts_with("portrait-") && key.len() <= 256 => {
                    let png = |v: &Value| {
                        v.as_str()
                            .is_some_and(|s| s.starts_with("data:image/png;base64,"))
                    };
                    if !png(&data["source"])
                        || (!data["protectedArea"].is_null() && !png(&data["protectedArea"]))
                    {
                        return Err("Invalid portrait".into());
                    }
                }
                "graph" | "snippets" | "references" | "sketchbook" => {}
                _ => continue,
            }
            tx.execute(
                "INSERT INTO main.work VALUES(?1,?2,?3)",
                params![
                    id,
                    kind,
                    crate::paint_store::pack(&tx, &kind, data.to_string())?
                ],
            )?;
        }
    }
    crate::store::put_tx(&tx, serde_json::from_value::<Project>(p)?)?;
    tx.commit()?;
    Ok(name)
}
#[tauri::command]
pub async fn project_file(
    store: tauri::State<'_, Store>,
    id: Option<String>,
    duplicate: bool,
) -> Result<Option<String>, String> {
    let picker = rfd::AsyncFileDialog::new().add_filter("Ashkeeper project", &["ashproject"]);
    let file = if duplicate {
        None
    } else {
        let choice = if id.is_some() {
            picker.set_file_name("Project.ashproject").save_file().await
        } else {
            picker.pick_file().await
        };
        let Some(path) = choice else { return Ok(None) };
        Some(path.path().to_owned())
    };
    let store = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || {
        let mut db = store.open()?;
        (|| -> ResultFile<String> {
            let tmp = if id.is_some() && file.is_some() {
                tempfile::NamedTempFile::new_in(
                    file.as_ref()
                        .and_then(|f| f.parent())
                        .ok_or("Missing destination")?,
                )?
            } else {
                tempfile::NamedTempFile::new()?
            };
            if id.is_none() {
                std::fs::copy(file.as_ref().ok_or("Missing project")?, tmp.path())?;
            }
            if duplicate {
                db.execute("ATTACH ':memory:' AS pkg KEY ''", [])?;
            } else {
                attach(&db, tmp.path())?;
            }
            if let Some(key) = id {
                export(&mut db, &key)?;
                if let Some(path) = file {
                    drop(db);
                    tmp.persist_noclobber(path)?;
                    return Ok("Project exported".into());
                }
            }
            import(&mut db)
        })()
        .map(Some)
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

fn recover_one(store: &Store, src: &Path, pass: String, name: &str) -> ResultFile<String> {
    let (verified, check) = crate::data::checked_copy(store, src, pass)?;
    drop(check);
    let package = tempfile::NamedTempFile::new_in(&store.0)?;
    {
        let mut source = Connection::open(verified.path())?;
        attach(&source, package.path())?;
        source.execute_batch("CREATE TABLE main.chat_trash(id TEXT PRIMARY KEY)")?;
        let ids = source
            .prepare("SELECT id FROM projects WHERE lower(trim(data->>'name'))=lower(trim(?1))")?
            .query_map([name], |r| r.get::<_, String>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        if ids.len() != 1 {
            return Err("Enter the unique project name as it appears in the backup.".into());
        }
        export_from(&mut source, &ids[0], true)?;
    }
    let mut db = store.open()?;
    attach(&db, package.path())?;
    import(&mut db)
}
#[tauri::command]
pub async fn recover_project(
    store: tauri::State<'_, Store>,
    pass: String,
    name: String,
) -> Result<Option<String>, String> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title("Choose a trusted backup to copy one project")
        .add_filter("Ashkeeper", &["ashkeeper"])
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let root = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || {
        recover_one(&root, file.path(), pass, &name)
            .map(Some)
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
#[test]
fn selective_restore_keeps_existing_projects() {
    let dir = tempfile::tempdir().unwrap();
    let store = Store(dir.path().into());
    store.init().unwrap();
    let db = store.open().unwrap();
    db.execute_batch(r#"INSERT INTO projects VALUES('abc','{"id":"abc","name":"Oak","instructions":"","shelves":[],"canvas":"","studio":""}'),('def','{"id":"def","name":"Bay","instructions":"","shelves":[],"canvas":"","studio":""}');"#).unwrap();
    let file = dir.path().join("one.ashkeeper");
    crate::data::backup(&store, &file, String::new()).unwrap();
    assert!(recover_one(&store, &file, String::new(), "missing").is_err());
    recover_one(&store, &file, String::new(), "Oak").unwrap();
    assert_eq!(
        db.query_row("SELECT count(*) FROM projects", [], |row| row
            .get::<_, usize>(0))
            .unwrap(),
        3
    );
    assert_eq!(
        db.query_row(
            "SELECT count(*) FROM projects WHERE data->>'name' LIKE 'Oak%'",
            [],
            |row| row.get::<_, usize>(0)
        )
        .unwrap(),
        2
    );
}

#[test]
fn round_trip_and_rollback() {
    let dir = tempfile::tempdir().unwrap();
    let store = Store(dir.path().into());
    store.init().unwrap();
    let mut db = store.open().unwrap();
    db.execute_batch(r#"
 INSERT INTO projects VALUES('a','{"id":"a","name":"Forest","instructions":"","shelves":["trails"],"canvas":"","studio":"","board":["doc:1","chat:c"],"workspace":{"cover":1}}');
 INSERT INTO books(name,shelf) VALUES('map','trails'), ('secret','private');
 INSERT INTO memories(project,text) VALUES('a','green'),(NULL,'private');
 INSERT INTO canvas_images(created,seconds,settings,thumbnail,png) VALUES(1,1,'{"project":"a"}',x'01',x'02');
 INSERT INTO chats VALUES('c','{"id":"c","title":"Path","project":"a","messages":[{"books":[1],"memoryIds":[1],"memoryConflicts":["1 and 2"]}]}',1),('z','{"id":"z","title":"Secret","messages":[]}',2);
 "#).unwrap();
    db.execute(
        "UPDATE canvas_images SET settings=json_set(?1,'$.project','a')",
        [include_str!("../examples/tavern.json")],
    )
    .unwrap();
    db.execute(
        "INSERT INTO work VALUES('a','portrait-hero',?1)",
        [r#"{"source":"data:image/png;base64,AA=="}"#],
    )
    .unwrap();
    db.execute("INSERT INTO work VALUES('a','world',?1)",[r#"{"value":[{"name":"Road","type":"Character","id":"hero","image":1,"book":1,"pins":[],"links":[],"cues":[],"description":"North"}]}"#]).unwrap();
    db.execute("INSERT INTO chat_images VALUES('c','img',X'02')", [])
        .unwrap();
    crate::data::sharing::change(&store, "share").unwrap();
    let tmp = tempfile::NamedTempFile::new().unwrap();
    attach(&db, tmp.path()).unwrap();
    export(&mut db, "a").unwrap();
    assert_eq!(
        db.query_row("SELECT png FROM pkg.chat_images", [], |row| row
            .get::<_, Vec<u8>>(0))
            .unwrap(),
        vec![2]
    );
    for table in ["books", "memories", "chats", "canvas_images"] {
        assert_eq!(
            db.query_row(&format!("SELECT count(*) FROM pkg.{table}"), [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            1
        );
    }
    import(&mut db).unwrap();
    assert_eq!(db.query_row("SELECT json_array_length(data,'$.messages[0].memoryConflicts') FROM chats WHERE id NOT IN ('c','z')",[],|row|row.get::<_,i64>(0)).unwrap(),0);
    let raw: String = db
        .query_row("SELECT data FROM main.projects WHERE id!='a'", [], |r| {
            r.get(0)
        })
        .unwrap();
    let p: Value = serde_json::from_str(&raw).unwrap();
    assert_eq!(p["board"][0], "doc:3");
    assert_eq!(p["workspace"]["cover"], 2);
    assert_eq!(
        db.query_row(
            "SELECT data->>'$.value[0].image' FROM work WHERE scope!='a' AND kind='world'",
            [],
            |r| r.get::<_, i64>(0)
        )
        .unwrap(),
        2
    );
    assert_eq!(
        db.query_row(
            "SELECT count(*) FROM work WHERE scope!='a' AND kind='portrait-hero'",
            [],
            |r| r.get::<_, usize>(0)
        )
        .unwrap(),
        1
    );
    db.execute("UPDATE pkg.chats SET data='bad'", []).unwrap();
    assert!(import(&mut db).is_err());
    assert_eq!(
        db.query_row("SELECT count(*) FROM main.books", [], |r| r
            .get::<_, i64>(0))
            .unwrap(),
        3
    );
}

#[test]
fn duplicate_from_encrypted_store() {
    let dir = tempfile::tempdir().unwrap();
    let store = Store(dir.path().into());
    store.init().unwrap();
    crate::examples::install(&store).unwrap();
    crate::privacy::convert(&store, "", "project test password").unwrap();
    let mut db = store.open().unwrap();
    let id: String = db
        .query_row("SELECT id FROM projects", [], |r| r.get(0))
        .unwrap();
    db.execute("ATTACH ':memory:' AS pkg KEY ''", []).unwrap();
    export(&mut db, &id).unwrap();
    import(&mut db).unwrap();
    for table in ["canvas_images", "takes", "chats", "projects", "memories"] {
        assert_eq!(
            db.query_row(&format!("SELECT count(*) FROM main.{table}"), [], |r| r
                .get::<_, usize>(
                0
            ))
            .unwrap(),
            2
        );
    }
}
