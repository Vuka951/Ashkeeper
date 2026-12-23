use crate::store::Store;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    io::Read,
    path::{Path, PathBuf},
};
use tauri::{ipc::Channel, State};

const FILE: &str = "Qwen3.5-2B-Q4_K_M.gguf";
const SHA: &str = "aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223";
const URL: &str =
    "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf";

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) struct Revision {
    size: u64,
    modified: std::time::SystemTime,
    created: Option<std::time::SystemTime>,
    #[cfg(unix)]
    identity: (u64, u64, i64, i64),
}
impl Revision {
    fn of(meta: &std::fs::Metadata) -> Option<Self> {
        #[cfg(unix)]
        use std::os::unix::fs::MetadataExt;
        Some(Self {
            size: meta.len(),
            modified: meta.modified().ok()?,
            created: meta.created().ok(),
            #[cfg(unix)]
            identity: (meta.dev(), meta.ino(), meta.ctime(), meta.ctime_nsec()),
        })
    }
}

#[derive(Serialize)]
pub struct Model {
    pub id: String,
    pub name: String,
    pub size: u64,
    pub thinking: bool,
    #[serde(skip)]
    pub path: PathBuf,
    #[serde(skip)]
    pub(crate) revision: Option<Revision>,
}
fn model_id(path: &Path) -> Option<String> {
    Some(format!("{:x}", Sha256::digest(path.to_str()?.as_bytes())))
}

// GGUF metadata can span tens of MB. Only cache the template capability,
// never weights, permissions, model availability or the list of paths.
fn thinking_capability(id: &str, file: &mut std::fs::File, rev: Option<Revision>) -> bool {
    use std::{collections::VecDeque, sync::Mutex};
    struct Entry {
        id: String,
        revision: Revision,
        thinking: bool,
    }
    static RECENT: Mutex<VecDeque<Entry>> = Mutex::new(VecDeque::new());
    let Some(revision) = rev else {
        return crate::template::switchable(file);
    };
    if let Ok(cache) = RECENT.lock() {
        if let Some(hit) = cache.iter().find(|e| e.id == id && e.revision == revision) {
            return hit.thinking;
        }
    }
    let thinking = crate::template::switchable(file);
    if let Ok(mut cache) = RECENT.lock() {
        cache.retain(|e| e.id != id);
        cache.truncate(127);
        cache.push_front(Entry {
            id: id.to_owned(),
            revision,
            thinking,
        });
    }
    thinking
}
fn inspect(path: &Path) -> Option<Model> {
    if !path.extension()?.eq_ignore_ascii_case("gguf") || !path.is_file() {
        return None;
    }
    let mut file = std::fs::File::open(path).ok()?;
    let mut header = [0; 4];
    file.read_exact(&mut header).ok()?;
    if &header != b"GGUF" {
        return None;
    }
    let name = path.file_stem()?.to_str()?.to_owned();
    let id = model_id(path)?;
    let meta = file.metadata().ok()?;
    let revision = Revision::of(&meta);
    let thinking = thinking_capability(&id, &mut file, revision);
    Some(Model {
        id,
        revision,
        name,
        size: meta.len(),
        thinking,
        path: path.into(),
    })
}
pub fn folder(store: &Store) -> PathBuf {
    std::fs::read_to_string(store.0.join("chat-folder"))
        .ok()
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .unwrap_or_else(|| store.0.join("models"))
}
#[tauri::command]
pub async fn choose_folder(store: State<'_, Store>, reset: bool) -> Result<(), String> {
    let dest = store.0.join("chat-folder");
    if reset {
        if dest.exists() {
            std::fs::remove_file(dest).map_err(|e| e.to_string())?;
        }
        return Ok(());
    }
    let Some(p) = rfd::AsyncFileDialog::new().pick_folder().await else {
        return Ok(());
    };
    let path = p.path().join("Ashkeeper-GGUF");
    std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    if path.is_symlink() {
        return Err("Choose a local directory.".into());
    }
    std::fs::write(dest, path.to_str().ok_or("Choose a Unicode path.")?).map_err(|e| e.to_string())
}
pub fn download_folder(store: &Store) -> Result<PathBuf, String> {
    let p = folder(store);
    if !p.is_dir() || p.is_symlink() {
        return Err(
            "Reconnect the chat model drive or reset the folder in Data and storage.".into(),
        );
    }
    Ok(p)
}
fn registered_paths(store: &Store) -> Result<Vec<PathBuf>, String> {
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
    let external = folder(store);
    if external != store.0.join("models") && !external.is_symlink() {
        if let Ok(files) = std::fs::read_dir(external) {
            paths.extend(files.flatten().map(|f| f.path()))
        }
    }
    Ok(paths)
}

pub fn selected_model(store: &Store, id: &str) -> Result<Option<Model>, String> {
    Ok(registered_paths(store)?
        .into_iter()
        .find(|p| model_id(p).as_deref() == Some(id))
        .and_then(|path| inspect(&path)))
}

pub fn inventory(store: &Store) -> Result<Vec<Model>, String> {
    let paths = registered_paths(store)?;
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
    let path = download_file(download_folder(&store)?, file, url, sha, limit, progress).await?;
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
    crate::transfer::download(dir, filename, url, sha, max, &progress, 0).await
}

fn forget(store: &Store, id: &str) -> Result<(), String> {
    let model = selected_model(store, id)?.ok_or("Model no longer available.")?;
    if (model.path.parent() == Some(store.0.join("models").as_path())
        || model.path.parent() == Some(folder(store).as_path()))
        && model.path.parent().is_some_and(|p| !p.is_symlink())
    {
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
fn selected_model_rechecks_header_and_template_after_replacement() {
    let root = tempfile::tempdir().unwrap();
    let store = Store(root.path().to_owned());
    store.init().unwrap();
    let path = root.path().join("models/one.gguf");
    let id = model_id(&path).unwrap();
    let get = || selected_model(&store, &id).unwrap();
    assert!(get().is_none());
    std::fs::write(&path, b"GGUF").unwrap();
    assert!(!get().unwrap().thinking);
    let key = b"tokenizer.chat_template";
    let template = b"enable_thinking";
    let data = [
        &b"GGUF"[..],
        &(key.len() as u64).to_le_bytes(),
        key,
        &8u32.to_le_bytes(),
        &(template.len() as u64).to_le_bytes(),
        template,
    ]
    .concat();
    std::fs::write(&path, &data).unwrap();
    assert!(get().unwrap().thinking);
    assert!(get().unwrap().thinking);
    let first = get().unwrap().revision;
    let mut different = data.clone();
    *different.last_mut().unwrap() = b'x';
    std::fs::write(&path, &different).unwrap();
    // Model IDs intentionally remain stable when updating a file in place.
    std::fs::File::options()
        .write(true)
        .open(&path)
        .unwrap()
        .set_modified(std::time::UNIX_EPOCH + std::time::Duration::from_secs(1_600_000_000))
        .unwrap();
    let updated = get().unwrap();
    assert_ne!(first, updated.revision);
    assert!(!updated.thinking);
    std::fs::write(&path, vec![0; data.len()]).unwrap();
    assert!(get().is_none());
    std::fs::remove_file(&path).unwrap();
    assert!(get().is_none());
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
