use cap_std::{ambient_authority, fs::Dir};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
pub enum Action {
    Find { value: String },
    Create { value: String },
}

#[derive(Default, Serialize)]
pub struct Report {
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
            Self::Find { value } | Self::Create { value } => value,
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
        if let Self::Create { value } = self {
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
                return Err("Use a single visible folder name. Letters, numbers, spaces, dots, dashes, underscores and parentheses are allowed.".into());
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
            match dir.open_dir(&name) {
                Ok(sub) => search(&sub, &relative, needle, depth + 1, report),
                Err(_) => report.skipped += 1,
            }
        } else if kind.is_file() && display.to_lowercase().contains(needle) {
            report.matches.push(relative.to_string_lossy().into_owned());
        }
    }
}

fn run(dir: Dir, action: Action) -> Result<Report, String> {
    action.validate()?;
    let mut report = Report::default();
    match action {
        Action::Find { value } => {
            search(&dir, Path::new(""), &value.to_lowercase(), 0, &mut report);
            report.matches.sort();
        }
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

#[tauri::command]
pub async fn file_action(action: Action) -> Result<Option<Report>, String> {
    action.validate()?;
    let Some(folder) = rfd::AsyncFileDialog::new()
        .set_title("Choose a folder for this action only")
        .pick_folder()
        .await
    else {
        return Ok(None);
    };
    // Hold the chosen directory handle across confirmation. No renderer-supplied path.
    let dir =
        Dir::open_ambient_dir(folder.path(), ambient_authority()).map_err(|e| e.to_string())?;
    if let Action::Create { value } = &action {
        let decision = rfd::AsyncMessageDialog::new()
            .set_title("Create one folder?")
            .set_description(format!(
                "Create “{value}” inside this folder?\n\n{}",
                folder.path().display()
            ))
            .set_buttons(rfd::MessageButtons::OkCancel)
            .show()
            .await;
        if decision != rfd::MessageDialogResult::Ok {
            return Ok(None);
        }
    }
    tauri::async_runtime::spawn_blocking(move || run(dir, action))
        .await
        .map_err(|_| "File action interrupted.")?
        .map(Some)
}
#[cfg(test)]
mod tests {
    use super::*;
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
}
