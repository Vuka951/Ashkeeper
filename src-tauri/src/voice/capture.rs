use super::Action;
use cpal::Sample;
use cpal::{
    traits::{DeviceTrait, HostTrait, StreamTrait},
    Device, FromSample, SampleFormat, SizedSample, Stream, StreamConfig,
};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::time::{Duration, Instant};
use tokio::sync::watch;

const LIMIT: usize = 120;
const HZ: usize = 16000;
const PERMISSION: &str =
    "Allow microphone access for Ashkeeper in your system privacy settings, then try again.";

#[cfg(target_os = "macos")]
fn permission(control: &watch::Receiver<Action>) -> Result<(), String> {
    use block2::RcBlock;
    use objc2::runtime::Bool;
    use objc2_av_foundation::{AVAuthorizationStatus, AVCaptureDevice, AVMediaTypeAudio};
    // AVFoundation retains the block until the permission decision. The callback
    // owns its sender even if the user has already cancelled this recording.
    unsafe {
        let audio = AVMediaTypeAudio.ok_or("Microphone authorization is unavailable.")?;
        match AVCaptureDevice::authorizationStatusForMediaType(audio) {
            AVAuthorizationStatus::Authorized => return Ok(()),
            AVAuthorizationStatus::NotDetermined => {}
            _ => return Err(PERMISSION.into()),
        }
        let (tx, rx) = std::sync::mpsc::channel();
        let handler = RcBlock::new(move |granted: Bool| {
            let _ = tx.send(granted.as_bool());
        });
        AVCaptureDevice::requestAccessForMediaType_completionHandler(audio, &handler);
        loop {
            if *control.borrow() == Action::Cancel {
                return Ok(());
            }
            match rx.recv_timeout(Duration::from_millis(100)) {
                Ok(true) => return Ok(()),
                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => continue,
                _ => return Err(PERMISSION.into()),
            }
        }
    }
}

fn input<T: SizedSample>(
    device: &Device,
    config: &StreamConfig,
    pcm: Arc<Mutex<Vec<f32>>>,
    failed: Arc<AtomicBool>,
) -> Result<Stream, String>
where
    f32: FromSample<T>,
{
    let channels = config.channels as usize;
    let max = config.sample_rate.0 as usize * LIMIT;
    device
        .build_input_stream(
            config,
            move |data: &[T], _| {
                if let Ok(mut samples) = pcm.try_lock() {
                    let remaining = max.saturating_sub(samples.len());
                    samples.extend(data.chunks_exact(channels).take(remaining).map(|frame| {
                        frame.iter().map(|s| f32::from_sample(*s)).sum::<f32>() / channels as f32
                    }));
                }
            },
            move |_| failed.store(true, Ordering::Relaxed),
            None,
        )
        .map_err(|_| format!("Couldn't open the default microphone. {PERMISSION}"))
}

// Evaluate 20 ms frames once. Ignore clicks and short pauses between words.
#[derive(Default)]
struct Endpoint {
    offset: usize,
    voiced: usize,
    quiet: usize,
    started: bool,
    begin: usize,
}
impl Endpoint {
    fn update(&mut self, samples: &[f32], rate: usize) -> bool {
        let size = rate / 50;
        for frame in samples[self.offset..].chunks_exact(size) {
            self.offset += size;
            let power = frame.iter().map(|x| x * x).sum::<f32>() / size as f32;
            if power > 0.009_f32.powi(2) {
                if self.voiced == 0 && !self.started {
                    // Preserve the initial consonant while excluding the preceding reply.
                    self.begin = self.offset.saturating_sub(rate / 4);
                }
                self.voiced += 1;
                self.quiet = 0;
                self.started |= self.voiced >= 8;
            } else {
                self.quiet += 1;
                if !self.started && self.quiet >= 5 {
                    self.voiced = 0;
                }
                if self.started && self.quiet >= 55 {
                    return true;
                }
            }
        }
        false
    }
}
type Playback = (
    tokio::sync::oneshot::Sender<()>,
    tokio::sync::oneshot::Receiver<Result<(), String>>,
);

pub fn record(
    control: watch::Receiver<Action>,
    automatic: bool,
    notify: tauri::ipc::Channel<&'static str>,
    playback: Option<Playback>,
    limit: usize,
) -> Result<Option<Vec<u8>>, String> {
    #[cfg(target_os = "macos")]
    permission(&control)?;
    if *control.borrow() == Action::Cancel {
        return Ok(None);
    }
    let device = cpal::default_host()
        .default_input_device()
        .ok_or("Connect a microphone and choose it as your default input.")?;
    let format = device
        .default_input_config()
        .map_err(|_| "Couldn't read your microphone settings.")?;
    let config = format.config();
    let rate = config.sample_rate.0 as usize;
    if !(8000..=192000).contains(&rate) || config.channels == 0 {
        return Err("Unsupported microphone sample rate or channels.".into());
    }
    let samples = Arc::new(Mutex::new(Vec::with_capacity(rate * LIMIT)));
    let failed = Arc::new(AtomicBool::new(false));
    let stream = match format.sample_format() {
        SampleFormat::F32 => input::<f32>(&device, &config, samples.clone(), failed.clone()),
        SampleFormat::I16 => input::<i16>(&device, &config, samples.clone(), failed.clone()),
        SampleFormat::I32 => input::<i32>(&device, &config, samples.clone(), failed.clone()),
        SampleFormat::U16 => input::<u16>(&device, &config, samples.clone(), failed.clone()),
        _ => Err("Unsupported microphone format. Try a different input.".into()),
    }?;
    if *control.borrow() == Action::Cancel {
        return Ok(None);
    }
    stream.play().map_err(|_| PERMISSION)?;
    let mut playing = if let Some((ready, done)) = playback {
        notify.send("speaking").map_err(|_| "Window closed.")?;
        ready.send(()).map_err(|_| "Voice playback interrupted.")?;
        Some(done)
    } else {
        notify.send("recording").map_err(|_| "Window closed.")?;
        None
    };
    let mut listening = Instant::now();
    let mut endpoint = Endpoint::default();
    let start = Instant::now();
    while start.elapsed() < Duration::from_secs(limit.min(LIMIT) as u64) {
        if failed.load(Ordering::Relaxed) {
            return Err("Lost the microphone. Check your input device.".into());
        }
        match *control.borrow() {
            Action::Cancel => return Ok(None),
            Action::Finish => break,
            Action::Listen => {}
        }
        if automatic {
            let frames = samples.lock().map_err(|_| "Recording interrupted.")?;
            let ended = endpoint.update(&frames, rate);
            if let Some(done) = playing.as_mut() {
                let finished = match done.try_recv() {
                    Ok(result) => {
                        result?;
                        true
                    }
                    Err(tokio::sync::oneshot::error::TryRecvError::Empty) => false,
                    Err(_) => return Err("Voice playback interrupted.".into()),
                };
                if finished || endpoint.started {
                    // Dropping the receiver cancels speech while keeping the same microphone stream.
                    playing = None;
                    listening = Instant::now();
                    notify.send("recording").map_err(|_| "Window closed.")?;
                }
            }
            if ended {
                break;
            }
            if playing.is_none()
                && !endpoint.started
                && listening.elapsed() > Duration::from_secs(30)
            {
                return Err("Voice chat paused after 30 seconds without speech.".into());
            }
        }
        std::thread::sleep(Duration::from_millis(30));
    }
    drop(stream);
    if *control.borrow() == Action::Cancel {
        return Ok(None);
    }
    let audio = samples.lock().map_err(|_| "Recording interrupted.")?;
    if automatic && !endpoint.started && *control.borrow() != Action::Finish {
        return Err("No speech detected.".into());
    }
    let output = wav(&audio[endpoint.begin..], rate)?;
    notify.send("transcribing").map_err(|_| "Window closed.")?;
    Ok(Some(output))
}

// Average each source interval into a mono, signed 16-bit Whisper frame.
fn wav(audio: &[f32], rate: usize) -> Result<Vec<u8>, String> {
    if audio.len() < rate / 3 || !audio.iter().any(|v| v.abs() > 0.003) {
        return Err("No speech detected. Check your microphone and try again.".into());
    }
    let frames = audio.len() * HZ / rate;
    let bytes = (2 * frames) as u32;
    let mut out = Vec::with_capacity(44 + bytes as usize);
    out.extend(b"RIFF");
    out.extend((36 + bytes).to_le_bytes());
    out.extend(b"WAVEfmt ");
    out.extend(16u32.to_le_bytes());
    out.extend(1u16.to_le_bytes());
    out.extend(1u16.to_le_bytes());
    out.extend((HZ as u32).to_le_bytes());
    out.extend((2 * HZ as u32).to_le_bytes());
    out.extend(2u16.to_le_bytes());
    out.extend(16u16.to_le_bytes());
    out.extend(b"data");
    out.extend(bytes.to_le_bytes());
    for n in 0..frames {
        let lo = n * rate / HZ;
        let hi = ((n + 1) * rate / HZ).max(lo + 1);
        let sample = audio[lo..hi].iter().sum::<f32>() / (hi - lo) as f32;
        out.extend(((sample.clamp(-1., 1.) * 32767.) as i16).to_le_bytes());
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn silence_ends_only_a_spoken_turn() {
        for rate in [16000, 44100, 48000] {
            let mut e = Endpoint::default();
            let mut audio = vec![0.001; rate];
            audio[0] = 1.;
            assert!(!e.update(&audio, rate));
            audio.extend(vec![0.1; rate / 2]);
            audio.extend(vec![0.; rate / 2]);
            assert!(!e.update(&audio, rate));
            assert!(e.started);
            audio.extend(vec![0.04; rate / 2]);
            audio.extend(vec![0.; rate]);
            assert!(!e.update(&audio, rate));
            audio.extend(vec![0.; rate / 5]);
            assert!(e.update(&audio, rate));
        }
    }
    #[test]
    fn interruption_preserves_onset_and_discards_leading_silence() {
        let mut detector = Endpoint::default();
        let mut samples = vec![0.001; HZ * 3];
        samples.extend(vec![0.1; HZ / 5]);
        assert!(!detector.update(&samples, HZ));
        assert!(detector.started);
        assert!(detector.begin < HZ * 3 && detector.begin >= HZ * 2);
        let begin = detector.begin;
        samples.extend(vec![0.; HZ * 2]);
        assert!(detector.update(&samples, HZ));
        assert_eq!(begin, detector.begin);
    }
    #[test]
    fn wav_is_always_sixteen_khz() {
        for rate in [8000, 16000, 44100, 48000, 96000] {
            let s = wav(&vec![0.5; rate], rate).unwrap();
            assert_eq!(s.len(), 32044);
            assert_eq!(&s[24..28], &16000u32.to_le_bytes());
            assert_eq!(&s[44..46], &16383i16.to_le_bytes());
        }
    }
    #[test]
    fn reject_silence_and_short_clips() {
        assert!(wav(&[0.; 16000], 16000).is_err());
        assert!(wav(&[0.5; 250], 16000).is_err());
    }
}
