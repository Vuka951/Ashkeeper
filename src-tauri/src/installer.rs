// Download only on request, and only from this project's published releases.
// Never execute a downloaded installer. Bind its exact filename and version
// to the signed Tauri comment before exposing the file.
pub mod metadata;
mod signing;
use signing::{key, signed, version};
use std::io::Write;

fn target() -> Option<&'static str> {
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("macos", "aarch64") => Some("_aarch64.dmg"),
        ("windows", "x86_64") => Some("_x64-setup.exe"),
        ("linux", "x86_64") => Some("_amd64.deb"),
        _ => None,
    }
}

async fn get(client: &reqwest::Client, url: &str) -> Result<reqwest::Response, String> {
    client
        .get(url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|_| "Unable to download this release and its signature from GitHub.".into())
}
#[derive(Default)]
pub struct Update {
    lock: tokio::sync::Mutex<()>,
    cancel: tokio::sync::watch::Sender<u64>,
}
#[tauri::command]
pub fn cancel_update(update: tauri::State<Update>) {
    update.cancel.send_modify(|x| *x = x.wrapping_add(1));
}

#[tauri::command]
pub async fn download_update(
    release: String,
    update: tauri::State<'_, Update>,
    progress: tauri::ipc::Channel<(u64, Option<u64>)>,
) -> Result<bool, String> {
    let _guard = update
        .lock
        .try_lock()
        .map_err(|_| "An installer is already downloading.")?;
    let mut cancel = update.cancel.subscribe();
    tokio::select! {
     biased;
     _=cancel.changed()=>Ok(false),
     result=download(release,progress)=>result,
    }
}
async fn download(
    release: String,
    progress: tauri::ipc::Channel<(u64, Option<u64>)>,
) -> Result<bool, String> {
    let public = key()?;
    if version(&release)? <= version(env!("CARGO_PKG_VERSION"))? {
        return Err("Choose a newer release.".into());
    }
    let name = format!(
        "Ashkeeper_{release}{}",
        target().ok_or("Unsupported platform")?
    );
    let client = reqwest::Client::builder()
        .https_only(true)
        .user_agent("Ashkeeper updater")
        .timeout(std::time::Duration::from_secs(600))
        .build()
        .map_err(|e| e.to_string())?;
    let url = format!("https://github.com/Vuka951/Ashkeeper/releases/download/v{release}/{name}");
    let mut resp = get(&client, &format!("{url}.sig")).await?;
    let mut data = Vec::new();
    while let Some(chunk) = resp.chunk().await.map_err(|_| "Incomplete signature")? {
        if data.len() + chunk.len() > 8192 {
            return Err("Invalid signature size".into());
        }
        data.extend_from_slice(&chunk);
    }
    let signature = signed(&data, &name, &release)?;
    let mut verifier = public
        .verify_stream(&signature)
        .map_err(|_| "Untrusted release key")?;
    let Some(folder) = rfd::AsyncFileDialog::new()
        .set_title("Choose a folder for the installer")
        .pick_folder()
        .await
    else {
        return Ok(false);
    };
    let path = folder.path().join(name);
    if path.exists() {
        return Err("An installer with this name already exists. Choose another folder.".into());
    }
    let mut tmp = tempfile::NamedTempFile::new_in(folder.path()).map_err(|e| e.to_string())?;
    let mut resp = get(&client, &url).await?;
    let expected = resp.content_length();
    if expected.is_some_and(|size| size == 0 || size > 2 * 1024 * 1024 * 1024) {
        return Err("Invalid installer size.".into());
    }
    let mut notified = 0;
    let mut bytes = 0u64;
    let _ = progress.send((0, expected));
    while let Some(chunk) = resp.chunk().await.map_err(|_| "Incomplete installer")? {
        bytes += chunk.len() as u64;
        if bytes > 2 * 1024 * 1024 * 1024 {
            return Err("Installer exceeds 2 GB".into());
        }
        verifier.update(&chunk);
        if bytes - notified >= 1024 * 1024 {
            notified = bytes;
            let _ = progress.send((bytes, expected));
        }
        tmp.write_all(&chunk).map_err(|e| e.to_string())?;
    }
    if bytes == 0 || expected.is_some_and(|n| n != bytes) {
        return Err("Incomplete installer".into());
    }
    let _ = progress.send((bytes, expected));
    verifier
        .finalize()
        .map_err(|_| "Signature check failed. Installer discarded.")?;
    tmp.as_file()
        .sync_all()
        .map_err(|_| "Could not finish saving the installer.")?;
    tmp.persist_noclobber(path)
        .map_err(|e| e.error.to_string())?;
    Ok(true)
}
