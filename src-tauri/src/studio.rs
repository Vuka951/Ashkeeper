use crate::{engine::Engine, store::Store};
use serde::{Deserialize, Serialize};
use std::{path::Path, process::Stdio, time::Duration};
use tauri::{ipc::Response, State};
use tokio::{io::AsyncWriteExt, process::Command};

const PY: &str = "runtime/bin/python";
const SCRIPT: &str = include_str!("studio.py");
#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Music,
    Sfx,
}
fn ready(dir: &Path) -> bool {
    dir.join(PY).is_file()
        && dir.join("mlx/scripts/sa3_mlx.py").is_file()
        && dir.join("ready-v1").is_file()
}
fn missing(dir: &Path, kind: Kind) -> u64 {
    let dit = match kind {
        Kind::Music => "dit_sm-music_f16.npz",
        Kind::Sfx => "dit_sm-sfx_f16.npz",
    };
    [
        (dit, 919193814),
        ("same_s_decoder_f32.npz", 218090820),
        ("t5gemma_f16.npz", 567443068),
    ]
    .iter()
    .filter(|(name, size)| {
        !dir.join("mlx/models/mlx")
            .join(name)
            .symlink_metadata()
            .is_ok_and(|f| f.is_file() && f.len() == *size)
    })
    .map(|(_, size)| *size)
    .sum()
}
#[tauri::command]
pub fn studio_status(store: State<Store>) -> serde_json::Value {
    let dir = store.0.join("studio");
    serde_json::json!({"supported":cfg!(all(target_os="macos",target_arch="aarch64")),"runtime":ready(&dir),"music":missing(&dir,Kind::Music),"sfx":missing(&dir,Kind::Sfx)})
}
#[tauri::command]
pub async fn studio_install(store: State<'_, Store>, kind: Kind) -> Result<(), String> {
    if !cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        return Err("Studio currently requires Apple silicon.".into());
    }
    let dir = store.0.join("studio");
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| e.to_string())?;
    let python = if ready(&dir) {
        dir.join(PY)
    } else {
        [
            "/opt/homebrew/bin/python3",
            "/Library/Frameworks/Python.framework/Versions/Current/bin/python3",
            "/usr/local/bin/python3",
        ]
        .iter()
        .find(|p| Path::new(p).is_file())
        .ok_or("Install Python 3.11 or 3.12 from python.org to set up Studio.")?
        .into()
    };
    let name = match kind {
        Kind::Music => "music",
        Kind::Sfx => "sfx",
    };
    let status = Command::new(python)
        .args(["-I", "-c", SCRIPT, "install", name])
        .current_dir(&dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .status()
        .await
        .map_err(|e| e.to_string())?;
    if !status.success() || !ready(&dir) || missing(&dir, kind) > 0 {
        return Err("Audio setup failed. Check your connection, free disk space and Python installation, then retry.".into());
    }
    Ok(())
}
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Request {
    kind: Kind,
    prompt: String,
    seconds: u32,
    seed: u32,
}
impl Request {
    fn validate(&self) -> Result<(), String> {
        if self.prompt.trim().is_empty() || self.prompt.len() > 4000 || self.prompt.contains('\0') {
            return Err("Describe the sound in a few sentences.".into());
        }
        if !(1..=120).contains(&self.seconds) || self.seed > i32::MAX as u32 {
            return Err("Choose 1–120 seconds and a seed from 0 to 2147483647.".into());
        }
        Ok(())
    }
}
async fn generate(dir: &Path, r: &Request) -> Result<Vec<u8>, String> {
    r.validate()?;
    if !ready(dir) || missing(dir, r.kind) > 0 {
        return Err("Finish installing this audio model first.".into());
    }
    let temp = tempfile::tempdir().map_err(|e| e.to_string())?;
    let output = temp.path().join("clip.wav");
    let mut child = Command::new(dir.join(PY))
        .args(["-I", "-c", SCRIPT, "generate"])
        .arg(&output)
        .current_dir(dir)
        .env("HF_HUB_OFFLINE", "1")
        .env("HF_HUB_DISABLE_TELEMETRY", "1")
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .map_err(|_| "Could not start the Studio runtime.")?;
    let mut input = child.stdin.take().ok_or("Could not send the prompt.")?;
    input
        .write_all(&serde_json::to_vec(r).map_err(|e| e.to_string())?)
        .await
        .map_err(|e| e.to_string())?;
    drop(input);
    let status = tokio::time::timeout(Duration::from_secs(600), child.wait())
        .await
        .map_err(|_| "Audio took over ten minutes. Try a shorter clip.")?
        .map_err(|e| e.to_string())?;
    if !status.success() {
        return Err(
            "Audio generation stopped. Try a shorter clip or close other apps to free memory."
                .into(),
        );
    }
    let data = tokio::fs::read(output)
        .await
        .map_err(|_| "No audio was returned.")?;
    if data.len() != 44 + r.seconds as usize * 44100 * 4
        || !data.starts_with(b"RIFF")
        || &data[8..12] != b"WAVE"
    {
        return Err("The engine returned an incomplete WAV.".into());
    }
    Ok(data)
}
#[derive(Default)]
pub struct Studio(std::sync::Mutex<Option<Vec<u8>>>);
#[tauri::command]
pub async fn studio_render(
    store: State<'_, Store>,
    engine: State<'_, Engine>,
    studio: State<'_, Studio>,
    request: Request,
) -> Result<Response, String> {
    let Some(wav) = engine
        .with_canvas(generate(&store.0.join("studio"), &request))
        .await?
    else {
        return Ok(Response::new(Vec::<u8>::new()));
    };
    *studio.0.lock().unwrap() = Some(wav.clone());
    Ok(Response::new(wav))
}
#[tauri::command]
pub async fn studio_save(studio: State<'_, Studio>) -> Result<bool, String> {
    let data = studio
        .0
        .lock()
        .unwrap()
        .clone()
        .ok_or("Generate audio first.")?;
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title("Save audio")
        .set_file_name("Ashkeeper.wav")
        .add_filter("WAV audio", &["wav"])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    file.write(&data).await.map_err(|e| e.to_string())?;
    Ok(true)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn validate_clip() {
        let mut r = Request {
            kind: Kind::Sfx,
            prompt: "bell".into(),
            seconds: 2,
            seed: 42,
        };
        assert!(r.validate().is_ok());
        r.seconds = 121;
        assert!(r.validate().is_err());
        r.seconds = 0;
        assert!(r.validate().is_err());
        r.seconds = 1;
        r.prompt.clear();
        assert!(r.validate().is_err());
        assert_eq!(
            missing(tempfile::tempdir().unwrap().path(), Kind::Music),
            1704727702
        );
    }
    #[tokio::test]
    #[ignore = "uses the installed Studio models and Metal"]
    async fn local_studio() {
        let dir = std::env::var("ASHKEEPER_STUDIO").unwrap();
        for kind in [Kind::Sfx, Kind::Music] {
            let data = generate(
                Path::new(&dir),
                &Request {
                    kind,
                    prompt: "A bright shimmering bell, soft strings".into(),
                    seconds: 3,
                    seed: 7,
                },
            )
            .await
            .unwrap();
            assert!(data[44..].iter().any(|b| *b != 0));
        }
    }
}
