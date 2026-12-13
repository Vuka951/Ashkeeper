#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod engine;
mod models;
mod store;
use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let db = store::Store(app.path().app_data_dir()?);
            db.init().map_err(std::io::Error::other)?;
            app.manage(db);
            app.manage(engine::Engine::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            models::models,
            models::add_model,
            models::download,
            engine::ready,
            engine::reply,
            engine::stop,
            store::history,
            store::save_chat,
            store::delete_chat
        ])
        .build(tauri::generate_context!())
        .expect("Could not start Ashkeeper")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                app.state::<engine::Engine>().shutdown();
            }
        });
}
