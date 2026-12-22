use super::{Page, Store};
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const LABEL: &str = "notepad";
static PROJECT: Mutex<Option<String>> = Mutex::new(None);
static READY: AtomicBool = AtomicBool::new(false);

// The secondary window has no generic database, model or vault commands.
pub fn scoped<H>(
    handler: H,
) -> impl Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync + 'static
where
    H: Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync + 'static,
{
    move |invoke| {
        if invoke.message.webview_ref().label() == LABEL
            && !matches!(
                invoke.message.command(),
                "notepad_data" | "finish_notepad" | "notepad_activity"
            )
        {
            invoke.resolver.reject("Unavailable in the notes window.");
            return true;
        }
        handler(invoke)
    }
}
// Prevent a detached draft from being applied to the restored copy.
pub(crate) fn guard_restore() -> Result<std::sync::MutexGuard<'static, Option<String>>, String> {
    let lease = PROJECT.lock().map_err(err)?;
    if lease.is_some() {
        return Err("Close the separate notes window before restoring a backup.".into());
    }
    Ok(lease)
}
pub fn available(id: &str) -> Result<(), String> {
    if PROJECT.lock().map_err(err)?.as_deref() == Some(id) {
        return Err("Finish editing in the separate notes window first.".into());
    }
    Ok(())
}
pub fn closed(app: &AppHandle) {
    READY.store(false, Ordering::SeqCst);
    if let Ok(mut state) = PROJECT.lock() {
        *state = None;
    }
    let _ = app.emit_to("main", "notepad-changed", ());
}
pub fn request_close(app: &AppHandle, quit: bool) -> bool {
    if !READY.load(Ordering::SeqCst) {
        return false;
    }
    if let Some(view) = app.get_webview_window(LABEL) {
        if !crate::privacy::screen_locked() {
            let _ = view.unminimize();
            let _ = view.set_focus();
        }
        let _ = view.emit_to(LABEL, "notepad-close", quit);
        return true;
    }
    false
}
pub fn lock(app: &AppHandle, locked: bool) {
    if let Some(view) = app.get_webview_window(LABEL) {
        if locked {
            let _ = view.hide();
            let _ = view.emit_to(LABEL, "notepad-lock", true);
        } else {
            let _ = view.emit_to(LABEL, "notepad-lock", false);
            let _ = view.show();
        }
    }
}
fn check(window: &WebviewWindow, label: &str) -> Result<(), String> {
    if window.label() != label || crate::privacy::screen_locked() {
        return Err("Unlock Ashkeeper in the main window.".into());
    }
    Ok(())
}
#[tauri::command]
pub fn notepad_project(window: WebviewWindow) -> Result<Option<String>, String> {
    check(&window, "main")?;
    Ok(PROJECT.lock().map_err(err)?.clone())
}

#[tauri::command]
pub async fn open_notepad(window: WebviewWindow, project: String) -> Result<(), String> {
    check(&window, "main")?;
    let app = window.app_handle();
    if let Some(view) = app.get_webview_window(LABEL) {
        view.unminimize().map_err(err)?;
        view.set_focus().map_err(err)?;
        if PROJECT.lock().map_err(err)?.as_ref() != Some(&project) {
            return Err("Close the current notes window to switch projects.".into());
        }
        return Ok(());
    }
    {
        let mut state = PROJECT
            .try_lock()
            .map_err(|_| "Wait for the current operation to finish.")?;
        if state.is_some() {
            return Err("Opening project notes…".into());
        }
        *state = Some(project);
    }
    let built = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("index.html?notepad".into()))
        .title("Ashkeeper · Notes")
        .inner_size(640., 700.)
        .min_inner_size(420., 360.)
        .visible(false)
        .build();
    let view = match built {
        Ok(view) => view,
        Err(e) => {
            closed(app);
            return Err(err(e));
        }
    };
    let _ = app.emit_to("main", "notepad-changed", ());
    if !crate::privacy::screen_locked() {
        view.show().map_err(err)?;
        view.set_focus().map_err(err)?;
    }
    Ok(())
}

#[derive(Deserialize)]
pub struct Change {
    revision: Option<String>,
    page: Page,
    new: bool,
}
#[derive(Serialize)]
pub struct Notes {
    name: String,
    revision: Option<String>,
    notes: String,
    pages: Vec<Page>,
}
fn edit(db: &mut Connection, id: &str, change: Option<Change>) -> Result<Notes, String> {
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(err)?;
    let raw: String = tx
        .query_row("SELECT data FROM projects WHERE id=?1", [id], |row| {
            row.get(0)
        })
        .optional()
        .map_err(err)?
        .ok_or("Project unavailable.")?;
    let mut project: serde_json::Value = serde_json::from_str(&raw).map_err(err)?;
    let mut revision = project["notes_revision"].as_str().map(String::from);
    if let Some(change) = change {
        if change.revision != revision {
            return Err("Notes changed. Refresh before editing.".into());
        }
        let page = change.page;
        if page.text.chars().count() > 20000
            || page.title.chars().count() > 100
            || page.title.trim().is_empty()
        {
            return Err(
                "Use a title up to 100 characters and a note up to 20,000 characters.".into(),
            );
        }
        if page.id.is_empty() {
            if change.new {
                return Err("Invalid page.".into());
            }
            project["notes"] = page.text.into();
        } else {
            let sql = if change.new {
                if !project["workspace"].is_object() {
                    project["workspace"] = serde_json::json!({});
                }
                "INSERT INTO pages(project,id,data) VALUES(?1,?2,?3)"
            } else {
                "UPDATE pages SET data=?3 WHERE project=?1 AND id=?2"
            };
            let written = tx
                .execute(
                    sql,
                    params![id, page.id, serde_json::to_string(&page).map_err(err)?],
                )
                .map_err(err)?;
            if written != 1 {
                return Err("Page no longer exists.".into());
            }
        }
        let token = uuid::Uuid::new_v4().to_string();
        project["notes_revision"] = token.clone().into();
        revision = Some(token);
        let encoded = serde_json::to_string(&project).map_err(err)?;
        if encoded.len() > 100000 {
            return Err("This project is full. Save a separate page.".into());
        }
        tx.execute(
            "UPDATE projects SET data=?2 WHERE id=?1",
            params![id, encoded],
        )
        .map_err(err)?;
    }
    let pages = {
        let mut q = tx
            .prepare("SELECT data FROM pages WHERE project=?1 ORDER BY rowid")
            .map_err(err)?;
        let rows = q.query_map([id], |r| r.get::<_, String>(0)).map_err(err)?;
        rows.map(|r| serde_json::from_str(&r.map_err(err)?).map_err(err))
            .collect::<Result<Vec<Page>, String>>()?
    };
    tx.commit().map_err(err)?;
    Ok(Notes {
        name: project["name"].as_str().unwrap_or_default().into(),
        revision,
        notes: project["notes"].as_str().unwrap_or_default().into(),
        pages,
    })
}
#[tauri::command]
pub fn notepad_data(
    window: WebviewWindow,
    store: State<Store>,
    change: Option<Change>,
) -> Result<Notes, String> {
    check(&window, LABEL)?;
    let id = PROJECT
        .lock()
        .map_err(err)?
        .clone()
        .ok_or("No project selected.")?;
    let changed = change.is_some();
    let data = edit(&mut store.open()?, &id, change)?;
    READY.store(true, Ordering::SeqCst);
    if changed {
        let _ = window.emit_to("main", "notepad-changed", ());
    }
    Ok(data)
}
#[tauri::command]
pub fn notepad_activity(window: WebviewWindow) -> Result<(), String> {
    check(&window, LABEL)?;
    window.emit_to("main", "notepad-active", ()).map_err(err)
}
#[tauri::command]
pub async fn finish_notepad(window: WebviewWindow, quit: bool) -> Result<(), String> {
    if window.label() != LABEL {
        return Err("Use the notes window.".into());
    }
    let app = window.app_handle().clone();
    READY.store(false, Ordering::SeqCst);
    if let Err(e) = window.destroy() {
        READY.store(true, Ordering::SeqCst);
        return Err(err(e));
    }
    if quit {
        if let Some(main) = app.get_webview_window("main") {
            main.close().map_err(err)?;
        }
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn detached_edit_preserves_metadata_and_rejects_stale_saves() {
        let folder = tempfile::tempdir().unwrap();
        let store = Store(folder.path().into());
        store.init().unwrap();
        let raw = serde_json::json!({"id":"p","name":"Rules","instructions":"Be brief","shelves":["Books"],"canvas":"Maps","studio":"Songs"});
        super::super::put(&store, serde_json::from_value(raw.clone()).unwrap()).unwrap();
        let mut db = store.open().unwrap();
        let add = |revision| Change {
            revision,
            new: true,
            page: Page {
                id: "n".into(),
                title: "Plan".into(),
                text: "Open".into(),
            },
        };
        let latest = edit(&mut db, "p", Some(add(None))).unwrap();
        assert_eq!(latest.pages[0].text, "Open");
        let notes = Change {
            revision: latest.revision.clone(),
            new: false,
            page: Page {
                id: String::new(),
                title: "Project notes".into(),
                text: "North".into(),
            },
        };
        let updated = edit(&mut db, "p", Some(notes)).unwrap();
        assert_eq!(updated.notes, "North");
        assert_eq!(updated.pages[0].text, "Open");
        assert!(edit(&mut db, "p", Some(add(latest.revision))).is_err());
        assert!(super::super::put(&store, serde_json::from_value(raw).unwrap()).is_err());
        assert!(edit(&mut db, "missing", None).is_err());
        let project = super::super::projects(&store).unwrap().pop().unwrap();
        assert_eq!(project.instructions, "Be brief");
        super::super::put(&store, project).unwrap();
    }
}
