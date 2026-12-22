// Download only on request, and only from this project's published releases.
// Never execute a downloaded installer. Bind its exact filename and version
// to the signed Tauri comment before exposing the file.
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
#[tauri::command]
pub fn signed_updates() -> bool {
    target().is_some() && key().is_ok()
}

async fn get(client: &reqwest::Client, url: &str) -> Result<reqwest::Response, String> {
    client
        .get(url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|_| "Unable to download this release and its signature from GitHub.".into())
}
#[tauri::command]
pub async fn download_update(release: String) -> Result<bool, String> {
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
    let mut bytes = 0u64;
    while let Some(chunk) = resp.chunk().await.map_err(|_| "Incomplete installer")? {
        bytes += chunk.len() as u64;
        if bytes > 2 * 1024 * 1024 * 1024 {
            return Err("Installer exceeds 2 GB".into());
        }
        verifier.update(&chunk);
        tmp.write_all(&chunk).map_err(|e| e.to_string())?;
    }
    verifier
        .finalize()
        .map_err(|_| "Signature check failed. Installer discarded.")?;
    tmp.persist_noclobber(path)
        .map_err(|e| e.error.to_string())?;
    Ok(true)
}
