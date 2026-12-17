use crate::{
    engine::{executable, Engine},
    models::download_file,
    store::Store,
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::{
    io::Cursor,
    path::Path,
    process::Stdio,
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{ipc::Channel, State};
use tokio::process::Command;

#[derive(Default)]
pub struct Canvas(Mutex<Option<Vec<u8>>>);

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Variant {
    Dreamshaper,
    Turbo,
}

struct Model {
    file: &'static str,
    url: &'static str,
    sha: &'static str,
    size: u64,
    sampler: &'static str,
    steps: &'static str,
    cfg: &'static str,
}

impl Variant {
    fn model(self) -> Model {
        match self {
            Self::Dreamshaper => Model {
                file: "LCM_Dreamshaper_v8-q5_1.gguf",
                url: "https://huggingface.co/acojaco/dreamshaper-lcm-gguf/resolve/0c0cc988773d38a5b86746295515caa459961b17/LCM_Dreamshaper_v8-q5_1.gguf",
                sha: "1463feb9c7786295a04a80fb931cb33c041cc5b0c2e1eed534c1e80afd2dad83",
                size: 1_691_683_968,
                sampler: "lcm",
                steps: "6",
                cfg: "1.5",
            },
            Self::Turbo => Model {
                file: "sd_turbo_q4_0.gguf",
                url: "https://huggingface.co/samoudi/sd-turbo-gguf/resolve/0b5ee51e9a43b33b2d32865781719a85a2248c12/sd_turbo_q4_0.gguf",
                sha: "d069ef2b2d3d5c2465662d706c242a1016db56163c109bd7e3008a94cdd00359",
                size: 1_847_909_248,
                sampler: "euler_a",
                steps: "4",
                cfg: "1.0",
            },
        }
    }
}

#[derive(Serialize)]
pub struct Status {
    ready: bool,
    installed: Vec<Variant>,
}
#[tauri::command]
pub fn canvas_status(store: State<Store>) -> Status {
    let installed = [Variant::Dreamshaper, Variant::Turbo]
        .into_iter()
        .filter(|v| {
            let model = v.model();
            store
                .0
                .join("images")
                .join(model.file)
                .metadata()
                .is_ok_and(|f| f.is_file() && f.len() == model.size)
        })
        .collect();
    Status {
        ready: executable("sd-cli").is_some(),
        installed,
    }
}

#[tauri::command]
pub async fn download_image_model(
    store: State<'_, Store>,
    variant: Variant,
    progress: Channel<u64>,
) -> Result<(), String> {
    let m = variant.model();
    download_file(
        store.0.join("images"),
        m.file,
        m.url,
        m.sha,
        m.size,
        progress,
    )
    .await
    .map(|_| ())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Request {
    variant: Variant,
    prompt: String,
    seed: u32,
    #[serde(default)]
    quick: bool,
}

#[derive(Serialize)]
pub struct Preview {
    png: String,
    seconds: f64,
}

// Re-encode just the pixels. sd-cli can embed prompts and generation parameters.
fn pixels(bytes: Vec<u8>) -> Result<Vec<u8>, String> {
    let bad = "The image engine returned an invalid PNG.";
    let mut reader = png::Decoder::new(Cursor::new(bytes))
        .read_info()
        .map_err(|_| bad)?;
    if reader.info().size() != (512, 512) {
        return Err(bad.into());
    }
    let mut data = vec![0; 512 * 512 * 4];
    let frame = reader.next_frame(&mut data).map_err(|_| bad)?;
    if !matches!(frame.color_type, png::ColorType::Rgb | png::ColorType::Rgba)
        || frame.bit_depth != png::BitDepth::Eight
    {
        return Err(bad.into());
    }
    let mut png = Vec::new();
    let mut encoder = png::Encoder::new(&mut png, 512, 512);
    encoder.set_color(frame.color_type);
    encoder
        .write_header()
        .map_err(|_| bad)?
        .write_image_data(&data[..frame.buffer_size()])
        .map_err(|_| bad)?;
    Ok(png)
}

async fn render(binary: &Path, dir: &Path, req: &Request) -> Result<Vec<u8>, String> {
    let prompt = req.prompt.trim();
    if prompt.is_empty() || prompt.len() > 4000 || prompt.contains('\0') {
        return Err("Use a short description of the image.".into());
    }
    let model = req.variant.model();
    let quick = req.quick && matches!(req.variant, Variant::Dreamshaper);
    let path = dir.join(model.file);
    if !path
        .metadata()
        .is_ok_and(|m| m.is_file() && m.len() == model.size)
    {
        return Err("Download this model first.".into());
    }
    let work = tempfile::tempdir().map_err(|e| e.to_string())?;
    // Keep prompt text out of process listings and command-line parsing.
    tokio::fs::write(work.path().join("prompt.txt"), prompt)
        .await
        .map_err(|e| e.to_string())?;
    let mut cmd = Command::new(binary);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    cmd.current_dir(work.path())
        .arg("-m")
        .arg(path)
        .args([
            "--prompt-file",
            "prompt.txt",
            "--disable-image-metadata",
            "--sampling-method",
            model.sampler,
            "--steps",
            if quick { "4" } else { model.steps },
            "--cfg-scale",
            if quick { "1.0" } else { model.cfg },
            "-t",
            "4",
            "-W",
            "512",
            "-H",
            "512",
            "--seed",
            &req.seed.to_string(),
            "-o",
            "image.png",
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    let status = tokio::time::timeout(Duration::from_secs(600), cmd.status())
        .await
        .map_err(|_| "Generating took over ten minutes. Close other apps and try again.")?
        .map_err(|e| e.to_string())?;
    if !status.success() {
        return Err("The image engine stopped. Check available memory and try again.".into());
    }
    let bytes = tokio::fs::read(work.path().join("image.png"))
        .await
        .map_err(|_| "The image engine produced no PNG.")?;
    pixels(bytes)
}

#[tauri::command]
pub async fn render_image(
    engine: State<'_, Engine>,
    store: State<'_, Store>,
    canvas: State<'_, Canvas>,
    request: Request,
) -> Result<Option<Preview>, String> {
    let binary = executable("sd-cli").ok_or("Install the full Ashkeeper app to use Canvas.")?;
    let start = Instant::now();
    let Some(bytes) = engine
        .with_canvas(render(&binary, &store.0.join("images"), &request))
        .await?
    else {
        return Ok(None);
    };
    let png = STANDARD.encode(&bytes);
    *canvas.0.lock().unwrap() = Some(bytes);
    Ok(Some(Preview {
        png,
        seconds: start.elapsed().as_secs_f64(),
    }))
}

#[tauri::command]
pub async fn export_png(canvas: State<'_, Canvas>) -> Result<bool, String> {
    let data = canvas
        .0
        .lock()
        .unwrap()
        .clone()
        .ok_or("Generate an image before saving.")?;
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title("Save PNG")
        .set_file_name("Ashkeeper.png")
        .add_filter("PNG image", &["png"])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    let path = file.path();
    if !path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("png"))
    {
        return Err("Choose a filename ending in .png.".into());
    }
    tokio::fs::write(path, data)
        .await
        .map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_known_models_and_no_paths() {
        for value in [
            r#"{"variant":"other","prompt":"cat","seed":1}"#,
            r#"{"variant":"turbo","prompt":"cat","seed":1,"file":"outside"}"#,
        ] {
            assert!(serde_json::from_str::<Request>(value).is_err());
        }
        assert!(pixels(vec![0; 8]).is_err());
    }
    #[test]
    fn preview_keeps_rgb_and_drops_generation_notes() {
        let mut bytes = Vec::new();
        let mut encoder = png::Encoder::new(&mut bytes, 512, 512);
        encoder.set_color(png::ColorType::Rgb);
        encoder
            .add_text_chunk("prompt".into(), "hidden prompt".into())
            .unwrap();
        let expected = vec![175; 512 * 512 * 3];
        encoder
            .write_header()
            .unwrap()
            .write_image_data(&expected)
            .unwrap();
        let clean = pixels(bytes).unwrap();
        let mut reader = png::Decoder::new(Cursor::new(&clean)).read_info().unwrap();
        assert!(reader.info().uncompressed_latin1_text.is_empty());
        let mut decoded = vec![0; expected.len()];
        reader.next_frame(&mut decoded).unwrap();
        assert_eq!(expected, decoded);
    }

    #[tokio::test]
    #[ignore = "requires sd-cli and the verified DreamShaper model"]
    async fn local_canvas() {
        let dir = std::env::var("ASHKEEPER_TEST_IMAGES").unwrap();
        let req = Request {
            variant: Variant::Dreamshaper,
            prompt: "a glowing amber lantern in a pine forest at twilight, digital painting".into(),
            seed: 42,
            quick: false,
        };
        let engine = Engine::default();
        let bytes = engine
            .with_canvas(render(
                &executable("sd-cli").unwrap(),
                Path::new(&dir),
                &req,
            ))
            .await
            .unwrap()
            .unwrap();
        assert!(bytes.len() > 10000);
        assert!(bytes.starts_with(b"\x89PNG"));
        assert!(!bytes.windows(7).any(|s| s == b"lantern"));
    }
}
