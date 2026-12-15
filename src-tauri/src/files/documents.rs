use super::{
    confirm,
    copies::valid_name,
    folders::{descend, visible},
    moves::transfer,
    Action, Mode, Workspace,
};
use cap_fs_ext::{FollowSymlinks, MetadataExt, OpenOptionsFollowExt};
use cap_std::fs::{Dir, Metadata, OpenOptions};
use serde::{Deserialize, Serialize};
use std::{
    io::{Read, Write},
    path::Path,
    process::Command,
    time::UNIX_EPOCH,
};
use tauri::State;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Request {
    Details,
    Preview,
    Open,
    Rename { to: String },
    CreateNote { text: String },
}

#[derive(Default, Serialize)]
pub struct ResultInfo {
    bytes: u64,
    modified: Option<u64>,
    text: Option<String>,
    truncated: bool,
    file: String,
}

fn extension(name: &str) -> String {
    Path::new(name)
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_ascii_lowercase()
}
fn launchable(name: &str) -> bool {
    valid_name(name) && !matches!(extension(name).as_str(), "svg" | "svgz")
}
fn allowed_text(name: &str) -> bool {
    matches!(
        extension(name).as_str(),
        "md" | "txt"
            | "csv"
            | "json"
            | "toml"
            | "yaml"
            | "yml"
            | "log"
            | "rs"
            | "ts"
            | "tsx"
            | "js"
            | "jsx"
            | "css"
            | "html"
            | "swift"
            | "py"
            | "go"
            | "java"
            | "c"
            | "cpp"
            | "h"
            | "sql"
    )
}

fn file_info(dir: &Dir, name: &str) -> Result<Metadata, String> {
    let meta = dir
        .symlink_metadata(name)
        .map_err(|_| "File missing. Search again.")?;
    if !meta.is_file() || meta.nlink() != 1 {
        return Err("Choose a regular file. Links are off limits.".into());
    }
    Ok(meta)
}
fn same(a: &Metadata, b: &Metadata) -> bool {
    a.dev() == b.dev()
        && a.ino() == b.ino()
        && a.len() == b.len()
        && a.modified().ok() == b.modified().ok()
}
fn preview(dir: &Dir, name: &str, meta: &Metadata) -> Result<(String, bool), String> {
    let mut options = OpenOptions::new();
    options.read(true).follow(FollowSymlinks::No);
    let input = dir.open_with(name, &options).map_err(|e| e.to_string())?;
    if !same(meta, &input.metadata().map_err(|e| e.to_string())?) {
        return Err("File changed. Try again.".into());
    }
    let mut bytes = Vec::new();
    input
        .take(16385)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;
    let truncated = bytes.len() > 16384;
    bytes.truncate(16384);
    if bytes.contains(&0) {
        return Err("Choose a UTF-8 text file.".into());
    }
    if let Err(e) = std::str::from_utf8(&bytes) {
        if !truncated || e.error_len().is_some() {
            return Err("Choose a UTF-8 text file.".into());
        }
        bytes.truncate(e.valid_up_to());
    }
    Ok((
        String::from_utf8(bytes).map_err(|e| e.to_string())?,
        truncated,
    ))
}
fn create(dir: &Dir, name: &str, text: &str) -> Result<(), String> {
    Action::Append {
        value: name.to_string(),
        text: if text.is_empty() {
            "new".into()
        } else {
            text.into()
        },
    }
    .validate()?;
    let mut options = OpenOptions::new();
    options
        .create_new(true)
        .write(true)
        .follow(FollowSymlinks::No);
    #[cfg(unix)]
    {
        use cap_std::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut out = dir
        .open_with(name, &options)
        .map_err(|e| format!("Couldn't create “{name}”. {e}"))?;
    out.write_all(text.as_bytes())
        .and_then(|_| out.sync_all())
        .map_err(|e| format!("Check the new note. {e}"))
}

fn validate(request: &Request, name: &str) -> Result<(), String> {
    if !visible(name) {
        return Err("Choose a visible filename.".into());
    }
    match request {
        Request::Preview if !allowed_text(name) => {
            Err("Preview works with text and code. To read a PDF, attach it to a message.".into())
        }
        Request::Open if !launchable(name) => {
            Err("Open supports images, PDF, CSV, Markdown and text documents.".into())
        }
        Request::Rename { to } => {
            Action::Create { value: to.clone() }.validate()?;
            if !valid_name(name)
                || !valid_name(to)
                || extension(name) != extension(to)
                || name.eq_ignore_ascii_case(to)
            {
                return Err(
                    "Choose a different image or document name with the same extension.".into(),
                );
            }
            Ok(())
        }
        Request::CreateNote { text } => Action::Append {
            value: name.into(),
            text: if text.is_empty() {
                "new".into()
            } else {
                text.clone()
            },
        }
        .validate(),
        _ => Ok(()),
    }
}

fn launch(path: &Path) -> Result<(), String> {
    // Pass exactly one absolute path as a separate argument. Never use a shell.
    if !path.is_absolute() {
        return Err("The file path is unavailable.".into());
    }
    #[cfg(target_os = "macos")]
    let program = "/usr/bin/open";
    #[cfg(windows)]
    let program = "explorer.exe";
    #[cfg(not(any(windows, target_os = "macos")))]
    let program = "xdg-open";
    let status = Command::new(program)
        .arg(path)
        .status()
        .map_err(|e| format!("Couldn't start the default app. {e}"))?;
    if !status.success() && !cfg!(windows) {
        return Err("The system couldn't open this file.".into());
    }
    Ok(())
}

impl Workspace {
    fn document_root(&self, id: &str, file: &str, creating: bool) -> Result<(Dir, String), String> {
        let lock = self.0.lock().map_err(|_| "Folder unavailable.")?;
        let g = lock
            .as_ref()
            .filter(|g| g.id == id && g.permissions.chat)
            .ok_or("Reconnect the folder.")?;
        if creating {
            if g.permissions.create == Mode::Block || !visible(file) {
                return Err("Choose a new note in this folder.".into());
            }
        } else if g.permissions.find == Mode::Block || !g.matches.iter().any(|name| name == file) {
            return Err("Search again before using that file.".into());
        }
        let dir = g.dir.try_clone().map_err(|e| e.to_string())?;
        let normalized = file.replace(std::path::MAIN_SEPARATOR, "/");
        let parent = match normalized.rsplit_once('/') {
            Some((parent, _)) => descend(dir, parent)?,
            None => dir,
        };
        Ok((parent, g.path.clone()))
    }
}

#[tauri::command]
pub async fn document(
    state: State<'_, Workspace>,
    id: String,
    file: String,
    request: Request,
) -> Result<Option<ResultInfo>, String> {
    let creating = matches!(request, Request::CreateNote { .. });
    let (parent, path) = state.document_root(&id, &file, creating)?;
    let relative = Path::new(&file);
    let name = relative
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or("Invalid name.")?;
    validate(&request, name)?;
    let old = if creating {
        None
    } else {
        Some(file_info(&parent, name)?)
    };
    let (title, details) = match &request {
        Request::Details => (
            "Check file details?",
            "Show size and modification time in this chat.".to_owned(),
        ),
        Request::Preview => (
            "Preview text?",
            "Save the first 16 KiB as plain text in this chat.".to_owned(),
        ),
        Request::Open => (
            "Open in the default app?",
            "The other app will have access to this file.".to_owned(),
        ),
        Request::Rename { to } => (
            "Rename this file?",
            format!("New name\n{to}\n\nExisting files will stay in place."),
        ),
        Request::CreateNote { text } => ("Create a new note?", text.clone()),
    };
    let absolute = Path::new(&path).join(relative);
    if !confirm(title, format!("{}\n\n{details}", absolute.display())).await {
        return Ok(None);
    }
    let (parent, _) = state.document_root(&id, &file, creating)?;
    let mut report = ResultInfo {
        file: file.clone(),
        ..Default::default()
    };
    if let Some(old) = old {
        let now = file_info(&parent, name)?;
        if !same(&old, &now) {
            return Err("The file changed. Search again.".into());
        }
        report.bytes = now.len();
        report.modified = now
            .modified()
            .ok()
            .and_then(|t| t.into_std().duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs());
        match request {
            Request::Details => {}
            Request::Preview => {
                let (text, truncated) = preview(&parent, name, &now)?;
                report.text = Some(text);
                report.truncated = truncated;
            }
            Request::Open => {
                let on_disk = std::fs::symlink_metadata(&absolute).map_err(|e| e.to_string())?;
                if !on_disk.is_file() {
                    return Err("The path changed.".into());
                }
                let actual = Dir::open_ambient_dir(
                    absolute.parent().ok_or("Missing parent.")?,
                    cap_std::ambient_authority(),
                )
                .map_err(|e| e.to_string())?;
                if !same(&now, &file_info(&actual, name)?) {
                    return Err("The path changed.".into());
                }
                tauri::async_runtime::spawn_blocking(move || launch(&absolute))
                    .await
                    .map_err(|_| "Open interrupted.")??;
            }
            Request::Rename { to } => {
                transfer(&parent, &parent, name, &to)
                    .map_err(|e| format!("Couldn't rename “{name}”. Check both names. {e}"))?;
                report.file = relative.with_file_name(to).display().to_string();
            }
            Request::CreateNote { .. } => unreachable!(),
        }
    } else if let Request::CreateNote { text } = request {
        create(&parent, name, &text)?;
    }
    let mut lock = state.0.lock().map_err(|_| "Folder unavailable.")?;
    if let Some(g) = lock.as_mut().filter(|g| g.id == id) {
        g.matches = vec![report.file.clone()];
    }
    Ok(Some(report))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(target_os = "macos")]
    #[test]
    #[ignore = "opens a synthetic document with the default macOS text viewer"]
    fn default_text_app() {
        let path =
            std::env::temp_dir().join(format!("Ashkeeper-check-{}.txt", uuid::Uuid::new_v4()));
        let mut file = std::fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&path)
            .unwrap();
        file.write_all(b"Ashkeeper file opening test. This is a temporary document.")
            .unwrap();
        drop(file);
        launch(&path).unwrap();
        println!("Opened {}", path.display());
    }
    #[test]
    fn note_lifecycle_and_open_restrictions() {
        let path = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        std::fs::create_dir(&path).unwrap();
        let dir = Dir::open_ambient_dir(&path, cap_std::ambient_authority()).unwrap();
        create(&dir, "Trip.md", "Walk").unwrap();
        assert!(create(&dir, "Trip.md", "overwrite").is_err());
        assert!(create(&dir, "../Trip.md", "escape").is_err());
        for to in ["../other.md", "Trip.sh", "Trip.md", "other.txt"] {
            assert!(validate(&Request::Rename { to: to.into() }, "Trip.md").is_err());
        }
        transfer(&dir, &dir, "Trip.md", "Plan.md").unwrap();
        let meta = file_info(&dir, "Plan.md").unwrap();
        assert_eq!(
            preview(&dir, "Plan.md", &meta).unwrap(),
            ("Walk".into(), false)
        );
        dir.write("exists.md", "keep").unwrap();
        assert!(transfer(&dir, &dir, "Plan.md", "exists.md").is_err());
        assert_eq!(dir.read("exists.md").unwrap(), b"keep");
        for name in [
            "script.sh",
            "run.exe",
            "shortcut.lnk",
            ".env",
            "test.png.command",
            "evil.svg",
            "a:b.txt",
        ] {
            assert!(!launchable(name));
        }
        assert!(launchable("Plan.md"));
        dir.write("long.txt", "abc€".repeat(3000)).unwrap();
        assert!(
            preview(&dir, "long.txt", &file_info(&dir, "long.txt").unwrap())
                .unwrap()
                .1
        );
        drop(dir);
        std::fs::remove_dir_all(path).unwrap();
    }
}
