#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod assets;
mod audience;
mod canvas;
mod data;
mod diagnostics;
mod discover;
mod engine;
mod examples;
mod folders;
mod hub;
mod installer;
mod library;
mod memory;
mod models;
mod paint_store;
mod power;
mod privacy;
mod project_file;
mod retention;
mod screen;
mod setup;
mod sound;
mod soundscape;
mod store;
mod studio;
mod template;
mod transfer;
mod vision;
mod voice;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Emitter, Manager};
static SAVING: AtomicBool = AtomicBool::new(false);
#[tauri::command]
fn exit_ready(app: tauri::AppHandle, finish: bool) {
    SAVING.store(!finish, Ordering::SeqCst);
    if finish {
        app.exit(0);
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let root = match std::env::var_os("ASHKEEPER_DATA_DIR") {
                Some(path) => {
                    let root = std::path::PathBuf::from(path);
                    if !root.is_absolute() || !root.is_dir() {
                        return Err(std::io::Error::other(
                            "ASHKEEPER_DATA_DIR must be an existing absolute directory",
                        )
                        .into());
                    }
                    root
                }
                None => app.path().app_data_dir()?,
            };
            let db = store::Store(root);
            privacy::start(&db).map_err(std::io::Error::other)?;
            app.manage(db);
            app.manage(folders::Folder::default());

            app.manage(hub::Hub::default());

            app.manage(voice::Voice::default());
            app.manage(engine::Engine::default());
            app.manage(installer::Update::default());
            Ok(())
        })
        .on_window_event(|w, e| {
            if w.label() == "notepad" && matches!(e, tauri::WindowEvent::Destroyed) {
                store::notepad::closed(w.app_handle());
            }
            if let tauri::WindowEvent::CloseRequested { api, .. } = e {
                if matches!(w.label(), "notepad" | "main")
                    && store::notepad::request_close(w.app_handle(), w.label() == "main")
                {
                    api.prevent_close();
                    return;
                }
                if w.label() == "main"
                    && SAVING.load(Ordering::SeqCst)
                    && w.emit("save-before-exit", ()).is_ok()
                {
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(store::notepad::scoped(tauri::generate_handler![
            store::notepad::open_notepad,
            store::notepad::notepad_project,
            store::notepad::notepad_data,
            store::notepad::notepad_cards,
            store::notepad::notepad_activity,
            store::notepad::finish_notepad,
            exit_ready,
            privacy::lock_screen,
            privacy::unlock,
            privacy::protect,
            privacy::vault_status,
            data::trash_action,
            data::storage_info,
            data::storage_policy,
            data::backup_data,
            data::incremental::incremental_backup,
            data::sharing::share_media,
            project_file::recover_project,
            data::export_chat,
            models::choose_folder,
            setup::setup_device,
            assets::model_assets,
            data::browse_backup,
            data::recover_chat,
            data::media_recovery::recover_media,
            data::media_recovery::review_media,
            transfer::transfer_control,
            transfer::transfer_prepare,
            transfer::transfer_finish,
            diagnostics::offline_example,
            diagnostics::latest_release,
            installer::download_update,
            installer::cancel_update,
            diagnostics::resources,
            diagnostics::job_attention,
            diagnostics::check_budget,
            power::on_battery,
            voice::offline_mic,
            setup::install_python,
            discover::discover,
            discover::semantic,
            store::revisions,
            folders::watches,
            discover::branches,
            folders::pin_folder,
            folders::linked_folder,
            folders::scan_folder,
            folders::folder_file,
            folders::forget_folder,
            library::read_passages,
            library::shelves,
            library::install_encoder,
            library::import_document,
            library::remove_document,
            library::search_library,
            retention::history_preferences,
            retention::update_history,
            vision::vision_status,
            vision::install_vision,
            vision::extract_text,
            screen::save_screen_text,
            screen::window_access,
            screen::inspect_window,
            screen::forget_window,
            screen::act_on_window,
            sound::listen,
            sound::chat_audio,
            studio::studio_status,
            studio::studio_install,
            studio::song_ready,
            studio::song_tools,
            studio::edit_song,
            studio::edit_take,
            studio::song_words,
            studio::sing,
            studio::export_audio,
            paint_store::inspect_storage,
            store::advance_world,
            store::branches::campaign_branches,
            store::undo_advance_world,
            soundscape::stream_mix,
            studio::studio_render,
            studio::studio_save,
            studio::studio_history,
            studio::studio_audio,
            studio::studio_delete,
            canvas::canvas_status,
            canvas::download_image_model,
            canvas::render_image,
            canvas::upscale,
            canvas::import_control,
            canvas::export_media,
            vision::cutout,
            canvas::export_png,
            canvas::gallery::keep_map,
            canvas::gallery::canvas_history,
            canvas::gallery::canvas_image,
            canvas::gallery::canvas_delete,
            voice::voice_status,
            voice::download_whisper,
            voice::kokoro::download_kokoro,
            voice::dictate,
            stage_window,
            audience::read_stage,
            audience::show_stage,
            audience::stage_displays,
            voice::voice_control,
            voice::record_take,
            studio::save_mix,
            voice::kokoro::export_speech,
            voice::speak,
            voice::stream::voice_session,
            voice::stream::speech_begin,
            voice::stream::speech_append,
            hub::hub_search,
            hub::hub_pin,
            hub::hub_download,
            models::models,
            models::remove_model,
            models::add_model,
            models::download,
            engine::ready,
            engine::reply,
            engine::end_during,
            engine::release_inactive_model,
            engine::stop,
            memory::memories,
            memory::save_memory,
            memory::import_memories,
            memory::delete_memory,
            store::load_projects,
            store::save_project,
            store::workspace_record,
            project_file::project_file,
            store::delete_project,
            store::load_cinders,
            store::save_cinders,
            store::history,
            store::load_chat,
            store::journal::journal_page,
            store::creation_notes_for_chat,
            store::organize_chat,
            store::undo_delete,
            store::chat_image,
            store::save_chat,
            store::delete_chat
        ]))
        .build(tauri::generate_context!())
        .expect("Could not start Ashkeeper")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested {
                api, code: None, ..
            } = &event
            {
                if store::notepad::request_close(app, true) {
                    api.prevent_exit();
                    return;
                }
                if SAVING.load(Ordering::SeqCst)
                    && app.emit_to("main", "save-before-exit", ()).is_ok()
                {
                    api.prevent_exit();
                }
            }
            if let tauri::RunEvent::Exit = event {
                app.state::<voice::Voice>().cancel();
                voice::stream::shutdown();
                app.state::<engine::Engine>().shutdown();
            }
        });
}

#[derive(Clone, Copy)]
struct WindowState {
    position: tauri::PhysicalPosition<i32>,
    full: bool,
}
static PRESENTATION: std::sync::Mutex<Option<WindowState>> = std::sync::Mutex::new(None);
#[tauri::command]
async fn stage_window(window: tauri::WebviewWindow, mode: String) -> Result<(), String> {
    let err = |e: tauri::Error| e.to_string();
    let mut original = PRESENTATION.lock().map_err(|e| e.to_string())?;
    if mode == "restore" {
        if let Some(state) = original.take() {
            window.set_fullscreen(false).map_err(err)?;
            window.set_position(state.position).map_err(err)?;
            if state.full {
                window.set_fullscreen(true).map_err(err)?
            }
        }
        return Ok(());
    }
    let target = if mode == "next" {
        let list = window.available_monitors().map_err(err)?;
        if list.len() < 2 {
            return Err("Connect a second display first.".into());
        }
        let here = window.current_monitor().map_err(err)?;
        let index = list
            .iter()
            .position(|m| Some(m.position()) == here.as_ref().map(|n| n.position()))
            .unwrap_or(0);
        Some(*list[(index + 1) % list.len()].position())
    } else if mode == "full" {
        None
    } else {
        return Err("Invalid presentation mode".into());
    };
    let state = WindowState {
        position: window.outer_position().map_err(err)?,
        full: window.is_fullscreen().map_err(err)?,
    };
    original.get_or_insert(state);
    if let Some(position) = target {
        if state.full {
            window.set_fullscreen(false).map_err(err)?
        }
        window.set_position(position).map_err(err)?;
    }
    window.set_fullscreen(true).map_err(err)
}
