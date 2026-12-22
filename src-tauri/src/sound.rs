use crate::{store::Store, studio::read_take};
use tauri::{ipc::Response, State};

#[cfg(target_os = "macos")]
fn labels(data: &[u8]) -> Option<String> {
    use std::ffi::{c_char, c_void, CStr, CString};
    extern "C" {
        fn ash_sound(path: *const c_char) -> *mut c_char;
        fn free(ptr: *mut c_void);
    }
    let temp = tempfile::tempdir().ok()?;
    let path = temp.path().join("take.wav");
    std::fs::write(&path, data).ok()?;
    let name = CString::new(path.as_os_str().as_encoded_bytes()).ok()?;
    // The synchronous Objective-C bridge returns a strdup-owned UTF-8 string.
    unsafe {
        let ptr = ash_sound(name.as_ptr());
        if ptr.is_null() {
            return None;
        }
        let text = CStr::from_ptr(ptr).to_string_lossy().into_owned();
        free(ptr.cast());
        Some(text)
    }
}

#[cfg(not(target_os = "macos"))]
fn labels(_: &[u8]) -> Option<String> {
    None
}

fn db(power: f64) -> f64 {
    10.0 * power.max(1e-10).log10()
}

// Studio writes 44.1 kHz stereo PCM16 with a fixed 44-byte WAV header.
fn measure(data: &[u8]) -> Result<String, String> {
    if data.len() < 48
        || !data.starts_with(b"RIFF")
        || &data[8..12] != b"WAVE"
        || data[22..24] != 2u16.to_le_bytes()
        || data[24..28] != 44100u32.to_le_bytes()
        || data[34..36] != 16u16.to_le_bytes()
        || &data[36..40] != b"data"
        || !(data.len() - 44).is_multiple_of(4)
    {
        return Err("Expected a complete Studio WAV.".into());
    }
    let frames = (data.len() - 44) / 4;
    let mut power = [0.0; 3];
    let mut counts = [0usize; 3];
    let mut peak = 0.0;
    let mut at = 0;
    let mut side = 0.0;
    let mut quiet = 0;
    let mut block = 0.0;
    for (i, chunk) in data[44..].as_chunks::<4>().0.iter().enumerate() {
        let l = i16::from_le_bytes([chunk[0], chunk[1]]) as f64 / 32768.;
        let r = i16::from_le_bytes([chunk[2], chunk[3]]) as f64 / 32768.;
        let level = l.abs().max(r.abs());
        if level > peak {
            peak = level;
            at = i;
        }
        let energy = (l * l + r * r) * 0.5;
        let bin = 3 * i / frames;
        power[bin] += energy;
        counts[bin] += 1;
        side += (l - r).powi(2) * 0.25;
        block += energy;
        if (i + 1) % 4410 == 0 || i + 1 == frames {
            let length = i % 4410 + 1;
            if db(block / length as f64) < -50.0 {
                quiet += length;
            }
            block = 0.0;
        }
    }
    let total = power.iter().sum::<f64>();
    let bands: Vec<_> = power
        .iter()
        .zip(counts)
        .map(|(p, n)| format!("{:.1}", db(p / n.max(1) as f64)))
        .collect();
    let delta = db(power[2] / counts[2].max(1) as f64) - db(power[0] / counts[0].max(1) as f64);
    let change = if delta.abs() < 1.0 {
        "The opening and final thirds have similar average levels.".to_string()
    } else {
        format!(
            "The final third is {:.1} dB {} than the opening third on average.",
            delta.abs(),
            if delta < 0.0 { "quieter" } else { "louder" }
        )
    };
    let time = at as f64 / 44100.;
    let silence = 100. * quiet as f64 / frames as f64;
    let summary = if peak == 0.0 {
        "The recording is silent.".to_owned()
    } else {
        format!("{change} The highest sample is at {time:.2} s. Very quiet sections cover {silence:.1}% of the clip.")
    };
    Ok(format!("{summary}\nPeak {:.1} dBFS. RMS {:.1} dBFS. First, middle and last thirds {} dBFS. Stereo side energy {:.1}%.",
        db(peak*peak),db(total/frames as f64),bands.join(", "),100.*side/total.max(1e-10)))
}
fn analyze(data: &[u8]) -> Result<String, String> {
    let levels = measure(data)?;
    let sounds = match labels(data) {
        Some(s) if !s.is_empty() => format!("Possible sounds detected locally: {s}."),
        Some(_) => "No sound category was clear enough to identify.".into(),
        None => "Sound recognition unavailable. Only signal measurements were used.".into(),
    };
    Ok(format!("{sounds} {levels}"))
}
#[tauri::command]
pub async fn listen(store: State<'_, Store>, id: i64) -> Result<String, String> {
    let wav = read_take(&store, id)?;
    tauri::async_runtime::spawn_blocking(move || analyze(&wav))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn chat_audio(
    store: State<'_, Store>,
    chat: String,
    id: i64,
) -> Result<Response, String> {
    let bytes: Vec<u8> = store
        .open()?
        .query_row(
            "SELECT wav FROM resolved_chat_audio WHERE chat=?1 AND id=?2",
            rusqlite::params![chat, id],
            |row| row.get(0),
        )
        .map_err(|_| "This chat recording is unavailable.")?;
    Ok(Response::new(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn invalid_and_quiet() {
        assert!(measure(&[0; 50]).is_err());
        let mut wav = vec![0; 44 + 44100 * 4];
        wav[..4].copy_from_slice(b"RIFF");
        wav[8..12].copy_from_slice(b"WAVE");
        wav[22] = 2;
        wav[24..28].copy_from_slice(&44100u32.to_le_bytes());
        wav[34] = 16;
        wav[36..40].copy_from_slice(b"data");
        assert!(measure(&wav).unwrap().contains("silent"));
        wav[44..46].copy_from_slice(&16384i16.to_le_bytes());
        assert!(measure(&wav).unwrap().contains("Peak -6.0"));
    }
    #[test]
    #[ignore = "requires local test WAVs"]
    fn local_sound() {
        let dir = std::env::var("ASHKEEPER_SAMPLES").unwrap();
        for name in ["original", "effect", "revised", "final"] {
            if matches!(name, "revised" | "final")
                && !std::path::Path::new(&format!("{dir}/revised.wav")).exists()
            {
                continue;
            }
            let wav = std::fs::read(format!("{dir}/{name}.wav")).unwrap();
            let analysis = analyze(&wav).unwrap();
            println!("{name}: {analysis}");
            assert!(!analysis.contains("unavailable"));
        }
    }
}
