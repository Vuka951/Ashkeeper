use crate::{models::download_file, store::Store};
use std::{path::Path, process::Stdio};
use tauri::{ipc::Channel, State};
use tokio::process::Command;

const SCRIPT: &str = include_str!("kokoro.py");
pub(crate) const PACK: &str = "kokoro-multi-lang-v1_0";
const SHA: &str = "60703707bc05ccd48d60e1eb723f38b07d6e474795a0b6a588d7220400e0f7a4";
const URL:&str="https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2";
const PY: &str = if cfg!(windows) {
    "runtime/Scripts/python.exe"
} else {
    "runtime/bin/python"
};

pub fn ready(dir: &Path) -> bool {
    dir.join(PY).is_file()
        && dir.join("ready-v1").is_file()
        && ["model.onnx", "voices.bin", "tokens.txt"]
            .iter()
            .all(|f| dir.join(PACK).join(f).is_file())
}
fn python(path: &Path, dir: &Path) -> Command {
    let mut cmd = Command::new(path);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    cmd.current_dir(dir)
        .args(["-I", "-c", SCRIPT])
        .kill_on_drop(true);
    cmd
}
#[tauri::command]
pub async fn download_kokoro(
    store: State<'_, Store>,
    progress: Channel<u64>,
) -> Result<(), String> {
    static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _guard = LOCK
        .try_lock()
        .map_err(|_| "Voice setup is already running.")?;
    let dir = store.0.join("kokoro");
    if ready(&dir) {
        return Ok(());
    }
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let portable = crate::setup::python(&store.0);
    let mut runtime = portable.as_deref();
    for name in [
        "/usr/local/bin/python3",
        "/Library/Frameworks/Python.framework/Versions/3.12/bin/python3",
        "/opt/homebrew/bin/python3",
        "python3",
        "python",
    ] {
        if runtime.is_some() {
            break;
        }
        if cfg!(windows) && name.starts_with('/') {
            continue;
        }
        let mut check = Command::new(name);
        #[cfg(windows)]
        check.creation_flags(0x08000000);
        if check.args(["-I","-c","import sys,tarfile,venv;sys.exit(not (hasattr(tarfile,'data_filter') and (3,10)<=sys.version_info[:2]<=(3,13)))"]).status().await.is_ok_and(|s|s.success()){
          runtime=Some(Path::new(name)); break
        }
    }
    let runtime = runtime.ok_or("Install Python 3.12 from python.org and try again.")?;
    let tmp = tempfile::tempdir_in(&dir).map_err(|e| e.to_string())?;
    let archive = download_file(
        tmp.path().to_owned(),
        "voices.tar.bz2",
        URL,
        SHA,
        360_000_000,
        progress.clone(),
    )
    .await?;
    let _ = progress.send(350_000_000);
    let status = python(runtime, &dir)
        .arg("install")
        .arg(archive)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await
        .map_err(|e| e.to_string())?;
    if !status.success() || !ready(&dir) {
        return Err(
            "Voice setup failed. Check free space and Python 3.12. Linux also needs PortAudio."
                .into(),
        );
    }
    Ok(())
}
pub fn worker(dir: &Path) -> Result<tokio::process::Child, String> {
    if !ready(dir) {
        return Err("Download the Kokoro voices in Settings first.".into());
    }
    python(&dir.join(PY), dir)
        .arg("worker")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| e.to_string())
}
pub fn command(dir: &Path, name: &str, speed: u16) -> Result<Command, String> {
    if !ready(dir) {
        return Err("Download the Kokoro voices in Settings first.".into());
    }
    if !matches!(
        name,
        "Emma" | "Michael" | "Voice01" | "Voice02" | "Voice03" | "Voice04"
    ) || !(100..=260).contains(&speed)
    {
        return Err("Invalid voice or speed.".into());
    }
    let mut cmd = python(&dir.join(PY), dir);
    cmd.arg(name).arg(speed.to_string());
    Ok(cmd)
}

#[tauri::command]
pub async fn export_speech(
    store: State<'_, Store>,
    speaker: String,
    speed: u16,
    text: String,
) -> Result<(), String> {
    use tokio::io::AsyncWriteExt;
    let dir = store.0.join("kokoro");
    command(&dir, &speaker, speed)?;
    if text.is_empty() || text.len() > 32000 {
        return Err("Select a shorter reply.".into());
    }
    let tmp = tempfile::tempdir().map_err(|e| e.to_string())?;
    let wav = tmp.path().join("speech.wav");
    let mut child = python(&dir.join(PY), &dir)
        .args(["export", &speaker, &speed.to_string()])
        .arg(&wav)
        .stdin(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    child
        .stdin
        .take()
        .ok_or("Voice input unavailable.")?
        .write_all(text.as_bytes())
        .await
        .map_err(|e| e.to_string())?;
    if !child.wait().await.map_err(|e| e.to_string())?.success() {
        return Err("Speech rendering failed.".into());
    }
    if let Some(file) = rfd::AsyncFileDialog::new()
        .set_file_name("Speech.wav")
        .add_filter("WAV", &["wav"])
        .save_file()
        .await
    {
        file.write(&tokio::fs::read(wav).await.map_err(|e| e.to_string())?)
            .await
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_installed_voices_and_allowed_speeds() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path();
        assert!(command(dir, "Emma", 180).is_err());
        for file in [
            PY,
            "ready-v1",
            "kokoro-multi-lang-v1_0/model.onnx",
            "kokoro-multi-lang-v1_0/tokens.txt",
            "kokoro-multi-lang-v1_0/voices.bin",
        ] {
            let path = dir.join(file);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, []).unwrap();
        }
        assert!(command(dir, "Emma", 180).is_ok());
        assert!(command(dir, "Michael", 220).is_ok());
        assert!(command(dir, "install", 180).is_err());
        assert!(command(dir, "Emma", 0).is_err());
    }
}
