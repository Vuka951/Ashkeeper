mod capture;
pub mod kokoro;
mod speech;
pub mod stream;
use crate::{engine::executable, models::download_file, store::Store};
use serde::Serialize;
use std::{path::Path, process::Stdio, sync::Mutex, time::Duration};
use tauri::{ipc::Channel, State};
use tokio::{io::AsyncWriteExt, process::Command, sync::watch};

pub(crate) const FILE: &str = "ggml-base.bin";
const SHA: &str = "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe";
const URL: &str = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin";
const MISSING: &str = "Install whisper-cli from whisper.cpp and restart Ashkeeper.";

#[derive(Clone, Copy, PartialEq)]
enum Action {
    Listen,
    Finish,
    Cancel,
}

#[derive(Default)]
pub struct Voice {
    active: Mutex<Option<watch::Sender<Action>>>,
}
struct Session<'a>(&'a Voice);
impl Drop for Session<'_> {
    fn drop(&mut self) {
        self.0.active.lock().unwrap().take();
    }
}
impl Voice {
    fn acquire(&self) -> Result<(Session<'_>, watch::Receiver<Action>), String> {
        let mut slot = self.active.lock().unwrap();
        if slot.is_some() {
            return Err("Stop the current voice session first.".into());
        }
        let (tx, rx) = watch::channel(Action::Listen);
        *slot = Some(tx);
        Ok((Session(self), rx))
    }
    fn signal(&self, next: Action) {
        if let Some(tx) = self.active.lock().unwrap().as_ref() {
            tx.send_if_modified(|action| {
                if *action == Action::Cancel {
                    return false;
                }
                *action = next;
                true
            });
        }
    }
    pub fn cancel(&self) {
        self.signal(Action::Cancel)
    }
}
#[tauri::command]
pub fn voice_control(voice: State<Voice>, cancel: bool) {
    voice.signal(if cancel {
        Action::Cancel
    } else {
        Action::Finish
    });
}
#[derive(Serialize)]
pub struct Status {
    whisper: bool,
    model: bool,
    playback: bool,
    kokoro: bool,
    speakers: Vec<String>,
    locales: std::collections::BTreeMap<String, String>,
}
#[tauri::command]
pub fn voice_status(store: State<Store>) -> Status {
    Status {
        whisper: executable("whisper-cli").is_some(),
        model: store.0.join("models").join(FILE).is_file(),
        playback: speech::available() || kokoro::ready(&store.0.join("kokoro")),
        kokoro: kokoro::ready(&store.0.join("kokoro")),
        speakers: speech::speakers().into_iter().map(|(n, _)| n).collect(),
        locales: speech::speakers().into_iter().collect(),
    }
}
#[tauri::command]
pub async fn download_whisper(
    store: State<'_, Store>,
    progress: Channel<u64>,
) -> Result<(), String> {
    download_file(
        store.0.join("models"),
        FILE,
        URL,
        SHA,
        155_000_000,
        progress,
    )
    .await
    .map(|_| ())
}
async fn transcribe(model: &Path, audio: Vec<u8>, lang: &str) -> Result<String, String> {
    let mut command = Command::new(executable("whisper-cli").ok_or(MISSING)?);
    #[cfg(windows)]
    command.creation_flags(0x08000000);
    let mut child = command
        .arg("-m")
        .arg(model)
        .args([
            "-l", lang, "-nt", "-np", "-ng", "-otxt", "-of", "-", "-f", "-",
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .map_err(|_| MISSING)?;
    child
        .stdin
        .take()
        .ok_or("Whisper input unavailable.")?
        .write_all(&audio)
        .await
        .map_err(|_| "Whisper could not read the recording.")?;
    let result = child
        .wait_with_output()
        .await
        .map_err(|_| "Transcription interrupted.")?;
    if !result.status.success() {
        return Err(
            "Transcription failed. Check your Whisper model and whisper-cli version.".into(),
        );
    }
    let text = String::from_utf8_lossy(&result.stdout)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if text.is_empty() || text == "[BLANK_AUDIO]" {
        return Err("No speech detected. Try speaking closer to the microphone.".into());
    }
    Ok(text)
}

async fn cancelled(control: &mut watch::Receiver<Action>) {
    let _ = control.wait_for(|action| *action == Action::Cancel).await;
}
#[derive(serde::Deserialize)]
pub struct Reply {
    text: String,
    speed: u16,
    speaker: Option<String>,
    stream: Option<String>,
}

#[tauri::command]
pub async fn dictate(
    voice: State<'_, Voice>,
    store: State<'_, Store>,
    lang: String,
    automatic: Option<bool>,
    reply: Option<Reply>,
    notify: Channel<&'static str>,
) -> Result<Option<String>, String> {
    if !matches!(
        lang.as_str(),
        "auto" | "en" | "sr" | "cs" | "de" | "es" | "fr" | "it" | "pt" | "hr"
    ) {
        return Err("Unsupported dictation language.".into());
    }
    let path = store.0.join("models").join(FILE);
    if !path.is_file() {
        return Err("Download the speech model in Voice settings.".into());
    }
    if executable("whisper-cli").is_none() {
        return Err(MISSING.into());
    }
    let (_session, mut control) = voice.acquire()?;
    let recorder = control.clone();
    let voices = store.0.join("kokoro");
    let playback = reply.filter(|_| automatic == Some(true)).map(|reply| {
        let (ready, start) = tokio::sync::oneshot::channel::<()>();
        let (mut done, result) = tokio::sync::oneshot::channel();
        tauri::async_runtime::spawn(async move {
            if start.await.is_ok() {
                tokio::select! {
                    biased;
                    _ = done.closed() => {},
                    outcome = stream::play(&voices,reply.text,reply.speed,reply.speaker,reply.stream) => { let _ = done.send(outcome); }
                }
            }
        });
        (ready, result)
    });
    let audio = tauri::async_runtime::spawn_blocking(move || {
        capture::record(recorder, automatic.unwrap_or(false), notify, playback, 120)
    })
    .await
    .map_err(|_| "Recording interrupted.")??;
    let Some(audio) = audio else { return Ok(None) };
    tokio::select! {
       biased;
       _=cancelled(&mut control)=>Ok(None),
       _=tokio::time::sleep(Duration::from_secs(180))=>Err("Transcription timed out. Try a shorter recording.".into()),
       result=transcribe(&path,audio,&lang)=>result.map(Some)
    }
}
#[tauri::command]
pub async fn record_take(
    voice: State<'_, Voice>,
    store: State<'_, Store>,
    project: Option<String>,
    notify: Channel<&'static str>,
) -> Result<Option<crate::studio::Take>, String> {
    let (_session, control) = voice.acquire()?;
    let root = Store(store.0.clone());
    tauri::async_runtime::spawn_blocking(move || {
        let Some(audio) = capture::record(control, false, notify, None, 120)? else {
            return Ok(None);
        };
        crate::studio::microphone(&root, project, &audio).map(Some)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn speak(
    store: State<'_, Store>,
    voice: State<'_, Voice>,
    text: String,
    speed: u16,
    speaker: Option<String>,
    stream: Option<String>,
) -> Result<(), String> {
    let (_session, mut control) = voice.acquire()?;
    let voices = store.0.join("kokoro");
    tokio::select! {
       biased;
       _=cancelled(&mut control)=>Ok(()),
       result=stream::play(&voices,text,speed,speaker,stream)=>result
    }
}
// This short Kokoro sample is synthetic. Testing the recogniser never opens a microphone.
pub async fn example(store: &Store) -> Result<(), String> {
    let path = store.0.join("models").join(FILE);
    let heard = transcribe(
        &path,
        include_bytes!("../../examples/question.wav").to_vec(),
        "en",
    )
    .await?;
    if !test_question(&heard) {
        return Err("Whisper missed the sample question.".into());
    }
    Ok(())
}

pub fn test_question(text: &str) -> bool {
    let cleaned = text
        .to_ascii_lowercase()
        .replace('2', " two ")
        .replace('+', " plus ");
    matches!(
        cleaned
            .split(|c: char| !c.is_alphanumeric())
            .filter(|w| !w.is_empty())
            .collect::<Vec<_>>()
            .as_slice(),
        ["what", "is", "two", "plus", "two"]
            | ["what", "s", "two", "plus", "two"]
            | ["two", "plus", "two"]
    )
}

#[tauri::command]
pub async fn offline_mic(
    voice: State<'_, Voice>,
    store: State<'_, Store>,
    transcription: bool,
    notify: Channel<&'static str>,
) -> Result<Option<String>, String> {
    let (_session, mut control) = voice.acquire()?;
    let recorder = control.clone();
    let audio = tauri::async_runtime::spawn_blocking(move || {
        capture::record(recorder, true, notify, None, 6)
    })
    .await
    .map_err(|_| "Microphone test interrupted.")??
    .ok_or("Microphone test stopped.")?;
    if !transcription {
        return Ok(None);
    }
    let path = store.0.join("models").join(FILE);
    tokio::select! {
    _=cancelled(&mut control)=>Err("Test stopped.".into()),
    result=tokio::time::timeout(Duration::from_secs(60),transcribe(&path,audio,"en"))=>{
    let text=result.map_err(|_|"Transcription timed out.")??;
    if !test_question(&text){return Err("Couldn’t recognise the test question. Speak clearly in English and retry.".into())}
    Ok(Some(text))
    }
    }
}

pub fn microphone_access() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        use objc2_av_foundation::{AVAuthorizationStatus, AVCaptureDevice, AVMediaTypeAudio};
        // Read status without asking for access or opening an input stream.
        unsafe {
            let Some(audio) = AVMediaTypeAudio else {
                return "Unavailable";
            };
            match AVCaptureDevice::authorizationStatusForMediaType(audio) {
                AVAuthorizationStatus::Authorized => "Allowed",
                AVAuthorizationStatus::NotDetermined => "Not requested",
                _ => "Blocked",
            }
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        "Check with a sample"
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cancel_is_final_and_releases_session() {
        let voice = Voice::default();
        let (session, rx) = voice.acquire().unwrap();
        assert!(voice.acquire().is_err());
        voice.cancel();
        voice.signal(Action::Finish);
        assert!(*rx.borrow() == Action::Cancel);
        drop(session);
        assert!(voice.acquire().is_ok());
    }
    #[tokio::test]
    #[ignore = "requires whisper-cli, ASHKEEPER_TEST_WHISPER and ASHKEEPER_TEST_WAV"]
    async fn synthetic_dictation() {
        let path = std::env::var("ASHKEEPER_TEST_WHISPER").unwrap();
        let bytes = std::fs::read(std::env::var("ASHKEEPER_TEST_WAV").unwrap()).unwrap();
        let result = transcribe(Path::new(&path), bytes, "auto").await.unwrap();
        assert!(result.to_lowercase().contains("review my code"), "{result}");
    }
}
