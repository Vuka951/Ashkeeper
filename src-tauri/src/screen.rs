use std::{io::Write, path::Path};
use tauri::WebviewWindow;

fn allowed(window: &WebviewWindow) -> Result<(), String> {
    if window.label() != "main" || crate::privacy::screen_locked() {
        return Err("Return to the unlocked chat window.".into());
    }
    Ok(())
}

fn valid_text(text: &str) -> bool {
    !text.trim().is_empty()
        && text.len() <= 32_000
        && !text.chars().any(|c| {
            (c.is_control() && !matches!(c, '\n' | '\t'))
                || matches!(c,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}')
        })
}

fn save_new(path: &Path, text: &str) -> Result<(), String> {
    let Some(dir) = path.parent() else {
        return Err("Choose a local folder.".into());
    };
    if !path.is_absolute() || path.extension().is_none_or(|ext| ext != "txt") || !valid_text(text) {
        return Err("Choose a new .txt file and review the selected text.".into());
    }
    let mut tmp =
        tempfile::NamedTempFile::new_in(dir).map_err(|_| "Cannot create the document here.")?;
    tmp.write_all(text.as_bytes())
        .map_err(|_| "Could not save this document.")?;
    tmp.persist_noclobber(path)
        .map_err(|_| "Choose a new filename. Existing files are never replaced.")?;
    Ok(())
}

// The caller may supply text, never an app identifier, filename or command.
#[tauri::command]
pub async fn save_screen_text(
    window: WebviewWindow,
    text: String,
    open: bool,
) -> Result<bool, String> {
    allowed(&window)?;
    if !valid_text(&text) || (open && !cfg!(target_os = "macos")) {
        return Err("Select plain text and a supported destination.".into());
    }
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title(if open {
            "Save a new text file and open it in TextEdit"
        } else {
            "Save reviewed screen text"
        })
        .set_file_name("Screen notes.txt")
        .add_filter("Plain text", &["txt"])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    allowed(&window)?;
    save_new(file.path(), &text)?;
    #[cfg(target_os = "macos")]
    if open {
        let path = file.path();
        if crate::privacy::screen_locked()
            || !path
                .symlink_metadata()
                .is_ok_and(|m| m.is_file() && m.len() == text.len() as u64)
        {
            return Err("Saved. The file or session changed before opening.".into());
        }
        let status = tokio::process::Command::new("/usr/bin/open")
            .args(["-a", "/System/Applications/TextEdit.app"])
            .arg(path)
            .stdin(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .await;
        if !status.is_ok_and(|s| s.success()) {
            return Err("Saved. TextEdit could not open this copy.".into());
        }
    }
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn screen_text_creates_plain_files_only() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("notes.txt");
        let text = "Project\n草稿\n$(not a command)";
        save_new(&path, text).unwrap();
        assert!(save_new(&path, "overwrite").is_err());
        assert_eq!(std::fs::read_to_string(path).unwrap(), text);
        for name in ["notes.txt.app", "notes", "notes.zip"] {
            assert!(save_new(&dir.path().join(name), text).is_err());
        }
        for content in ["  ", "x\0y", "foo\u{202e}bar", &"x".repeat(32_001)] {
            assert!(!valid_text(content));
        }
    }
}

#[tauri::command]
pub fn window_access(window: WebviewWindow, prompt: bool) -> Result<Option<bool>, String> {
    allowed(&window)?;
    #[cfg(target_os = "macos")]
    {
        extern "C" {
            fn ash_window_access(prompt: bool) -> bool;
        }
        // No pointers cross this boundary. Only an explicit UI request can prompt.
        Ok(Some(unsafe { ash_window_access(prompt) }))
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = prompt;
        Ok(None)
    }
}

#[derive(Clone, Copy, serde::Serialize, serde::Deserialize)]
pub enum ReaderApp {
    TextEdit,
    Preview,
}

#[derive(serde::Serialize)]
pub struct Target {
    token: String,
    app: ReaderApp,
    title: String,
}

#[tauri::command]
pub async fn inspect_window(window: WebviewWindow, app: ReaderApp) -> Result<Target, String> {
    allowed(&window)?;
    #[cfg(target_os = "macos")]
    {
        let target = tauri::async_runtime::spawn_blocking(move || inspect(app))
            .await
            .map_err(|_| "Window inspection failed.")??;
        if allowed(&window).is_err() {
            forget_window(target.token);
            return Err("Chat locked. Inspect again.".into());
        }
        Ok(target)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
        Err("Window inspection requires macOS.".into())
    }
}

#[cfg(target_os = "macos")]
fn inspect(app: ReaderApp) -> Result<Target, String> {
    extern "C" {
        fn ash_window_inspect(preview: bool, key: *const std::ffi::c_char)
            -> *mut std::ffi::c_char;
        fn free(p: *mut std::ffi::c_void);
    }
    let token = uuid::Uuid::new_v4().to_string();
    let key = std::ffi::CString::new(token.as_str()).unwrap();
    // The bridge returns only a strdup-owned title; the AX handle stays native.
    let title = unsafe {
        let p = ash_window_inspect(matches!(app, ReaderApp::Preview), key.as_ptr());
        if p.is_null() {
            return Err("Open a regular document in the selected app, dismiss dialogs and check Accessibility access.".into());
        }
        let result = std::ffi::CStr::from_ptr(p).to_string_lossy().into_owned();
        free(p.cast());
        result
    };
    Ok(Target { token, app, title })
}

#[tauri::command]
pub fn forget_window(token: String) {
    #[cfg(target_os = "macos")]
    {
        extern "C" {
            fn ash_window_forget(key: *const std::ffi::c_char);
        }
        if let Ok(key) = std::ffi::CString::new(token) {
            // The token is borrowed only for this call.
            unsafe { ash_window_forget(key.as_ptr()) }
        }
    }
    #[cfg(not(target_os = "macos"))]
    let _ = token;
}

#[cfg(test)]
mod reader_tests {
    use super::*;
    #[test]
    fn screen_reader_only_accepts_named_apps() {
        for name in [
            "Terminal",
            "Calculator",
            "Finder",
            "/System/Applications/TextEdit.app",
            "com.apple.Preview",
        ] {
            assert!(serde_json::from_value::<ReaderApp>(serde_json::json!(name)).is_err());
        }
        for name in ["TextEdit", "Preview"] {
            assert!(serde_json::from_value::<ReaderApp>(serde_json::json!(name)).is_ok());
        }
    }
}
