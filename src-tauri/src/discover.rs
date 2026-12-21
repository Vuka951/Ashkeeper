use crate::store::Store;
use serde_json::{json, Value};
use tauri::State;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn find(store: &Store, query: &str, sources: &[String]) -> Result<Vec<Value>, String> {
    let db = store.open()?;
    let mut results = vec![];
    let needle = query.trim().to_lowercase();
    if needle.is_empty() {
        return Ok(results);
    }
    for (category,sql) in [
 ("Chats","SELECT c.title, json_extract(c.data,'$.messages['||s.position||'].content'),c.id,s.position FROM chat_search s JOIN (SELECT id,data,data->>'title' title FROM chats WHERE id NOT IN (SELECT id FROM chat_trash)) c ON c.id=s.chat"),
 ("Documents","SELECT b.shelf||' / '||b.name||' #'||p.part,p.content,cast(b.id AS TEXT),p.part FROM passages p JOIN books b ON p.book=b.id"),
 ("Projects","SELECT data->>'name', coalesce(data->>'notes','')||char(10)||coalesce(data->>'prompts',''),id,NULL FROM projects UNION ALL SELECT data->>'title',data->>'text',project,NULL FROM pages"),
 ("Memories","SELECT coalesce(p.data->>'name','Global'),m.text,cast(m.id AS TEXT),NULL FROM memories m LEFT JOIN projects p ON p.id=m.project LEFT JOIN memory_tags t ON t.id=m.id WHERE t.expires IS NULL OR t.expires>unixepoch()"),
 ("Cinders","SELECT item.value->>'name',item.value->>'instruction',item.value->>'id',NULL FROM collections,json_each(data) item WHERE name='cinders'"),
 ("Canvas","SELECT 'Image '||id, settings->>'prompt',cast(id AS TEXT),NULL FROM canvas_images"),
 ("Studio","SELECT 'Recording '||id, settings->>'prompt',cast(id AS TEXT),NULL FROM takes")]{
 if !sources.iter().any(|s|s==category){continue}
 let mut st=db.prepare(sql).map_err(err)?;
 let mut rows=st.query([]).map_err(err)?;
 let mut count=0;
 while let Some(row)=rows.next().map_err(err)?{
 let title:String=row.get(0).map_err(err)?;
 let text:Option<String>=row.get(1).map_err(err)?;
 let body=text.unwrap_or_default();
 let lower=body.to_lowercase();
 let pos=lower.find(&needle);
 if pos.is_none()&&!title.to_lowercase().contains(&needle){continue}
 let start=lower[..pos.unwrap_or_default()].chars().count().saturating_sub(100);
 results.push(json!({"category":category,"title":title,"source":row.get::<_,Option<String>>(2).map_err(err)?,"part":row.get::<_,Option<usize>>(3).map_err(err)?,"text":body.chars().skip(start).take(550).collect::<String>()}));
 count+=1;if count==12{break}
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
#[tauri::command]
pub async fn semantic(
    store: State<'_, Store>,
    query: String,
    sources: Vec<String>,
) -> Result<Vec<Value>, String> {
    let mut rows = Vec::new();
    {
        let db = store.open()?;
        for (category,sql) in [
 ("Chats","SELECT c.id,c.title,s.position,s.body FROM chat_search s JOIN chat_list c ON c.id=s.chat WHERE c.id NOT IN(SELECT id FROM chat_trash) ORDER BY c.updated DESC,s.position DESC LIMIT 40"),
 ("Projects","SELECT project,data->>'title',0,data->>'text' FROM pages ORDER BY rowid DESC LIMIT 40")]{
 if !sources.iter().any(|s|s==category){continue}
 let mut st=db.prepare(sql).map_err(err)?;
 let items=st.query_map([],|r|Ok(json!({"category":category,"source":r.get::<_,String>(0)?,"title":r.get::<_,String>(1)?,"part":r.get::<_,usize>(2)?,"text":r.get::<_,String>(3)?.chars().take(400).collect::<String>()}))).map_err(err)?;
 rows.extend(items.collect::<rusqlite::Result<Vec<_>>>().map_err(err)?)
 }
    }
    if rows.is_empty() {
        return Err("Select Chats or Projects with indexed text.".into());
    }
    let enc = crate::library::encoder(&store).await?;
    let q = enc
        .encode(&format!(
            "Instruct: Find text answering the question\nQuery: {}",
            query.chars().take(350).collect::<String>()
        ))
        .await?;
    let mut ranked = Vec::new();
    for row in rows {
        let text = row["text"].as_str().unwrap_or_default();
        if text.trim().is_empty() {
            continue;
        }
        let v = enc.encode(text).await?;
        let score = v.iter().zip(&q).map(|(x, y)| x * y).sum::<f32>();
        ranked.push((score, row))
    }
    ranked.sort_by(|a, b| b.0.total_cmp(&a.0));
    Ok(ranked.into_iter().take(12).map(|(_, v)| v).collect())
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
