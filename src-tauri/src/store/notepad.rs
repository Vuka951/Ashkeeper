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
                "notepad_cards" | "notepad_data" | "finish_notepad" | "notepad_activity"
            )
        {
            invoke
                .resolver
                .reject("Unavailable in the workspace window.");
            return true;
        }
        handler(invoke)
    }
}
// Prevent a detached draft from being applied to the restored copy.
pub(crate) fn guard_restore() -> Result<std::sync::MutexGuard<'static, Option<String>>, String> {
    let lease = PROJECT.lock().map_err(err)?;
    if lease.is_some() {
        return Err("Close the separate workspace window before restoring a backup.".into());
    }
    Ok(lease)
}
// Keep the lease through the primary-window commit. Otherwise detaching
// between the availability check and the SQL write can open a stale draft.
pub fn available(id: &str) -> Result<std::sync::MutexGuard<'static, Option<String>>, String> {
    let lease = PROJECT.lock().map_err(err)?;
    if lease.as_deref() == Some(id) {
        return Err("Finish editing in the separate workspace window first.".into());
    }
    Ok(lease)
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
            return Err("Close the current workspace window to switch projects.".into());
        }
        return Ok(());
    }
    {
        let mut state = PROJECT
            .try_lock()
            .map_err(|_| "Wait for the current operation to finish.")?;
        if state.is_some() {
            return Err("Opening workspace…".into());
        }
        *state = Some(project);
    }
    let built = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("index.html?notepad".into()))
        .title("Ashkeeper · Workspace")
        .disable_drag_drop_handler()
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
    #[serde(flatten)]
    edit: Edit,
}
#[derive(Deserialize)]
#[serde(untagged)]
enum Edit {
    Page { page: Page, new: bool },
    Prompts { prompts: String },
    Board { board: Vec<String> },
}
#[derive(Serialize)]
pub struct Notes {
    name: String,
    revision: Option<String>,
    notes: String,
    pages: Vec<Page>,
    prompts: String,
    board: Vec<String>,
}
// The detached board gets project card titles only. Scope by the native
// window lease, never by a user-supplied project or by stored card IDs.
#[derive(Serialize)]
pub struct Card {
    id: String,
    kind: String,
    title: String,
}
fn cards(db: &Connection, id: &str) -> Result<Vec<Card>, String> {
    let mut statement = db
        .prepare(
            "WITH p AS (SELECT data FROM projects WHERE id=?1)
         SELECT 'doc:'||id, 'Document', name FROM books
           WHERE shelf IN (SELECT value FROM p,json_each(p.data,'$.shelves'))
         UNION ALL SELECT 'chat:'||id, 'Chat', title FROM chat_list
           WHERE project=?1 AND id NOT IN (SELECT id FROM chat_trash)
         UNION ALL SELECT 'image:'||id, 'Canvas', substr(settings->>'description',1,512)
           FROM canvas_images WHERE settings->>'project'=?1 OR EXISTS(
             SELECT 1 FROM p,json_each(groups_json) WHERE value=(p.data->>'canvas') AND value!='')
         UNION ALL SELECT 'audio:'||id, 'Studio', substr(settings->>'prompt',1,512)
           FROM takes WHERE settings->>'project'=?1 OR EXISTS(
             SELECT 1 FROM p,json_each(groups_json) WHERE value=(p.data->>'studio') AND value!='')",
        )
        .map_err(err)?;
    let rows = statement
        .query_map([id], |r| {
            Ok(Card {
                id: r.get(0)?,
                kind: r.get(1)?,
                title: r.get::<_, Option<String>>(2)?.unwrap_or_default(),
            })
        })
        .map_err(err)?;
    rows.collect::<Result<_, _>>().map_err(err)
}
fn selected(window: &WebviewWindow) -> Result<String, String> {
    check(window, LABEL)?;
    PROJECT
        .lock()
        .map_err(err)?
        .clone()
        .ok_or("No project selected.".into())
}
#[tauri::command]
pub fn notepad_cards(window: WebviewWindow, store: State<Store>) -> Result<Vec<Card>, String> {
    let id = selected(&window)?;
    cards(&store.open()?, &id)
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
    let mut board: Vec<String> = match project.get("board") {
        Some(ids) => serde_json::from_value(ids.clone()).map_err(err)?,
        None => Vec::new(),
    };
    if let Some(change) = change {
        if change.revision != revision {
            return Err("Workspace changed. Refresh before editing.".into());
        }
        let previous = super::undo::detached_before(&tx, id)?;
        match change.edit {
            Edit::Prompts { prompts } => {
                if prompts.chars().count() > 6000 {
                    return Err("Use up to 6,000 characters for saved prompts.".into());
                }
                project["prompts"] = prompts.into();
            }
            Edit::Board { board: next } => {
                use std::collections::HashSet;
                let mut allowed: HashSet<_> = cards(&tx, id)?.into_iter().map(|c| c.id).collect();
                // Existing links can be rearranged or cleared when their source disappears.
                allowed.extend(board);
                if project["notes"].as_str().is_some_and(|t| !t.is_empty()) {
                    allowed.insert("notes".into());
                }
                if let Some(prompts) = project["prompts"].as_str() {
                    allowed.extend(
                        prompts
                            .split('\n')
                            .filter(|s| !s.trim().is_empty())
                            .map(|s| format!("prompt:{s}")),
                    );
                }
                if !next.iter().all(|card| allowed.remove(card)) {
                    return Err("Card unavailable. Refresh before adding it again.".into());
                }
                board = next;
                project["board"] = serde_json::to_value(&board).map_err(err)?;
            }
            Edit::Page { page, new } => {
                if page.text.chars().count() > 20000
                    || page.title.chars().count() > 100
                    || page.title.trim().is_empty()
                {
                    return Err(
                        "Use a title up to 100 characters and a note up to 20,000 characters."
                            .into(),
                    );
                }
                if page.id.is_empty() {
                    if new {
                        return Err("Invalid page.".into());
                    }
                    project["notes"] = page.text.into();
                } else {
                    let sql = if new {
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
        if let Some(before) = previous {
            super::undo::commit(&tx, &before, &super::project_by_id(&tx, id)?, None)?;
        }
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
        prompts: project["prompts"].as_str().unwrap_or_default().into(),
        board,
    })
}
#[tauri::command]
pub fn notepad_data(
    window: WebviewWindow,
    store: State<Store>,
    change: Option<Change>,
) -> Result<Notes, String> {
    let id = selected(&window)?;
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
        return Err("Use the workspace window.".into());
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
    fn opted_in_detached_edit_can_be_undone_after_closing() {
        use super::super::{
            project_by_id, put_history,
            undo::{Command, Op, KEY},
        };
        let folder = tempfile::tempdir().unwrap();
        let store = Store(folder.path().into());
        store.init().unwrap();
        let raw = serde_json::json!({"id":"p","name":"Rules","instructions":"","shelves":[],"canvas":"","studio":"","notes":"old"});
        super::super::put(&store, serde_json::from_value(raw).unwrap()).unwrap();
        let mut db = store.open().unwrap();
        let mut old = project_by_id(&db, "p").unwrap();
        put_history(
            &store,
            old.clone(),
            Some(old.clone()),
            Some(Command {
                op: Op::Enable,
                token: None,
            }),
        )
        .unwrap();
        let change = Change {
            revision: None,
            edit: Edit::Page {
                page: Page {
                    id: String::new(),
                    text: "new".into(),
                    title: "Project notes".into(),
                },
                new: false,
            },
        };
        let latest = edit(&mut db, "p", Some(change)).unwrap();
        let current = project_by_id(&db, "p").unwrap();
        let token = db
            .query_row(
                "SELECT data->>'token' FROM work WHERE scope='p' AND kind=?1",
                [KEY],
                |r| r.get(0),
            )
            .unwrap();
        old.notes_revision = latest.revision;
        put_history(
            &store,
            old,
            Some(current),
            Some(Command {
                op: Op::Undo,
                token: Some(token),
            }),
        )
        .unwrap();
        assert_eq!(edit(&mut db, "p", None).unwrap().notes, "old");
    }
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
            edit: Edit::Page {
                new: true,
                page: Page {
                    id: "n".into(),
                    title: "Plan".into(),
                    text: "Open".into(),
                },
            },
        };
        let latest = edit(&mut db, "p", Some(add(None))).unwrap();
        assert_eq!(latest.pages[0].text, "Open");
        let notes = Change {
            revision: latest.revision.clone(),
            edit: Edit::Page {
                new: false,
                page: Page {
                    id: String::new(),
                    title: "Project notes".into(),
                    text: "North".into(),
                },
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

    #[test]
    fn detached_workspace_scopes_and_validates_board_and_prompts() {
        let folder = tempfile::tempdir().unwrap();
        let store = Store(folder.path().into());
        store.init().unwrap();
        let raw = serde_json::json!({"id":"p","name":"Rules","instructions":"Be brief","shelves":["Books"],"canvas":"Maps","studio":"Songs"});
        super::super::put(&store, serde_json::from_value(raw).unwrap()).unwrap();
        let mut db = store.open().unwrap();
        db.execute_batch("INSERT INTO books VALUES(1,'Local','Books'),(2,'Private','Secret');
        INSERT INTO chat_list VALUES('a','History','p',0,0,1),('b','Deleted','p',0,0,1),('c','Private','q',0,0,1);
        INSERT INTO chat_trash VALUES('b', 9999);").unwrap();
        let mut titles = cards(&db, "p")
            .unwrap()
            .into_iter()
            .map(|item| item.title)
            .collect::<Vec<_>>();
        titles.sort();
        assert_eq!(titles, ["History", "Local"]);
        let update = |revision, prompts: &str| Change {
            revision,
            edit: Edit::Prompts {
                prompts: prompts.into(),
            },
        };
        assert!(edit(&mut db, "p", Some(update(None, &"a".repeat(6001)))).is_err());
        let first =
            serde_json::from_value(serde_json::json!({"revision":null, "prompts":"Once upon"}))
                .unwrap();
        let saved = edit(&mut db, "p", Some(first)).unwrap();
        assert!(edit(&mut db, "p", Some(update(None, "stale"))).is_err());
        let pin = |ids: &[&str]| Change {
            revision: saved.revision.clone(),
            edit: Edit::Board {
                board: ids.iter().map(|id| id.to_string()).collect(),
            },
        };
        for ids in [
            &["doc:2"][..],
            &["chat:b"],
            &["chat:c"],
            &["doc:1", "doc:1"],
        ] {
            assert!(edit(&mut db, "p", Some(pin(ids))).is_err());
        }
        let ids = ["doc:1", "prompt:Once upon", "chat:a"];
        let result = edit(&mut db, "p", Some(pin(&ids))).unwrap();
        assert_eq!(result.board, ids);
        assert!(edit(&mut db, "p", Some(pin(&[]))).is_err());
        let main = super::super::projects(&store).unwrap().pop().unwrap();
        assert_eq!(main.prompts, "Once upon");
        assert_eq!(main.board, ids);
        assert_eq!(main.notes_revision, result.revision);
    }
}
