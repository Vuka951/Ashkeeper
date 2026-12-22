use super::{checked_copy, err, BROWSED};
use crate::{canvas, store::Store, studio};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::State;

// Keep media out of IPC until the user actually opens the recovered favourite.
pub(super) fn catalog(db: &Connection) -> Result<Vec<Value>, String> {
    let mut entries = Vec::new();
    for (table, col, kind) in [("canvas_images", "png", "image"), ("takes", "wav", "audio")] {
        let mut stmt=db.prepare(&format!("SELECT id, length({col}), CASE WHEN json_valid(settings) THEN substr(coalesce(settings->>'description',settings->>'prompt',''),1,120) ELSE '' END FROM copy.{table} ORDER BY id DESC")).map_err(err)?;
        let rows=stmt.query_map([],|r|Ok(json!({"kind":kind,"id":r.get::<_,i64>(0)?,"bytes":r.get::<_,i64>(1)?,"title":r.get::<_,String>(2)?}))).map_err(err)?;
        for row in rows {
            entries.push(row.map_err(err)?);
        }
    }
    Ok(entries)
}
fn copy_favourite(db: &mut Connection, kind: &str, id: i64) -> Result<bool, String> {
    let (table, col, limit) = match kind {
        "image" => ("canvas_images", "png", 8_000_000),
        "audio" => ("takes", "wav", 44 + 360 * 176400),
        _ => return Err("Select an image or recording.".into()),
    };
    let tx = db.transaction().map_err(err)?;
    let (raw,bytes):(String,Vec<u8>)=tx.query_row(&format!("SELECT settings,{col} FROM copy.{table} WHERE id=?1 AND length(settings)<=65536 AND length({col}) BETWEEN 1 AND ?2"),params![id,limit],|r|Ok((r.get(0)?,r.get(1)?))).map_err(|_|"Missing or oversized backup item.")?;
    let mut settings: Value = serde_json::from_str(&raw).map_err(err)?;
    settings
        .as_object_mut()
        .ok_or("Invalid media settings.")?
        .remove("project");
    if settings["prompt"]
        .as_str()
        .is_none_or(|s| s.len() > 4096 || s.trim().is_empty())
    {
        return Err("Missing or invalid media description.".into());
    }
    let (settings, data, thumb) = if kind == "image" {
        let request: canvas::Request = serde_json::from_value(settings).map_err(err)?;
        let data = canvas::pixels(bytes)?;
        let thumbnail = canvas::gallery::thumbnail(&data)?;
        (
            serde_json::to_string(&request).map_err(err)?,
            data,
            Some(thumbnail),
        )
    } else {
        let seconds = settings["seconds"]
            .as_u64()
            .filter(|n| (1..=360).contains(n))
            .ok_or("Invalid recording duration.")?;
        let size = (seconds * 176400) as u32;
        if bytes.len() != 44 + size as usize
            || &bytes[..4] != b"RIFF"
            || bytes[4..8] != (size + 36).to_le_bytes()
            || &bytes[8..20] != b"WAVEfmt \x10\0\0\0"
            || bytes[20..24] != [1, 0, 2, 0]
            || bytes[24..28] != 44_100u32.to_le_bytes()
            || bytes[28..32] != 176_400u32.to_le_bytes()
            || bytes[32..36] != [4, 0, 16, 0]
            || &bytes[36..40] != b"data"
            || bytes[40..44] != size.to_le_bytes()
        {
            return Err("Damaged or unsupported backup recording.".into());
        }
        let request: studio::Request = serde_json::from_value(settings).map_err(err)?;
        (serde_json::to_string(&request).map_err(err)?, bytes, None)
    };
    // Restrict duplicate checks to identical global favourites. Never change
    // existing projects, groups, history limits or the original backup.
    let exists:bool=tx.query_row(&format!("SELECT EXISTS(SELECT 1 FROM main.resolved_{table} WHERE favourite=1 AND settings=?1 AND length({col})=?2 AND {col}=?3)"),params![settings,data.len(),data],|r|r.get(0)).map_err(err)?;
    if exists {
        return Ok(false);
    }
    if let Some(thumb) = thumb {
        tx.execute("INSERT INTO main.canvas_images(created,seconds,settings,thumbnail,png,favourite) VALUES(unixepoch('subsec')*1000,0,?1,?2,?3,1)",params![settings,thumb,data]).map_err(err)?;
    } else {
        tx.execute("INSERT INTO main.takes(created,elapsed,settings,wav,favourite) VALUES(unixepoch('subsec')*1000,0,?1,?2,1)",params![settings,data]).map_err(err)?;
    }
    tx.commit().map_err(err)?;
    Ok(true)
}
#[tauri::command]
pub async fn recover_media(
    store: State<'_, Store>,
    token: String,
    kind: String,
    id: i64,
    pass: String,
) -> Result<bool, String> {
    let path = BROWSED
        .lock()
        .map_err(err)?
        .as_ref()
        .filter(|(k, _)| k == &token)
        .map(|(_, p)| p.clone())
        .ok_or("Browse the backup again.")?;
    let root = Store(store.0.clone());
    tokio::task::spawn_blocking(move || {
        let (_verified, mut db) = checked_copy(&root, &path, pass)?;
        copy_favourite(&mut db, &kind, id)
    })
    .await
    .map_err(err)?
}

// Keep one digest per media object. The database owns all pixel/sample
// buffers and no attachments or project names leave the device.
fn review(db: &Connection) -> Result<Value, String> {
    super::sharing::verify(db)?;
    let mut seen = db
        .prepare("SELECT digest FROM media_pool")
        .map_err(err)?
        .query_map([], |r| r.get::<_, Vec<u8>>(0))
        .map_err(err)?
        .collect::<rusqlite::Result<std::collections::HashSet<_>>>()
        .map_err(err)?;
    let mut report = vec![];
    for (table, field, source) in [
        ("canvas_images", "png", "Canvas"),
        ("takes", "wav", "Studio"),
        ("chat_images", "png", "Chat images"),
        ("chat_audio", "wav", "Chat audio"),
    ] {
        let detached = if table.starts_with("chat_") {
            "chat NOT IN (SELECT id FROM chats)"
        } else {
            "(settings->>'project') IS NOT NULL AND (settings->>'project') NOT IN (SELECT id FROM projects)"
        };
        let mut stmt = db
            .prepare(&format!("SELECT {detached},{field} FROM {table}"))
            .map_err(err)?;
        let mut rows = stmt.query([]).map_err(err)?;
        let (mut duplicates, mut bytes, mut missing, mut count) = (0u64, 0u64, 0u64, 0u64);
        while let Some(row) = rows.next().map_err(err)? {
            count += 1;
            if row.get::<_, bool>(0).map_err(err)? {
                missing += 1
            }
            let field = row.get_ref(1).map_err(err)?;
            if matches!(field, rusqlite::types::ValueRef::Integer(_)) {
                continue;
            }
            let blob = field.as_blob().map_err(err)?;
            if !blob.is_empty() && !seen.insert(Sha256::digest(blob).to_vec()) {
                duplicates += 1;
                bytes += blob.len() as u64;
            }
        }
        report.push(json!({"source":source,"count":count,"duplicates":duplicates,"bytes":bytes,"detached":missing}));
    }
    Ok(Value::Array(report))
}
#[tauri::command]
pub async fn review_media(store: State<'_, Store>) -> Result<Value, String> {
    let root = Store(store.0.clone());
    tokio::task::spawn_blocking(move || {
        let db = root.open()?;
        let tx = db.unchecked_transaction().map_err(err)?;
        review(&tx)
    })
    .await
    .map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn recover_both_and_keep_existing_favourites() {
        let tmp = tempfile::tempdir().unwrap();
        let s = Store(tmp.path().into());
        s.init().unwrap();
        let db = s.open().unwrap();
        studio::microphone(&s, Some("old".into()), &vec![0; 32044]).unwrap();
        let mut png = Vec::new();
        let mut encoder = png::Encoder::new(&mut png, 256, 256);
        encoder.set_color(png::ColorType::Rgb);
        encoder
            .write_header()
            .unwrap()
            .write_image_data(&vec![171; 256 * 256 * 3])
            .unwrap();
        db.execute("INSERT INTO canvas_images(created,seconds,settings,thumbnail,png) VALUES(1,1,?1,X'00',?2)",params![json!({"project":"old","variant":"dreamshaper","prompt":"lamp","seed":42}).to_string(),png]).unwrap();
        let file = tmp.path().join("media.ashkeeper");
        super::super::backup(&s, &file, String::new()).unwrap();
        let (_tmp, mut check) = checked_copy(&s, &file, String::new()).unwrap();
        assert_eq!(catalog(&check).unwrap().len(), 2);
        for (kind, table) in [("image", "canvas_images"), ("audio", "takes")] {
            assert!(copy_favourite(&mut check, kind, 1).unwrap());
            assert!(!copy_favourite(&mut check, kind, 1).unwrap());
            let count:i64=db.query_row(&format!("SELECT count(*) FROM {table} WHERE favourite=1 AND settings->>'project' IS NULL"),[],|r|r.get(0)).unwrap();
            assert_eq!(count, 1);
        }
        let stats = review(&db).unwrap();
        assert_eq!(stats[1]["duplicates"], 1);
        assert_eq!(stats[1]["detached"], 1);
        check
            .execute_batch(
                "UPDATE copy.takes SET wav=X'00'; UPDATE copy.canvas_images SET png=X'00'",
            )
            .unwrap();
        for k in ["audio", "image", "unknown"] {
            assert!(copy_favourite(&mut check, k, 1).is_err());
        }
        assert_eq!(review(&db).unwrap(), stats);
    }
}
