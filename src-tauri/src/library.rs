use crate::{
    engine::{Encoder, Engine},
    store::Store,
};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use tauri::{ipc::Channel, State};

#[derive(Deserialize)]
pub struct Page {
    page: Option<usize>,
    text: String,
}
#[derive(Serialize)]
pub struct Book {
    id: i64,
    name: String,
    shelf: String,
    parts: usize,
    digest: Option<String>,
}
#[derive(Serialize)]
pub struct Shelves {
    installed: bool,
    books: Vec<Book>,
}
#[derive(Serialize)]
pub struct Hit {
    book: i64,
    name: String,
    shelf: String,
    part: usize,
    page: Option<usize>,
    text: String,
}

fn split(pages: Vec<Page>) -> Result<Vec<Page>, String> {
    let mut chunks = Vec::new();
    for Page { page, text } in pages {
        let mut rest = text.trim();
        while !rest.is_empty() {
            // A byte ceiling also bounds byte-fallback tokens for code and non-Latin text.
            let mut n = rest.len().min(440);
            while !rest.is_char_boundary(n) {
                n -= 1
            }
            if n < rest.len() {
                if let Some(i) = rest[..n].rfind(char::is_whitespace).filter(|i| *i > 300) {
                    n = i
                }
            }
            chunks.push(Page {
                page,
                text: rest[..n].trim().to_owned(),
            });
            if chunks.len() > 4000 {
                return Err(
                    "Split this document into smaller files. Each can hold 4,000 passages.".into(),
                );
            }
            if n == rest.len() {
                break;
            }
            let overlap = rest[..n]
                .char_indices()
                .find(|(i, c)| *i >= n - 55 && c.is_whitespace())
                .map_or(n, |(i, _)| i);
            rest = rest[overlap..].trim_start();
        }
    }
    if chunks.is_empty() {
        return Err("No readable passages.".into());
    }
    Ok(chunks)
}
fn err(e: rusqlite::Error) -> String {
    e.to_string()
}
fn path(s: &Store) -> std::path::PathBuf {
    s.0.join("library").join(FILE)
}
#[tauri::command]
pub fn shelves(store: State<Store>) -> Result<Shelves, String> {
    let db = store.open()?;
    let mut q=db.prepare("SELECT b.id,b.name,b.shelf,count(*),f.digest FROM books b JOIN passages p ON p.book=b.id LEFT JOIN fingerprints f ON f.book=b.id GROUP BY b.id ORDER BY b.shelf,b.name").map_err(err)?;
    let books = q
        .query_map([], |r| {
            Ok(Book {
                id: r.get(0)?,
                name: r.get(1)?,
                shelf: r.get(2)?,
                parts: r.get(3)?,
                digest: r.get(4)?,
            })
        })
        .map_err(err)?
        .collect::<Result<_, _>>()
        .map_err(err)?;
    Ok(Shelves {
        books,
        installed: path(&store).is_file(),
    })
}
#[tauri::command]
pub async fn install_encoder(
    store: State<'_, Store>,
    progress: Channel<u64>,
) -> Result<(), String> {
    crate::models::download_file(store.0.join("library"), FILE, URL, SHA, SIZE, progress)
        .await
        .map(|_| ())
}
fn remove(s: &Store, id: i64) -> Result<(), String> {
    let mut db = s.open()?;
    let tx = db.transaction().map_err(err)?;
    tx.execute("DELETE FROM passages WHERE book=?1", [id])
        .map_err(err)?;
    tx.execute("DELETE FROM books WHERE id=?1", [id])
        .map_err(err)?;
    tx.commit().map_err(err)
}
#[tauri::command]
pub fn remove_document(store: State<Store>, id: i64) -> Result<(), String> {
    remove(&store, id)
}
pub(crate) const FILE: &str = "Qwen3-Embedding-0.6B-Q8_0.gguf";
const SHA: &str = "06507c7b42688469c4e7298b0a1e16deff06caf291cf0a5b278c308249c3e439";
const SIZE: u64 = 639150592;
const URL:&str="https://huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF/resolve/370f27d7550e0def9b39c1f16d3fbaa13aa67728/Qwen3-Embedding-0.6B-Q8_0.gguf";

pub(crate) async fn encoder(s: &Store) -> Result<Encoder, String> {
    let p = path(s);
    if !p.is_file() {
        return Err("Download the search model in Library first.".into());
    }
    Encoder::load(p, "last").await
}
async fn index(
    s: &Store,
    name: &str,
    shelf: &str,
    pages: Vec<Page>,
    replace: Option<i64>,
    digest: Option<String>,
    progress: impl Fn(usize, usize),
) -> Result<i64, String> {
    if name.trim().is_empty() || shelf.trim().is_empty() {
        return Err("Choose a collection and file name.".into());
    }
    let duplicate="This collection already has a file with that name. Use Replace on the existing document or choose another collection.";
    if replace.is_none()
        && s.open()?
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM books WHERE name=?1 AND shelf=?2)",
                params![name, shelf],
                |r| r.get::<_, bool>(0),
            )
            .map_err(err)?
    {
        return Err(duplicate.into());
    }
    let chunks = split(pages)?;
    let enc = encoder(s).await?;
    let mut vectors = Vec::new();
    for (i, c) in chunks.iter().enumerate() {
        vectors.push(
            enc.encode(&c.text)
                .await?
                .into_iter()
                .flat_map(f32::to_le_bytes)
                .collect::<Vec<_>>(),
        );
        progress(i + 1, chunks.len());
    }
    let mut db = s.open()?;
    let tx = db.transaction().map_err(err)?;
    // Keep the old index available until all replacement vectors are ready.
    let id = if let Some(id) = replace {
        if !tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM books WHERE id=?1 AND name=?2 AND shelf=?3)",
                params![id, name, shelf],
                |r| r.get::<_, bool>(0),
            )
            .map_err(err)?
        {
            return Err(
                "Select the updated file with the same name as the original document.".into(),
            );
        }
        tx.execute("INSERT INTO revisions(kind,owner,at,data) SELECT 'book',?1,unixepoch(),json_group_array(content) FROM (SELECT content FROM passages WHERE book=?1 ORDER BY part)",[id]).map_err(err)?;
        tx.execute("DELETE FROM passages WHERE book=?1", [id])
            .map_err(err)?;
        id
    } else {
        tx.execute(
            "INSERT INTO books(name,shelf) VALUES(?1,?2)",
            params![name, shelf],
        )
        .map_err(err)?;
        tx.last_insert_rowid()
    };
    if let Some(hash) = digest {
        tx.execute(
            "INSERT OR REPLACE INTO fingerprints VALUES(?1,?2)",
            params![id, hash],
        )
        .map_err(err)?;
    } else {
        tx.execute("DELETE FROM fingerprints WHERE book=?1", [id])
            .map_err(err)?;
    }
    for (i, (c, v)) in chunks.into_iter().zip(vectors).enumerate() {
        tx.execute(
            "INSERT INTO passages(book,part,page,content,vector) VALUES(?1,?2,?3,?4,?5)",
            params![id, i + 1, c.page, c.text, v],
        )
        .map_err(err)?;
    }
    tx.commit().map_err(err)?;
    Ok(id)
}
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn import_document(
    store: State<'_, Store>,
    engine: State<'_, Engine>,
    name: String,
    shelf: String,
    pages: Vec<Page>,
    replace: Option<i64>,
    digest: Option<String>,
    progress: Channel<(usize, usize)>,
) -> Result<i64, String> {
    engine
        .with_canvas(index(
            &store,
            &name,
            &shelf,
            pages,
            replace,
            digest,
            |n, total| {
                let _ = progress.send((n, total));
            },
        ))
        .await?
        .ok_or("Import stopped.".into())
}
#[tauri::command]
pub fn read_passages(store: State<Store>, book: i64) -> Result<Vec<Hit>, String> {
    let db = store.open()?;
    let mut q=db.prepare("SELECT b.name,b.shelf,p.part,p.page,p.content FROM books b JOIN passages p ON p.book=b.id WHERE b.id=?1 ORDER BY p.part").map_err(err)?;
    let items = q
        .query_map([book], |r| {
            Ok(Hit {
                book,
                name: r.get(0)?,
                shelf: r.get(1)?,
                part: r.get(2)?,
                page: r.get(3)?,
                text: r.get(4)?,
            })
        })
        .map_err(err)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(err)?;
    Ok(items)
}
fn rank(s: &Store, ids: &[i64], v: &[f32], query: &str) -> Result<Vec<Hit>, String> {
    let db = s.open()?;
    let mut stmt=db.prepare("SELECT b.name,b.shelf,p.part,p.page,p.content,p.vector FROM passages p JOIN books b ON p.book=b.id WHERE b.id=?1").map_err(err)?;
    let mut best: Vec<(f32, Hit)> = Vec::new();
    let phrase = query.trim().to_lowercase();
    let terms: std::collections::HashSet<_> = phrase
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.chars().count() > 2)
        .take(32)
        .collect();
    for id in ids {
        let mut rows = stmt.query([id]).map_err(err)?;
        let mut found = false;
        while let Some(row) = rows.next().map_err(err)? {
            found = true;
            let bytes = row
                .get_ref(5)
                .map_err(err)?
                .as_blob()
                .map_err(|e| e.to_string())?;
            if bytes.len() != v.len() * 4 {
                return Err("This document needs to be imported again.".into());
            }
            let text: String = row.get(4).map_err(err)?;
            let mut score = bytes
                .as_chunks::<4>()
                .0
                .iter()
                .zip(v)
                .map(|(x, y)| f32::from_le_bytes(*x) * y)
                .sum::<f32>();
            let lower = text.to_lowercase();
            let matched: std::collections::HashSet<_> = lower
                .split(|c: char| !c.is_alphanumeric())
                .filter(|t| terms.contains(t))
                .collect();
            if !terms.is_empty() {
                score += 0.28 * matched.len() as f32 / terms.len() as f32;
            }
            if phrase.len() >= 3 && lower.contains(&phrase) {
                score += 1.0
            }
            if best.len() < 32 || score > best.last().unwrap().0 {
                best.push((
                    score,
                    Hit {
                        book: *id,
                        name: row.get(0).map_err(err)?,
                        shelf: row.get(1).map_err(err)?,
                        part: row.get(2).map_err(err)?,
                        page: row.get(3).map_err(err)?,
                        text,
                    },
                ));
                best.sort_by(|a, b| b.0.total_cmp(&a.0));
                best.truncate(32);
            }
        }
        if !found {
            return Err("A document was removed. Select your sources again in Library.".into());
        }
    }
    let mut out = vec![];
    let mut seen = std::collections::HashSet::new();
    while !best.is_empty() && out.len() < 8 {
        let mut highest = f32::NEG_INFINITY;
        let mut pick = 0;
        for (i, (score, hit)) in best.iter().enumerate() {
            let adjusted = score - if seen.contains(&hit.book) { 0.08 } else { 0. };
            if adjusted > highest {
                highest = adjusted;
                pick = i
            }
        }
        let (score, hit) = best.remove(pick);
        if score < 0.05 || out.iter().any(|other: &Hit| other.text == hit.text) {
            continue;
        }
        seen.insert(hit.book);
        out.push(hit);
    }
    Ok(out)
}
async fn search(s: &Store, ids: &[i64], query: &str) -> Result<Vec<Hit>, String> {
    if ids.is_empty() || query.trim().is_empty() {
        return Err("Select documents and enter a question.".into());
    }
    let enc = encoder(s).await?;
    let mut end = query.len().min(400);
    while !query.is_char_boundary(end) {
        end -= 1
    }
    let v=enc.encode(&format!("Instruct: Given a question, retrieve relevant passages that answer the question\nQuery: {}",&query[..end])).await?;
    rank(s, ids, &v, query)
}
#[tauri::command]
pub async fn search_library(
    store: State<'_, Store>,
    engine: State<'_, Engine>,
    ids: Vec<i64>,
    query: String,
) -> Result<Vec<Hit>, String> {
    engine
        .with_canvas(search(&store, &ids, &query))
        .await?
        .ok_or("Search stopped.".into())
}

pub async fn example(store: &Store) -> Result<(), String> {
    let enc = encoder(store).await?;
    let query=enc.encode("Instruct: Given a question, retrieve relevant passages that answer the question\nQuery: Where can I borrow a novel?").await?;
    let score = |v: Vec<f32>| query.iter().zip(v).map(|(x, y)| x * y).sum::<f32>();
    let book = score(
        enc.encode("The public library lends books to readers.")
            .await?,
    );
    let train = score(
        enc.encode("The last train leaves the station at midnight.")
            .await?,
    );
    if book <= train {
        return Err("Search ranked the wrong passage first.".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn page(n: usize, t: &str) -> Page {
        Page {
            page: Some(n),
            text: t.into(),
        }
    }
    #[tokio::test]
    #[ignore = "requires local Qwen3 embedding model"]
    async fn guide_search() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store(dir.path().into());
        s.init().unwrap();
        crate::examples::install(&s).unwrap();
        std::fs::create_dir(s.0.join("library")).unwrap();
        std::fs::hard_link(std::env::var("LIBRARY_MODEL").unwrap(), path(&s)).unwrap();
        let hits = search(&s, &[1], "How do I talk instead of typing?")
            .await
            .unwrap();
        assert!(hits.iter().take(4).any(|h| h.text.contains("Whisper")));
    }
    #[test]
    fn boundaries() {
        let c = split(vec![page(1, &"🌲".repeat(300)), page(4, "last")]).unwrap();
        assert!(c.iter().all(|p| p.text.len() <= 440));
        assert_eq!(c.last().unwrap().page, Some(4));
        assert_eq!(c.len(), 4);
    }
    #[tokio::test]
    #[ignore = "uses the local Qwen3 embedding model"]
    async fn local_library() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store(dir.path().into());
        s.init().unwrap();
        std::fs::create_dir(s.0.join("library")).unwrap();
        std::fs::hard_link(std::env::var("LIBRARY_MODEL").unwrap(), path(&s)).unwrap();
        let id = index(
            &s,
            "guide.pdf",
            "Rules",
            vec![
                page(1, "The crypt opens when the bronze bell rings twice."),
                page(6, "Resting at an inn restores six hit points at dawn."),
                page(9, &"Potion brewing costs silver. ".repeat(30)),
            ],
            None,
            None,
            |_, _| {},
        )
        .await
        .unwrap();
        let other = index(
            &s,
            "guide.pdf",
            "Other",
            vec![page(2, "How do I heal overnight?")],
            None,
            None,
            |_, _| {},
        )
        .await
        .unwrap();
        let hits = search(&s, &[id], "How do I heal overnight?").await.unwrap();
        assert_eq!(hits[0].page, Some(6));
        assert!(hits.iter().all(|h| h.shelf == "Rules"));
        assert_eq!(
            search(&s, &[id, other], "How do I heal overnight?")
                .await
                .unwrap()[0]
                .page,
            Some(2)
        );
        let replacement = index(
            &s,
            "guide.pdf",
            "Rules",
            vec![page(8, "Resting restores ten hit points.")],
            Some(id),
            None,
            |_, _| {},
        )
        .await
        .unwrap();
        assert_eq!(id, replacement);
        assert_eq!(search(&s, &[id], "Resting").await.unwrap()[0].page, Some(8));
        remove(&s, id).unwrap();
        assert!(rank(&s, &[id], &[], "test").is_err());
    }
}
