use crate::{
    models::{download_file, inventory, Model},
    store::Store,
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use std::path::PathBuf;
use tauri::{ipc::Channel, State};

pub struct Adapter {
    pub(crate) file: &'static str,
    url: &'static str,
    sha: &'static str,
    pub(crate) bytes: u64,
}
fn adapter(m: &Model) -> Option<Adapter> {
    adapters()
        .into_iter()
        .find(|(name, size, _)| *name == m.name && *size == m.size)
        .map(|(_, _, a)| a)
}
pub(crate) fn adapters() -> [(&'static str, u64, Adapter); 4] {
    [
        ("Qwen3.5-0.8B-Q4_K_M", 532517120, Adapter {
            file: "Qwen3.5-0.8B-mmproj.gguf",
            url: "https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/6ab461498e2023f6e3c1baea90a8f0fe38ab64d0/mmproj-F16.gguf",
            sha: "56e4c6cfe73b0c82e3e82bc518d7591997e61d81f723fc41a586f4fa69ea2453",
            bytes: 204987232,
        }),
        ("Qwen3.5-2B-Q4_K_M", 1280835840, Adapter {
            file: "Qwen3.5-2B-mmproj.gguf",
            url: "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/mmproj-F16.gguf",
            sha: "7035e9cb8d7c6a9681d07eef9a364783e86ea4cd73faab2eabb4f43a101830c7",
            bytes: 668227264,
        }),
        ("Qwen3.5-4B-Q4_K_M", 2740937888, Adapter {
            file: "Qwen3.5-4B-mmproj.gguf",
            url: "https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/e87f176479d0855a907a41277aca2f8ee7a09523/mmproj-F16.gguf",
            sha: "cd88edcf8d031894960bb0c9c5b9b7e1fea6ebee02b9f7ce925a00d12891f864",
            bytes: 672423616,
        }),
        ("SmolVLM-500M-Instruct-Q8_0", 436806912, Adapter {
            file: "SmolVLM-500M-Instruct-mmproj.gguf",
            url: "https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/resolve/72e986006ef53e37cdd3f6d4241c90b0f01df376/mmproj-SmolVLM-500M-Instruct-Q8_0.gguf",
            sha: "d1eb8b6b23979205fdf63703ed10f788131a3f812c7b1f72e0119d5d81295150",
            bytes: 108783360,
        }),
    ]
}
fn installed(store: &Store, a: &Adapter) -> Option<PathBuf> {
    let path = store.0.join("vision").join(a.file);
    path.is_file().then_some(())?;
    (path.metadata().ok()?.len() == a.bytes).then_some(path)
}
pub fn projector(store: &Store, m: &Model) -> Result<PathBuf, String> {
    adapter(m)
        .and_then(|a| installed(store, &a))
        .ok_or_else(|| "Install the matching vision adapter or use Extract text.".into())
}
#[tauri::command]
pub fn vision_status(store: State<Store>, id: String) -> Result<Option<serde_json::Value>, String> {
    let m = inventory(&store)?.into_iter().find(|m| m.id == id);
    Ok(m.as_ref()
        .and_then(adapter)
        .map(|a| serde_json::json!({"bytes":a.bytes,"installed":installed(&store,&a).is_some()})))
}
#[tauri::command]
pub async fn install_vision(
    store: State<'_, Store>,
    id: String,
    progress: Channel<u64>,
) -> Result<(), String> {
    let m = inventory(&store)?.into_iter().find(|m| m.id == id);
    let a = m
        .as_ref()
        .and_then(adapter)
        .ok_or("No matching vision adapter.")?;
    download_file(
        store.0.join("vision"),
        a.file,
        a.url,
        a.sha,
        a.bytes,
        progress,
    )
    .await?;
    Ok(())
}
pub fn decode(image: &str) -> Result<Vec<u8>, String> {
    if image.len() > 12_000_000 {
        return Err("Choose a smaller image.".into());
    }
    let bytes = STANDARD.decode(image).map_err(|_| "Invalid image.")?;
    let reader = png::Decoder::new(std::io::Cursor::new(&bytes))
        .read_info()
        .map_err(|_| "Expected a PNG image.")?;
    let info = reader.info();
    if info.width > 2048 || info.height > 2048 {
        return Err("Image dimensions exceed 2048 pixels.".into());
    }
    drop(reader);
    Ok(bytes)
}
#[cfg(target_os = "macos")]
fn apple(bytes: &[u8]) -> Result<String, String> {
    extern "C" {
        fn ash_read_text(bytes: *const u8, len: usize) -> *mut std::ffi::c_char;
        fn free(ptr: *mut std::ffi::c_void);
    }
    // The Objective-C bridge copies the input and returns a strdup-owned string.
    unsafe {
        let ptr = ash_read_text(bytes.as_ptr(), bytes.len());
        if ptr.is_null() {
            return Err("macOS couldn't recognise this image.".into());
        }
        let text = std::ffi::CStr::from_ptr(ptr).to_string_lossy().into_owned();
        free(ptr.cast());
        Ok(text)
    }
}
#[tauri::command]
pub async fn extract_text(image: String) -> Result<String, String> {
    let bytes = decode(&image)?;
    if let Some(binary) = crate::engine::executable("tesseract") {
        let mut cmd = tokio::process::Command::new(binary);
        #[cfg(windows)]
        cmd.creation_flags(0x08000000);
        let mut child = cmd
            .args(["stdin", "stdout", "--psm", "6"])
            .kill_on_drop(true)
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map_err(|e| e.to_string())?;
        let mut input = child.stdin.take().ok_or("Could not start OCR.")?;
        use tokio::io::AsyncWriteExt;
        let result = tokio::time::timeout(std::time::Duration::from_secs(60), async {
            input.write_all(&bytes).await?;
            drop(input);
            child.wait_with_output().await
        })
        .await;
        if let Ok(Ok(out)) = result {
            if out.status.success() {
                return Ok(String::from_utf8_lossy(&out.stdout).trim().to_owned());
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        tauri::async_runtime::spawn_blocking(move || apple(&bytes))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err("OCR requires Tesseract with English language data on this computer.".into())
    }
}

#[tauri::command]
pub async fn cutout(image: String) -> Result<String, String> {
    #[cfg(not(target_os = "macos"))]
    {
        let _ = image;
        Err("Foreground extraction requires macOS 14 or newer.".into())
    }
    #[cfg(target_os = "macos")]
    tokio::time::timeout(
        std::time::Duration::from_secs(180),
        tokio::task::spawn_blocking(move || {
            let bytes = decode(&image)?;
            extern "C" {
                fn ash_cutout(bytes: *const u8, len: usize) -> *mut std::ffi::c_char;
                fn free(ptr: *mut std::ffi::c_void);
            }
            // Vision copies the PNG and returns a strdup-owned base64 string.
            unsafe {
                let ptr = ash_cutout(bytes.as_ptr(), bytes.len());
                if ptr.is_null() {
                    return Err(
                        "No foreground detected. Choose a clear subject on macOS 14 or later."
                            .into(),
                    );
                }
                let png = std::ffi::CStr::from_ptr(ptr).to_string_lossy().into_owned();
                free(ptr.cast());
                Ok(png)
            }
        }),
    )
    .await
    .map_err(|_| {
        "Foreground extraction timed out. Try again after macOS finishes preparing Vision."
    })?
    .map_err(|e| e.to_string())?
}
