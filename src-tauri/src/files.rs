mod access;
use access::Access;
pub mod copies;
pub mod documents;
pub mod edits;
pub mod folders;
pub mod moves;
use cap_std::{ambient_authority, fs::Dir};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
pub enum Action {
    Find { value: String },
    Create { value: String },
    Append { value: String, text: String },
}

#[derive(Default, Serialize)]
pub struct Report {
    edit_allowed: bool,
    matches: Vec<String>,
    limited: bool,
    skipped: usize,
    created: bool,
    #[serde(skip)]
    visited: usize,
}

impl Action {
    fn validate(&self) -> Result<(), String> {
        let value = match self {
            Self::Find { value } | Self::Create { value } | Self::Append { value, .. } => value,
        };
        if value.is_empty()
            || value != value.trim()
            || value.chars().count() > 80
            || value.contains(['/', '\\'])
            || value.chars().any(|c| {
                c.is_control() || matches!(c,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}')
            })
        {
            return Err("Enter a name of up to 80 characters without a path.".into());
        }
        if !matches!(self, Self::Find { .. }) {
            let base = value.split('.').next().unwrap().trim().to_uppercase();
            let reserved = matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL")
                || ["COM", "LPT"].iter().any(|prefix| {
                    base.strip_prefix(prefix)
                        .is_some_and(|s| s.len() == 1 && s.as_bytes()[0].is_ascii_digit())
                });
            if reserved
                || value.starts_with('.')
                || value.ends_with('.')
                || !value
                    .chars()
                    .all(|c| c.is_alphanumeric() || " ._-()".contains(c))
            {
                return Err("Use a single visible name. Letters, numbers, spaces, dots, dashes, underscores and parentheses are allowed.".into());
            }
        }
        if let Self::Append { value, text } = self {
            if !matches!(
                Path::new(value)
                    .extension()
                    .and_then(|v| v.to_str())
                    .map(str::to_ascii_lowercase)
                    .as_deref(),
                Some("md" | "txt")
            ) || text.trim().is_empty()
                || text.chars().count() > 500
                || text.chars().any(|c| {
                    (c.is_control() && c != '\n' && c != '\t')
                        || matches!(c,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}')
                })
            {
                return Err("Choose a .txt or .md note and enter up to 500 characters.".into());
            }
        }
        Ok(())
    }
}

fn search(dir: &Dir, base: &Path, needle: &str, depth: usize, report: &mut Report) {
    let Ok(entries) = dir.entries() else {
        report.skipped += 1;
        return;
    };
    for entry in entries {
        if report.visited >= 10000 || report.matches.len() >= 60 {
            report.limited = true;
            return;
        }
        report.visited += 1;
        let Ok(entry) = entry else {
            report.skipped += 1;
            continue;
        };
        let name = entry.file_name();
        let display = name.to_string_lossy();
        if display.starts_with('.') || display == "node_modules" {
            continue;
        }
        let Ok(kind) = entry.file_type() else {
            report.skipped += 1;
            continue;
        };
        if kind.is_symlink() {
            continue;
        }
        let relative = base.join(&name);
        if kind.is_dir() {
            if depth >= 6 {
                report.limited = true;
                continue;
            }
            match cap_fs_ext::DirExt::open_dir_nofollow(dir, &name) {
                Ok(sub) => search(&sub, &relative, needle, depth + 1, report),
                Err(_) => report.skipped += 1,
            }
        } else if kind.is_file() && display.to_lowercase().contains(needle) {
            report.matches.push(relative.to_string_lossy().into_owned());
        }
    }
}

fn append_note(dir: &Dir, name: &str, text: &str) -> Result<(), String> {
    use cap_fs_ext::{FollowSymlinks, MetadataExt, OpenOptionsFollowExt};
    use cap_std::fs::OpenOptions;
    use std::io::{Read, Write};
    const LIMIT: u64 = 1_048_576;
    let invalid = "Choose an existing plain UTF-8 note under 1 MiB. Links are off limits.";
    if !dir.symlink_metadata(name).is_ok_and(|m| m.is_file()) {
        return Err(invalid.into());
    }
    let mut options = OpenOptions::new();
    options.read(true).append(true).follow(FollowSymlinks::No);
    let mut file = dir.open_with(name, &options).map_err(|_| invalid)?;
    let meta = file.metadata().map_err(|_| invalid)?;
    if !meta.is_file() || meta.nlink() != 1 || meta.len() > LIMIT {
        return Err(invalid.into());
    }
    let mut existing = String::new();
    (&mut file)
        .take(LIMIT + 1)
        .read_to_string(&mut existing)
        .map_err(|_| invalid)?;
    let prefix = if existing.is_empty() || existing.ends_with('\n') {
        ""
    } else {
        "\n"
    };
    let suffix = format!("{prefix}{text}\n");
    if existing.contains('\0') || (existing.len() + suffix.len()) as u64 > LIMIT {
        return Err(invalid.into());
    }
    file.write_all(suffix.as_bytes())
        .and_then(|_| file.sync_data())
        .map_err(|e| format!("Check the note before retrying. {e}"))
}

fn run(dir: Dir, action: Action) -> Result<Report, String> {
    action.validate()?;
    let mut report = Report::default();
    match action {
        Action::Find { value } => {
            search(&dir, Path::new(""), &value.to_lowercase(), 0, &mut report);
            report.matches.sort();
        }
        Action::Append { value, text } => append_note(&dir, &value, &text)?,
        Action::Create { value } => {
            dir.create_dir(&value).map_err(|e| {
                if e.kind() == std::io::ErrorKind::AlreadyExists {
                    "That name is already in use.".into()
                } else {
                    format!("Couldn't create the folder. {e}")
                }
            })?;
            report.created = true;
        }
    }
    Ok(report)
}

use std::sync::Mutex;
use tauri::{Manager, State};

#[derive(Clone, Copy, PartialEq, Deserialize, Debug)]
#[serde(rename_all = "lowercase")]
enum Mode {
    Ask,
    Allow,
    Block,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Permissions {
    #[serde(default)]
    chat: bool,
    find: Mode,
    create: Mode,
    append: Mode,
    edit: Option<Mode>,
    duplicate: Option<Mode>,
    move_copies: Option<Mode>,
}

struct Grant {
    batch: Option<moves::Batch>,
    matches: Vec<String>,
    id: String,
    path: String,
    dir: Dir,
    permissions: Permissions,
}

#[derive(Default)]
pub struct Workspace(Mutex<Option<Grant>>);

#[derive(Serialize)]
pub struct Selection {
    desktop: bool,
    id: String,
    path: String,
}

impl Workspace {
    fn current(&self, id: &str, action: &Action) -> Result<(Dir, String, Mode), String> {
        let lock = self.0.lock().map_err(|_| "Folder unavailable.")?;
        let grant = lock
            .as_ref()
            .filter(|g| g.id == id)
            .ok_or("Choose the folder again.")?;
        let mode = match action {
            Action::Find { .. } => grant.permissions.find,
            Action::Create { .. } => grant.permissions.create,
            Action::Append { .. } => grant.permissions.append,
        };
        if mode == Mode::Block {
            return Err("This action is blocked for the chosen folder.".into());
        }
        Ok((
            grant.dir.try_clone().map_err(|e| e.to_string())?,
            grant.path.clone(),
            mode,
        ))
    }
}

async fn confirm(title: &str, text: String) -> bool {
    rfd::AsyncMessageDialog::new()
        .set_title(title)
        .set_description(text)
        .set_buttons(rfd::MessageButtons::OkCancel)
        .show()
        .await
        == rfd::MessageDialogResult::Ok
}

#[tauri::command]
pub async fn choose_workspace(
    app: tauri::AppHandle,
    location: Option<folders::Location>,
    hit: Option<folders::Hit>,
    id: Option<String>,
    state: State<'_, Workspace>,
    permissions: Permissions,
) -> Result<Option<Selection>, String> {
    let desktop_dir = app.path().desktop_dir().ok();
    let (dir, folder) = if location.is_some() || hit.is_some() {
        folders::resolve(&app, &state, location, hit, id)?
    } else {
        let picker = rfd::AsyncFileDialog::new().set_title("Choose a folder for these commands");
        let Some(folder) = picker.pick_folder().await else {
            return Ok(None);
        };
        let dir =
            Dir::open_ambient_dir(folder.path(), ambient_authority()).map_err(|e| e.to_string())?;
        (dir, folder.path().to_path_buf())
    };
    let path = folder.display().to_string();
    let allowed = [
        (
            permissions.move_copies.unwrap_or(Mode::Block),
            "Move the last copies Ashkeeper made into a subfolder",
        ),
        (
            permissions.duplicate.unwrap_or(Mode::Block),
            "Make copies of matching images and documents in this folder",
        ),
        (
            permissions.edit.unwrap_or(Mode::Block),
            "Append or replace text in matching .txt or .md notes here and in subfolders",
        ),
        (
            permissions.find,
            "Search file and folder names here and in subfolders",
        ),
        (permissions.create, "Create folders here"),
        (
            permissions.append,
            "Append text to existing .txt and .md files here",
        ),
    ]
    .into_iter()
    .filter_map(|(mode, label)| (mode == Mode::Allow).then_some(label))
    .collect::<Vec<_>>();
    if permissions.chat && !allowed.is_empty() {
        return Err("Chat access needs approval for each action.".into());
    }
    if !allowed.is_empty()
        && !confirm(
            "Allow these actions without asking?",
            format!(
                "{path}\n\n{}\n\nUntil you disconnect this folder or leave the active chat or command editor.",
                allowed.join("\n")
            ),
        )
        .await
    {
        return Ok(None);
    }
    let id = uuid::Uuid::new_v4().to_string();
    *state.0.lock().map_err(|_| "Folder unavailable.")? = Some(Grant {
        batch: None,
        matches: Vec::new(),
        id: id.clone(),
        path: path.clone(),
        dir,
        permissions,
    });
    Ok(Some(Selection {
        id,
        path,
        desktop: desktop_dir.as_ref() == Some(&folder),
    }))
}

#[tauri::command]
pub fn forget_workspace(state: State<Workspace>) -> Result<(), String> {
    state.0.lock().map_err(|_| "Folder unavailable.")?.take();
    Ok(())
}

#[tauri::command]
pub async fn file_action(
    state: State<'_, Workspace>,
    id: String,
    action: Action,
) -> Result<Option<Report>, String> {
    action.validate()?;
    let (_, path, mode) = state.current(&id, &action)?;
    if mode == Mode::Ask {
        let request = match &action {
            Action::Find { value } => {
                format!("Search filenames containing “{value}” here and in subfolders?")
            }
            Action::Create { value } => format!("Create folder “{value}” here?"),
            Action::Append { value, text } => {
                format!("Add this text to the end of “{value}”?\n\n{text}")
            }
        };
        let access = match &action {
            Action::Find { .. } => Access::Search,
            Action::Create { .. } => Access::Create,
            Action::Append { .. } => Access::Append,
        };
        if !state
            .ask(
                &id,
                access,
                "Allow this action?",
                format!("{path}\n\n{request}"),
            )
            .await?
        {
            return Ok(None);
        }
    }
    // A folder may have been disconnected while a native prompt was open.
    let (dir, _, _) = state.current(&id, &action)?;
    let searching = matches!(action, Action::Find { .. });
    let mut report = tauri::async_runtime::spawn_blocking(move || run(dir, action))
        .await
        .map_err(|_| "File action interrupted.")??;
    if searching {
        let mut guard = state.0.lock().map_err(|_| "Folder unavailable.")?;
        let grant = guard
            .as_mut()
            .filter(|g| g.id == id)
            .ok_or("Folder disconnected.")?;
        grant.matches.clone_from(&report.matches);
        report.edit_allowed = grant.permissions.edit == Some(Mode::Allow);
    }
    Ok(Some(report))
}

fn is_image(name: &str) -> bool {
    let ext = Path::new(name)
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_ascii_lowercase();
    matches!(
        ext.as_str(),
        "png"
            | "jpg"
            | "jpeg"
            | "jpe"
            | "jfif"
            | "apng"
            | "webp"
            | "bmp"
            | "gif"
            | "tif"
            | "tiff"
            | "avif"
            | "heic"
            | "heif"
            | "svg"
            | "ico"
            | "jxl"
            | "raw"
            | "cr2"
            | "dng"
            | "arw"
            | "nef"
            | "psd"
            | "cr3"
            | "orf"
            | "raf"
            | "rw2"
            | "svgz"
            | "jp2"
            | "exr"
    )
}
fn visible_files(dir: &Dir, images: bool) -> Result<Report, String> {
    let mut report = Report::default();
    for entry in dir.entries().map_err(|e| e.to_string())? {
        if report.matches.len() >= 2000 || report.visited >= 50000 {
            report.limited = true;
            break;
        }
        report.visited += 1;
        let Ok(entry) = entry else {
            report.skipped += 1;
            continue;
        };
        let Ok(name) = entry.file_name().into_string() else {
            report.skipped += 1;
            continue;
        };
        if name.starts_with('.') || !entry.file_type().is_ok_and(|t| t.is_file()) {
            continue;
        }
        if !images || is_image(&name) {
            report.matches.push(name);
        }
    }
    report.matches.sort();
    Ok(report)
}

#[tauri::command]
pub async fn list_images(
    state: State<'_, Workspace>,
    id: String,
) -> Result<Option<Report>, String> {
    list(state, id, true).await
}

#[tauri::command]
pub async fn list_files(state: State<'_, Workspace>, id: String) -> Result<Option<Report>, String> {
    list(state, id, false).await
}

async fn list(
    state: State<'_, Workspace>,
    id: String,
    images: bool,
) -> Result<Option<Report>, String> {
    let what = if images {
        "image filenames"
    } else {
        "filenames"
    };
    let find = Action::Find { value: what.into() };
    let (_, path, mode) = state.current(&id, &find)?;
    if mode==Mode::Ask && !state.ask(&id,Access::Search,"List files?",format!("Show {what} in this folder and save the list in this chat? The local model can see matching names.\n\n{path}")).await?{return Ok(None)}
    let (dir, _, _) = state.current(&id, &find)?;
    let report = tauri::async_runtime::spawn_blocking(move || visible_files(&dir, images))
        .await
        .map_err(|_| "Search interrupted.")??;
    let mut lock = state.0.lock().map_err(|_| "Folder unavailable.")?;
    let grant = lock
        .as_mut()
        .filter(|g| g.id == id)
        .ok_or("Folder disconnected.")?;
    grant.matches.clone_from(&report.matches);
    Ok(Some(report))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn images_are_direct_visible_files_only() {
        let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        std::fs::create_dir(&root).unwrap();
        std::fs::create_dir(root.join("folder.png")).unwrap();
        for name in [
            "Photo.HEIC",
            "design.png",
            "file.jpg.txt",
            "folder.png/nested.jpg",
            ".secret.gif",
            "data",
        ] {
            std::fs::write(root.join(name), "").unwrap();
        }
        #[cfg(unix)]
        std::os::unix::fs::symlink(root.join("Photo.HEIC"), root.join("link.jpg")).unwrap();
        let dir = Dir::open_ambient_dir(&root, ambient_authority()).unwrap();
        assert_eq!(
            visible_files(&dir, true).unwrap().matches,
            ["Photo.HEIC", "design.png"]
        );
        drop(dir);
        std::fs::remove_dir_all(root).unwrap();
    }
    fn create(value: &str) -> Action {
        Action::Create {
            value: value.into(),
        }
    }
    #[test]
    fn invalid_actions_are_rejected() {
        for name in [
            "",
            "..",
            ".secret",
            "../folder",
            "a/b",
            "C:\\tmp",
            "a:b",
            "CON",
            "LPT2.txt",
            "file.",
            "a\nname",
            "  x",
        ] {
            assert!(create(name).validate().is_err(), "{name}")
        }
        assert!(serde_json::from_str::<Action>(r#"{"kind":"remove","value":"x"}"#).is_err());
        assert!(
            serde_json::from_str::<Action>(r#"{"kind":"find","value":"x","path":"/"}"#).is_err()
        );
    }
    #[test]
    fn search_and_create_are_bounded() {
        let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        std::fs::create_dir(&root).unwrap();
        let open = || Dir::open_ambient_dir(&root, ambient_authority()).unwrap();
        assert!(run(open(), create("Notes")).unwrap().created);
        assert!(run(open(), create("Notes")).is_err());
        std::fs::write(root.join("Notes/paper.TXT"), "dummy").unwrap();
        std::fs::write(root.join(".hidden.txt"), "dummy").unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(root.join("Notes"), root.join("link")).unwrap();
        let report = run(
            open(),
            Action::Find {
                value: ".txt".into(),
            },
        )
        .unwrap();
        assert_eq!(report.matches.len(), 1);
        assert!(report.matches[0].ends_with("paper.TXT"));
        std::fs::remove_dir_all(root).unwrap();
    }

    fn note(name: &str) -> Action {
        Action::Append {
            value: name.into(),
            text: "Day two".into(),
        }
    }
    #[test]
    fn only_append_to_small_visible_regular_notes() {
        let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        std::fs::create_dir(&root).unwrap();
        let open = || Dir::open_ambient_dir(&root, ambient_authority()).unwrap();
        for name in [
            "../secret.md",
            ".hidden.txt",
            "a.rs",
            "NUL.md",
            "a.md:alt",
            "missing.md",
        ] {
            assert!(run(open(), note(name)).is_err());
        }
        let file = root.join("Log.md");
        std::fs::write(&file, "Day one").unwrap();
        run(open(), note("Log.md")).unwrap();
        let expected = "Day one\nDay two\n";
        assert_eq!(std::fs::read_to_string(&file).unwrap(), expected);
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&file, root.join("link.md")).unwrap();
            assert!(run(open(), note("link.md")).is_err());
        }
        std::fs::hard_link(&file, root.join("alias.md")).unwrap();
        assert!(run(open(), note("alias.md")).is_err());
        assert_eq!(std::fs::read_to_string(&file).unwrap(), expected);
        std::fs::write(root.join("broken.txt"), [0xff]).unwrap();
        assert!(run(open(), note("broken.txt")).is_err());
        std::fs::write(root.join("huge.txt"), vec![b'a'; 1_048_576]).unwrap();
        assert!(run(open(), note("huge.txt")).is_err());
        std::fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn permissions_are_bound_to_one_live_grant() {
        let dir = Dir::open_ambient_dir(std::env::temp_dir(), ambient_authority()).unwrap();
        let state = Workspace(Mutex::new(Some(Grant {
            batch: None,
            matches: Vec::new(),
            id: "current".into(),
            path: "test".into(),
            dir,
            permissions: Permissions {
                chat: false,
                find: Mode::Allow,
                create: Mode::Ask,
                append: Mode::Block,
                edit: None,
                duplicate: None,
                move_copies: None,
            },
        })));
        let search = Action::Find {
            value: "invoice".into(),
        };
        assert!(state.current("previous", &search).is_err());
        assert_eq!(state.current("current", &search).unwrap().2, Mode::Allow);
        assert_eq!(
            state.current("current", &create("Trip")).unwrap().2,
            Mode::Ask
        );
        assert!(state.current("current", &note("Log.md")).is_err());
        state.0.lock().unwrap().take();
        assert!(state.current("current", &search).is_err());
    }
}
