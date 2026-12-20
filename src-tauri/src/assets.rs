use crate::{
    library, models,
    store::Store,
    studio::{self, Kind},
    vision, voice,
};
use std::{
    fs,
    path::{Path, PathBuf},
};
use tauri::State;

// Keep all destructive paths native and relative to the application store.
fn paths() -> Vec<(String, PathBuf)> {
    let mut list = vec![
        ("encoder".into(), Path::new("library").join(library::FILE)),
        ("whisper".into(), Path::new("models").join(voice::FILE)),
        (
            "kokoro".into(),
            Path::new("kokoro").join(voice::kokoro::PACK),
        ),
    ];
    let dir = Path::new("studio/mlx/models/mlx");
    for (id, kind) in [("music", Kind::Music), ("sfx", Kind::Sfx)] {
        list.push((id.into(), dir.join(studio::weights(kind))));
    }
    for (file, _) in studio::parts(Kind::Music).into_iter().skip(1) {
        list.push(("shared".into(), dir.join(file)));
    }
    for (_, _, adapter) in vision::adapters() {
        list.push((adapter.file.into(), Path::new("vision").join(adapter.file)));
    }
    list
}

fn bytes(path: &Path) -> u64 {
    let Ok(meta) = path.symlink_metadata() else {
        return 0;
    };
    if meta.is_file() {
        return meta.len();
    }
    if !meta.is_dir() {
        return 0;
    }
    fs::read_dir(path)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| bytes(&e.path()))
        .sum()
}

fn inventory(store: &Store) -> Result<serde_json::Value, String> {
    let mut sizes = std::collections::BTreeMap::new();
    for (key, path) in paths() {
        *sizes.entry(key).or_insert(0u64) += bytes(&store.0.join(path));
    }
    let models = models::inventory(store)?;
    let vision = vision::adapters()
        .into_iter()
        .filter_map(|(name, size, adapter)| {
            let model = models.iter().find(|m| m.name == name && m.size == size);
            if model.is_none() && sizes[adapter.file] == 0 {
                return None;
            }
            Some(serde_json::json!({
                "id": adapter.file,
                "name": name,
                "model": model.map(|m| &m.id),
                "bytes": adapter.bytes
            }))
        })
        .collect::<Vec<_>>();
    let folder = store.0.join("models");
    let linked: Vec<_> = models
        .iter()
        .filter(|m| {
            (m.path.parent() != Some(folder.as_path())
                && m.path.parent() != Some(models::folder(store).as_path()))
                || m.path.is_symlink()
        })
        .map(|m| &m.id)
        .collect();
    Ok(serde_json::json!({"sizes":sizes,"vision":vision,"linked":linked}))
}

#[tauri::command]
pub async fn model_assets(store: State<'_, Store>) -> Result<serde_json::Value, String> {
    inventory(&store)
}

pub fn remove(store: &Store, id: &str) -> Result<(), String> {
    let all = paths();
    let (_, path) = all
        .iter()
        .find(|(key, _)| key == id && key != "shared")
        .ok_or("Unknown model.")?;
    let delete = |relative: &Path| -> Result<(), String> {
        let path = store.0.join(relative);
        let canonical = path.canonicalize().map_err(|e| e.to_string())?;
        if canonical
            != store
                .0
                .canonicalize()
                .map_err(|e| e.to_string())?
                .join(relative)
        {
            return Err("Cannot remove a linked model folder.".into());
        }
        if relative == Path::new("kokoro").join(voice::kokoro::PACK) {
            fs::remove_dir_all(path)
        } else {
            fs::remove_file(path)
        }
        .map_err(|e| e.to_string())
    };
    delete(path)?;
    if matches!(id, "music" | "sfx")
        && !all
            .iter()
            .any(|(key, p)| matches!(key.as_str(), "music" | "sfx") && store.0.join(p).exists())
    {
        for (_, shared) in all.iter().filter(|(key, _)| key == "shared") {
            if store.0.join(shared).exists() {
                delete(shared)?
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn managed_assets_and_shared_studio_files() {
        let root = tempfile::tempdir().unwrap();
        let store = Store(root.path().to_owned());
        store.init().unwrap();
        for (key, p) in paths() {
            let mut path = store.0.join(p);
            if key == "kokoro" {
                path = path.join("model.onnx")
            }
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, b"test").unwrap();
        }
        let sizes = &inventory(&store).unwrap()["sizes"];
        assert_eq!(sizes["shared"], 8);
        assert_eq!(sizes["kokoro"], 4);
        assert!(remove(&store, "../models").is_err());
        assert!(remove(&store, "shared").is_err());
        remove(&store, "music").unwrap();
        assert_eq!(inventory(&store).unwrap()["sizes"]["shared"], 8);
        remove(&store, "sfx").unwrap();
        assert_eq!(inventory(&store).unwrap()["sizes"]["shared"], 0);
        for (key, _) in paths() {
            if !matches!(key.as_str(), "music" | "sfx" | "shared") {
                remove(&store, &key).unwrap()
            }
        }
        assert!(inventory(&store).unwrap()["vision"]
            .as_array()
            .unwrap()
            .is_empty());
    }
    #[test]
    fn distinguishes_imports_from_managed_downloads() {
        let root = tempfile::tempdir().unwrap();
        let store = Store(root.path().to_owned());
        store.init().unwrap();
        let import = root.path().join("linked.gguf");
        fs::write(&import, b"GGUF").unwrap();
        fs::write(root.path().join("models/download.gguf"), b"GGUF").unwrap();
        store
            .open()
            .unwrap()
            .execute("INSERT INTO models VALUES (?1)", [import.to_string_lossy()])
            .unwrap();
        let models = models::inventory(&store).unwrap();
        let linked = models.iter().find(|m| m.path == import).unwrap();
        assert_eq!(
            inventory(&store).unwrap()["linked"],
            serde_json::json!([linked.id])
        );
    }
    #[cfg(unix)]
    #[test]
    fn refuses_redirected_asset_directories() {
        let root = tempfile::tempdir().unwrap();
        let external = tempfile::tempdir().unwrap();
        let store = Store(root.path().to_owned());
        let target = external.path().join(library::FILE);
        fs::write(&target, b"keep").unwrap();
        std::os::unix::fs::symlink(external.path(), root.path().join("library")).unwrap();
        assert!(remove(&store, "encoder").is_err());
        assert!(target.exists());
    }
}
