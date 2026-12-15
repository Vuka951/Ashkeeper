use super::{Access, Action, Mode, Workspace};
use cap_fs_ext::{DirExt, FollowSymlinks, MetadataExt, OpenOptionsFollowExt};
use cap_std::fs::{Dir, Metadata, OpenOptions};
use serde::Deserialize;
use std::{
    io::{Read, Write},
    path::{Component, Path},
};
use tauri::State;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Edit {
    pub file: String,
    pub before: Option<String>,
    pub after: String,
}

fn target(root: &Dir, relative: &str) -> Result<(Dir, String), String> {
    let path = Path::new(relative);
    let mut parts = path.components();
    let Some(Component::Normal(file)) = parts.next_back() else {
        return Err("Choose a visible note.".into());
    };
    let mut dir = root.try_clone().map_err(|e| e.to_string())?;
    for part in parts {
        let Component::Normal(name) = part else {
            return Err("Invalid folder.".into());
        };
        let name = name.to_str().ok_or("Unsupported folder name.")?;
        if name.starts_with('.') || name == "node_modules" || name.contains([':', '\\']) {
            return Err("Invalid folder.".into());
        }
        dir = dir
            .open_dir_nofollow(name)
            .map_err(|_| "Cannot open this folder.")?;
    }
    let file = file.to_str().ok_or("Unsupported filename.")?.to_owned();
    Action::Append {
        value: file.clone(),
        text: "check".into(),
    }
    .validate()?;
    Ok((dir, file))
}

fn read(dir: &Dir, file: &str) -> Result<(String, Metadata), String> {
    let error = "Choose a writable UTF-8 note up to 1 MiB. Links are off limits.";
    if !dir.symlink_metadata(file).is_ok_and(|m| m.is_file()) {
        return Err(error.into());
    }
    let mut options = OpenOptions::new();
    options.read(true).write(true).follow(FollowSymlinks::No);
    let f = dir.open_with(file, &options).map_err(|_| error)?;
    let meta = f.metadata().map_err(|_| error)?;
    if !meta.is_file()
        || meta.nlink() != 1
        || meta.len() > 1_048_576
        || meta.permissions().readonly()
    {
        return Err(error.into());
    }
    let mut contents = String::new();
    f.take(1_048_577)
        .read_to_string(&mut contents)
        .map_err(|_| error)?;
    if contents.len() > 1_048_576 || contents.contains('\0') {
        return Err(error.into());
    }
    Ok((contents, meta))
}

fn revision(original: &str, edit: &Edit) -> Result<String, String> {
    for text in edit.before.iter().chain(std::iter::once(&edit.after)) {
        Action::Append {
            value: "check.md".into(),
            text: text.clone(),
        }
        .validate()?;
    }
    let linebreak = if original.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    };
    let after = edit.after.replace('\n', linebreak);
    let next = if let Some(before) = &edit.before {
        let before = before.replace('\n', linebreak);
        if original.matches(&before).count() != 1 {
            return Err("The original text needs to match exactly once. Nothing changed.".into());
        }
        original.replacen(&before, &after, 1)
    } else {
        let gap = if original.is_empty() || original.ends_with('\n') {
            ""
        } else {
            linebreak
        };
        format!("{original}{gap}{after}{linebreak}")
    };
    if next.len() > 1_048_576 || next == original {
        return Err("The edit is too large or makes no change.".into());
    }
    Ok(next)
}

fn commit(
    dir: &Dir,
    file: &str,
    previous: &str,
    meta: &Metadata,
    updated: &str,
) -> Result<(), String> {
    let temp = format!(".ashkeeper-{}.tmp", uuid::Uuid::new_v4());
    let mut opts = OpenOptions::new();
    opts.create_new(true).write(true);
    #[cfg(unix)]
    {
        use cap_std::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let mut output = dir.open_with(&temp, &opts).map_err(|e| e.to_string())?;
    let result = (|| {
        output
            .write_all(updated.as_bytes())
            .and_then(|_| output.set_permissions(meta.permissions()))
            .and_then(|_| output.sync_all())
            .map_err(|e| e.to_string())?;
        drop(output);
        let (current, now) = read(dir, file)?;
        if previous != current
            || meta.ino() != now.ino()
            || meta.dev() != now.dev()
            || meta.permissions() != now.permissions()
        {
            return Err("The note changed. Search again to review the latest version.".into());
        }
        dir.rename(&temp, dir, file).map_err(|e| e.to_string())
    })();
    if result.is_err() {
        let _ = dir.remove_file(&temp);
    }
    result
}

impl Workspace {
    fn authorize_edit(&self, id: &str, relative: &str) -> Result<(Dir, String, Mode), String> {
        let lock = self.0.lock().map_err(|_| "Folder unavailable.")?;
        let grant = lock
            .as_ref()
            .filter(|g| g.id == id && g.matches.iter().any(|name| name == relative))
            .ok_or("Search again before editing this file.")?;
        let mode = grant.permissions.edit.unwrap_or(Mode::Block);
        if mode == Mode::Block {
            return Err("Editing is blocked.".into());
        }
        Ok((
            grant.dir.try_clone().map_err(|e| e.to_string())?,
            grant.path.clone(),
            mode,
        ))
    }
}

#[tauri::command]
pub async fn edit_match(
    state: State<'_, Workspace>,
    id: String,
    edit: Edit,
) -> Result<bool, String> {
    let (root, path, mode) = state.authorize_edit(&id, &edit.file)?;
    let (dir, file) = target(&root, &edit.file)?;
    let (old, meta) = read(&dir, &file)?;
    let next = revision(&old, &edit)?;
    if mode == Mode::Ask {
        let change = match &edit.before {
            Some(original) => format!("Replace this text\n{original}\n\nWith\n{}", edit.after),
            None => format!("Append this text\n{}", edit.after),
        };
        if !state
            .ask(
                &id,
                Access::Edit,
                "Save changes to this note?",
                format!("{path}\n{}\n\n{change}", edit.file),
            )
            .await?
        {
            return Ok(false);
        }
    }
    state.authorize_edit(&id, &edit.file)?;
    commit(&dir, &file, &old, &meta, &next)?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn edits_are_scoped_exact_and_detect_conflicts() {
        let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        std::fs::create_dir_all(root.join("Travel")).unwrap();
        let file = root.join("Travel/packing.md");
        std::fs::write(&file, "Hat\r\n").unwrap();
        let dir = Dir::open_ambient_dir(&root, cap_std::ambient_authority()).unwrap();
        for invalid in [
            "../other.md",
            ".hidden/packing.md",
            "/other.md",
            "name.sh",
            "Travel/../a.txt",
        ] {
            assert!(target(&dir, invalid).is_err());
        }
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(root.join("Travel"), root.join("alias")).unwrap();
            assert!(target(&dir, "alias/packing.md").is_err());
        }
        let edit = Edit {
            file: "Travel/packing.md".into(),
            before: Some("Hat".into()),
            after: "Cap".into(),
        };
        assert!(revision("Hat Hat", &edit).is_err());
        assert!(revision("hat", &edit).is_err());
        let (parent, name) = target(&dir, &edit.file).unwrap();
        let (old, meta) = read(&parent, &name).unwrap();
        let next = revision(&old, &edit).unwrap();
        assert_eq!(next, "Cap\r\n");
        commit(&parent, &name, &old, &meta, &next).unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), next);
        let add = Edit {
            before: None,
            after: "Coat".into(),
            ..edit
        };
        assert_eq!(revision(&next, &add).unwrap(), "Cap\r\nCoat\r\n");
        let (prior, meta) = read(&parent, &name).unwrap();
        std::fs::write(&file, "Someone else edited this").unwrap();
        assert!(commit(&parent, &name, &prior, &meta, "won't save").is_err());
        assert_eq!(
            std::fs::read_to_string(&file).unwrap(),
            "Someone else edited this"
        );
        drop(parent);
        drop(dir);
        std::fs::remove_dir_all(&root).unwrap();
    }
}
