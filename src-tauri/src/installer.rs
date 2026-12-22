// Download only on request, and only from this project's published releases.
// Never execute a downloaded installer. Bind its exact filename and version
// to the signed Tauri comment before exposing the file.
use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};
use std::io::Write;

fn decode(data: &[u8]) -> Result<String, String> {
    String::from_utf8(
        STANDARD
            .decode(data.trim_ascii())
            .map_err(|_| "Invalid signing data")?,
    )
    .map_err(|_| "Invalid signing data".into())
}
fn version(s: &str) -> Result<[u32; 3], String> {
    let mut parts = s.split('.');
    let mut v = [0; 3];
    for n in &mut v {
        let p = parts.next().ok_or("Missing version")?;
        *n = p.parse().map_err(|_| "Invalid version")?;
        if n.to_string() != p {
            return Err("Invalid version".into());
        }
    }
    if parts.next().is_some() {
        return Err("Invalid version".into());
    }
    Ok(v)
}
fn signed(sig: &[u8], name: &str, v: &str) -> Result<Signature, String> {
    let sig = Signature::decode(&decode(sig)?).map_err(|_| "Invalid installer signature")?;
    if !sig
        .trusted_comment()
        .ends_with(&format!("\tfile:{name}\tversion:{v}"))
    {
        return Err("Mismatched installer name or version".into());
    }
    Ok(sig)
}
fn target() -> Option<&'static str> {
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("macos", "aarch64") => Some("_aarch64.dmg"),
        ("windows", "x86_64") => Some("_x64-setup.exe"),
        ("linux", "x86_64") => Some("_amd64.deb"),
        _ => None,
    }
}
fn key() -> Result<PublicKey, String> {
    let data = option_env!("ASHKEEPER_UPDATE_PUBLIC_KEY").unwrap_or("");
    PublicKey::decode(&decode(data.as_bytes())?).map_err(|_| "Missing update key".into())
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
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn verifies_tauri_signature_and_version() {
        let pk=PublicKey::decode(&decode(b"dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEI5RkFDOEY4QUY1NkQ1QTIKUldTaTFWYXYrTWo2dWJaUGtCNWlsWGVZY1pRQlI0Qm1ZUlk1aWlRUzAvZXU5QUVPOUZFYXprSW0K").unwrap()).unwrap();
        let data=b"dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVTaTFWYXYrTWo2dVRPOC8wTjl5NW5qMHZYZXdxRnVkZVg0bisvTXcxZEhhYzFlRGFnRGhMNGRwNG9rTFV2aThrSlB3NTdwVkk0WFl3WDAwVFlVNE9aNnV3OEI2cXJXT3drPQp0cnVzdGVkIGNvbW1lbnQ6IHRpbWVzdGFtcDoxNzk3OTY0NjgzCWZpbGU6QXNoa2VlcGVyXzkuMC4wX2FhcmNoNjQuZG1nCXZlcnNpb246OS4wLjAKWVFzQ3o1dXhGdmlTaFU1NitnWlcvd3hHMFZIZkNwRURQWjRVUGVTK1UxR3dyY3htRFBLK0hrTmc5QmhBOGF1SXk2UHBBcmN1eEpRZElPbVY4cmpSRGc9PQo=";
        let name = "Ashkeeper_9.0.0_aarch64.dmg";
        let sig = signed(data, name, "9.0.0").unwrap();
        for (bytes, ok) in [("example\n", true), ("other", false)] {
            let mut v = pk.verify_stream(&sig).unwrap();
            v.update(bytes.as_bytes());
            assert_eq!(v.finalize().is_ok(), ok);
        }
        assert!(signed(data, name, "10.0.0").is_err());
        assert!(signed(data, "other", "9.0.0").is_err());
        assert!(version("1.0.0/../file").is_err());
        assert!(version("0.100.0").unwrap() > version("0.99.0").unwrap());
    }
}
