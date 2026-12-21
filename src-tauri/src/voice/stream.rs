use super::speech;
use crate::store::Store;
use std::{path::Path, sync::Mutex};
use tauri::State;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    process::Child,
    sync::mpsc::{self, UnboundedReceiver, UnboundedSender},
};

struct Stream {
    id: String,
    sender: Option<UnboundedSender<String>>,
    receiver: Option<UnboundedReceiver<String>>,
}
static STREAM: Mutex<Option<Stream>> = Mutex::new(None);
struct Warm {
    session: String,
    worker: Option<Child>,
}
static WARM: Mutex<Option<Warm>> = Mutex::new(None);

#[tauri::command]
pub async fn voice_session(
    store: State<'_, Store>,
    session: String,
    open: bool,
) -> Result<(), String> {
    let mut slot = WARM.lock().unwrap();
    if open {
        if slot
            .as_ref()
            .is_some_and(|s| s.session == session && s.worker.is_some())
        {
            return Ok(());
        }
        let worker = super::kokoro::worker(&store.0.join("kokoro"))?;
        *slot = Some(Warm {
            session,
            worker: Some(worker),
        });
    } else if slot.as_ref().is_some_and(|s| s.session == session) {
        *slot = None;
    }
    Ok(())
}
pub fn shutdown() {
    *WARM.lock().unwrap() = None;
    *STREAM.lock().unwrap() = None;
}
#[tauri::command]
pub fn speech_begin(id: String) {
    let (tx, rx) = mpsc::unbounded_channel();
    *STREAM.lock().unwrap() = Some(Stream {
        id,
        sender: Some(tx),
        receiver: Some(rx),
    });
}
#[tauri::command]
pub fn speech_append(id: String, text: Option<String>) {
    let mut slot = STREAM.lock().unwrap();
    if let Some(stream) = slot.as_mut().filter(|s| s.id == id) {
        if let Some(chunk) = text {
            if let Some(tx) = &stream.sender {
                let _ = tx.send(chunk);
            }
        } else {
            stream.sender = None;
            if stream.receiver.is_none() {
                *slot = None;
            }
        }
    }
}
fn take(id: &str) -> Result<UnboundedReceiver<String>, String> {
    let mut slot = STREAM.lock().unwrap();
    let stream = slot
        .as_mut()
        .filter(|s| s.id == id)
        .ok_or("Voice stream expired.")?;
    let rx = stream
        .receiver
        .take()
        .ok_or("Voice stream already started.")?;
    if stream.sender.is_none() {
        *slot = None;
    }
    Ok(rx)
}

pub async fn play(
    dir: &Path,
    text: String,
    speed: u16,
    speaker: Option<String>,
    stream: Option<String>,
) -> Result<(), String> {
    let Some(id) = stream else {
        return speech::play(dir, text, speed, speaker).await;
    };
    let mut rx = take(&id)?;
    let Some(name) = speaker.as_deref().and_then(|v| v.strip_prefix("kokoro:")) else {
        while let Some(sentence) = rx.recv().await {
            speech::play(dir, sentence, speed, speaker.clone()).await?;
        }
        return Ok(());
    };
    if !matches!(
        name,
        "Emma" | "Michael" | "Voice01" | "Voice02" | "Voice03" | "Voice04"
    ) || !(100..=260).contains(&speed)
    {
        return Err("Invalid voice or speed.".into());
    }
    // An interrupted turn drops its child immediately, including buffered sound.
    let cached = WARM
        .lock()
        .unwrap()
        .as_mut()
        .map(|w| (w.session.clone(), w.worker.take()));
    let (session, child) = cached.unwrap_or_default();
    let mut child = match child {
        Some(c) => c,
        None => super::kokoro::worker(dir)?,
    };
    let failed = "Kokoro stopped. Check the voice pack and audio output.";
    let input = child.stdin.as_mut().ok_or(failed)?;
    while let Some(sentence) = rx.recv().await {
        let line = serde_json::to_string(&(name, speed, sentence)).map_err(|e| e.to_string())?;
        input
            .write_all(format!("{line}\n").as_bytes())
            .await
            .map_err(|_| failed)?;
    }
    input.write_all(b"null\n").await.map_err(|_| failed)?;
    let ack = child
        .stdout
        .as_mut()
        .ok_or(failed)?
        .read_u8()
        .await
        .map_err(|_| failed)?;
    if ack != b'+' {
        return Err(failed.into());
    }
    if let Some(w) = WARM
        .lock()
        .unwrap()
        .as_mut()
        .filter(|w| w.session == session)
    {
        w.worker = Some(child);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn early_and_late_chunks_stay_in_order() {
        speech_begin("test".into());
        speech_append("test".into(), Some("First".into()));
        let mut rx = take("test").unwrap();
        assert_eq!(rx.recv().await.unwrap(), "First");
        speech_append("other".into(), Some("Stale".into()));
        speech_append("test".into(), Some("Last".into()));
        speech_append("test".into(), None);
        assert_eq!(rx.recv().await.unwrap(), "Last");
        assert!(rx.recv().await.is_none());
    }
}
