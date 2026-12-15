#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod engine;
mod files;
mod models;
mod store;
mod voice;
use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let db = store::Store(app.path().app_data_dir()?);
            db.init().map_err(std::io::Error::other)?;
            app.manage(db);
            app.manage(files::Workspace::default());
            app.manage(voice::Voice::default());
            app.manage(engine::Engine::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            voice::voice_status,
            voice::download_whisper,
            voice::dictate,
            voice::voice_control,
            voice::speak,
            files::choose_workspace,
            files::forget_workspace,
            files::file_action,
            files::edits::edit_match,
            files::list_images,
            files::list_files,
            files::documents::document,
            files::folders::find_folders,
            files::copies::duplicate_files,
            files::moves::move_copies,
            models::models,
            models::add_model,
            models::download,
            engine::ready,
            engine::reply,
            engine::stop,
            store::load_collection,
            store::save_collection,
            store::history,
            store::save_chat,
            store::delete_chat
        ])
        .build(tauri::generate_context!())
        .expect("Could not start Ashkeeper")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                app.state::<voice::Voice>().cancel();
                app.state::<engine::Engine>().shutdown();
            }
        });
}
