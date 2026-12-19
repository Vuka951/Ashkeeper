use crate::store::Store;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    io::Read,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
};
use tauri::{ipc::Channel, State};
use tokio::io::AsyncWriteExt;

const FILE: &str = "Qwen3.5-2B-Q4_K_M.gguf";
const SHA: &str = "aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223";
const URL: &str =
    "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf";
static DOWNLOADING: AtomicBool = AtomicBool::new(false);

#[derive(Serialize)]
pub struct Model {
    pub id: String,
    pub name: String,
    pub size: u64,
    pub thinking: bool,
    #[serde(skip)]
    pub path: PathBuf,
}
fn inspect(path: &Path) -> Option<Model> {
    if !path.is_file() || !path.extension()?.eq_ignore_ascii_case("gguf") {
        return None;
    }
    let mut file = std::fs::File::open(path).ok()?;
    let mut header = [0; 4];
    file.read_exact(&mut header).ok()?;
    if &header != b"GGUF" {
        return None;
    }
    let name = path.file_stem()?.to_str()?.to_owned();
    let thinking = crate::template::switchable(&mut file);
    let id = format!("{:x}", Sha256::digest(path.to_str()?.as_bytes()));
    Some(Model {
        id,
        name,
        size: file.metadata().ok()?.len(),
        thinking,
        path: path.into(),
    })
}
pub fn inventory(store: &Store) -> Result<Vec<Model>, String> {
    let db = store.open()?;
    let mut query = db
        .prepare("SELECT path FROM models")
        .map_err(|e| e.to_string())?;
    let rows = query
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?;
    let mut paths = Vec::new();
    for row in rows {
        paths.push(PathBuf::from(row.map_err(|e| e.to_string())?));
    }
    for path in std::fs::read_dir(store.0.join("models"))
        .map_err(|e| e.to_string())?
        .flatten()
    {
        paths.push(path.path());
    }
    let mut models: Vec<_> = paths.iter().filter_map(|path| inspect(path)).collect();
    models.sort_by_key(|m| (m.size, m.id.clone()));
    models.dedup_by(|a, b| a.id == b.id);
    Ok(models)
}
#[tauri::command]
pub fn models(store: State<Store>) -> Result<Vec<Model>, String> {
    inventory(&store)
}
#[tauri::command]
pub async fn add_model(store: State<'_, Store>) -> Result<Option<String>, String> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .add_filter("GGUF model", &["gguf"])
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let model = inspect(file.path()).ok_or("Choose a readable GGUF model.")?;
    store
        .open()?
        .execute(
            "INSERT OR IGNORE INTO models VALUES (?1)",
            [model.path.to_string_lossy()],
        )
        .map_err(|e| e.to_string())?;
    Ok(Some(model.id))
}
#[tauri::command]
pub async fn download(
    store: State<'_, Store>,
    variant: String,
    progress: Channel<u64>,
) -> Result<String, String> {
    let (file, url, sha, limit) = match variant.as_str() {
        "2B" => (FILE, URL, SHA, 1_400_000_000),
        "4B" => (
            "Qwen3.5-4B-Q4_K_M.gguf",
            "https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/e87f176479d0855a907a41277aca2f8ee7a09523/Qwen3.5-4B-Q4_K_M.gguf",
            "00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4",
            2_800_000_000,
        ),
        _ => return Err("Choose a model from the library.".into()),
    };
    let path = download_file(store.0.join("models"), file, url, sha, limit, progress).await?;
    Ok(inspect(&path).ok_or("Could not open the saved model.")?.id)
}
pub async fn download_file(
    dir: PathBuf,
    filename: &str,
    url: &str,
    sha: &str,
    max: u64,
    progress: Channel<u64>,
) -> Result<PathBuf, String> {
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| e.to_string())?;
    if DOWNLOADING.swap(true, Ordering::SeqCst) {
        return Err("A download is already running.".into());
    }

    let part = dir.join(format!("{}.part", uuid::Uuid::new_v4()));
    let target = dir.join(filename);
    let result = fetch(&part, &target, url, sha, max, progress).await;
    if result.is_err() {
        let _ = tokio::fs::remove_file(part).await;
    }
    DOWNLOADING.store(false, Ordering::SeqCst);
    result.map(|_| target)
}
async fn fetch(
    part: &Path,
    target: &Path,
    url: &str,
    sha: &str,
    max: u64,
    progress: Channel<u64>,
) -> Result<(), String> {
    if target.exists() {
        return Err("A file with this name already exists in the models folder.".into());
    }
    let client = reqwest::Client::builder()
        .https_only(true)
        .user_agent(concat!("Ashkeeper/", env!("CARGO_PKG_VERSION")))
        .read_timeout(std::time::Duration::from_secs(90))
        .build()
        .map_err(|e| e.to_string())?;
    let provider = if url.starts_with("https://github.com/") {
        "GitHub"
    } else if url.starts_with("https://civitai.com/") {
        "Civitai"
    } else {
        "Hugging Face"
    };
    let request = || async {
        client
            .get(url)
            .send()
            .await
            .and_then(reqwest::Response::error_for_status)
    };
    let response = match request().await {
        Err(err) if err.status().is_none_or(|status| status.is_server_error()) => {
            tokio::time::sleep(std::time::Duration::from_secs(1)).await;
            request().await
        }
        other => other,
    };
    let mut response = response.map_err(|err| match err.status() {
        Some(status) => format!("{provider} returned {status}. Try again later."),
        None => format!("Couldn't reach {provider}. Check your connection and try again."),
    })?;
    let mut output = tokio::fs::File::create_new(part)
        .await
        .map_err(|e| e.to_string())?;
    let mut total = 0u64;
    let mut sent = 0;
    let mut hash = Sha256::new();
    while let Some(bytes) = response
        .chunk()
        .await
        .map_err(|_| "Download interrupted. Try again.")?
    {
        total += bytes.len() as u64;
        if total > max {
            return Err("Unexpected model size.".into());
        }
        output.write_all(&bytes).await.map_err(|e| e.to_string())?;
        hash.update(&bytes);
        if total - sent > 2_000_000 {
            progress.send(total).map_err(|e| e.to_string())?;
            sent = total;
        }
    }
    output.flush().await.map_err(|e| e.to_string())?;
    drop(output);
    if format!("{:x}", hash.finalize()) != sha {
        return Err("The model failed verification. Try downloading it again.".into());
    }
    tokio::fs::rename(part, target)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn forget(store: &Store, id: &str) -> Result<(), String> {
    let model = inventory(store)?
        .into_iter()
        .find(|m| m.id == id)
        .ok_or("Model no longer available.")?;
    if model.path.parent() == Some(store.0.join("models").as_path()) {
        std::fs::remove_file(&model.path).map_err(|e| e.to_string())?;
    }
    store
        .open()?
        .execute(
            "DELETE FROM models WHERE path=?1",
            [model.path.to_string_lossy()],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn remove_model(
    store: State<'_, Store>,
    engine: State<'_, crate::engine::Engine>,
    id: String,
) -> Result<(), String> {
    engine
        .with_canvas(async {
            if let Some(asset) = id.strip_prefix("asset:") {
                crate::assets::remove(&store, asset)
            } else if id.len() == 64 {
                forget(&store, &id)
            } else {
                crate::canvas::remove(&store, &id)
            }
        })
        .await?
        .ok_or("Removal cancelled.".into())
}
#[test]
fn remove_managed_only() {
    let root = tempfile::tempdir().unwrap();
    let store = Store(root.path().to_owned());
    store.init().unwrap();
    let external = root.path().join("outside.gguf");
    let managed = root.path().join("models/inside.gguf");
    for file in [&external, &managed] {
        std::fs::write(file, b"GGUF").unwrap();
    }
    store
        .open()
        .unwrap()
        .execute(
            "INSERT INTO models VALUES (?1)",
            [external.to_string_lossy()],
        )
        .unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink(&external, root.path().join("models/link.gguf")).unwrap();
    assert!(forget(&store, "../outside.gguf").is_err());
    for m in inventory(&store).unwrap() {
        forget(&store, &m.id).unwrap();
    }
    assert!(external.exists() && !managed.exists() && inventory(&store).unwrap().is_empty());
}
