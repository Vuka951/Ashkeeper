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
    missing_parts(dir, kind, false)
}
fn missing_parts(dir: &Path, kind: Kind, shared: bool) -> u64 {
    let dit = weights(kind);
    parts(kind)
        .iter()
        .filter(|(name, _)| !shared || *name != dit)
        .filter(|(name, size)| {
            !dir.join("mlx/models/mlx")
                .join(name)
                .symlink_metadata()
                .is_ok_and(|f| f.is_file() && f.len() == *size)
        })
        .map(|(_, size)| *size)
        .sum()
}
pub(crate) fn weights(kind: Kind) -> &'static str {
    match kind {
        Kind::Music => "dit_sm-music_f16.npz",
        Kind::Sfx => "dit_sm-sfx_f16.npz",
    }
}
pub(crate) fn parts(kind: Kind) -> [(&'static str, u64); 3] {
    [
        (weights(kind), 919193814),
        ("same_s_decoder_f32.npz", 218090820),
        ("t5gemma_f16.npz", 567443068),
    ]
}
#[tauri::command]
pub fn studio_status(store: State<Store>) -> serde_json::Value {
    let dir = store.0.join("studio");
    serde_json::json!({"shared":missing_parts(&dir,Kind::Music,true),"supported":cfg!(all(target_os="macos",target_arch="aarch64")),"runtime":ready(&dir),"music":missing(&dir,Kind::Music),"sfx":missing(&dir,Kind::Sfx)})
}
#[tauri::command]
pub async fn studio_install(
    store: State<'_, Store>,
    kind: Kind,
    progress: tauri::ipc::Channel<u64>,
) -> Result<(), String> {
    if !cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        return Err("Studio currently requires Apple silicon.".into());
    }
    let dir = store.0.join("studio");
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| e.to_string())?;
    let python = if ready(&dir) {
        dir.join(PY)
    } else if let Some(python) = crate::setup::python(&store.0) {
        python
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
    let folder = dir.join("mlx/models/mlx");
    let mut offset = 0;
    for (file, size) in parts(kind).into_iter().rev() {
        if folder
            .join(file)
            .symlink_metadata()
            .is_ok_and(|m| m.is_file() && m.len() == size)
        {
            continue;
        }
        let hash = match file {
            "dit_sm-music_f16.npz" => {
                "8ed3f38e2597f361ee675051f1265d9aa2ae2fffce1c61acd2e9fe31e1db1cbc"
            }
            "dit_sm-sfx_f16.npz" => {
                "7e702d2640699a57fe436ca975fda16832040ba568c1e092c2ae826987558118"
            }
            "same_s_decoder_f32.npz" => {
                "909928a8e6937c1ebe6ac4b729f0462bd3773704a11ea18278e42671dc69bfe4"
            }
            "t5gemma_f16.npz" => "8deb20489f36d9aec539f26c9c67321f99bc5fe300d470435ed6e76be4f16bbd",
            _ => return Err("Unknown Studio model.".into()),
        };
        let url=format!("https://huggingface.co/stabilityai/stable-audio-3-optimized/resolve/30cb2644da54bfa63275d1bc7f1fa67fc718680f/MLX/{file}");
        crate::transfer::download(folder.clone(), file, &url, hash, size, &progress, offset)
            .await?;
        offset += size;
    }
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    project: Option<String>,
    kind: Kind,
    prompt: String,
    seconds: u32,
    seed: u32,
}
impl Request {
    fn validate(&self) -> Result<(), String> {
        self.validate_duration(120)
    }
    fn validate_duration(&self, max: u32) -> Result<(), String> {
        if self.prompt.trim().is_empty() || self.prompt.len() > 4000 || self.prompt.contains('\0') {
            return Err("Describe the sound in a few sentences.".into());
        }
        if !(1..=max).contains(&self.seconds) || self.seed > i32::MAX as u32 {
            return Err(format!(
                "Choose 1–{max} seconds and a seed from 0 to 2147483647."
            ));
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
#[derive(Serialize, Deserialize)]
pub struct Take {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    transient: Option<String>,
    id: i64,
    created: i64,
    elapsed: f64,
    #[serde(flatten)]
    request: Request,
}

fn audio_take(
    store: &Store,
    project: Option<String>,
    name: String,
    wav: &[u8],
) -> Result<Take, String> {
    let n = wav.len().saturating_sub(44);
    if !(4..=360 * 44100 * 4).contains(&n)
        || !n.is_multiple_of(4)
        || !wav.starts_with(b"RIFF")
        || &wav[8..16] != b"WAVEfmt "
        || &wav[20..28] != [1, 0, 2, 0, 68, 172, 0, 0].as_slice()
        || &wav[34..40] != b"\x10\x00data"
        || u32::from_le_bytes(wav[40..44].try_into().unwrap()) as usize != n
    {
        return Err("Choose a stereo 44.1 kHz PCM mix up to six minutes.".into());
    }
    let request = Request {
        project,
        prompt: name,
        kind: Kind::Sfx,
        seconds: n.div_ceil(44100 * 4) as u32,
        seed: 0,
    };
    request.validate_duration(360)?;
    // Timeline clips use whole seconds. Pad a fractional final second with silence.
    let bytes = request.seconds * 44100 * 4;
    if n == bytes as usize {
        return remember(store, request, 0., wav);
    }
    let mut padded = wav.to_vec();
    padded.resize(bytes as usize + 44, 0);
    padded[4..8].copy_from_slice(&(bytes + 36).to_le_bytes());
    padded[40..44].copy_from_slice(&bytes.to_le_bytes());
    remember(store, request, 0., &padded)
}
pub(crate) fn microphone(
    store: &Store,
    project: Option<String>,
    audio: &[u8],
) -> Result<Take, String> {
    let input = audio.get(44..).ok_or("Empty recording")?;
    let frames = input.len() / 2 * 44100 / 16000;
    if frames == 0 || frames > 44100 * 120 {
        return Err("Invalid recording duration.".into());
    }
    let n = frames as u32 * 4;
    let mut wav = Vec::with_capacity(n as usize + 44);
    wav.extend_from_slice(b"RIFF");
    wav.extend((n + 36).to_le_bytes());
    wav.extend_from_slice(b"WAVEfmt ");
    wav.extend(16u32.to_le_bytes());
    wav.extend([1, 0, 2, 0]);
    wav.extend(44100u32.to_le_bytes());
    wav.extend(176400u32.to_le_bytes());
    wav.extend([4, 0, 16, 0]);
    wav.extend_from_slice(b"data");
    wav.extend(n.to_le_bytes());
    for i in 0..frames {
        let pos = i * 16000;
        let j = pos / 44100;
        let t = (pos % 44100) as i32;
        let sample = |k: usize| i16::from_le_bytes([input[k * 2], input[k * 2 + 1]]) as i32;
        let value = ((sample(j) * (44100 - t) + sample((j + 1).min(input.len() / 2 - 1)) * t)
            / 44100) as i16;
        wav.extend(value.to_le_bytes());
        wav.extend(value.to_le_bytes())
    }
    audio_take(store, project, "Microphone recording".into(), &wav)
}
#[tauri::command]
pub async fn save_mix(
    store: State<'_, Store>,
    project: Option<String>,
    name: String,
    data: String,
) -> Result<Take, String> {
    use base64::Engine as _;
    if data.len() > 85_000_000 {
        return Err("Mix exceeds six minutes.".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data)
        .map_err(|_| "Invalid mix")?;
    audio_take(&store, project, format!("Mix · {name}"), &bytes)
}
#[test]
fn recorded_audio() {
    let tmp = tempfile::tempdir().unwrap();
    let s = Store(tmp.path().into());
    s.init().unwrap();
    let t = microphone(&s, None, &vec![0; 32044]).unwrap();
    assert_eq!(t.request.seconds, 1);
    assert_eq!(read_take(&s, t.id).unwrap().len(), 176444);
    assert!(audio_take(&s, None, "invalid".into(), &[]).is_err());
}
fn remember(store: &Store, request: Request, elapsed: f64, wav: &[u8]) -> Result<Take, String> {
    let mut db = store.open()?;
    let tx = db.transaction().map_err(|e| e.to_string())?;
    let created = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64;
    let settings = serde_json::to_string(&request).map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO takes(created,elapsed,settings,wav) VALUES (?1,?2,?3,?4)",
        rusqlite::params![created, elapsed, settings, wav],
    )
    .map_err(|e| e.to_string())?;
    let id = tx.last_insert_rowid();
    crate::retention::Library::Studio.prune(&tx)?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(Take {
        transient: None,
        id,
        created,
        elapsed,
        request,
    })
}
#[tauri::command]
pub fn studio_history(store: State<Store>, limit: Option<u32>) -> Result<Vec<Take>, String> {
    let db = store.open()?;
    let mut query = db
        .prepare("SELECT id,created,elapsed,settings FROM takes ORDER BY id DESC LIMIT ?1")
        .map_err(|e| e.to_string())?;
    let rows = query
        .query_map([limit.map(i64::from).unwrap_or(-1)], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get::<_, String>(3)?))
        })
        .map_err(|e| e.to_string())?;
    rows.map(|row| {
        let (id, created, elapsed, json) = row.map_err(|e| e.to_string())?;
        Ok(Take {
            transient: None,
            id,
            created,
            elapsed,
            request: serde_json::from_str(&json).map_err(|e| e.to_string())?,
        })
    })
    .collect()
}
pub(crate) fn read_take(store: &Store, id: i64) -> Result<Vec<u8>, String> {
    store
        .open()?
        .query_row("SELECT wav FROM resolved_takes WHERE id=?1", [id], |r| {
            r.get(0)
        })
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn studio_audio(store: State<'_, Store>, id: i64) -> Result<Response, String> {
    Ok(Response::new(read_take(&store, id)?))
}
#[tauri::command]
pub async fn studio_delete(store: State<'_, Store>, id: i64) -> Result<(), String> {
    store
        .open()?
        .execute("DELETE FROM takes WHERE id=?1", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
pub async fn studio_render(
    ephemeral: Option<bool>,
    store: State<'_, Store>,
    engine: State<'_, Engine>,
    request: Request,
) -> Result<Option<Take>, String> {
    let start = std::time::Instant::now();
    let Some(wav) = engine
        .with_canvas(generate(&store.0.join("studio"), &request))
        .await?
    else {
        return Ok(None);
    };
    finish_take(
        &store,
        request,
        start.elapsed().as_secs_f64(),
        &wav,
        ephemeral,
    )
    .map(Some)
}
#[tauri::command]
pub async fn studio_save(store: State<'_, Store>, id: i64) -> Result<bool, String> {
    let data = read_take(&store, id)?;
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
pub async fn example(store: &Store, kind: Kind) -> Result<(), String> {
    let prompt = match kind {
        Kind::Music => "Bright piano melody",
        Kind::Sfx => "A single bell chime",
    };
    let wav = generate(
        &store.0.join("studio"),
        &Request {
            project: None,
            kind,
            prompt: prompt.into(),
            seconds: 2,
            seed: 42,
        },
    )
    .await?;
    if !wav[44..]
        .as_chunks::<2>()
        .0
        .iter()
        .any(|p| i16::from_le_bytes(*p).unsigned_abs() > 32)
    {
        return Err("Studio returned silence.".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn remembers_latest_twenty() {
        let tmp = tempfile::tempdir().unwrap();
        let db = Store(tmp.path().to_owned());
        db.init().unwrap();
        for seed in 1..=21 {
            let take = remember(
                &db,
                Request {
                    project: None,
                    kind: Kind::Music,
                    prompt: "harp".into(),
                    seconds: 2,
                    seed,
                },
                1.0,
                &[seed as u8],
            )
            .unwrap();
            assert_eq!(take.id, seed as i64);
        }
        assert!(read_take(&db, 1).is_err());
        assert_eq!(read_take(&db, 2).unwrap(), vec![2]);
        assert_eq!(read_take(&db, 21).unwrap(), vec![21]);
    }
    #[test]
    fn validate_clip() {
        let mut r = Request {
            project: None,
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
                    project: None,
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

fn song_models(store: &Store) -> std::path::PathBuf {
    store.0.join("studio/ace")
}
#[tauri::command]
pub fn song_ready(store: State<Store>) -> bool {
    crate::engine::executable("ace-synth").is_some()
        && [
            "acestep-v15-turbo-Q4_K_M.gguf",
            "vae-BF16.gguf",
            "Qwen3-Embedding-0.6B-Q8_0.gguf",
        ]
        .iter()
        .all(|n| song_models(&store).join(n).is_file())
}
// The Studio timeline uses a fixed stereo PCM16 format. ACE-Step emits 48 kHz.
fn studio_pcm(data: &[u8], seconds: u32, generated: bool) -> Result<Vec<u8>, String> {
    if data.len() < 48
        || !data.starts_with(b"RIFF")
        || &data[8..16] != b"WAVEfmt "
        || data[20..28] != [1, 0, 2, 0, 128, 187, 0, 0]
        || data[34..36] != [16, 0]
    {
        return Err("Expected 48 kHz stereo PCM from ACE-Step.".into());
    }
    let mut pos = 12;
    let bytes = loop {
        if pos + 8 > data.len() {
            return Err("Missing audio samples.".into());
        }
        let n = u32::from_le_bytes(data[pos + 4..pos + 8].try_into().unwrap()) as usize;
        if pos + 8 + n > data.len() {
            return Err("Incomplete song.".into());
        }
        if &data[pos..pos + 4] == b"data" {
            break &data[pos + 8..pos + 8 + n];
        }
        pos += 8 + n + n % 2;
    };
    let frames = bytes.len() / 4;
    // The vocal planner emits a variable number of audio codes. Keep its
    // real length, padding only the last partial second for Studio. Edits
    // must still match their existing timeline.
    let target = seconds as usize * 48000;
    let tolerance = if generated {
        (target / 4).min(4 * 48000)
    } else {
        48000
    };
    if frames < 48000 || bytes.len() % 4 != 0 || frames.abs_diff(target) > tolerance {
        return Err("Unexpected song duration.".into());
    }
    let seconds = if generated {
        frames.div_ceil(48000).min(120) as u32
    } else {
        seconds
    };
    let len = seconds * 44100 * 4;
    let mut out = Vec::with_capacity(len as usize + 44);
    out.extend(b"RIFF");
    out.extend((36 + len).to_le_bytes());
    out.extend(b"WAVEfmt \x10\0\0\0\x01\0\x02\0");
    out.extend(44100u32.to_le_bytes());
    out.extend(176400u32.to_le_bytes());
    out.extend(b"\x04\0\x10\0data");
    out.extend(len.to_le_bytes());
    for i in 0..seconds as usize * 44100 {
        let a = i * 160 / 147;
        let t = (i * 160 % 147) as i32;
        for channel in [0, 2] {
            let sample = |j: usize| {
                if j >= frames {
                    0
                } else {
                    let k = j * 4 + channel;
                    i16::from_le_bytes([bytes[k], bytes[k + 1]]) as i32
                }
            };
            out.extend((((sample(a) * (147 - t) + sample(a + 1) * t) / 147) as i16).to_le_bytes())
        }
    }
    Ok(out)
}
#[path = "vocal_filter.rs"]
mod vocal_filter;

const TURBO: &str = "acestep-v15-turbo-Q4_K_M.gguf";
fn stem_model(dir: &Path) -> Option<&'static str> {
    ["acestep-v15-base-Q4_K_M.gguf", "acestep-v15-base-Q8_0.gguf"]
        .into_iter()
        .find(|name| dir.join(name).is_file())
}
#[tauri::command]
pub fn song_tools(store: State<Store>) -> serde_json::Value {
    let dir = song_models(&store);
    let common = crate::engine::executable("ace-synth").is_some()
        && dir.join("vae-BF16.gguf").is_file()
        && dir.join("Qwen3-Embedding-0.6B-Q8_0.gguf").is_file();
    serde_json::json!({"extend": common && dir.join(TURBO).is_file(), "extract": common && stem_model(&dir).is_some()})
}
#[derive(Deserialize, PartialEq, Copy, Clone)]
#[serde(rename_all = "lowercase")]
enum SongEdit {
    Extend,
    Vocals,
    Drums,
    Bass,
    Guitar,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EditOptions {
    extra: Option<u32>,
    id: i64,
    chat: Option<String>,
    edit: SongEdit,
    prompt: String,
    lyrics: String,
    language: Option<String>,
    tempo: Option<u32>,
    key: Option<String>,
    seed: u32,
}

fn edit_request(
    o: &EditOptions,
    dir: &Path,
    seconds: u32,
) -> Result<(u32, serde_json::Value), String> {
    if !(1..=120).contains(&seconds)
        || o.prompt.len() > 4000
        || o.lyrics.len() > 8000
        || o.language
            .as_ref()
            .is_some_and(|s| s.len() != 2 || !s.bytes().all(|c| c.is_ascii_lowercase()))
        || o.key.as_ref().is_some_and(|s| s.len() > 16)
    {
        return Err("Use a clip up to two minutes and shorter lyrics.".into());
    }
    let mut json = serde_json::json!({
        "caption":o.prompt,"lyrics":if o.lyrics.trim().is_empty(){"[Instrumental]"}else{o.lyrics.as_str()},
        "seed":o.seed,"bpm":o.tempo.unwrap_or(110).clamp(40,240),"keyscale":o.key.as_deref().unwrap_or("C major"),
        "timesignature":"4","vocal_language":o.language.as_deref().unwrap_or("en"),
        "output_format":"wav16","guidance_scale":1.0,
    });
    let end = if o.edit == SongEdit::Extend {
        if !dir.join(TURBO).is_file() {
            return Err("Install ACE-Step Turbo in Models first.".into());
        }
        let extra = o.extra.unwrap_or(15);
        if !(5..=60).contains(&extra) {
            return Err("Choose a song extension from 5 to 60 seconds.".into());
        }
        json["task_type"] = "repaint".into();
        json["repainting_start"] = seconds.into();
        json["repainting_end"] = (seconds + extra).into();
        json["inference_steps"] = 8.into();
        json["shift"] = 3.0.into();
        json["synth_model"] = TURBO.into();
        seconds + extra
    } else {
        json["task_type"] = "extract".into();
        json["track"] = match o.edit {
            SongEdit::Vocals => "vocals",
            SongEdit::Bass => "bass",
            SongEdit::Drums => "drums",
            SongEdit::Guitar => "guitar",
            SongEdit::Extend => unreachable!(),
        }
        .into();
        json["inference_steps"] = 50.into();
        json["shift"] = 1.0.into();
        json["synth_model"] = stem_model(dir)
            .ok_or("Extraction requires an ACE-Step base model in studio/ace.")?
            .into();
        seconds
    };
    json["duration"] = end.into();
    Ok((end, json))
}

fn recording(store: &Store, chat: Option<&str>, id: i64) -> Result<Vec<u8>, String> {
    if let Some(chat) = chat {
        store
            .open()?
            .query_row(
                "SELECT wav FROM resolved_chat_audio WHERE chat=?1 AND id=?2",
                rusqlite::params![chat, id],
                |r| r.get(0),
            )
            .map_err(|_| "Chat recording unavailable".into())
    } else {
        read_take(store, id)
    }
}

// ACE edits use the original recording as conditioning. Keep the preview in memory
// until the user explicitly exports it, even for clips loaded from temporary chats.
#[tauri::command]
pub async fn edit_song(
    store: State<'_, Store>,
    engine: State<'_, Engine>,
    options: EditOptions,
) -> Result<Response, String> {
    edited_pcm(&store, &engine, options)
        .await
        .map(Response::new)
}

#[tauri::command]
pub async fn edit_take(
    store: State<'_, Store>,
    engine: State<'_, Engine>,
    options: EditOptions,
    mut request: Request,
    ephemeral: Option<bool>,
) -> Result<Take, String> {
    let start = std::time::Instant::now();
    request.validate_duration(180)?;
    let wav = edited_pcm(&store, &engine, options).await?;
    request.seconds = ((wav.len() - 44) / 176400) as u32;
    finish_take(
        &store,
        request,
        start.elapsed().as_secs_f64(),
        &wav,
        ephemeral,
    )
}
async fn edited_pcm(
    store: &Store,
    engine: &Engine,
    options: EditOptions,
) -> Result<Vec<u8>, String> {
    let models = song_models(store);
    let clip = recording(store, options.chat.as_deref(), options.id)?;
    const SECOND: usize = 44_100 * 4;
    let size = clip.len().saturating_sub(44);
    if size == 0
        || size > 120 * SECOND
        || !size.is_multiple_of(SECOND)
        || &clip[..4] != b"RIFF"
        || &clip[8..16] != b"WAVEfmt "
        || clip[20..28] != [1, 0, 2, 0, 68, 172, 0, 0]
        || &clip[34..40] != b"\x10\0data"
        || clip[40..44] != (size as u32).to_le_bytes()
    {
        return Err("Choose an original Studio track up to two minutes.".into());
    }
    let binary = crate::engine::executable("ace-synth");
    if options.edit == SongEdit::Vocals
        && (binary.is_none()
            || stem_model(&models).is_none()
            || !models.join("vae-BF16.gguf").is_file()
            || !models.join("Qwen3-Embedding-0.6B-Q8_0.gguf").is_file())
    {
        return engine
            .with_canvas(vocal_filter::estimate(&clip))
            .await?
            .ok_or("Vocal estimate stopped.".into());
    }
    let exe = binary.ok_or("Install ACE-Step first.")?;
    let (end, json) = edit_request(&options, &models, (size / SECOND) as u32)?;
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    std::fs::write(dir.path().join("song.json"), json.to_string()).map_err(|e| e.to_string())?;
    std::fs::write(dir.path().join("source.wav"), &clip).map_err(|e| e.to_string())?;
    let wav = engine
        .with_canvas(async {
            let status = tokio::time::timeout(
                Duration::from_secs(900),
                Command::new(exe)
                    .current_dir(dir.path())
                    .arg("--models")
                    .arg(models)
                    .args(["--src-audio", "source.wav", "--request", "song.json"])
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .kill_on_drop(true)
                    .status(),
            )
            .await
            .map_err(|_| "Song edit timed out.")?
            .map_err(|e| e.to_string())?;
            if !status.success() {
                return Err(
                    "ACE-Step could not edit this recording. Check model compatibility.".into(),
                );
            }
            let data = tokio::fs::read(dir.path().join("song0.wav"))
                .await
                .map_err(|e| e.to_string())?;
            let mut wav = studio_pcm(&data, end, false)?;
            if options.edit == SongEdit::Extend {
                // Restore the exact input PCM up to a 100 ms transition into the generated tail.
                let seam = clip.len() - SECOND / 10;
                wav[44..seam].copy_from_slice(&clip[44..seam]);
                for i in (seam..clip.len()).step_by(2) {
                    let t = ((i - seam) / 4) as i32;
                    let original = i16::from_le_bytes([clip[i], clip[i + 1]]) as i32;
                    let generated = i16::from_le_bytes([wav[i], wav[i + 1]]) as i32;
                    let mixed = ((original * (4410 - t) + generated * t) / 4410) as i16;
                    wav[i..i + 2].copy_from_slice(&mixed.to_le_bytes());
                }
            }
            Ok(wav)
        })
        .await?
        .ok_or("Song edit stopped.")?;
    Ok(wav)
}

#[test]
fn edit_modes_require_matching_weights() {
    let dir = tempfile::tempdir().unwrap();
    let mut opts = EditOptions {
        extra: None,
        id: 1,
        chat: None,
        edit: SongEdit::Extend,
        prompt: "Jazz".into(),
        lyrics: "".into(),
        seed: 42,
        key: None,
        language: None,
        tempo: None,
    };
    assert!(edit_request(&opts, dir.path(), 30).is_err());
    std::fs::write(dir.path().join(TURBO), []).unwrap();
    let (length, json) = edit_request(&opts, dir.path(), 30).unwrap();
    assert_eq!(length, 45);
    assert_eq!(json["repainting_start"], 30);
    assert_eq!(json["repainting_end"], 45);
    opts.extra = Some(60);
    let (length, json) = edit_request(&opts, dir.path(), 120).unwrap();
    assert_eq!(length, 180);
    assert_eq!(json["repainting_start"], 120);
    assert_eq!(json["repainting_end"], 180);
    for invalid in [0, 4, 61, u32::MAX] {
        opts.extra = Some(invalid);
        assert!(edit_request(&opts, dir.path(), 30).is_err());
    }
    opts.extra = None;
    opts.edit = SongEdit::Vocals;
    assert!(edit_request(&opts, dir.path(), 30).is_err());
    std::fs::write(dir.path().join("acestep-v15-base-Q8_0.gguf"), []).unwrap();
    let (length, json) = edit_request(&opts, dir.path(), 30).unwrap();
    assert_eq!(length, 30);
    assert_eq!(json["track"], "vocals");
    assert_eq!(json["task_type"], "extract");
    assert!(edit_request(&opts, dir.path(), 121).is_err());
}

#[derive(Deserialize, Default)]
pub struct SongStyle {
    tempo: Option<u32>,
    key: Option<String>,
}
#[tauri::command]
pub async fn sing(
    ephemeral: Option<bool>,
    store: State<'_, Store>,
    engine: State<'_, Engine>,
    mut request: Request,
    lyrics: String,
    language: String,
    style: Option<SongStyle>,
) -> Result<Option<Take>, String> {
    let SongStyle { tempo, key } = style.unwrap_or_default();
    request.validate()?;
    if !(10..=120).contains(&request.seconds)
        || lyrics.trim().is_empty()
        || lyrics.len() > 8000
        || language.len() != 2
        || !language.chars().all(|c| c.is_ascii_lowercase())
    {
        return Err("Use 10–120 seconds, lyrics and a two-letter language code.".into());
    }
    let exe = crate::engine::executable("ace-synth")
        .ok_or("Install the optional ACE-Step engine first.")?;
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    let bpm = tempo.unwrap_or(110);
    let scale = key.unwrap_or_else(|| "C major".into());
    if !(40..=240).contains(&bpm)
        || ![
            "C major", "D major", "E major", "F major", "G major", "A major", "B major", "A minor",
            "B minor", "C minor", "D minor", "E minor", "F minor", "G minor",
        ]
        .contains(&scale.as_str())
    {
        return Err("Choose a supported key and 40–240 BPM.".into());
    }
    let json = serde_json::json!({"caption":request.prompt,"lyrics":lyrics,"duration":request.seconds,"seed":request.seed,"lm_seed":request.seed,"bpm":bpm,"keyscale":scale,"timesignature":"4","vocal_language":language,"inference_steps":8,"shift":3.0,"guidance_scale":1.0,"output_format":"wav16","synth_model":"acestep-v15-turbo-Q4_K_M.gguf"});
    std::fs::write(dir.path().join("song.json"), json.to_string()).map_err(|e| e.to_string())?;
    let start = std::time::Instant::now();
    let wav = engine
        .with_canvas(async {
            let planner = crate::engine::executable("ace-lm").filter(|_| {
                song_models(&store)
                    .join("acestep-5Hz-lm-0.6B-Q8_0.gguf")
                    .is_file()
            });
            let planned = planner.is_some();
            if let Some(binary) = planner {
                let status = tokio::time::timeout(
                    Duration::from_secs(300),
                    Command::new(binary)
                        .current_dir(dir.path())
                        .arg("--models")
                        .arg(song_models(&store))
                        .args(["--request", "song.json"])
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .kill_on_drop(true)
                        .status(),
                )
                .await
                .map_err(|_| "Song planning timed out.")?
                .map_err(|e| e.to_string())?;
                if !status.success() {
                    return Err("ACE-Step could not plan the song. Try shorter lyrics.".into());
                }
            }
            let child = Command::new(exe)
                .current_dir(dir.path())
                .arg("--models")
                .arg(song_models(&store))
                .args([
                    "--request",
                    if planned { "song0.json" } else { "song.json" },
                ])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .kill_on_drop(true)
                .spawn()
                .map_err(|e| e.to_string())?;
            let status = tokio::time::timeout(Duration::from_secs(900), child.wait_with_output())
                .await
                .map_err(|_| "Song generation timed out.")?
                .map_err(|e| e.to_string())?;
            if !status.status.success() {
                return Err(
                    "ACE-Step stopped. Check the installed weights and try a shorter song.".into(),
                );
            }
            let data =
                tokio::fs::read(
                    dir.path()
                        .join(if planned { "song00.wav" } else { "song0.wav" }),
                )
                .await
                .map_err(|e| e.to_string())?;
            studio_pcm(&data, request.seconds, true)
        })
        .await?;
    request.kind = Kind::Music;
    if let Some(data) = wav {
        request.seconds = ((data.len() - 44) / 176400) as u32;
        finish_take(
            &store,
            request,
            start.elapsed().as_secs_f64(),
            &data,
            ephemeral,
        )
        .map(Some)
    } else {
        Ok(None)
    }
}

#[test]
fn accepts_ace_pcm() {
    let mut wav = vec![0; 44 + 48000 * 4];
    wav[..4].copy_from_slice(b"RIFF");
    wav[8..16].copy_from_slice(b"WAVEfmt ");
    wav[16..20].copy_from_slice(&16u32.to_le_bytes());
    wav[20..28].copy_from_slice(&[1, 0, 2, 0, 128, 187, 0, 0]);
    wav[34..40].copy_from_slice(b"\x10\0data");
    wav[40..44].copy_from_slice(&192000u32.to_le_bytes());
    assert_eq!(studio_pcm(&wav, 1, false).unwrap().len(), 176444);
    assert!(studio_pcm(&wav[..45], 1, false).is_err());
    let bytes = 499200u32 * 4;
    wav[40..44].copy_from_slice(&bytes.to_le_bytes());
    wav.resize(bytes as usize + 44, 0);
    assert_eq!(studio_pcm(&wav, 12, true).unwrap().len(), 44 + 11 * 176400);
    assert!(studio_pcm(&wav, 12, false).is_err());
    assert!(studio_pcm(&wav, 30, true).is_err());
}

#[test]
#[ignore = "requires a 12s vocal render in ASHKEEPER_TEST_SONG"]
fn local_vocal_import() {
    let wav = std::fs::read(std::env::var("ASHKEEPER_TEST_SONG").unwrap()).unwrap();
    let clip = studio_pcm(&wav, 12, true).unwrap();
    assert!(clip[44..].iter().any(|b| *b != 0));
    assert_eq!((clip.len() - 44) % 176400, 0);
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AudioExport {
    id: i64,
    chat: Option<String>,
    format: String,
    start: f64,
    end: f64,
    repeats: u32,
    fade: bool,
    normalize: bool,
    denoise: bool,
    trim: bool,
    speed: f64,
}
impl AudioExport {
    fn check(&self) -> Result<(), String> {
        if !matches!(
            self.format.as_str(),
            "wav" | "mp3" | "flac" | "m4a" | "ogg" | "srt"
        ) || !self.start.is_finite()
            || !self.end.is_finite()
            || self.start < 0.
            || self.end > 360.
            || self.end - self.start < 0.1
            || !(0.5..=2.).contains(&self.speed)
            || !(1..=100).contains(&self.repeats)
            || (self.end - self.start) * self.repeats as f64 / self.speed > 3600.
        {
            return Err("Check the range and keep exports under one hour.".into());
        }
        Ok(())
    }
}
async fn run_audio(command: &mut Command) -> Result<(), String> {
    let status = tokio::time::timeout(
        Duration::from_secs(600),
        command
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .status(),
    )
    .await
    .map_err(|_| "Audio processing timed out.")?
    .map_err(|e| format!("Check your local FFmpeg or Whisper installation. {e}"))?;
    if !status.success() {
        return Err("Audio processing failed. Check codec support and disk space.".into());
    }
    Ok(())
}
fn ffmpeg() -> &'static str {
    #[cfg(target_os = "macos")]
    if Path::new("/opt/homebrew/bin/ffmpeg").exists() {
        "/opt/homebrew/bin/ffmpeg"
    } else {
        "/usr/local/bin/ffmpeg"
    }
    #[cfg(not(target_os = "macos"))]
    {
        "ffmpeg"
    }
}
#[tauri::command]
pub async fn song_words(
    store: State<'_, Store>,
    chat: Option<String>,
    id: i64,
) -> Result<Vec<(String, u64)>, String> {
    let model = store.0.join("models").join(crate::voice::FILE);
    if !model.is_file() {
        return Err("Install Whisper in Voice or mark each line manually.".into());
    }
    let whisper = crate::engine::executable("whisper-cli").ok_or("Whisper engine missing")?;
    let clip = recording(&store, chat.as_deref(), id)?;
    if clip.len() > 44 + 44100 * 4 * 120 || clip.get(8..16) != Some(b"WAVEfmt ") {
        return Err("Choose a song up to two minutes.".into());
    }
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    std::fs::write(dir.path().join("song.wav"), clip).map_err(|e| e.to_string())?;
    run_audio(Command::new(ffmpeg()).current_dir(dir.path()).args([
        "-nostdin",
        "-protocol_whitelist",
        "file",
        "-f",
        "wav",
        "-i",
        "song.wav",
        "-ar",
        "16000",
        "-ac",
        "1",
        "speech.wav",
    ]))
    .await?;
    run_audio(
        Command::new(whisper)
            .current_dir(dir.path())
            .arg("-m")
            .arg(model)
            .args([
                "-ng",
                "-l",
                "auto",
                "-oj",
                "-ml",
                "1",
                "-sow",
                "-of",
                "words",
                "-f",
                "speech.wav",
            ]),
    )
    .await?;
    let bytes = tokio::fs::read(dir.path().join("words.json"))
        .await
        .map_err(|e| e.to_string())?;
    let json: serde_json::Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    Ok(json["transcription"]
        .as_array()
        .ok_or("No Whisper word timings.")?
        .iter()
        .filter_map(|s| {
            Some((
                s["text"].as_str()?.to_owned(),
                s["offsets"]["from"].as_u64()?,
            ))
        })
        .collect())
}
#[tauri::command]
pub async fn export_audio(store: State<'_, Store>, options: AudioExport) -> Result<bool, String> {
    let o = options;
    o.check()?;
    let clip = recording(&store, o.chat.as_deref(), o.id)?;
    if !clip.starts_with(b"RIFF") || clip.get(8..16) != Some(b"WAVEfmt ") {
        return Err("Expected a Studio recording".into());
    }
    let ext = &o.format;
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_file_name(format!("Ashkeeper.{ext}"))
        .add_filter(ext, [ext.as_str()].as_slice())
        .save_file()
        .await
    else {
        return Ok(false);
    };
    if file.path().extension().is_none_or(|v| v != ext.as_str()) {
        return Err(format!("Save with a .{ext} extension."));
    }
    let tmp = tempfile::tempdir().map_err(|e| e.to_string())?;
    let input = tmp.path().join("input.wav");
    let output = tmp.path().join(format!("result.{ext}"));
    std::fs::write(&input, clip).map_err(|e| e.to_string())?;
    let bin = ffmpeg();
    let speech = ext == "srt";
    let mut filters = vec![format!(
        "atrim=start={}:end={},asetpts=PTS-STARTPTS",
        o.start, o.end
    )];
    if o.denoise {
        filters.push("afftdn=nf=-28".into())
    }
    if o.trim {
        filters.push("silenceremove=start_periods=1:start_threshold=-48dB:stop_periods=-1:stop_duration=0.6:stop_threshold=-48dB".into())
    }
    filters.push(format!("atempo={}", o.speed));
    if o.normalize {
        filters.push("loudnorm=I=-16:TP=-1.5:LRA=11".into())
    }
    if o.fade {
        let d = (o.end - o.start) / o.speed;
        let f = (d / 3.).min(1.5);
        filters.push(format!("afade=in:d={f},afade=out:st={}:d={f}", d - f))
    }
    let processed = tmp.path().join("processed.wav");
    run_audio(
        Command::new(bin)
            .args(["-nostdin", "-protocol_whitelist", "file", "-f", "wav", "-i"])
            .arg(input)
            .args([
                "-af",
                &filters.join(","),
                "-ar",
                if speech { "16000" } else { "44100" },
                "-ac",
                if speech { "1" } else { "2" },
            ])
            .arg(&processed),
    )
    .await?;
    if speech {
        let model = store.0.join("models").join(crate::voice::FILE);
        if !model.is_file() {
            return Err("Install Whisper in Voice first.".into());
        }
        run_audio(
            Command::new(crate::engine::executable("whisper-cli").ok_or("Whisper engine missing")?)
                .arg("-m")
                .arg(model)
                .args(["-l", "auto", "-osrt", "-of"])
                .arg(tmp.path().join("result"))
                .arg("-f")
                .arg(processed),
        )
        .await?;
    } else {
        let mut encode = Command::new(bin);
        encode
            .args([
                "-nostdin",
                "-stream_loop",
                &(o.repeats - 1).to_string(),
                "-i",
            ])
            .arg(processed);
        if ext == "ogg" {
            encode.args(["-c:a", "vorbis", "-strict", "experimental"]);
        }
        run_audio(encode.arg(&output)).await?;
    }
    if std::fs::metadata(&output).map_err(|e| e.to_string())?.len() == 0 {
        return Err(
            "No output. Check your selected range and whether the recording contains speech."
                .into(),
        );
    }
    tokio::fs::copy(output, file.path())
        .await
        .map_err(|e| e.to_string())?;
    Ok(true)
}

fn finish_take(
    store: &Store,
    request: Request,
    elapsed: f64,
    wav: &[u8],
    ephemeral: Option<bool>,
) -> Result<Take, String> {
    use base64::Engine as _;
    if ephemeral == Some(true) {
        return Ok(Take {
            transient: Some(base64::engine::general_purpose::STANDARD.encode(wav)),
            id: -1,
            created: 0,
            request,
            elapsed,
        });
    }
    remember(store, request, elapsed, wav)
}
#[test]
fn transient_media_skips_database() {
    let temp = tempfile::tempdir().unwrap();
    let store = Store(temp.path().join("no-database"));
    let result = finish_take(
        &store,
        Request {
            project: None,
            kind: Kind::Sfx,
            prompt: "Wind".into(),
            seconds: 1,
            seed: 1,
        },
        0.,
        b"test",
        Some(true),
    )
    .unwrap();
    assert_eq!(result.transient.as_deref(), Some("dGVzdA=="));
    assert!(!store.0.exists())
}
