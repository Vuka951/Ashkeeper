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

fn valid_table(text: &str) -> bool {
    if !valid_text(text) || text.encode_utf16().count() > 8000 {
        return false;
    }
    let rows: Vec<_> = text.split('\n').collect();
    let width = rows[0].split('\t').count();
    (2..=120).contains(&rows.len())
        && (2..=12).contains(&width)
        && rows.len() * width <= 400
        && rows.iter().all(|row| {
            row.split('\t').count() == width
                && row.split('\t').all(|cell| {
                    cell.chars()
                        .next()
                        .is_some_and(|c| c.is_alphanumeric() || c == '\'')
                        && cell.encode_utf16().count() <= 301
                        && !cell.contains(['"', '\u{2028}', '\u{2029}'])
                })
        })
}

fn save_new(path: &Path, text: &str, table: bool) -> Result<std::fs::File, String> {
    let Some(dir) = path.parent() else {
        return Err("Choose a local folder.".into());
    };
    let extension = if table { "tsv" } else { "txt" };
    if !path.is_absolute()
        || path.extension().is_none_or(|ext| ext != extension)
        || !(if table {
            valid_table(text)
        } else {
            valid_text(text)
        })
    {
        return Err(format!(
            "Choose a new .{extension} file and review the selected text."
        ));
    }
    let mut tmp =
        tempfile::NamedTempFile::new_in(dir).map_err(|_| "Cannot create the document here.")?;
    tmp.write_all(text.as_bytes())
        .map_err(|_| "Could not save this document.")?;
    tmp.persist_noclobber(path)
        .map_err(|_| "Choose a new filename. Existing files are never replaced.".to_owned())
}

#[cfg(target_os = "macos")]
fn same_copy(path: &Path, file: &std::fs::File, text: &str) -> bool {
    use std::os::unix::fs::{FileExt, MetadataExt};
    let (Ok(original), Ok(current)) = (file.metadata(), path.symlink_metadata()) else {
        return false;
    };
    let mut buffer = vec![0; text.len()];
    current.is_file()
        && original.dev() == current.dev()
        && original.ino() == current.ino()
        && current.len() == text.len() as u64
        && file.read_exact_at(&mut buffer, 0).is_ok()
        && buffer == text.as_bytes()
}

// The caller may supply text, never an app identifier, filename or command.
#[tauri::command]
pub async fn save_screen_text(
    window: WebviewWindow,
    text: String,
    open: bool,
    table: Option<bool>,
) -> Result<bool, String> {
    allowed(&window)?;
    let table = table.unwrap_or(false);
    if !valid_text(&text)
        || (table && (open || !valid_table(&text)))
        || (open && !cfg!(target_os = "macos"))
    {
        return Err("Select plain text and a supported destination.".into());
    }
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title(if table {
            "Save reviewed table"
        } else if open {
            "Save a new text file and open it in TextEdit"
        } else {
            "Save reviewed screen text"
        })
        .set_file_name(if table {
            "Screen table.tsv"
        } else {
            "Screen notes.txt"
        })
        .add_filter("Plain text", &[if table { "tsv" } else { "txt" }])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    allowed(&window)?;
    let copy = save_new(file.path(), &text, table)?;
    #[cfg(not(target_os = "macos"))]
    drop(copy);
    #[cfg(target_os = "macos")]
    if open {
        let path = file.path();
        if crate::privacy::screen_locked() || !same_copy(path, &copy, &text) {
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
    position: Option<f64>,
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
        fn ash_window_inspect(
            preview: bool,
            key: *const std::ffi::c_char,
            position: *mut f64,
        ) -> *mut std::ffi::c_char;
        fn free(p: *mut std::ffi::c_void);
    }
    let token = uuid::Uuid::new_v4().to_string();
    let key = std::ffi::CString::new(token.as_str()).unwrap();
    // The bridge returns only a strdup-owned title; the AX handle stays native.
    let mut offset = -1.0;
    let title = unsafe {
        let p = ash_window_inspect(matches!(app, ReaderApp::Preview), key.as_ptr(), &mut offset);
        if p.is_null() {
            return Err("Open a regular document in the selected app, dismiss dialogs and check Accessibility access.".into());
        }
        let result = std::ffi::CStr::from_ptr(p).to_string_lossy().into_owned();
        free(p.cast());
        result
    };
    Ok(Target {
        token,
        app,
        title,
        position: (0.0..=1.0).contains(&offset).then_some(offset),
    })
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

#[derive(Clone, Copy, serde::Deserialize)]
#[repr(i32)]
pub enum WindowAction {
    Raise = 1,
    ScrollUp = 2,
    ScrollDown = 3,
    Restore = 4,
}

#[derive(serde::Serialize)]
pub struct ActionReceipt {
    message: &'static str,
    undo: Option<String>,
}

#[cfg(target_os = "macos")]
extern "C" fn unlocked() -> bool {
    !crate::privacy::screen_locked()
}

#[cfg(target_os = "macos")]
async fn confirm_action(
    window: &WebviewWindow,
    token: &str,
    action: WindowAction,
) -> Result<ActionReceipt, String> {
    extern "C" {
        fn ash_window_describe(key: *const std::ffi::c_char) -> *mut std::ffi::c_char;
        fn ash_window_act(
            key: *const std::ffi::c_char,
            action: i32,
            undo_key: *const std::ffi::c_char,
            unlocked: extern "C" fn() -> bool,
        ) -> i32;
        fn free(p: *mut std::ffi::c_void);
    }
    let stale = "Window or permission changed, or selection expired. Inspect again.";
    let key = std::ffi::CString::new(token).map_err(|_| stale)?;
    // The bridge returns a strdup-owned description for a live token only.
    let target = unsafe {
        let p = ash_window_describe(key.as_ptr());
        if p.is_null() {
            return Err(stale.into());
        }
        let result = std::ffi::CStr::from_ptr(p).to_string_lossy().into_owned();
        free(p.cast());
        result
    };
    let effect = match action {
        WindowAction::Restore => "Restore the previous scrollbar position once?",
        WindowAction::Raise => "Raise this window once?",
        WindowAction::ScrollUp => "Scroll up by up to 20% of the vertical scroll range once?",
        WindowAction::ScrollDown => "Scroll down by up to 20% of the vertical scroll range once?",
    };
    let result = rfd::AsyncMessageDialog::new()
        .set_title("Ashkeeper window control")
        .set_description(format!(
            "{effect}\n\n{target}\n\nCancel if you did not request this."
        ))
        .set_buttons(rfd::MessageButtons::OkCancel)
        .show()
        .await;
    if result != rfd::MessageDialogResult::Ok {
        return Ok(ActionReceipt {
            message: "Cancelled. No action taken.",
            undo: None,
        });
    }
    allowed(window)?;
    let undo = uuid::Uuid::new_v4().to_string();
    let undo_key = std::ffi::CString::new(undo.as_str()).unwrap();
    let result = tauri::async_runtime::spawn_blocking(move || {
        // The worker owns key. The bridge borrows it and calls unlocked
        // synchronously after revalidating the selected AX element.
        unsafe { ash_window_act(key.as_ptr(), action as i32, undo_key.as_ptr(), unlocked) }
    })
    .await
    .map_err(|_| "Could not verify the request. Check the window.")?;
    if allowed(window).is_err() {
        forget_window(undo);
        return Err("Chat locked. Check the window.".into());
    }
    let message = match result {
        1 => "macOS accepted the raise request. Check the window order.",
        2 => "The scrollbar reached the requested position. Check the document.",
        3 => "The scrollbar returned to its earlier position. Check the document.",
        0 => return Err(stale.into()),
        _ => return Err("macOS could not confirm the action. Check the window.".into()),
    };
    Ok(ActionReceipt {
        message,
        undo: (result == 2).then_some(undo),
    })
}

#[tauri::command]
pub async fn act_on_window(
    window: WebviewWindow,
    token: String,
    action: WindowAction,
) -> Result<ActionReceipt, String> {
    allowed(&window)?;
    #[cfg(target_os = "macos")]
    {
        static DIALOG: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
        let _guard = DIALOG
            .try_lock()
            .map_err(|_| "Finish the current window confirmation first.")?;
        let result = confirm_action(&window, &token, action).await;
        forget_window(token);
        result
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (token, action);
        Err("Window control requires macOS.".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn screen_text_creates_plain_files_only() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("notes.txt");
        let text = "Project\n草稿\n$(not a command)";
        save_new(&path, text, false).unwrap();
        assert!(save_new(&path, "overwrite", false).is_err());
        assert_eq!(std::fs::read_to_string(path).unwrap(), text);
        for name in ["notes.txt.app", "notes", "notes.zip"] {
            assert!(save_new(&dir.path().join(name), text, false).is_err());
        }
        for content in ["  ", "x\0y", "foo\u{202e}bar", &"x".repeat(32_001)] {
            assert!(!valid_text(content));
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn screen_open_rejects_replaced_or_changed_files() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("notes.txt");
        let copy = save_new(&path, "first", false).unwrap();
        assert!(same_copy(&path, &copy, "first"));
        std::fs::write(&path, "other").unwrap();
        assert!(!same_copy(&path, &copy, "first"));
        std::fs::rename(&path, dir.path().join("moved.txt")).unwrap();
        save_new(&path, "first", false).unwrap();
        assert!(!same_copy(&path, &copy, "first"));
    }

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
    #[test]
    fn screen_denies_arbitrary_input() {
        for value in [
            serde_json::json!("Click"),
            serde_json::json!("Type"),
            serde_json::json!(1),
            serde_json::json!({"Raise": "secret"}),
        ] {
            assert!(serde_json::from_value::<WindowAction>(value).is_err());
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn screen_scroll_policy_is_bounded_and_rejects_stale_or_replayed_undo() {
        extern "C" {
            fn ash_next_scroll(
                action: i32,
                before: f64,
                now: f64,
                restore: f64,
                next: *mut f64,
            ) -> bool;
        }
        let calculate = |action: WindowAction, before, now, restore| {
            let mut next = 0.;
            // Pure arithmetic from the native bridge. No AX calls.
            unsafe { ash_next_scroll(action as i32, before, now, restore, &mut next) }
                .then_some(next)
        };
        use WindowAction::*;
        assert_eq!(calculate(ScrollDown, 0.95, 0.95, -1.), Some(1.));
        assert_eq!(calculate(ScrollUp, 0.1, 0.1, -1.), Some(0.));
        assert_eq!(calculate(Restore, 0.6, 0.6, 0.4), Some(0.4));
        for (action, now, restore) in [
            (ScrollDown, 0.58, -1.),
            (Restore, 0.6, -1.),
            (ScrollUp, 0.6, 0.4),
            (Raise, 0.6, -1.),
            (Restore, 0.6, 0.95),
            (Restore, 0.61, 0.4),
            (ScrollUp, f64::NAN, -1.),
        ] {
            assert_eq!(calculate(action, 0.6, now, restore), None);
        }
    }

    #[test]
    fn screen_table_only_saves_reviewed_plain_cells() {
        let dir = tempfile::tempdir().unwrap();
        let data = "Name\tCount\n草稿\t'=1";
        let path = dir.path().join("notes.tsv");
        save_new(&path, data, true).unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), data);
        assert!(save_new(&path, data, true).is_err());
        assert!(save_new(&dir.path().join("table.txt"), data, true).is_err());
        for value in ["=1", "+x", "-x", "@x", " @x", "\t", "\n", "\"x", "＝x", ""] {
            assert!(!valid_table(&format!("Name\tCount\n草稿\t{value}")));
        }
    }
}
