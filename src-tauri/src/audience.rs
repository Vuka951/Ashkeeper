use std::sync::Mutex;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Frame {
    title: String,
    description: String,
    dialogue: String,
    image: Option<String>,
}
static DISPLAY: Mutex<(u64, Option<Frame>)> = Mutex::new((0, None));
#[tauri::command]
pub fn read_stage(last: u64) -> Result<(u64, Option<Frame>), String> {
    let state = DISPLAY.lock().map_err(|e| e.to_string())?;
    Ok((
        state.0,
        if last == state.0 {
            None
        } else {
            state.1.clone()
        },
    ))
}
#[tauri::command]
pub async fn show_stage(
    window: tauri::WebviewWindow,
    frame: Option<Frame>,
    monitor: Option<usize>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Use presenter controls.".into());
    }
    let app = window.app_handle();
    let close = frame.is_none();
    {
        let mut state = DISPLAY.lock().map_err(|e| e.to_string())?;
        state.0 += 1;
        state.1 = frame;
    }
    let audience = app.get_webview_window("audience");
    if close {
        if let Some(view) = audience {
            view.destroy().map_err(|e| e.to_string())?;
        }
        return Ok(());
    }
    let view = match audience {
        Some(v) => v,
        None => WebviewWindowBuilder::new(
            app,
            "audience",
            WebviewUrl::App("index.html?audience".into()),
        )
        .title("Ashkeeper · Audience")
        .inner_size(960., 640.)
        .build()
        .map_err(|e| e.to_string())?,
    };
    if let Some(index) = monitor {
        let list = window.available_monitors().map_err(|e| e.to_string())?;
        let target = list.get(index).ok_or("Display disconnected")?;
        view.set_fullscreen(false).map_err(|e| e.to_string())?;
        view.set_position(*target.position())
            .map_err(|e| e.to_string())?;
        view.set_fullscreen(true).map_err(|e| e.to_string())?;
    } else {
        view.set_fullscreen(false).map_err(|e| e.to_string())?
    }
    Ok(())
}
#[tauri::command]
pub fn stage_displays(window: tauri::WebviewWindow) -> Result<Vec<String>, String> {
    Ok(window
        .available_monitors()
        .map_err(|e| e.to_string())?
        .iter()
        .enumerate()
        .map(|(i, m)| format!("{} · {} × {}", i + 1, m.size().width, m.size().height))
        .collect())
}
