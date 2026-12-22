// Use the very same key, trusted comment and streaming verification as the app.
// This separate CLI keeps the release job independent of GUI and Tauri builds.
#[path = "../../../src-tauri/src/installer/signing.rs"]
mod signing;
use minisign_verify::PublicKey;
use std::io::Read;
use std::path::Path;

fn checked_file(path: &Path, max: u64) -> Result<std::fs::File, String> {
    let meta = path.symlink_metadata().map_err(|e| e.to_string())?;
    if !meta.is_file() || meta.len() == 0 || meta.len() > max {
        return Err(format!("Invalid release file: {}", path.display()));
    }
    std::fs::File::open(path).map_err(|e| e.to_string())
}

fn verify(public: &PublicKey, release: &str, name: &str) -> Result<(), String> {
    let mut data = Vec::new();
    checked_file(Path::new(&format!("{name}.sig")), 8192)?
        .read_to_end(&mut data)
        .map_err(|e| e.to_string())?;
    let signature = signing::signed(&data, name, release)?;
    let mut verifier = public
        .verify_stream(&signature)
        .map_err(|_| "Untrusted release key")?;
    let mut file = checked_file(Path::new(name), 2 * 1024 * 1024 * 1024)?;
    let mut buffer = vec![0; 65536];
    loop {
        let n = file.read(&mut buffer).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        verifier.update(&buffer[..n]);
    }
    verifier
        .finalize()
        .map_err(|_| format!("Invalid signature for {name}"))
}

fn main() -> Result<(), String> {
    let release = std::env::args().nth(1).ok_or("Missing version")?;
    signing::version(&release)?;
    let public = signing::key()?;
    for suffix in ["_aarch64.dmg", "_x64-setup.exe", "_amd64.deb"] {
        let name = format!("Ashkeeper_{release}{suffix}");
        verify(&public, &release, &name)?;
        println!("{name}");
        println!("{name}.sig");
    }
    Ok(())
}
