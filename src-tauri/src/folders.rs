use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::State;

#[derive(Default)]
pub struct Folder(Mutex<Option<PathBuf>>);
#[derive(Serialize)]
pub struct Item {
    name: String,
    digest: String,
}
fn supported(path: &Path) -> bool {
    matches!(
        path.extension()
            .and_then(|x| x.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase()
            .as_str(),
        "txt"
            | "md"
            | "markdown"
            | "pdf"
            | "docx"
            | "epub"
            | "xlsx"
            | "csv"
            | "tsv"
            | "html"
            | "htm"
            | "rs"
            | "ts"
            | "tsx"
            | "js"
            | "jsx"
            | "py"
            | "java"
            | "c"
            | "h"
            | "cpp"
            | "go"
            | "css"
            | "json"
            | "yaml"
            | "yml"
            | "toml"
            | "sql"
            | "xml"
            | "odt"
            | "pptx"
    )
}
fn read(root: &Path, path: &Path) -> Result<Vec<u8>, String> {
    let path = path.canonicalize().map_err(|e| e.to_string())?;
    if !path.starts_with(root) || !supported(&path) || !path.is_file() {
        return Err("Choose a supported file inside the selected folder.".into());
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .and_then(|f| f.take(20_000_001).read_to_end(&mut bytes))
        .map_err(|e| e.to_string())?;
    if bytes.len() > 20_000_000 {
        return Err("File exceeds 20 MB.".into());
    }
    Ok(bytes)
}
fn scan(root: &Path) -> Result<Vec<Item>, String> {
    let mut files = vec![];
    let mut pending = vec![root.to_owned()];
    let mut total = 0;
    while let Some(dir) = pending.pop() {
        for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let path = entry.path();
            let name = entry.file_name();
            let label = name.to_string_lossy();
            if label.starts_with('.')
                || matches!(
                    label.as_ref(),
                    "node_modules" | "target" | "dist" | "build" | "__pycache__"
                )
                || path.is_symlink()
            {
                continue;
            }
            if path.is_dir() {
                pending.push(path);
                continue;
            }
            if !supported(&path) || !path.is_file() {
                continue;
            }
            total += entry.metadata().map_err(|e| e.to_string())?.len();
            if files.len() >= 500 || total > 500_000_000 {
                return Err("Choose a smaller folder (up to 500 documents and 500 MB).".into());
            }
            let file = path
                .strip_prefix(root)
                .unwrap()
                .to_string_lossy()
                .replace('\\', "/");
            let bytes = read(root, &path).map_err(|e| format!("{file}: {e}"))?;
            files.push(Item {
                name: file,
                digest: format!("{:x}", Sha256::digest(bytes)),
            });
        }
    }
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(files)
}
#[tauri::command]
pub async fn scan_folder(
    folder: State<'_, Folder>,
    choose: bool,
) -> Result<Option<Vec<Item>>, String> {
    if choose {
        let Some(dir) = rfd::AsyncFileDialog::new().pick_folder().await else {
            return Ok(None);
        };
        let root = dir.path().canonicalize().map_err(|e| e.to_string())?;
        *folder.0.lock().unwrap() = Some(root);
    }
    let root = folder
        .0
        .lock()
        .unwrap()
        .clone()
        .ok_or("Choose a folder first.")?;
    tauri::async_runtime::spawn_blocking(move || scan(&root))
        .await
        .map_err(|e| e.to_string())?
        .map(Some)
}
#[tauri::command]
pub fn folder_file(
    folder: State<Folder>,
    name: String,
    digest: String,
) -> Result<tauri::ipc::Response, String> {
    let root = folder
        .0
        .lock()
        .unwrap()
        .clone()
        .ok_or("Choose a folder first.")?;
    if !Path::new(&name).components().all(
        |c| matches!(c,std::path::Component::Normal(x) if !x.to_string_lossy().starts_with('.')),
    ) {
        return Err("Invalid document name.".into());
    }
    let bytes = read(&root, &root.join(name))?;
    if format!("{:x}", Sha256::digest(&bytes)) != digest {
        return Err("The file changed. Refresh this folder.".into());
    }
    Ok(tauri::ipc::Response::new(bytes))
}
#[tauri::command]
pub fn forget_folder(folder: State<Folder>) {
    *folder.0.lock().unwrap() = None
}
#[tauri::command]
pub fn watches(store: State<crate::store::Store>) -> Result<Vec<serde_json::Value>, String> {
    let db = store.open()?;
    let mut st = db
        .prepare("SELECT id,shelf,root FROM folder_link ORDER BY id DESC")
        .map_err(|e| e.to_string())?;
    let rows=st.query_map([],|r|Ok(serde_json::json!({"id":r.get::<_,i64>(0)?,"shelf":r.get::<_,String>(1)?,"root":r.get::<_,String>(2)?}))).map_err(|e|e.to_string())?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub fn pin_folder(
    store: State<crate::store::Store>,
    folder: State<Folder>,
    shelf: Option<String>,
    names: Vec<String>,
    watch: Option<i64>,
) -> Result<(), String> {
    let db = store.open()?;
    if let Some(shelf) = shelf {
        let root = folder
            .0
            .lock()
            .unwrap()
            .clone()
            .ok_or("Choose a folder first.")?;
        db.execute(
            "INSERT OR REPLACE INTO folder_link VALUES((SELECT id FROM folder_link WHERE root=?1),?1,?2,?3)",
            rusqlite::params![
                root.to_str().ok_or("Unsupported folder name")?,
                shelf,
                serde_json::to_string(&names).map_err(|e| e.to_string())?
            ],
        )
        .map_err(|e| e.to_string())?;
    } else {
        db.execute(
            "DELETE FROM folder_link WHERE id=coalesce(?1,(SELECT max(id) FROM folder_link))",
            [watch],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}
#[tauri::command]
pub async fn linked_folder(
    store: State<'_, crate::store::Store>,
    folder: State<'_, Folder>,
    activate: bool,
    watch: Option<i64>,
) -> Result<Option<serde_json::Value>, String> {
    use rusqlite::OptionalExtension;
    let db = store.open()?;
    let saved: Option<(String, String, String)> = db
        .query_row("SELECT root,shelf,names FROM folder_link WHERE id=coalesce(?1,(SELECT max(id) FROM folder_link))", [watch], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?))
        })
        .optional()
        .map_err(|e| e.to_string())?;
    let Some((path, shelf, names)) = saved else {
        return Ok(None);
    };
    let root = PathBuf::from(path);
    if root
        .canonicalize()
        .map_err(|_| "Linked folder unavailable. Reconnect or disconnect it in Library.")?
        != root
    {
        return Err("Linked folder moved. Choose it again.".into());
    }
    let old: Vec<String> = serde_json::from_str(&names).map_err(|e| e.to_string())?;
    let scan_root = root.clone();
    let items = tauri::async_runtime::spawn_blocking(move || scan(&scan_root))
        .await
        .map_err(|e| e.to_string())??;
    let missing: Vec<_> = old
        .iter()
        .filter(|n| !items.iter().any(|i| &i.name == *n))
        .collect();
    let mut st=db.prepare("SELECT b.name,f.digest FROM books b JOIN fingerprints f ON f.book=b.id WHERE b.shelf=?1").map_err(|e|e.to_string())?;
    let hashes = st
        .query_map([&shelf], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<std::collections::HashMap<_, _>, _>>()
        .map_err(|e| e.to_string())?;
    let changed = items
        .iter()
        .filter(|i| hashes.get(&i.name) != Some(&i.digest))
        .count();
    if activate {
        *folder.0.lock().unwrap() = Some(root)
    }
    Ok(Some(
        serde_json::json!({"shelf":shelf,"items":items,"missing":missing,"changed":changed}),
    ))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn nested_documents_only() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().canonicalize().unwrap();
        for name in ["notes", ".git", "target"] {
            fs::create_dir(root.join(name)).unwrap();
            fs::write(root.join(name).join("read.md"), "abc").unwrap()
        }
        fs::write(root.join("code.exe"), "ignored").unwrap();
        let a = scan(&root).unwrap();
        assert_eq!(a.len(), 1);
        assert_eq!(a[0].name, "notes/read.md");
        fs::write(root.join("notes/read.md"), "changed").unwrap();
        assert_ne!(a[0].digest, scan(&root).unwrap()[0].digest);
    }
}
