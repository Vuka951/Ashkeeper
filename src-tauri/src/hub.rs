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
    folder: &'static str,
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
        || bytes == 0
    {
        return None;
    }
    Some(Item {
        id: id.to_lowercase(),
        title: file.into(),
        file: file.into(),
        bytes,
        folder: "models",
        url: format!("https://huggingface.co/{project}/resolve/{sha}/{file}"),
    })
}
fn civitai(m: &Value, checkpoint: bool, xl: bool) -> Vec<Item> {
    if m["nsfw"] != false || m["type"] != if checkpoint { "Checkpoint" } else { "LORA" } {
        return vec![];
    }
    let family = if xl { "SDXL 1.0" } else { "SD 1.5" };
    let Some(v) = m["modelVersions"]
        .as_array()
        .and_then(|versions| versions.iter().find(|v| v["baseModel"] == family))
    else {
        return vec![];
    };
    v["files"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|f| asset(m, v, f, checkpoint, xl))
        .collect()
}
fn asset(m: &Value, v: &Value, f: &Value, checkpoint: bool, xl: bool) -> Option<Item> {
    if f["type"] != "Model"
        || f["virusScanResult"] != "Success"
        || f["pickleScanResult"] != "Success"
        || !f["name"]
            .as_str()?
            .to_ascii_lowercase()
            .ends_with(".safetensors")
    {
        return None;
    }
    let id = f["hashes"]["SHA256"].as_str()?.to_lowercase();
    let bytes = (f["sizeKB"].as_f64()? * 1024.).ceil() as u64;
    if !hex(&id, 64) || bytes == 0 {
        return None;
    }
    let title = format!(
        "{} by {}",
        m["name"].as_str()?,
        m["creator"]["username"].as_str()?
    );
    let title = if checkpoint {
        format!(
            "{} · {}",
            title,
            f["metadata"]["fp"].as_str().unwrap_or("SafeTensors")
        )
    } else {
        title
    };
    let slug: String = title
        .chars()
        .take(70)
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect();
    Some(Item {
        file: format!(
            "{}-{slug}-{id}.safetensors",
            if xl { "xl" } else { "custom" }
        ),
        id,
        title,
        bytes,
        folder: if checkpoint {
            "images/checkpoints"
        } else {
            "images/loras"
        },
        url: format!(
            "https://civitai.com/api/download/models/{}?fileId={}",
            v["id"].as_u64()?,
            f["id"].as_u64()?
        ),
    })
}
async fn search(source: &str, q: &str) -> Result<Vec<Item>, String> {
    let xl = matches!(source, "image-xl" | "lora-xl");
    let source = if xl {
        source.trim_end_matches("-xl")
    } else {
        source
    };
    if q.len() > 180 || (source != "image" && source != "lora" && q.is_empty()) {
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
        "lora" | "image" => client.get("https://civitai.com/api/v1/models").query(&[
            ("query", q),
            (
                "types",
                if source == "image" {
                    "Checkpoint"
                } else {
                    "LORA"
                },
            ),
            ("baseModels", if xl { "SDXL 1.0" } else { "SD 1.5" }),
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
                    folder: "models",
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
            .ok_or("Missing catalog results.")?
            .iter()
            .flat_map(|m| civitai(m, source == "image", xl))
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

// Save the original provider URL, never a short-lived signed redirect.
#[tauri::command]
pub fn hub_pin(
    hub: State<Hub>,
    store: State<Store>,
    id: String,
    token: String,
) -> Result<(), String> {
    let cache = hub.0.lock().unwrap();
    let item = cache
        .iter()
        .rev()
        .find(|i| i.id == id)
        .ok_or("Search again before downloading.")?;
    let dir = crate::transfer::directory(&store, &token)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let bytes = serde_json::to_vec(&(&item.id, &item.file, &item.url, item.folder, item.bytes))
        .map_err(|e| e.to_string())?;
    std::fs::write(dir.join("source.json"), bytes).map_err(|e| e.to_string())
}
fn pinned(data: &[u8], id: &str) -> Option<Item> {
    let (digest, file, url, folder, bytes): (String, String, String, String, u64) =
        serde_json::from_slice(data).ok()?;
    if digest != id || !hex(id, 64) || !safe(&file) || bytes == 0 {
        return None;
    }
    let folder = match folder.as_str() {
        "models"
            if file.to_lowercase().ends_with(".gguf")
                && url.starts_with("https://huggingface.co/") =>
        {
            "models"
        }
        "images/checkpoints" | "images/loras"
            if file.ends_with(".safetensors")
                && url.starts_with("https://civitai.com/api/download/models/") =>
        {
            if folder == "images/loras" {
                "images/loras"
            } else {
                "images/checkpoints"
            }
        }
        _ => return None,
    };
    Some(Item {
        id: digest,
        title: file.clone(),
        file,
        url,
        folder,
        bytes,
    })
}
#[tauri::command]
pub async fn hub_download(
    store: State<'_, Store>,
    id: String,
    token: String,
    progress: Channel<u64>,
) -> Result<(), String> {
    let path = crate::transfer::directory(&store, &token)?.join("source.json");
    let item = std::fs::read(path)
        .ok()
        .and_then(|data| pinned(&data, &id))
        .ok_or("Search again before downloading.")?;
    let dir = if item.folder == "models" {
        crate::models::download_folder(&store)?
    } else {
        store.0.join(item.folder)
    };
    download_file(dir, &item.file, &item.url, &id, item.bytes, progress).await?;
    Ok(())
}

pub fn installed(dir: &Path) -> Vec<Item> {
    inventory(dir, false)
}
pub fn inventory(dir: &Path, checkpoint: bool) -> Vec<Item> {
    let folder = if checkpoint { "checkpoints" } else { "loras" };
    let mut list: Vec<Item> = std::fs::read_dir(dir.join(folder))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().into_string().ok()?;
            let (family, rest) = name.split_once('-')?;
            let prefix = match (family, checkpoint) {
                ("custom", true) => "sd15",
                ("custom", false) => "addon",
                ("xl", true) => "sdxl",
                ("xl", false) => "xladdon",
                _ => return None,
            };
            let (slug, id) = rest.strip_suffix(".safetensors")?.rsplit_once('-')?;
            let bytes = e.metadata().ok()?.len();
            if !e.file_type().ok()?.is_file() || !hex(id, 64) || !safe(slug) || bytes == 0 {
                return None;
            }
            Some(Item {
                id: format!("{prefix}-{id}"),
                title: slug.replace('_', " "),
                file: name,
                bytes,
                url: String::new(),
                folder: if checkpoint {
                    "images/checkpoints"
                } else {
                    "images/loras"
                },
            })
        })
        .collect();
    if !checkpoint {
        for (file, title, sha, bytes) in crate::canvas::legacy_adapters() {
            if dir
                .join(folder)
                .join(file)
                .symlink_metadata()
                .is_ok_and(|f| f.is_file() && f.len() == bytes)
            {
                list.push(Item {
                    id: format!("addon-{sha}"),
                    file: file.into(),
                    title: title.into(),
                    url: String::new(),
                    folder: "images/loras",
                    bytes,
                });
            }
        }
    }
    list.sort_by(|a, b| a.title.cmp(&b.title));
    list
}
pub fn find(dir: &Path, id: &str) -> Result<(std::path::PathBuf, String), String> {
    let checkpoint = id.starts_with("sd15-") || id.starts_with("sdxl-");
    let item = inventory(dir, checkpoint)
        .into_iter()
        .find(|a| a.id == id)
        .ok_or("Choose an installed image model or LoRA.")?;
    Ok((
        dir.join(if checkpoint { "checkpoints" } else { "loras" })
            .join(item.file),
        item.id.split_once('-').unwrap().1.into(),
    ))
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
            let f = serde_json::json!({"rfilename":file,"size":12000000000u64,"lfs":{"sha256":"b".repeat(64)}});
            assert_eq!(gguf(&data, "a/b", &f).is_some(), file == "model.gguf");
        }
    }
    #[test]
    fn restrict_image_catalog_and_isolate_downloads() {
        let hash = "b".repeat(64);
        let mut data = serde_json::json!({"type":"Checkpoint","nsfw":false,"name":"Example","creator":{"username":"Oak"},"modelVersions":[{"id":42,"baseModel":"SD 1.5","files":[{"type":"Model","id":9,"name":"Oak.safetensors","sizeKB":2082667.125,"metadata":{"fp":"fp16"},"hashes":{"SHA256":hash},"pickleScanResult":"Success","virusScanResult":"Success"}]}]});
        let item = civitai(&data, true, false).pop().unwrap();
        assert_eq!(item.folder, "images/checkpoints");
        assert!(civitai(&data, false, false).is_empty());
        for (field, val) in [
            ("name", serde_json::json!("Oak.ckpt")),
            ("sizeKB", serde_json::json!(0)),
            ("virusScanResult", serde_json::json!("Failed")),
        ] {
            let mut other = data.clone();
            other["modelVersions"][0]["files"][0][field] = val;
            assert!(civitai(&other, true, false).is_empty());
        }
        data["modelVersions"][0]["baseModel"] = "SDXL 1.0".into();
        data["modelVersions"][0]["files"][0]["sizeKB"] = 12000000.into();
        assert!(civitai(&data, true, false).is_empty());
        let xl = civitai(&data, true, true).pop().unwrap();
        assert_eq!(xl.bytes, 12_288_000_000);
        let root = tempfile::tempdir().unwrap();
        let store = Store(root.path().to_owned());
        let dir = root.path().join("images");
        let files = root.path().join(item.folder);
        std::fs::create_dir_all(&files).unwrap();
        let xlpath = files.join(xl.file);
        std::fs::write(&xlpath, b"example").unwrap();
        assert_eq!(find(&dir, &format!("sdxl-{hash}")).unwrap().0, xlpath);
        crate::canvas::remove(&store, &format!("sdxl-{hash}")).unwrap();
        let path = files.join(item.file);
        std::fs::write(&path, b"example").unwrap();
        let id = format!("sd15-{hash}");
        assert_eq!(find(&dir, &id).unwrap().0, path);
        assert!(find(&dir, &format!("addon-{hash}")).is_err());
        crate::canvas::remove(&store, &id).unwrap();
        assert!(!path.exists());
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
        assert!(!search("image-xl", "").await.unwrap().is_empty());
        assert!(!search("lora-xl", "").await.unwrap().is_empty());
        assert!(!search("image", "illustration").await.unwrap().is_empty());
        assert!(!search("image", "").await.unwrap().is_empty());
        assert!(!search("lora", "pixel").await.unwrap().is_empty());
        assert!(!search("lora", "").await.unwrap().is_empty());
    }
}
