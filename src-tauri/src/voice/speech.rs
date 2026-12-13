use std::{path::PathBuf, process::Stdio};
use tokio::{io::AsyncWriteExt, process::Command};

#[cfg(target_os = "macos")]
fn speaker() -> Option<PathBuf> {
    Some("/usr/bin/say".into())
}
#[cfg(windows)]
fn speaker() -> Option<PathBuf> {
    std::env::var_os("SystemRoot")
        .map(|root| PathBuf::from(root).join(r"System32\WindowsPowerShell\v1.0\powershell.exe"))
}
#[cfg(not(any(windows, target_os = "macos")))]
fn speaker() -> Option<PathBuf> {
    crate::engine::executable("espeak-ng")
}

pub fn available() -> bool {
    speaker().is_some_and(|p| p.is_file())
}

fn command(speed: u16) -> Result<Command, String> {
    if !(100..=260).contains(&speed) {
        return Err("Unsupported playback speed.".into());
    }
    let mut cmd = Command::new(speaker().ok_or("Install eSpeak NG to read replies aloud.")?);
    #[cfg(target_os = "macos")]
    cmd.args(["-r", &speed.to_string()]);
    #[cfg(windows)]
    {
        // Keep the command constant. Only stdin carries the assistant's text.
        cmd.creation_flags(0x08000000).env("ASHKEEPER_RATE",((speed as i32-180)/20).to_string())
 .args(["-NoLogo","-NoProfile","-NonInteractive","-Command",r#"$ErrorActionPreference='Stop'; [Console]::InputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Speech; $voice=New-Object System.Speech.Synthesis.SpeechSynthesizer; $voice.Rate=[int]$env:ASHKEEPER_RATE; $voice.Speak([Console]::In.ReadToEnd()); $voice.Dispose()"#]);
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    cmd.args(["--stdin", "-s", &speed.to_string()]);
    Ok(cmd)
}

async fn run(mut cmd: Command, text: String) -> Result<(), String> {
    // Suppress inline speech directives on platforms that interpret double brackets.
    let text = text.replace(['[', ']', '\0'], " ");
    if text.trim().is_empty() {
        return Err("No readable text in this reply.".into());
    }
    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .map_err(|_| "No local speech engine found. Check Voice settings.")?;
    child
        .stdin
        .take()
        .ok_or("No voice input available.")?
        .write_all(text.as_bytes())
        .await
        .map_err(|_| "Could not send text to the local voice.")?;
    if !child.wait().await.map_err(|e| e.to_string())?.success() {
        return Err("Playback failed. Check your system voice and audio output.".into());
    }
    Ok(())
}
pub async fn play(text: String, speed: u16) -> Result<(), String> {
    run(command(speed)?, text).await
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;
    #[tokio::test]
    #[ignore = "renders synthetic speech to a temporary file on macOS"]
    async fn render_without_playback() {
        let output = std::env::temp_dir().join(format!("{}.aiff", uuid::Uuid::new_v4()));
        let mut cmd = command(180).unwrap();
        cmd.arg("-o").arg(&output);
        run(cmd, "Please review my code and explain the changes.".into())
            .await
            .unwrap();
        let bytes = std::fs::metadata(&output).unwrap().len();
        std::fs::remove_file(output).unwrap();
        assert!(bytes > 10000);
    }
}
