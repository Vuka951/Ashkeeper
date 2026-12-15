use super::{confirm, Action, Grant, Mode, Workspace};
use cap_fs_ext::{DirExt, FollowSymlinks, MetadataExt, OpenOptionsFollowExt};
use cap_std::fs::{Dir, OpenOptions};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::io::{self, Read};
use tauri::State;

// Only the producer in copies.rs can put names in this batch. Neither the
// renderer nor the model supplies source paths for a move.
pub(super) struct Recorded {
    pub name: String,
    pub dev: u64,
    pub ino: u64,
    pub digest: [u8; 32],
}
pub(super) struct Batch {
    pub receipt: String,
    pub files: Vec<Recorded>,
}
#[derive(Default, Serialize)]
pub struct Moved {
    moved: Vec<String>,
    error: Option<String>,
}

fn unchanged(root: &Dir, file: &Recorded) -> bool {
    let mut options = OpenOptions::new();
    options.read(true).follow(FollowSymlinks::No);
    if !root.symlink_metadata(&file.name).is_ok_and(|m| m.is_file()) {
        return false;
    }
    let Ok(input) = root.open_with(&file.name, &options) else {
        return false;
    };
    let Ok(meta) = input.metadata() else {
        return false;
    };
    if !meta.is_file()
        || meta.dev() != file.dev
        || meta.ino() != file.ino
        || meta.nlink() != 1
        || meta.len() > 64 * 1024 * 1024
    {
        return false;
    }
    let mut sha = Sha256::new();
    io::copy(&mut input.take(meta.len() + 1), &mut sha).is_ok_and(|n| n == meta.len())
        && <[u8; 32]>::from(sha.finalize()) == file.digest
}

// Both directory descriptors stay open. Never use an overwriting rename.
#[cfg(any(target_os = "macos", target_os = "linux"))]
pub(super) fn transfer(root: &Dir, dest: &Dir, name: &str, new_name: &str) -> io::Result<()> {
    rustix::fs::renameat_with(
        root,
        name,
        dest,
        new_name,
        rustix::fs::RenameFlags::NOREPLACE,
    )?;
    Ok(())
}
#[cfg(not(any(target_os = "macos", target_os = "linux")))]
pub(super) fn transfer(root: &Dir, dest: &Dir, name: &str, new_name: &str) -> io::Result<()> {
    root.hard_link(name, dest, new_name)?;
    root.remove_file(name)
}

fn authorized<'a>(
    grant: Option<&'a Grant>,
    id: &str,
    receipt: &str,
) -> Result<(&'a Batch, Mode), String> {
    let g = grant
        .filter(|g| g.id == id)
        .ok_or("This folder is disconnected.")?;
    let batch = g
        .batch
        .as_ref()
        .filter(|b| b.receipt == receipt)
        .ok_or("I no longer have those copies in this chat.")?;
    let modes = [
        g.permissions.create,
        g.permissions.duplicate.unwrap_or(Mode::Block),
        g.permissions.move_copies.unwrap_or(Mode::Block),
    ];
    if modes.contains(&Mode::Block) {
        return Err("Moving copies is blocked here.".into());
    }
    Ok((
        batch,
        if modes[2] == Mode::Ask {
            Mode::Ask
        } else {
            Mode::Allow
        },
    ))
}

fn relocate(root: &Dir, batch: &Batch, folder: &str, new_folder: bool) -> Result<Moved, String> {
    Action::Create {
        value: folder.into(),
    }
    .validate()?;
    for file in &batch.files {
        if !unchanged(root, file) {
            return Err(format!(
                "“{}” changed or disappeared. Nothing moved.",
                file.name
            ));
        }
    }
    if new_folder {
        root.create_dir(folder).map_err(|e|if e.kind()==io::ErrorKind::AlreadyExists {
            format!("“{folder}” already exists. Choose a new name or ask to move the copies into the existing folder.")
        } else {format!("Couldn't create “{folder}”. {e}")})?;
    }
    let dest = root.open_dir_nofollow(folder).map_err(|_| {
        format!("I couldn't open “{folder}”. Choose a direct subfolder that isn't a link.")
    })?;
    for file in &batch.files {
        if !matches!(dest.symlink_metadata(&file.name), Err(e) if e.kind()==io::ErrorKind::NotFound)
        {
            return Err(format!(
                "Can't reserve “{}” in “{folder}”. Nothing moved.",
                file.name
            ));
        }
    }
    let mut report = Moved::default();
    for file in &batch.files {
        if !root.symlink_metadata(&file.name).is_ok_and(|m| {
            m.is_file() && m.dev() == file.dev && m.ino() == file.ino && m.nlink() == 1
        }) || transfer(root, &dest, &file.name, &file.name).is_err()
        {
            report.error = Some(format!(
                "Stopped at “{}”. Check both folders before trying again.",
                file.name
            ));
            break;
        }
        report.moved.push(format!("{folder}/{}", file.name));
    }
    Ok(report)
}

#[tauri::command]
pub async fn move_copies(
    app: tauri::AppHandle,
    state: State<'_, Workspace>,
    id: String,
    receipt: String,
    folder: String,
    new_folder: bool,
    review: bool,
) -> Result<Option<Moved>, String> {
    use tauri::Manager;
    Action::Create {
        value: folder.clone(),
    }
    .validate()?;
    let (mode, details) = {
        let lock = state.0.lock().map_err(|_| "Folder unavailable.")?;
        let (batch, mode) = authorized(lock.as_ref(), &id, &receipt)?;
        let names = batch
            .files
            .iter()
            .map(|f| f.name.as_str())
            .collect::<Vec<_>>()
            .join("\n");
        let path = &lock.as_ref().ok_or("Folder disconnected.")?.path;
        let action = if new_folder {
            "Create a new folder and move these copies into it"
        } else {
            "Move these copies into the existing folder"
        };
        (mode,format!("{action}?\n\n{path}\n→ {folder}\n\n{names}\n\nThe originals will stay where they are."))
    };
    let allowed = if mode == Mode::Ask {
        state
            .ask(&id, super::Access::Move, "Move copies?", details)
            .await?
    } else {
        !review || confirm("Move copies?", details).await
    };
    if !allowed {
        return Ok(None);
    }
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<Workspace>();
        let mut lock = state.0.lock().map_err(|_| "Folder unavailable.")?;
        let (batch, _) = authorized(lock.as_ref(), &id, &receipt)?;
        let grant = lock.as_ref().ok_or("Folder disconnected.")?;
        let result = relocate(&grant.dir, batch, &folder, new_folder)?;
        if let Some(g) = lock.as_mut() {
            g.batch = None;
        }
        Ok(Some(result))
    })
    .await
    .map_err(|_| "Move interrupted. Check both folders before retrying.")?
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::{copies::duplicate, Permissions};
    use cap_std::ambient_authority;
    #[test]
    fn only_a_live_batch_can_move_and_originals_stay_put() {
        let path = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        std::fs::create_dir(&path).unwrap();
        let dir = Dir::open_ambient_dir(&path, ambient_authority()).unwrap();
        let mut files = Vec::new();
        for n in ["A.png", "B.png"] {
            dir.write(n, n).unwrap();
            files.push(duplicate(&dir, n).unwrap());
        }
        let mut grant = Grant {
            dir,
            path: String::new(),
            id: "chat".into(),
            matches: vec![],
            batch: Some(Batch {
                files,
                receipt: "batch".into(),
            }),
            permissions: Permissions {
                chat: false,
                find: Mode::Allow,
                create: Mode::Allow,
                append: Mode::Block,
                edit: None,
                duplicate: Some(Mode::Allow),
                move_copies: Some(Mode::Ask),
            },
        };
        assert!(authorized(Some(&grant), "other", "batch").is_err());
        assert!(authorized(Some(&grant), "chat", "stale").is_err());
        assert_eq!(
            authorized(Some(&grant), "chat", "batch").unwrap().1,
            Mode::Ask
        );
        grant.permissions.move_copies = None;
        assert!(authorized(Some(&grant), "chat", "batch").is_err());
        let root = &grant.dir;
        let batch = grant.batch.as_ref().unwrap();
        for name in ["..", "../Archive", "a/b", ".secrets"] {
            assert!(relocate(root, batch, name, true).is_err());
        }
        root.create_dir("Used").unwrap();
        root.write("Used/B copy.png", "keep").unwrap();
        assert!(relocate(root, batch, "Used", true).is_err());
        assert!(relocate(root, batch, "Used", false).is_err());
        assert_eq!(root.read("Used/B copy.png").unwrap(), b"keep");
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(path.join("Used"), path.join("Link")).unwrap();
            assert!(relocate(root, batch, "Link", false).is_err());
        }
        root.write("B copy.png", "alter").unwrap();
        assert!(relocate(root, batch, "Archive", true).is_err());
        root.write("B copy.png", "B.png").unwrap();
        let report = relocate(root, batch, "Archive", true).unwrap();
        assert_eq!(report.moved, ["Archive/A copy.png", "Archive/B copy.png"]);
        assert!(relocate(root, batch, "Other", true).is_err());
        for n in ["A", "B"] {
            assert!(!root.exists(format!("{n} copy.png")));
            assert_eq!(
                root.read(format!("Archive/{n} copy.png")).unwrap(),
                root.read(format!("{n}.png")).unwrap()
            );
        }
        drop(grant);
        std::fs::remove_dir_all(path).unwrap();
    }
}
