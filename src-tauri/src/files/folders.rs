use super::{confirm, Action, Mode, Workspace};
use cap_fs_ext::DirExt;
use cap_std::{ambient_authority, fs::Dir};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{Manager, State};

#[derive(Clone, Copy, Deserialize, Serialize, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Location {
    Desktop,
    Documents,
    Downloads,
    Pictures,
    Music,
    Videos,
}

impl Location {
    pub fn path(self, app: &tauri::AppHandle) -> Result<PathBuf, String> {
        let p = app.path();
        let path = match self {
            Self::Desktop => p.desktop_dir(),
            Self::Documents => p.document_dir(),
            Self::Downloads => p.download_dir(),
            Self::Pictures => p.picture_dir(),
            Self::Music => p.audio_dir(),
            Self::Videos => p.video_dir(),
        }
        .map_err(|_| format!("Couldn't locate {self:?}."))?;
        // Some Linux configurations map disabled XDG locations to $HOME.
        if path.parent().is_none() || p.home_dir().ok().as_ref() == Some(&path) {
            return Err(format!("There is no separate {self:?} folder."));
        }
        Ok(path)
    }
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Hit {
    location: Option<Location>,
    relative: String,
}

pub(super) fn visible(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('.')
        && name != "node_modules"
        && !name.contains(['\\', '/', ':'])
        && !name
            .chars()
            .any(|c| c.is_control() || matches!(c,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}'))
}

pub(super) fn descend(mut dir: Dir, relative: &str) -> Result<Dir, String> {
    for (depth, part) in relative.split('/').enumerate() {
        if depth >= 6 || !visible(part) {
            return Err("Invalid folder result.".into());
        }
        dir = dir
            .open_dir_nofollow(part)
            .map_err(|_| "The folder changed. Search again.")?;
    }
    Ok(dir)
}

fn system_root(app: &tauri::AppHandle, location: Location) -> Result<(Dir, PathBuf), String> {
    let path = location.path(app)?;
    let dir = Dir::open_ambient_dir(&path, ambient_authority())
        .map_err(|e| format!("Can't open {location:?}. {e}"))?;
    Ok((dir, path))
}

pub fn resolve(
    app: &tauri::AppHandle,
    state: &Workspace,
    location: Option<Location>,
    hit: Option<Hit>,
    id: Option<String>,
) -> Result<(Dir, PathBuf), String> {
    let Some(hit) = hit else {
        return system_root(app, location.ok_or("Choose a folder.")?);
    };
    let (dir, path) = if let Some(root) = hit.location {
        system_root(app, root)?
    } else {
        let (dir, path, _) = state.current(
            &id.ok_or("Reconnect the folder.")?,
            &Action::Find {
                value: "folders".into(),
            },
        )?;
        (dir, PathBuf::from(path))
    };
    Ok((descend(dir, &hit.relative)?, path.join(hit.relative)))
}

#[derive(Default, Serialize)]
pub struct Results {
    hits: Vec<Hit>,
    limited: bool,
    skipped: usize,
}

fn scan(
    dir: &Dir,
    root: Option<Location>,
    parent: &str,
    needle: &str,
    depth: usize,
    budget: &mut usize,
    out: &mut Results,
) {
    let Ok(entries) = dir.entries() else {
        out.skipped += 1;
        return;
    };
    for entry in entries {
        if *budget == 0 || out.hits.len() >= 40 {
            out.limited = true;
            return;
        }
        *budget -= 1;
        let Ok(entry) = entry else {
            out.skipped += 1;
            continue;
        };
        let Ok(name) = entry.file_name().into_string() else {
            continue;
        };
        if !visible(&name) || !entry.file_type().is_ok_and(|t| t.is_dir()) {
            continue;
        }
        let relative = if parent.is_empty() {
            name.clone()
        } else {
            format!("{parent}/{name}")
        };
        if name.to_lowercase().contains(needle) {
            out.hits.push(Hit {
                location: root,
                relative: relative.clone(),
            });
        }
        if needle.is_empty() {
            continue;
        }
        if depth == 6 {
            out.limited = true;
            continue;
        }
        match dir.open_dir_nofollow(&name) {
            Ok(sub) => scan(&sub, root, &relative, needle, depth + 1, budget, out),
            Err(_) => out.skipped += 1,
        }
    }
}

#[tauri::command]
pub async fn find_folders(
    app: tauri::AppHandle,
    state: State<'_, Workspace>,
    id: Option<String>,
    query: String,
) -> Result<Option<Results>, String> {
    let query = query.trim().to_owned();
    if !query.is_empty() && (!visible(&query) || query.chars().count() > 80) {
        return Err("Enter a folder name without a path.".into());
    }
    let find = Action::Find {
        value: "folders".into(),
    };
    let (label, ask) = if let Some(id) = &id {
        let (_, path, mode) = state.current(id, &find)?;
        (path, mode == Mode::Ask)
    } else {
        ("Desktop, Documents, Downloads and Pictures".into(), true)
    };
    let request = if query.is_empty() {
        "List the folders directly inside".to_owned()
    } else {
        format!("Look for folder names containing “{query}” inside")
    };
    if ask {
        let details=format!("{request} {label}?\n\nMatching folder names will appear in this chat. No files will be opened.");
        let allowed = if let Some(id) = &id {
            state
                .ask(id, super::Access::Search, "Find folders?", details)
                .await?
        } else {
            confirm("Find folders?", details).await
        };
        if !allowed {
            return Ok(None);
        }
    }
    let connected = if let Some(id) = &id {
        Some(state.current(id, &find)?.0)
    } else {
        None
    };
    let out = tauri::async_runtime::spawn_blocking(move || {
        let mut out = Results::default();
        let needle = query.to_lowercase();
        if let Some(dir) = connected {
            scan(&dir, None, "", &needle, 1, &mut 10000, &mut out);
        } else {
            for location in [
                Location::Desktop,
                Location::Documents,
                Location::Downloads,
                Location::Pictures,
            ] {
                match system_root(&app, location) {
                    Ok((dir, _)) => scan(&dir, Some(location), "", &needle, 1, &mut 5000, &mut out),
                    Err(_) => out.skipped += 1,
                }
            }
        }
        out.hits.sort_by_key(|h| h.relative.to_lowercase());
        out
    })
    .await
    .map_err(|_| "Folder search interrupted.")?;
    if let Some(id) = id {
        state.current(&id, &find)?;
    }
    Ok(Some(out))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn folders_are_bounded_and_no_links_or_paths_escape() {
        let path = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        std::fs::create_dir(&path).unwrap();
        let root = Dir::open_ambient_dir(&path, ambient_authority()).unwrap();
        for p in [
            "trip/Archive",
            "Archive",
            ".hidden/Archive",
            "node_modules/Archive",
        ] {
            root.create_dir_all(p).unwrap();
        }
        root.write("Archive.txt", "skip").unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(path.join("trip"), path.join("ArchiveLink")).unwrap();
        let mut out = Results::default();
        scan(&root, None, "", "arch", 1, &mut 100, &mut out);
        assert_eq!(out.hits.len(), 2);
        for h in out.hits {
            assert!(descend(root.try_clone().unwrap(), &h.relative).is_ok());
        }
        for path in [
            "../Archive",
            "/tmp",
            ".hidden",
            "ArchiveLink",
            "trip\\Archive",
            "C:/Users",
        ] {
            assert!(descend(root.try_clone().unwrap(), path).is_err());
        }
        let mut out = Results::default();
        scan(&root, None, "", "", 1, &mut 1, &mut out);
        assert!(out.limited);
        drop(root);
        std::fs::remove_dir_all(path).unwrap();
    }
}
