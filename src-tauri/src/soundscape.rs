// Stream long arrangements a second at a time. Keep a single PCM copy per source.
use crate::{store::Store, studio::read_take};
use serde::Deserialize;
use std::{collections::HashMap, io::Write};
const RATE: usize = 44100;
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Clip {
    id: i64,
    start: f64,
    offset: f64,
    length: f64,
    gain: f64,
    end_gain: Option<f64>,
    timeline_repeats: Option<u16>,
    pan: f64,
    fade_in: f64,
    fade_out: f64,
    speed: f64,
    pitch: f64,
    muted: bool,
    #[serde(default)]
    occasional: bool,
}
fn frames(seconds: f64) -> usize {
    (seconds * RATE as f64).round() as usize
}
impl Clip {
    fn validate(&self, wav: &[u8]) -> Result<(), String> {
        if !wav.starts_with(b"RIFF")
            || wav.get(36..40) != Some(b"data")
            || wav.get(22..28) != Some(&[2, 0, 68, 172, 0, 0])
            || wav.get(34) != Some(&16)
            || self.end_gain.is_some_and(|g| !(0.0..=200.).contains(&g))
            || self.timeline_repeats.is_some_and(|r| {
                !(1..=256).contains(&r) || self.length * f64::from(r) / self.speed > 3600.
            })
            || !(0.001..=360.).contains(&self.length)
            || !(0.0..=360.).contains(&self.offset)
            || (frames(self.offset) + frames(self.length)) * 4 + 44 > wav.len()
            || !(0.25..=4.).contains(&self.speed)
            || !(-24.0..=24.).contains(&self.pitch)
            || !(0.0..=200.).contains(&self.gain)
            || !(-100.0..=100.).contains(&self.pan)
            || [self.start, self.fade_in, self.fade_out]
                .iter()
                .any(|v| !(0.0..=3600.).contains(v))
        {
            return Err("Check track levels, timing and source recordings.".into());
        }
        Ok(())
    }
}
fn render(
    mut out: impl Write,
    clips: &[Clip],
    audio: &HashMap<i64, Vec<u8>>,
    seconds: usize,
) -> std::io::Result<()> {
    let bytes = (seconds * RATE * 4) as u32;
    let mut header = audio[&clips[0].id][..44].to_vec();
    header[4..8].copy_from_slice(&(bytes + 36).to_le_bytes());
    header[40..44].copy_from_slice(&bytes.to_le_bytes());
    out.write_all(&header)?;
    let mut starts: Vec<_> = clips.iter().map(|t| frames(t.start)).collect();
    let mut mix = vec![0f32; RATE * 2];
    let mut pcm = vec![0u8; RATE * 4];
    for second in 0..seconds {
        mix.fill(0.);
        let block = second * RATE;
        for (t, start) in clips.iter().zip(&mut starts) {
            let src = &audio[&t.id][44 + 4 * frames(t.offset)..];
            let n = frames(t.length);
            let length = frames(t.length * f64::from(t.timeline_repeats.unwrap_or(1)) / t.speed);
            let pitch = 2f64.powf(t.pitch / 12.);
            let fade_in = frames(t.fade_in).max(128);
            let fade_out = frames(t.fade_out).max(128);
            while *start < block + RATE {
                let end = *start + length;
                for frame in block.max(*start)..(block + RATE).min(end) {
                    let i = frame - *start;
                    let gain = (t.gain
                        + (t.end_gain.unwrap_or(t.gain) - t.gain) * i as f64
                            / (length - 1).max(1) as f64)
                        / 100.
                        * (i as f64 / fade_in as f64)
                            .min((end - frame - 1) as f64 / fade_out as f64)
                            .min(1.);
                    let phase = (i % 2048) as f64;
                    let weight = if pitch == t.speed {
                        1.
                    } else {
                        0.5 - 0.5 * (std::f64::consts::TAU * phase / 2048.).cos()
                    };
                    for channel in 0..2 {
                        let sample = |delta: f64| {
                            let pos = (i as f64 * t.speed + delta * (pitch - t.speed))
                                .rem_euclid(n as f64);
                            let get = |j: usize| {
                                let k = j % n * 4 + channel * 2;
                                i16::from_le_bytes([src[k], src[k + 1]]) as f64
                            };
                            get(pos as usize) * (1. - pos.fract())
                                + get(pos as usize + 1) * pos.fract()
                        };
                        let v = if weight == 1. {
                            sample(0.)
                        } else {
                            sample(phase) * weight
                                + sample(if phase >= 1024. {
                                    phase - 1024.
                                } else {
                                    phase + 1024.
                                }) * (1. - weight)
                        };
                        let pan = if channel == 0 { t.pan } else { -t.pan };
                        mix[(frame - block) * 2 + channel] +=
                            (v * gain * (1. - pan.max(0.) / 100.)) as f32;
                    }
                }
                // Keep the original start until the clip actually ends. The next
                // block must continue from its current source frame.
                if end > block + RATE {
                    break;
                }
                if t.timeline_repeats.is_some() {
                    *start = seconds * RATE;
                    break;
                }
                *start = end
                    + if t.occasional {
                        (15 + uuid::Uuid::new_v4().as_u128() as usize % 76) * RATE
                    } else {
                        0
                    };
            }
        }
        for (v, s) in mix.iter().zip(pcm.as_chunks_mut::<2>().0) {
            s.copy_from_slice(&(*v as i16).to_le_bytes())
        }
        out.write_all(&pcm)?;
    }
    Ok(())
}
#[tauri::command]
pub async fn stream_mix(
    store: tauri::State<'_, Store>,
    mut clips: Vec<Clip>,
    seconds: usize,
) -> Result<bool, String> {
    clips.retain(|t| !t.muted);
    if !(1..=16).contains(&clips.len())
        || !(1..=3600).contains(&seconds)
        || clips.iter().all(|t| t.start >= seconds as f64)
    {
        return Err("Use 1–16 audible tracks and up to an hour.".into());
    }
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_file_name("Soundscape.wav")
        .add_filter("Stereo WAV", &["wav"])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    let path = file.path().to_owned();
    if path.extension().is_none_or(|v| v != "wav") {
        return Err("Save as a WAV file.".into());
    }
    let store = Store(store.0.clone());
    tokio::task::spawn_blocking(move || {
        let mut audio = HashMap::new();
        let mut total = 0;
        for clip in &clips {
            if let std::collections::hash_map::Entry::Vacant(slot) = audio.entry(clip.id) {
                let data = read_take(&store, clip.id)?;
                total += data.len();
                if total > 320 * 1024 * 1024 {
                    return Err("Use fewer or shorter source recordings.".into());
                }
                slot.insert(data);
            }
            clip.validate(&audio[&clip.id])?;
        }
        let io = |e: std::io::Error| e.to_string();
        let mut tmp = tempfile::NamedTempFile::new_in(path.parent().ok_or("Missing destination")?)
            .map_err(io)?;
        render(&mut tmp, &clips, &audio, seconds).map_err(io)?;
        tmp.persist(path).map_err(|e| e.to_string())?;
        Ok(true)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[test]
fn streamed_audio() {
    let clip:Clip=serde_json::from_str(r#"{"id":1,"start":0,"offset":0,"length":0.1,"gain":80,"pan":0,"fadeIn":0,"fadeOut":0,"speed":1,"pitch":0,"muted":false,"occasional":true}"#).unwrap();
    let mut wav = vec![1; 44 + RATE * 4];
    wav[..4].copy_from_slice(b"RIFF");
    wav[36..40].copy_from_slice(b"data");
    wav[22..28].copy_from_slice(&[2, 0, 68, 172, 0, 0]);
    wav[34] = 16;
    clip.validate(&wav).unwrap();
    let mut out = vec![];
    render(&mut out, &[clip], &HashMap::from([(1, wav)]), 2).unwrap();
    assert_eq!(out.len(), 44 + RATE * 8);
    assert_ne!(out[2048], 0);
    assert_eq!(out[44 + RATE * 4], 0);
}

#[test]
fn timeline_crosses_blocks_then_stops() {
    let clip:Clip=serde_json::from_str(r#"{"id":1,"start":0.1,"offset":0,"length":0.75,"gain":100,"endGain":0,"pan":0,"fadeIn":0,"fadeOut":0,"speed":1,"pitch":0,"muted":false,"timelineRepeats":2}"#).unwrap();
    let wav = vec![40; 44 + RATE * 4];
    let mut out = vec![];
    render(&mut out, &[clip], &HashMap::from([(1, wav)]), 3).unwrap();
    let sample = |seconds| {
        let start = 44 + 4 * frames(seconds);
        i16::from_le_bytes([out[start], out[start + 1]])
    };
    assert!(sample(0.5) > sample(1.25));
    assert!(sample(1.25) > 0);
    assert_eq!(sample(1.8), 0);
}
