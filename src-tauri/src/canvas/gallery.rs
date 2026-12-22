use super::Request;
use crate::store::Store;
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::Serialize;
use std::io::Cursor;
use tauri::State;

#[derive(Serialize)]
pub struct Entry {
    id: i64,
    created: i64,
    seconds: f64,
    thumbnail: String,
    request: Request,
}

// Only send small thumbnails when browsing. The original stays on disk until opened.
pub(crate) fn thumbnail(png: &[u8]) -> Result<Vec<u8>, String> {
    let mut reader = png::Decoder::new(Cursor::new(png))
        .read_info()
        .map_err(|e| e.to_string())?;
    let mut pixels = vec![0; reader.output_buffer_size().ok_or("Invalid image size")?];
    let frame = reader.next_frame(&mut pixels).map_err(|e| e.to_string())?;
    let channels = frame.color_type.samples();
    const SIDE: usize = 160;
    let mut small = Vec::with_capacity(SIDE * SIDE * channels);
    let scale = frame.width.max(frame.height) as usize;
    let w = (SIDE * frame.width as usize / scale).max(1);
    let h = (SIDE * frame.height as usize / scale).max(1);
    for y in 0..h {
        for x in 0..w {
            let offset = (y * frame.height as usize / h) * frame.line_size
                + (x * frame.width as usize / w) * channels;
            small.extend_from_slice(&pixels[offset..offset + channels]);
        }
    }
    let mut bytes = Vec::new();
    let mut encoder = png::Encoder::new(&mut bytes, w as u32, h as u32);
    encoder.set_color(frame.color_type);
    encoder
        .write_header()
        .map_err(|e| e.to_string())?
        .write_image_data(&small)
        .map_err(|e| e.to_string())?;
    Ok(bytes)
}
pub(super) fn save(
    store: &Store,
    request: &Request,
    seconds: f64,
    png: &[u8],
) -> Result<i64, String> {
    insert(store, request, seconds, png, false)
}
fn insert(
    store: &Store,
    request: &Request,
    seconds: f64,
    png: &[u8],
    favourite: bool,
) -> Result<i64, String> {
    let thumb = thumbnail(png)?;
    let settings = serde_json::to_string(request).map_err(|e| e.to_string())?;
    let mut db = store.open()?;
    let tx = db.transaction().map_err(|e| e.to_string())?;
    tx.execute("INSERT INTO canvas_images(created,seconds,settings,thumbnail,png,favourite) VALUES (unixepoch('subsec')*1000,?1,?2,?3,?4,?5)",rusqlite::params![seconds,settings,thumb,png,favourite]).map_err(|e|e.to_string())?;
    let id = tx.last_insert_rowid();
    if !favourite {
        crate::retention::Library::Canvas.prune(&tx)?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(id)
}
#[tauri::command]
pub async fn keep_map(
    store: State<'_, Store>,
    mut request: Request,
    data: String,
) -> Result<i64, String> {
    if data.len() > 8_000_000
        || request.prompt.len() > 4096
        || request.description.as_ref().is_some_and(|s| s.len() > 4096)
    {
        return Err("Map is too large.".into());
    }
    let png = super::pixels(STANDARD.decode(data).map_err(|_| "Invalid map image.")?)?;
    request.model_name = Some("Map renderer".into());
    insert(&store, &request, 0.0, &png, true)
}
fn list(store: &Store, limit: Option<u32>) -> Result<Vec<Entry>, String> {
    let db = store.open()?;
    let mut stmt = db
        .prepare("SELECT id,created,seconds,settings,thumbnail FROM canvas_images ORDER BY id DESC LIMIT ?1")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([limit.map(i64::from).unwrap_or(-1)], |r| {
            Ok((
                r.get(0)?,
                r.get(1)?,
                r.get(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, Vec<u8>>(4)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    rows.map(|row| {
        let (id, created, seconds, json, thumb) = row.map_err(|e| e.to_string())?;
        Ok(Entry {
            id,
            created,
            seconds,
            thumbnail: STANDARD.encode(thumb),
            request: serde_json::from_str(&json).map_err(|e| e.to_string())?,
        })
    })
    .collect()
}
pub(crate) fn read(store: &Store, id: i64) -> Result<Vec<u8>, String> {
    store
        .open()?
        .query_row(
            "SELECT png FROM resolved_canvas_images WHERE id=?1",
            [id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn canvas_history(
    store: State<'_, Store>,
    limit: Option<u32>,
) -> Result<Vec<Entry>, String> {
    list(&store, limit)
}
#[tauri::command]
pub async fn canvas_image(store: State<'_, Store>, id: i64) -> Result<String, String> {
    Ok(STANDARD.encode(read(&store, id)?))
}
#[tauri::command]
pub async fn canvas_delete(store: State<'_, Store>, id: i64) -> Result<(), String> {
    store
        .open()?
        .execute("DELETE FROM canvas_images WHERE id=?1", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn round_trip() {
        let tmp = tempfile::tempdir().unwrap();
        let db = Store(tmp.path().to_owned());
        db.init().unwrap();
        let mut png = Vec::new();
        let mut encoder = png::Encoder::new(&mut png, 512, 512);
        encoder.set_color(png::ColorType::Rgb);
        encoder
            .write_header()
            .unwrap()
            .write_image_data(&vec![171; 512 * 512 * 3])
            .unwrap();
        let mut request:Request=serde_json::from_value(serde_json::json!({"variant":"dreamshaper","checkpoint":"sd15-oak","community":"addon-ink","prompt":"lamp, soft lighting","description":"lamp","preset":"Fantasy illustration","seed":42})).unwrap();
        for seed in 1..=21 {
            request.seed = seed;
            save(&db, &request, 3.0, &png).unwrap();
        }
        let entries = list(&db, None).unwrap();
        assert_eq!(entries.len(), 20);
        assert_eq!(entries[0].request.seed, 21);
        assert_eq!(entries[0].request.community.as_deref(), Some("addon-ink"));
        assert_eq!(entries[0].request.description.as_deref(), Some("lamp"));
        assert_eq!(entries[0].request.checkpoint.as_deref(), Some("sd15-oak"));
        assert!(read(&db, 1).is_err());
        assert_eq!(read(&db, 2).unwrap(), png);
        let saved = insert(&db, &request, 0.0, &png, true).unwrap();
        assert_eq!(list(&db, None).unwrap().len(), 21);
        assert!(db
            .open()
            .unwrap()
            .query_row(
                "SELECT favourite FROM canvas_images WHERE id=?1",
                [saved],
                |row| row.get::<_, bool>(0)
            )
            .unwrap());
        let small = STANDARD.decode(&entries[0].thumbnail).unwrap();
        assert_eq!(
            png::Decoder::new(Cursor::new(small))
                .read_info()
                .unwrap()
                .info()
                .size(),
            (160, 160)
        );
    }
}
