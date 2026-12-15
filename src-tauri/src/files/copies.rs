use super::{
    confirm, is_image,
    moves::{Batch, Recorded},
    Mode, Workspace,
};
use cap_fs_ext::{FollowSymlinks, MetadataExt, OpenOptionsFollowExt};
use cap_std::fs::{Dir, File, OpenOptions};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    io::{self, Read, Seek, Write},
    path::Path,
};
use tauri::State;

const MAX_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Default, Serialize)]
pub struct Copies {
    created: Vec<String>,
    receipt: Option<String>,
    error: Option<String>,
}

pub(super) fn valid_name(name: &str) -> bool {
    !name.starts_with('.')
        && !name.contains(['/', '\\', ':'])
        && !name
            .chars()
            .any(|c| c.is_control() || matches!(c,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}'))
        && (is_image(name)
            || ["txt", "md", "pdf", "csv"].iter().any(|ext| {
                Path::new(name)
                    .extension()
                    .is_some_and(|s| s.eq_ignore_ascii_case(ext))
            }))
}
impl Workspace {
    fn copy_scope(&self, id: &str, names: &[String]) -> Result<(Dir, String, Mode), String> {
        let guard = self.0.lock().map_err(|_| "Folder unavailable.")?;
        let grant = guard
            .as_ref()
            .filter(|g| g.id == id)
            .ok_or("Reconnect the folder.")?;
        let mode = grant.permissions.duplicate.unwrap_or(Mode::Block);
        if mode == Mode::Block || grant.permissions.find == Mode::Block {
            return Err("Copying isn’t allowed in this folder.".into());
        }
        if names.is_empty()
            || names.len() > 10
            || names.iter().enumerate().any(|(i, n)| {
                !valid_name(n) || !grant.matches.contains(n) || names[..i].contains(n)
            })
        {
            return Err("Choose up to ten distinct images or documents from the latest search in this folder.".into());
        }
        Ok((
            grant.dir.try_clone().map_err(|e| e.to_string())?,
            grant.path.clone(),
            mode,
        ))
    }
}

fn reserve(dir: &Dir, name: &str) -> io::Result<(File, String)> {
    let (stem, ext) = name.rsplit_once('.').ok_or(io::ErrorKind::InvalidInput)?;
    let mut opts = OpenOptions::new();
    opts.create_new(true)
        .write(true)
        .read(true)
        .follow(FollowSymlinks::No);
    #[cfg(unix)]
    {
        use cap_std::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    for index in 1..=100 {
        let suffix = if index == 1 {
            String::new()
        } else {
            format!(" {index}")
        };
        let next = format!("{stem} copy{suffix}.{ext}");
        match dir.open_with(&next, &opts) {
            Ok(file) => return Ok((file, next)),
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

pub(super) fn duplicate(dir: &Dir, name: &str) -> Result<Recorded, String> {
    let invalid = "Choose a regular file up to 64 MiB. Links are off limits.";
    if !valid_name(name) || !dir.symlink_metadata(name).is_ok_and(|m| m.is_file()) {
        return Err(invalid.into());
    }
    let mut opts = OpenOptions::new();
    opts.read(true).follow(FollowSymlinks::No);
    let mut source = dir.open_with(name, &opts).map_err(|_| invalid)?;
    let meta = source.metadata().map_err(|_| invalid)?;
    if !meta.is_file() || meta.nlink() != 1 || meta.len() > MAX_BYTES {
        return Err(invalid.into());
    }
    let (mut output, next) =
        reserve(dir, name).map_err(|e| format!("Couldn’t create a new copy. {e}"))?;
    let mut digest = Sha256::new();
    let result = (|| -> io::Result<()> {
        let written = io::copy(&mut (&mut source).take(MAX_BYTES + 1), &mut output)?;
        output.flush()?;
        output.sync_all()?;
        if written != meta.len() || output.metadata()?.len() != written {
            return Err(io::ErrorKind::InvalidData.into());
        }
        source.rewind()?;
        output.rewind()?;
        let mut left = [0; 16384];
        let mut right = [0; 16384];
        let mut remaining = written;
        while remaining > 0 {
            let n = remaining.min(left.len() as u64) as usize;
            source.read_exact(&mut left[..n])?;
            output.read_exact(&mut right[..n])?;
            if left[..n] != right[..n] {
                return Err(io::ErrorKind::InvalidData.into());
            }
            digest.update(&right[..n]);
            remaining -= n as u64;
        }
        if source.metadata()?.len() != written || output.metadata()?.len() != written {
            return Err(io::ErrorKind::InvalidData.into());
        }
        Ok(())
    })();
    if result.is_err() {
        drop(output);
        if dir.remove_file(&next).is_err() {
            return Err(format!(
                "Verification failed. Check the incomplete copy “{next}”."
            ));
        }
        return Err("Couldn’t verify the new copy. The original is unchanged.".into());
    }
    let meta = output
        .metadata()
        .map_err(|_| format!("Check “{next}”. I couldn't record its file ID."))?;
    Ok(Recorded {
        name: next,
        dev: meta.dev(),
        ino: meta.ino(),
        digest: digest.finalize().into(),
    })
}

#[tauri::command]
pub async fn duplicate_files(
    state: State<'_, Workspace>,
    id: String,
    names: Vec<String>,
    review: bool,
) -> Result<Option<Copies>, String> {
    let (_, path, mode) = state.copy_scope(&id, &names)?;
    let details = format!(
        "{path}\n\n{}\n\nCopies get new names. Originals stay in place.",
        names.join("\n")
    );
    let title = "Make copies in this folder?";
    let allowed = if mode == Mode::Ask {
        state.ask(&id, super::Access::Copy, title, details).await?
    } else {
        !review || confirm(title, details).await
    };
    if !allowed {
        return Ok(None);
    }
    let (dir, _, _) = state.copy_scope(&id, &names)?;
    let (mut report, files) = tauri::async_runtime::spawn_blocking(move || {
        let mut files = Vec::new();
        let mut report = Copies::default();
        for name in names {
            match duplicate(&dir, &name) {
                Ok(new) => {
                    report.created.push(new.name.clone());
                    files.push(new);
                }
                Err(error) => {
                    report.error = Some(format!("Stopped at “{name}”. {error}"));
                    break;
                }
            }
        }
        (report, files)
    })
    .await
    .map_err(|_| "Copy interrupted. Check the destination before retrying.".to_string())?;
    if let Ok(mut lock) = state.0.lock() {
        if let Some(grant) = lock.as_mut().filter(|g| g.id == id) {
            grant.batch = None;
            if report.error.is_none() && !files.is_empty() {
                let receipt = uuid::Uuid::new_v4().to_string();
                grant.batch = Some(Batch {
                    receipt: receipt.clone(),
                    files,
                });
                report.receipt = Some(receipt);
            }
        }
    }
    Ok(Some(report))
}

#[cfg(test)]
mod tests {
    use super::*;
    use cap_std::ambient_authority;
    #[test]
    fn copying_requires_a_current_grant_and_a_match() {
        use super::super::{Grant, Permissions};
        let state = Workspace::default();
        let names = vec![String::from("a.png")];
        *state.0.lock().unwrap() = Some(Grant {
            batch: None,
            dir: Dir::open_ambient_dir(std::env::temp_dir(), ambient_authority()).unwrap(),
            matches: names.clone(),
            path: String::new(),
            id: "current".into(),
            permissions: Permissions {
                chat: false,
                find: Mode::Ask,
                create: Mode::Block,
                append: Mode::Block,
                edit: None,
                duplicate: Some(Mode::Ask),
                move_copies: None,
            },
        });
        assert!(state.copy_scope("current", &names).is_ok());
        assert!(state.copy_scope("old", &names).is_err());
        assert!(state.copy_scope("current", &["other.png".into()]).is_err());
        assert!(state
            .copy_scope("current", &["a.png".into(), "a.png".into()])
            .is_err());
        state
            .0
            .lock()
            .unwrap()
            .as_mut()
            .unwrap()
            .permissions
            .duplicate = None;
        assert!(state.copy_scope("current", &names).is_err());
    }
    #[test]
    fn copies_are_verified_and_never_clobber_existing_files() {
        let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        std::fs::create_dir(&root).unwrap();
        let dir = Dir::open_ambient_dir(&root, ambient_authority()).unwrap();
        for name in ["Screenshot 1.png", "Screenshot 2.png"] {
            dir.write(name, vec![42; 33001]).unwrap();
            let copy = duplicate(&dir, name).unwrap();
            assert_eq!(dir.read(copy.name).unwrap(), dir.read(name).unwrap());
        }
        dir.write("Screenshot 1 copy.png", b"keep").unwrap();
        assert_eq!(
            duplicate(&dir, "Screenshot 1.png").unwrap().name,
            "Screenshot 1 copy 2.png"
        );
        assert_eq!(dir.read("Screenshot 1 copy.png").unwrap(), b"keep");
        for invalid in ["../image.jpg", ".secret.png", "test.sh", "nested/file.md"] {
            assert!(!valid_name(invalid))
        }
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(root.join("Screenshot 1.png"), root.join("link.png"))
                .unwrap();
            assert!(duplicate(&dir, "link.png").is_err());
        }
        dir.hard_link("Screenshot 2.png", &dir, "linked.png")
            .unwrap();
        assert!(duplicate(&dir, "linked.png").is_err());
        drop(dir);
        std::fs::remove_dir_all(root).unwrap();
    }
}
