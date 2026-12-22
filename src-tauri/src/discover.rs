use crate::store::Store;
use serde_json::{json, Value};
use tauri::State;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn search_sources() -> [(&'static str, &'static str); 7] {
    [
 ("Chats","SELECT c.title, json_extract(c.data,'$.messages['||s.position||'].content'),c.id,s.position FROM chat_search s JOIN (SELECT id,data,data->>'title' title FROM chats WHERE id NOT IN (SELECT id FROM chat_trash)) c ON c.id=s.chat"),
 ("Documents","SELECT b.shelf||' / '||b.name||' #'||p.part,p.content,cast(b.id AS TEXT),p.part FROM passages p JOIN books b ON p.book=b.id"),
 ("Projects","SELECT data->>'name', coalesce(data->>'notes','')||char(10)||coalesce(data->>'prompts',''),id,NULL FROM projects UNION ALL SELECT data->>'title',data->>'text',project,NULL FROM pages UNION ALL SELECT item.value->>'name', coalesce(item.value->>'description','')||char(10)||coalesce(item.value->>'detail',''),w.scope,NULL FROM work w,json_each(w.data,'$.value') item WHERE w.kind='world'"),
 ("Memories","SELECT coalesce(p.data->>'name','Global'),m.text,cast(m.id AS TEXT),NULL FROM memories m LEFT JOIN projects p ON p.id=m.project LEFT JOIN memory_tags t ON t.id=m.id WHERE t.expires IS NULL OR t.expires>unixepoch()"),
 ("Cinders","SELECT item.value->>'name',item.value->>'instruction',item.value->>'id',NULL FROM collections,json_each(data) item WHERE name='cinders'"),
 ("Canvas","SELECT 'Image '||id, settings->>'prompt',cast(id AS TEXT),NULL FROM canvas_images"),
 ("Studio","SELECT 'Recording '||id, settings->>'prompt',cast(id AS TEXT),NULL FROM takes")]
}
fn find(store: &Store, query: &str, sources: &[String]) -> Result<Vec<Value>, String> {
    let db = store.open()?;
    let mut results = vec![];
    let needle = query.trim().to_lowercase();
    if needle.is_empty() {
        return Ok(results);
    }
    for (category, sql) in search_sources() {
        if !sources.iter().any(|s| s == category) {
            continue;
        }
        let mut st = db.prepare(sql).map_err(err)?;
        let mut rows = st.query([]).map_err(err)?;
        let mut count = 0;
        while let Some(row) = rows.next().map_err(err)? {
            let title: String = row.get(0).map_err(err)?;
            let text: Option<String> = row.get(1).map_err(err)?;
            let body = text.unwrap_or_default();
            let lower = body.to_lowercase();
            let pos = lower.find(&needle);
            if pos.is_none() && !title.to_lowercase().contains(&needle) {
                continue;
            }
            let start = lower[..pos.unwrap_or_default()]
                .chars()
                .count()
                .saturating_sub(100);
            results.push(json!({"category":category,"title":title,"source":row.get::<_,Option<String>>(2).map_err(err)?,"part":row.get::<_,Option<usize>>(3).map_err(err)?,"text":body.chars().skip(start).take(550).collect::<String>()}));
            count += 1;
            if count == 12 {
                break;
            }
        }
    }
    Ok(results)
}
#[tauri::command]
pub async fn discover(
    store: State<'_, Store>,
    query: String,
    sources: Vec<String>,
) -> Result<Vec<Value>, String> {
    let s = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || find(&s, &query, &sources))
        .await
        .map_err(err)?
}
#[tauri::command]
pub fn branches(store: State<Store>) -> Result<Vec<Value>, String> {
    let db = store.open()?;
    let mut st=db.prepare("SELECT id,data->>'$.messages[0].parent',data->>'$.messages[0].branchAt',data->>'$.messages[0].preferences.folder' FROM chats WHERE id NOT IN (SELECT id FROM chat_trash)").map_err(err)?;
    let rows=st.query_map([],|r|Ok(json!({"id":r.get::<_,String>(0)?,"parent":r.get::<_,Option<String>>(1)?,"at":r.get::<_,Option<i64>>(2)?,"folder":r.get::<_,Option<String>>(3)?}))).map_err(err)?;
    rows.collect::<Result<_, _>>().map_err(err)
}
fn passages(
    store: &Store,
    sources: &[String],
    scope: Option<&str>,
) -> Result<Vec<(Value, String)>, String> {
    use sha2::{Digest, Sha256};
    let db = store.open()?;
    let mut rows = Vec::new();
    for (category, sql) in search_sources() {
        if !sources.iter().any(|s| s == category) {
            continue;
        }
        let sql = if scope.is_some() {
            match category{
                "Projects"=>"SELECT data->>'title',data->>'text',project,NULL FROM pages WHERE project=?1 UNION ALL SELECT item.value->>'name',coalesce(item.value->>'description','')||char(10)||coalesce(item.value->>'detail','')||char(10)||coalesce(item.value->>'fields',''),w.scope,NULL FROM work w,json_each(w.data,'$.value') item WHERE w.kind='world' AND w.scope=?1",
                "Chats"=>"SELECT c.title, json_extract(c.data,'$.messages['||s.position||'].content'),c.id,s.position FROM chat_search s JOIN (SELECT id,data,data->>'title' title FROM chats WHERE data->>'project'=?1 AND id NOT IN(SELECT id FROM chat_trash)) c ON c.id=s.chat",
                "Canvas"=>"SELECT 'Image '||id, settings->>'prompt',cast(id AS TEXT),NULL FROM canvas_images WHERE settings->>'project'=?1",
                "Studio"=>"SELECT 'Recording '||id, settings->>'prompt',cast(id AS TEXT),NULL FROM takes WHERE settings->>'project'=?1",
                _=>continue
            }
        } else {
            sql
        };
        let mut st = db.prepare(sql).map_err(err)?;
        let mut list = st.query(rusqlite::params_from_iter(scope)).map_err(err)?;
        while let Some(row) = list.next().map_err(err)? {
            let title: String = row.get(0).map_err(err)?;
            let body: Option<String> = row.get(1).map_err(err)?;
            let text = body.unwrap_or_default();
            let source: Option<String> = row.get(2).map_err(err)?;
            let part: Option<usize> = row.get(3).map_err(err)?;
            let chars = text.chars().collect::<Vec<_>>();
            for chunk in chars.chunks(900) {
                let excerpt = chunk.iter().collect::<String>();
                if excerpt.trim().is_empty() {
                    continue;
                }
                let digest = format!("{:x}", Sha256::digest(excerpt.as_bytes()));
                rows.push((json!({"category":category,"title":title,"source":source,"part":part,"text":excerpt}),digest));
            }
        }
    }
    Ok(rows)
}
#[tauri::command]
pub async fn semantic(
    store: State<'_, Store>,
    query: String,
    sources: Vec<String>,
    progress: tauri::ipc::Channel<(usize, usize)>,
    scope: Option<String>,
) -> Result<Vec<Value>, String> {
    use rusqlite::OptionalExtension;
    let root = Store(store.0.clone());
    let rows =
        tauri::async_runtime::spawn_blocking(move || passages(&root, &sources, scope.as_deref()))
            .await
            .map_err(err)??;
    if rows.is_empty() {
        return Ok(vec![]);
    }
    let enc = crate::library::encoder(&store).await?;
    let q = enc
        .encode(&format!(
            "Instruct: Find text answering the question\nQuery: {}",
            query.chars().take(350).collect::<String>()
        ))
        .await?;
    let db = store.open()?;
    let mut ranked = Vec::new();
    let total = rows.len();
    for (i, (row, key)) in rows.into_iter().enumerate() {
        if progress.send((i, total)).is_err() {
            return Err("Search stopped".into());
        }
        let old = db
            .query_row(
                "SELECT embedding FROM search_vectors WHERE digest=?1",
                [&key],
                |r| r.get::<_, Vec<u8>>(0),
            )
            .optional()
            .map_err(err)?;
        let v = if let Some(bytes) = old.filter(|v| v.len() == 4 * q.len()) {
            bytes
                .as_chunks::<4>()
                .0
                .iter()
                .map(|p| f32::from_le_bytes(*p))
                .collect()
        } else {
            let v = enc.encode(row["text"].as_str().unwrap_or_default()).await?;
            let bytes = v.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<_>>();
            db.execute(
                "INSERT OR REPLACE INTO search_vectors VALUES(?1,?2)",
                rusqlite::params![key, bytes],
            )
            .map_err(err)?;
            v
        };
        let score = v.iter().zip(&q).map(|(x, y)| x * y).sum::<f32>();
        ranked.push((score, row));
        if ranked.len() > 24 {
            ranked.sort_by(|a, b| b.0.total_cmp(&a.0));
            ranked.truncate(12)
        }
    }
    ranked.sort_by(|a, b| b.0.total_cmp(&a.0));
    Ok(ranked.into_iter().take(12).map(|(_, v)| v).collect())
}
#[test]
fn scoped_passages() {
    let tmp = tempfile::tempdir().unwrap();
    let s = Store(tmp.path().into());
    s.init().unwrap();
    let db = s.open().unwrap();
    for scope in ["mine", "other"] {
        db.execute(
            "INSERT INTO work VALUES(?1,'world',?2)",
            rusqlite::params![
                scope,
                json!({"value":[{"name":"Dwarf","detail":scope,"notes":"hidden"}]}).to_string()
            ],
        )
        .unwrap();
    }
    let rows = passages(
        &s,
        &[
            "Projects".into(),
            "Chats".into(),
            "Studio".into(),
            "Canvas".into(),
        ],
        Some("mine"),
    )
    .unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].0["text"].as_str().unwrap().trim(), "mine");
}
#[test]
fn full_history() {
    let dir = tempfile::tempdir().unwrap();
    let store = Store(dir.path().into());
    store.init().unwrap();
    let db = store.open().unwrap();
    for i in 0..45 {
        db.execute(
            "INSERT INTO pages VALUES('example',?1,?2)",
            rusqlite::params![
                i,
                json!({"title":"Note","text":"z".repeat(950)}).to_string()
            ],
        )
        .unwrap();
    }
    assert_eq!(
        passages(&store, &["Projects".into()], None).unwrap().len(),
        90
    );
    assert!(passages(&store, &["Chats".into()], None)
        .unwrap()
        .is_empty());
}

#[test]
fn respects_selection() {
    let d = tempfile::tempdir().unwrap();
    let s = Store(d.path().into());
    s.init().unwrap();
    crate::examples::install(&s).unwrap();
    let sources = [
        "Chats",
        "Projects",
        "Documents",
        "Studio",
        "Canvas",
        "Cinders",
        "Memories",
    ]
    .map(String::from);
    let result = find(&s, "pine needle", &sources).unwrap();
    assert!(result
        .iter()
        .any(|h| h["category"] == "Chats" && h["source"].is_string() && h["part"].is_number()));
    s.open()
        .unwrap()
        .execute(
            "INSERT INTO pages VALUES('a','b',?1)",
            [r#"{"title":"Map","text":"Woodland"}"#],
        )
        .unwrap();
    assert_eq!(
        find(&s, "Woodland", &["Projects".into()]).unwrap()[0]["source"],
        "a"
    );
    assert!(find(&s, "tavern", &[]).unwrap().is_empty());
}
