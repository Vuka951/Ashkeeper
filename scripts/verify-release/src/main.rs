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

const SUFFIXES: [&str; 3] = ["_aarch64.dmg", "_x64-setup.exe", "_amd64.deb"];

fn names(release: &str, platform: Option<&str>) -> Result<Vec<String>, String> {
    signing::version(release)?;
    let choices: &[&str] = match platform {
        None => &SUFFIXES,
        Some("dmg") => &SUFFIXES[..1],
        Some("nsis") => &SUFFIXES[1..2],
        Some("deb") => &SUFFIXES[2..],
        _ => return Err("Expected dmg, nsis or deb".into()),
    };
    Ok(choices
        .iter()
        .map(|suffix| format!("Ashkeeper_{release}{suffix}"))
        .collect())
}

fn main() -> Result<(), String> {
    let mut args = std::env::args().skip(1);
    let release = args.next().ok_or("Missing version")?;
    let files = names(&release, args.next().as_deref())?;
    if args.next().is_some() {
        return Err("Unexpected arguments".into());
    }
    let public = signing::key()?;
    for name in files {
        verify(&public, &release, &name)?;
        println!("{name}");
        println!("{name}.sig");
    }
    Ok(())
}

#[test]
fn preview_selection_cannot_skip_a_platform_in_full_mode() {
    let all = names("0.98.0", None).unwrap();
    assert_eq!(all.len(), 3);
    for (i, p) in ["dmg", "nsis", "deb"].iter().enumerate() {
        assert_eq!(names("0.98.0", Some(p)).unwrap(), all[i..=i]);
    }
    assert!(names("0.98.0", Some("")).is_err());
    assert!(names("0.98.0", Some("../other")).is_err());
    assert!(names("v0.98.0", None).is_err());
}
