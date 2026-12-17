use crate::{models::download_file, store::Store};
use serde::Serialize;
use serde_json::Value;
use std::{path::Path, sync::Mutex, time::Duration};
use tauri::{ipc::Channel, State};

#[derive(Default)]
pub struct Hub(Mutex<Vec<Item>>);
#[derive(Clone, Serialize)]
pub struct Item {
    id: String,
    title: String,
    bytes: u64,
    #[serde(skip)]
    url: String,
    #[serde(skip)]
    file: String,
    #[serde(skip)]
    adapter: bool,
}
fn safe(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 180
        && !s.starts_with('.')
        && s.bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
}
fn hex(s: &str, n: usize) -> bool {
    s.len() == n && s.bytes().all(|c| c.is_ascii_hexdigit())
}
fn repo(s: &str) -> bool {
    s.split('/').count() == 2 && s.split('/').all(safe)
}
fn gguf(data: &Value, project: &str, f: &Value) -> Option<Item> {
    let sha = data["sha"].as_str()?;
    let file = f["rfilename"].as_str()?;
    let name = file.to_ascii_lowercase();
    let bytes = f["size"].as_u64()?;
    let id = f["lfs"]["sha256"].as_str()?;
    if !hex(sha, 40)
        || !hex(id, 64)
        || !safe(file)
        || !name.ends_with(".gguf")
        || ["mmproj", "-of-", "imatrix"]
            .iter()
            .any(|s| name.contains(s))
        || !(1..=8_000_000_000).contains(&bytes)
    {
        return None;
    }
    Some(Item {
        id: id.to_lowercase(),
        title: file.into(),
        file: file.into(),
        bytes,
        adapter: false,
        url: format!("https://huggingface.co/{project}/resolve/{sha}/{file}"),
    })
}
fn lora(m: &Value) -> Option<Item> {
    if m["nsfw"] != false {
        return None;
    }
    let v = m["modelVersions"]
        .as_array()?
        .iter()
        .find(|v| v["baseModel"] == "SD 1.5")?;
    let f = v["files"].as_array()?.iter().find(|f| {
        f["type"] == "Model"
            && f["virusScanResult"] == "Success"
            && f["pickleScanResult"] == "Success"
            && f["name"]
                .as_str()
                .is_some_and(|s| s.to_ascii_lowercase().ends_with(".safetensors"))
    })?;
    let id = f["hashes"]["SHA256"].as_str()?.to_lowercase();
    let bytes = (f["sizeKB"].as_f64()? * 1024.).ceil() as u64;
    if !hex(&id, 64) || !(1..=256_000_000).contains(&bytes) || crate::canvas::builtin(&id) {
        return None;
    }
    let title = format!(
        "{} by {}",
        m["name"].as_str()?,
        m["creator"]["username"].as_str()?
    );
    let slug: String = title
        .chars()
        .take(70)
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect();
    Some(Item {
        file: format!("custom-{slug}-{id}.safetensors"),
        id,
        title,
        bytes,
        adapter: true,
        url: format!(
            "https://civitai.com/api/download/models/{}?fileId={}",
            v["id"].as_u64()?,
            f["id"].as_u64()?
        ),
    })
}
async fn search(source: &str, q: &str) -> Result<Vec<Item>, String> {
    if q.len() > 180 || (source != "lora" && q.is_empty()) {
        return Err("Enter a short model name.".into());
    }
    let client = reqwest::Client::builder()
        .https_only(true)
        .timeout(Duration::from_secs(25))
        .user_agent(concat!("Ashkeeper/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| e.to_string())?;
    let req = match source {
        "hf" => client.get("https://huggingface.co/api/models").query(&[
            ("search", q),
            ("filter", "gguf"),
            ("limit", "20"),
            ("sort", "downloads"),
            ("direction", "-1"),
        ]),
        "files" if repo(q) => {
            client.get(format!("https://huggingface.co/api/models/{q}?blobs=true"))
        }
        "lora" => client.get("https://civitai.com/api/v1/models").query(&[
            ("query", q),
            ("types", "LORA"),
            ("baseModels", "SD 1.5"),
            ("nsfw", "false"),
            ("limit", "15"),
        ]),
        _ => return Err("Unknown collection.".into()),
    };
    let mut r = req
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(|_| "Search unavailable. Check your connection or try again later.")?;
    let mut body = Vec::new();
    while let Some(chunk) = r.chunk().await.map_err(|_| "Search interrupted.")? {
        if body.len() + chunk.len() > 12_000_000 {
            return Err("Too many results. Try a more specific name.".into());
        }
        body.extend_from_slice(&chunk)
    }
    let d: Value = serde_json::from_slice(&body).map_err(|_| "Unexpected search response.")?;
    let mut items: Vec<_> = match source {
        "hf" => d
            .as_array()
            .ok_or("Missing projects.")?
            .iter()
            .filter_map(|m| {
                let title = m["id"].as_str()?;
                if !repo(title)
                    || m["gated"] == true
                    || m["private"] == true
                    || m["pipeline_tag"]
                        .as_str()
                        .is_some_and(|s| s != "text-generation" && s != "image-text-to-text")
                {
                    return None;
                }
                Some(Item {
                    id: title.into(),
                    title: title.into(),
                    bytes: 0,
                    url: String::new(),
                    file: String::new(),
                    adapter: false,
                })
            })
            .collect(),
        "files" => d["siblings"]
            .as_array()
            .ok_or("Missing files.")?
            .iter()
            .filter_map(|f| gguf(&d, q, f))
            .collect(),
        _ => d["items"]
            .as_array()
            .ok_or("Missing LoRAs.")?
            .iter()
            .filter_map(lora)
            .collect(),
    };
    if source == "files" {
        items.sort_by_key(|i| i.bytes)
    }
    items.truncate(80);
    Ok(items)
}
#[tauri::command]
pub async fn hub_search(
    hub: State<'_, Hub>,
    source: String,
    query: String,
) -> Result<Vec<Item>, String> {
    let items = search(&source, query.trim()).await?;
    let mut cache = hub.0.lock().unwrap();
    cache.extend(items.iter().filter(|i| i.bytes > 0).cloned());
    let n = cache.len().saturating_sub(240);
    cache.drain(..n);
    Ok(items)
}
#[tauri::command]
pub async fn hub_download(
    hub: State<'_, Hub>,
    store: State<'_, Store>,
    id: String,
    progress: Channel<u64>,
) -> Result<(), String> {
    let item = hub
        .0
        .lock()
        .unwrap()
        .iter()
        .rev()
        .find(|i| i.id == id)
        .cloned()
        .ok_or("Search again before downloading.")?;
    let dir = store.0.join(if item.adapter {
        "images/loras"
    } else {
        "models"
    });
    download_file(dir, &item.file, &item.url, &id, item.bytes, progress).await?;
    Ok(())
}

pub fn installed(dir: &Path) -> Vec<Item> {
    std::fs::read_dir(dir.join("loras"))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().into_string().ok()?;
            let (slug, id) = name
                .strip_prefix("custom-")?
                .strip_suffix(".safetensors")?
                .rsplit_once('-')?;
            let bytes = e.metadata().ok()?.len();
            if !e.file_type().ok()?.is_file() || !hex(id, 64) || !safe(slug) || bytes > 256_000_000
            {
                return None;
            }
            Some(Item {
                id: format!("addon-{id}"),
                title: slug.replace('_', " "),
                file: name,
                bytes,
                url: String::new(),
                adapter: true,
            })
        })
        .collect()
}
pub fn find(dir: &Path, id: &str) -> Result<(std::path::PathBuf, String), String> {
    let item = installed(dir)
        .into_iter()
        .find(|a| a.id == id)
        .ok_or("Choose an installed LoRA.")?;
    Ok((dir.join("loras").join(item.file), item.id[6..].into()))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_paths_and_shards() {
        assert!(!repo("../user"));
        assert!(!repo("user/name/other"));
        let data = serde_json::json!({"sha":"a".repeat(40)});
        for file in [
            "../bad.gguf",
            "mmproj.gguf",
            "a-00001-of-00002.gguf",
            "model.gguf",
        ] {
            let f =
                serde_json::json!({"rfilename":file,"size":128,"lfs":{"sha256":"b".repeat(64)}});
            assert_eq!(gguf(&data, "a/b", &f).is_some(), file == "model.gguf");
        }
    }
    #[test]
    fn community_inventory_and_removal() {
        let root = tempfile::tempdir().unwrap();
        let store = Store(root.path().to_owned());
        let dir = root.path().join("images");
        let files = dir.join("loras");
        std::fs::create_dir_all(&files).unwrap();
        let sha = "a".repeat(64);
        let path = files.join(format!("custom-Ink_by_Art-{sha}.safetensors"));
        std::fs::write(&path, b"example").unwrap();
        assert_eq!(installed(&dir)[0].title, "Ink by Art");
        let id = format!("addon-{sha}");
        assert_eq!(find(&dir, &id).unwrap(), (path.clone(), sha));
        assert!(crate::canvas::remove(&store, "addon-../invalid").is_err());
        crate::canvas::remove(&store, &id).unwrap();
        assert!(!path.exists());
    }
    #[tokio::test]
    #[ignore = "uses the public catalogs"]
    async fn live_catalog() {
        let projects = search("hf", "SmolLM2-135M-Instruct").await.unwrap();
        assert!(!search("files", &projects[0].title)
            .await
            .unwrap()
            .is_empty());
        assert!(!search("lora", "pixel").await.unwrap().is_empty());
        assert!(!search("lora", "").await.unwrap().is_empty());
    }
}
