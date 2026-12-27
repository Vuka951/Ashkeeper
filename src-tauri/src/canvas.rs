use crate::{
    engine::{executable, Engine},
    models::download_file,
    store::Store,
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    io::Cursor,
    path::Path,
    process::Stdio,
    time::{Duration, Instant},
};
use tauri::{ipc::Channel, State};
use tokio::process::Command;

pub mod gallery;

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

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Lora {
    Rousk,
    Pira,
}

struct Adapter {
    file: &'static str,
    url: &'static str,
    sha: &'static str,
    size: u64,
}

impl Lora {
    fn adapter(self) -> Adapter {
        match self {
            Self::Rousk => Adapter {
                file: "BattleMapV1.safetensors",
                url: "https://civitai.com/api/download/models/110726?fileId=78299",
                sha: "0764b9db9e02ef62f363b85e1fdbd1c8082f6ee67d934e456814eeeb459bd4b5",
                size: 9_550_349,
            },
            Self::Pira => Adapter {
                file: "battle-maps-10.safetensors",
                url: "https://civitai.com/api/download/models/203104?fileId=155617",
                sha: "59ed8e741bbe233f0cea26729544a159f9fbe454ed99a26b8caf30e154655968",
                size: 18_990_697,
            },
        }
    }
}

fn installed(path: &Path, size: u64) -> bool {
    path.metadata()
        .is_ok_and(|f| f.is_file() && f.len() == size)
}

#[derive(Serialize)]
pub struct Status {
    ready: bool,
    installed: Vec<Variant>,
    checkpoints: Vec<crate::hub::Item>,
    community: Vec<crate::hub::Item>,
}

#[tauri::command]
pub fn canvas_status(store: State<Store>) -> Status {
    let dir = store.0.join("images");
    let models = [Variant::Dreamshaper, Variant::Turbo]
        .into_iter()
        .filter(|v| {
            let m = v.model();
            installed(&dir.join(m.file), m.size)
        })
        .collect();
    Status {
        ready: executable("sd-cli").is_some(),
        installed: models,
        checkpoints: crate::hub::inventory(&dir, true),
        community: crate::hub::installed(&dir),
    }
}

#[derive(Deserialize)]
#[serde(untagged)]
pub enum Download {
    Model(Variant),
    Adapter(Lora),
}

async fn install(dir: &Path, variant: Download, progress: Channel<u64>) -> Result<(), String> {
    match variant {
        Download::Model(v) => {
            let m = v.model();
            download_file(dir.to_owned(), m.file, m.url, m.sha, m.size, progress).await?;
        }
        Download::Adapter(v) => {
            let a = v.adapter();
            download_file(dir.join("loras"), a.file, a.url, a.sha, a.size, progress).await?;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn download_image_model(
    store: State<'_, Store>,
    variant: Download,
    progress: Channel<u64>,
) -> Result<(), String> {
    install(&store.0.join("images"), variant, progress).await
}

#[derive(Deserialize, Serialize, Default)]
#[serde(default, deny_unknown_fields)]
struct Controls {
    #[serde(skip_serializing_if = "Option::is_none")]
    guide: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    control: Option<String>,
    size: Option<[u32; 2]>,
    denoise: Option<f32>,
    #[serde(skip_serializing)]
    reference: Option<String>,
    #[serde(skip_serializing)]
    mask: Option<String>,
    landscape: bool,
    portrait: bool,
    negative: String,
    steps: Option<u8>,
    guidance: Option<f32>,
    strength: Option<f32>,
    second: Option<String>,
    second_strength: Option<f32>,
}
fn dimensions(xl: bool, c: &Controls) -> (u32, u32) {
    if let Some([w, h]) = c.size {
        return (w, h);
    }
    let (short, long) = if xl { (832, 1216) } else { (512, 768) };
    if c.landscape {
        (long, short)
    } else if c.portrait {
        (short, long)
    } else if xl {
        (1024, 1024)
    } else {
        (512, 512)
    }
}
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Request {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    project: Option<String>,
    #[serde(default)]
    controls: Controls,
    description: Option<String>,
    preset: Option<String>,
    model_name: Option<String>,
    lora_name: Option<String>,
    variant: Variant,
    lora: Option<Lora>,
    checkpoint: Option<String>,
    community: Option<String>,
    prompt: String,
    seed: u32,
    #[serde(default)]
    quick: bool,
}

#[derive(Serialize)]
pub struct Preview {
    thumbnail: String,
    id: i64,
    png: String,
    seconds: f64,
}

// Re-encode just the pixels. sd-cli can embed prompts and generation parameters.
pub(crate) fn pixels(bytes: Vec<u8>) -> Result<Vec<u8>, String> {
    let bad = "The image engine returned an invalid PNG.";
    let mut reader = png::Decoder::new(Cursor::new(bytes))
        .read_info()
        .map_err(|_| bad)?;
    let (w, h) = reader.info().size();
    if !valid_size(w, h) {
        return Err(bad.into());
    }
    let mut data = vec![0; (w * h * 4) as usize];
    let frame = reader.next_frame(&mut data).map_err(|_| bad)?;
    if !matches!(frame.color_type, png::ColorType::Rgb | png::ColorType::Rgba)
        || frame.bit_depth != png::BitDepth::Eight
    {
        return Err(bad.into());
    }
    let mut png = Vec::new();
    let mut encoder = png::Encoder::new(&mut png, w, h);
    encoder.set_color(frame.color_type);
    encoder
        .write_header()
        .map_err(|_| bad)?
        .write_image_data(&data[..frame.buffer_size()])
        .map_err(|_| bad)?;
    Ok(png)
}

fn valid_size(w: u32, h: u32) -> bool {
    [w, h]
        .into_iter()
        .all(|n| (256..=1536).contains(&n) && n.is_multiple_of(64))
        && w * h <= 1_048_576
}
fn decode_reference(data: &str, w: u32, h: u32) -> Result<Vec<u8>, String> {
    let bad = "Use an image matching the selected Canvas dimensions.";
    if data.len() > 8_000_000 {
        return Err(bad.into());
    }
    let bytes = STANDARD.decode(data).map_err(|_| bad)?;
    if png::Decoder::new(Cursor::new(&bytes))
        .read_info()
        .map_err(|_| bad)?
        .info()
        .size()
        != (w, h)
    {
        return Err(bad.into());
    }
    pixels(bytes)
}
fn validate(req: &Request) -> Result<&str, String> {
    let prompt = req.prompt.trim();
    if prompt.is_empty() || prompt.len() > 4000 || prompt.contains('\0') {
        return Err("Use a short description of the image.".into());
    }
    // Only the app can insert engine directives into the prompt.
    if prompt.contains('<') {
        return Err(
            "Remove angle brackets from your prompt. Choose an add-on from the LoRAs menu.".into(),
        );
    }
    let xl = req
        .checkpoint
        .as_deref()
        .is_some_and(|id| id.starts_with("sdxl-"));
    let c = &req.controls;
    if c.size.is_some_and(|[w, h]| !valid_size(w, h))
        || c.denoise.is_some_and(|v| !(0.1..=0.95).contains(&v))
        || c.mask.is_some() && c.reference.is_none()
        || (c.landscape && c.portrait)
        || c.negative.contains(['<', '\0'])
        || c.negative.len() > 4000
        || c.steps.is_some_and(|v| !(1..=50).contains(&v))
        || c.guidance.is_some_and(|v| !(1.0..=20.0).contains(&v))
        || [c.strength, c.second_strength]
            .into_iter()
            .flatten()
            .any(|v| !(0.1..=2.0).contains(&v))
    {
        return Err("Check image dimensions, negative prompt, steps and strengths.".into());
    }
    if c.second.as_ref().is_some_and(|id| {
        req.community.is_none()
            || Some(id) == req.community.as_ref()
            || !id.starts_with(if xl { "xladdon-" } else { "addon-" })
    }) {
        return Err("Choose two different compatible LoRAs.".into());
    }
    if req.checkpoint.as_ref().is_some_and(|id| {
        (!id.starts_with("sd15-") && !xl)
            || req.quick
            || !matches!(req.variant, Variant::Dreamshaper)
    }) || req
        .community
        .as_ref()
        .is_some_and(|id| !id.starts_with(if xl { "xladdon-" } else { "addon-" }))
        || (xl && req.lora.is_some())
    {
        return Err("Choose a LoRA trained for this model family.".into());
    }
    if req.lora.is_some() && req.community.is_some() {
        return Err("Use one LoRA at a time.".into());
    }
    if (req.lora.is_some() || req.community.is_some())
        && (!matches!(req.variant, Variant::Dreamshaper) || req.quick)
    {
        return Err("Use a compatible checkpoint with Quick draft off for LoRAs.".into());
    }
    Ok(prompt)
}

// Expose only the verified adapter for this render to the engine.
async fn stage_lora(dir: &Path, work: &Path, id: Lora) -> Result<String, String> {
    let a = id.adapter();
    let path = dir.join("loras").join(a.file);
    if !installed(&path, a.size) {
        return Err("Download this map LoRA first.".into());
    }
    let bytes = tokio::fs::read(path).await.map_err(|e| e.to_string())?;
    if format!("{:x}", Sha256::digest(&bytes)) != a.sha {
        return Err("The map LoRA failed verification. Remove the damaged file from images/loras and download it again.".into());
    }
    tokio::fs::write(work.join(a.file), bytes)
        .await
        .map_err(|e| e.to_string())?;
    Ok(format!(
        "<lora:{}:1.0>",
        a.file.trim_end_matches(".safetensors")
    ))
}

async fn render(binary: &Path, dir: &Path, req: &Request) -> Result<Vec<u8>, String> {
    render_frames(binary, dir, req, None).await
}
// Preview PNGs live in the generation's private temp directory. Never publish
// partial writes or accumulate frames in the gallery, chat or memory.
async fn peek(path: &Path, last: &mut Vec<u8>, show: &(dyn Fn(String) + Sync)) {
    use tokio::io::AsyncReadExt;
    let Ok(file) = tokio::fs::File::open(path).await else {
        return;
    };
    let mut data = Vec::new();
    if file
        .take(1024 * 1024 + 1)
        .read_to_end(&mut data)
        .await
        .is_err()
    {
        return;
    }
    if data.len() > 1024 * 1024
        || data.as_slice() == last.as_slice()
        || !data.starts_with(b"\x89PNG\r\n\x1a\n")
        || !data.ends_with(b"IEND\xaeB\x60\x82")
    {
        return;
    }
    show(STANDARD.encode(&data));
    *last = data;
}
async fn render_frames(
    binary: &Path,
    dir: &Path,
    req: &Request,
    preview: Option<&(dyn Fn(String) + Sync)>,
) -> Result<Vec<u8>, String> {
    let mut prompt = validate(req)?.to_owned();
    let mut model = req.variant.model();
    let quick = req.quick && matches!(req.variant, Variant::Dreamshaper);
    let c = &req.controls;
    let (width, height) = dimensions(
        req.checkpoint
            .as_deref()
            .is_some_and(|id| id.starts_with("sdxl-")),
        c,
    );
    let path = if let Some(id) = &req.checkpoint {
        model.sampler = "euler_a";
        model.cfg = "7.5";
        model.steps = "16";
        crate::hub::find(dir, id)?.0
    } else {
        dir.join(model.file)
    };
    if req.checkpoint.is_none() && !installed(&path, model.size) {
        return Err("Download this model first.".into());
    }
    let work = tempfile::tempdir().map_err(|e| e.to_string())?;
    for (i, id) in req.community.iter().chain(c.second.iter()).enumerate() {
        let (path, sha) = crate::hub::find(dir, id)?;
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let mut input = tokio::fs::File::open(path)
            .await
            .map_err(|e| e.to_string())?;
        let mut out =
            tokio::fs::File::create_new(work.path().join(format!("custom{i}.safetensors")))
                .await
                .map_err(|e| e.to_string())?;
        let mut hash = Sha256::new();
        let mut chunk = vec![0; 1024 * 1024];
        loop {
            let n = input.read(&mut chunk).await.map_err(|e| e.to_string())?;
            if n == 0 {
                break;
            }
            hash.update(&chunk[..n]);
            out.write_all(&chunk[..n])
                .await
                .map_err(|e| e.to_string())?;
        }
        out.flush().await.map_err(|e| e.to_string())?;
        if format!("{:x}", hash.finalize()) != sha {
            return Err("LoRA verification failed.".into());
        }
        let scale = if i == 0 {
            c.strength
        } else {
            c.second_strength
        }
        .unwrap_or(1.0);
        prompt.push_str(&format!("<lora:custom{i}:{scale:.2}>"));
    }
    if let Some(id) = req.lora {
        prompt.push_str(&stage_lora(dir, work.path(), id).await?);
    }
    // Keep prompt text out of process listings and command-line parsing.
    tokio::fs::write(work.path().join("prompt.txt"), prompt)
        .await
        .map_err(|e| e.to_string())?;
    let mut cmd = Command::new(binary);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    if req.lora.is_some() || req.community.is_some() {
        cmd.arg("--lora-model-dir").arg(work.path());
    }
    if let Some(ref image) = c.reference {
        let input = decode_reference(image, width, height)?;
        tokio::fs::write(work.path().join("guide.png"), input)
            .await
            .map_err(|e| e.to_string())?;
        if let Some(mode) = &c.guide {
            if !matches!(mode.as_str(), "depth" | "canny" | "scribble" | "tile") {
                return Err("Unknown guide type".into());
            }
            let file = c
                .control
                .as_deref()
                .ok_or("Select a ControlNet file first.")?;
            if Path::new(file).file_name().and_then(|n| n.to_str()) != Some(file)
                || !file.ends_with(".safetensors")
            {
                return Err("Invalid model name".into());
            }
            let model = dir.join("controls").join(file);
            if !model.is_file() {
                return Err("Import the matching control model again.".into());
            }
            cmd.arg("--control-net").arg(model).args([
                "--control-image",
                "guide.png",
                "--control-type",
                mode,
                "--control-strength",
                &(1.0 - c.denoise.unwrap_or(0.65) * 0.8).to_string(),
            ]);
        }
        if c.guide.is_none() || c.mask.is_some() {
            cmd.args([
                "-i",
                "guide.png",
                "--strength",
                &c.denoise.unwrap_or(0.65).to_string(),
            ]);
        }
        if let Some(ref mask) = c.mask {
            tokio::fs::write(
                work.path().join("mask.png"),
                decode_reference(mask, width, height)?,
            )
            .await
            .map_err(|e| e.to_string())?;
            cmd.args(["--mask", "mask.png"]);
        }
    }
    if !c.negative.trim().is_empty() {
        tokio::fs::write(work.path().join("negative.txt"), &c.negative)
            .await
            .map_err(|e| e.to_string())?;
        cmd.args(["--negative-prompt-file", "negative.txt"]);
    }
    let steps = c.steps.map(|n| n.to_string());
    let cfg = c.guidance.map(|n| n.to_string());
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
            if quick {
                "4"
            } else {
                steps.as_deref().unwrap_or(model.steps)
            },
            "--cfg-scale",
            if quick {
                "1.0"
            } else {
                cfg.as_deref().unwrap_or(model.cfg)
            },
            "-t",
            "4",
            "-W",
            &width.to_string(),
            "-H",
            &height.to_string(),
            "--seed",
            &req.seed.to_string(),
            "-o",
            "image.png",
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    if preview.is_some() {
        cmd.args([
            "--preview",
            "proj",
            "--preview-path",
            "draft.png",
            "--preview-interval",
            "1",
        ]);
    }
    let status = tokio::time::timeout(Duration::from_secs(600), async {
        let Some(show) = preview else {
            return cmd.status().await;
        };
        let path = work.path().join("draft.png");
        let mut last = Vec::new();
        let mut child = cmd.spawn()?;
        loop {
            tokio::select! {
             result=child.wait()=>{peek(&path,&mut last,show).await;return result},
             _=tokio::time::sleep(Duration::from_millis(300))=>peek(&path,&mut last,show).await,
            }
        }
    })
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

    request: Request,
    ephemeral: Option<bool>,
    frames: Channel<String>,
    show_frames: Option<bool>,
) -> Result<Option<Preview>, String> {
    let binary = executable("sd-cli").ok_or("Install the full Ashkeeper app to use Canvas.")?;
    let start = Instant::now();
    let stream = (show_frames == Some(true)).then_some(move |frame| {
        let _ = frames.send(frame);
    });
    let Some(bytes) = engine
        .with_canvas(render_frames(
            &binary,
            &store.0.join("images"),
            &request,
            stream.as_ref().map(|f| f as &(dyn Fn(String) + Sync)),
        ))
        .await?
    else {
        return Ok(None);
    };
    let seconds = start.elapsed().as_secs_f64();
    let id = if ephemeral == Some(true) {
        -1
    } else {
        gallery::save(&store, &request, seconds, &bytes)?
    };
    Ok(Some(Preview {
        thumbnail: STANDARD.encode(gallery::thumbnail(&bytes)?),
        id,
        png: STANDARD.encode(&bytes),
        seconds,
    }))
}

#[tauri::command]
pub async fn import_control(store: State<'_, Store>) -> Result<Option<String>, String> {
    let Some(f) = rfd::AsyncFileDialog::new()
        .add_filter("ControlNet", &["safetensors"])
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let source = f.path().to_owned();
    let dir = store.0.join("images/controls");
    tauri::async_runtime::spawn_blocking(move || {
        let name = source
            .file_name()
            .and_then(|v| v.to_str())
            .ok_or("Invalid model name")?
            .to_owned();
        if !name.ends_with(".safetensors") {
            return Err("Choose a .safetensors model".into());
        }
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let tmp = tempfile::NamedTempFile::new_in(&dir).map_err(|e| e.to_string())?;
        std::fs::copy(&source, tmp.path()).map_err(|e| e.to_string())?;
        tmp.persist(dir.join(&name)).map_err(|e| e.to_string())?;
        Ok(Some(name))
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn upscale(
    store: State<'_, Store>,
    engine: State<'_, Engine>,
    id: i64,
) -> Result<bool, String> {
    let Some(f) = rfd::AsyncFileDialog::new()
        .add_filter("ESRGAN weights", &["safetensors", "gguf", "pth"])
        .pick_file()
        .await
    else {
        return Ok(false);
    };
    let binary = executable("sd-cli").ok_or("Install the image engine first.")?;
    let input = gallery::read(&store, id)?;
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    tokio::fs::write(dir.path().join("input.png"), input)
        .await
        .map_err(|e| e.to_string())?;
    let Some(bytes) = engine
        .with_canvas(async {
            let mut cmd = Command::new(binary);
            #[cfg(windows)]
            cmd.creation_flags(0x08000000);
            cmd.current_dir(dir.path())
                .args(["-M", "upscale", "-i", "input.png", "--upscale-model"])
                .arg(f.path())
                .args(["--disable-image-metadata", "-o", "out.png"])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .kill_on_drop(true);
            let status = tokio::time::timeout(Duration::from_secs(600), cmd.status())
                .await
                .map_err(|_| "Upscale timed out.")?
                .map_err(|e| e.to_string())?;
            if !status.success() {
                return Err("Upscale failed. Check ESRGAN compatibility and memory.".into());
            }
            tokio::fs::read(dir.path().join("out.png"))
                .await
                .map_err(|e| e.to_string())
        })
        .await?
    else {
        return Ok(false);
    };
    export_media(STANDARD.encode(bytes), "png".into(), None, None).await
}
#[tauri::command]
pub async fn export_media(
    data: String,
    kind: String,
    launch: Option<bool>,
    private_gm: Option<bool>,
) -> Result<bool, String> {
    if !matches!(
        kind.as_str(),
        "png"
            | "jpeg"
            | "webp"
            | "webm"
            | "mp4"
            | "wav"
            | "srt"
            | "aiff"
            | "json"
            | "zip"
            | "dd2vtt"
            | "pdf"
            | "txt"
            | "ics"
            | "md"
    ) || data.len() > 100_000_000
    {
        return Err("Unsupported export or file too large.".into());
    }
    let bytes = STANDARD.decode(data).map_err(|_| "Invalid file data.")?;
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_file_name(if kind == "zip" && private_gm == Some(true) {
            "Ashkeeper-PRIVATE-GM-unencrypted.zip".to_owned()
        } else {
            format!("Ashkeeper.{kind}")
        })
        .add_filter(&kind, &[&kind])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    if file.path().extension().is_none_or(|v| v != kind.as_str()) {
        return Err(format!("Save with a .{kind} extension."));
    }
    file.write(&bytes).await.map_err(|e| e.to_string())?;
    if launch == Some(true) && matches!(kind.as_str(), "wav" | "png" | "webm" | "mp4") {
        #[cfg(target_os = "macos")]
        let mut opener = std::process::Command::new("/usr/bin/open");
        #[cfg(target_os = "linux")]
        let mut opener = std::process::Command::new("xdg-open");
        #[cfg(target_os = "windows")]
        let mut opener = std::process::Command::new("explorer.exe");
        #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
        {
            let path = file.path().to_owned();
            let status = tauri::async_runtime::spawn_blocking(move || opener.arg(path).status())
                .await
                .map_err(|e| e.to_string())?
                .map_err(|e| e.to_string())?;
            if !status.success() {
                return Err("Saved the file, but could not open it.".into());
            }
        }
    }
    Ok(true)
}
#[tauri::command]
pub async fn export_png(store: State<'_, Store>, id: i64) -> Result<bool, String> {
    let data = gallery::read(&store, id)?;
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

// Keep original 0.11 downloads available without promoting them as presets.
pub fn legacy_adapters() -> impl Iterator<Item = (&'static str, &'static str, &'static str, u64)> {
    [
        (Lora::Rousk, "BattleMaps by Rousk"),
        (Lora::Pira, "Battle Maps by Pira"),
    ]
    .into_iter()
    .map(|(id, title)| {
        let a = id.adapter();
        (a.file, title, a.sha, a.size)
    })
}
pub fn remove(store: &Store, id: &str) -> Result<(), String> {
    let dir = store.0.join("images");
    if ["addon-", "sd15-", "sdxl-", "xladdon-"]
        .iter()
        .any(|prefix| id.starts_with(prefix))
    {
        return std::fs::remove_file(crate::hub::find(&dir, id)?.0).map_err(|e| e.to_string());
    }
    let path = match serde_json::from_value::<Download>(id.into()).map_err(|_| "Unknown model.")? {
        Download::Model(v) => dir.join(v.model().file),
        Download::Adapter(v) => dir.join("loras").join(v.adapter().file),
    };
    std::fs::remove_file(path).map_err(|e| e.to_string())
}

pub async fn example(
    store: &Store,
    variant: Variant,
    checkpoint: Option<String>,
) -> Result<(), String> {
    let binary = executable("sd-cli").ok_or("Missing image engine.")?;
    let req = Request {
        project: None,
        controls: Controls::default(),
        variant,
        quick: checkpoint.is_none(),
        checkpoint,
        description: None,
        preset: None,
        model_name: None,
        lora_name: None,
        lora: None,
        community: None,
        prompt: "A bright red apple on a wooden table".into(),
        seed: 42,
    };
    let png = render(&binary, &store.0.join("images"), &req).await?;
    let mut reader = png::Decoder::new(Cursor::new(png))
        .read_info()
        .map_err(|e| e.to_string())?;
    let mut pixels = vec![0; reader.output_buffer_size().ok_or("Missing pixels.")?];
    let info = reader.next_frame(&mut pixels).map_err(|e| e.to_string())?;
    let mut colors = pixels[..info.buffer_size()].chunks_exact(info.color_type.samples());
    let first = colors.next().ok_or("Empty image.")?;
    if colors.all(|p| p == first) {
        return Err("Canvas returned a blank image.".into());
    }
    Ok(())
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
    fn matching_xl_adapters() {
        let mut r:Request=serde_json::from_value(serde_json::json!({"variant":"dreamshaper","checkpoint":"sdxl-example","community":"xladdon-example","prompt":"cat","seed":1})).unwrap();
        assert!(validate(&r).is_ok());
        r.community = Some("addon-example".into());
        assert!(validate(&r).is_err());
        r.checkpoint = None;
        r.community = Some("xladdon-example".into());
        assert!(validate(&r).is_err());
    }
    #[test]
    fn only_approved_map_settings() {
        for id in ["rousk", "pira"] {
            let mut r: Request = serde_json::from_value(serde_json::json!({
                "variant":"dreamshaper","lora":id,"prompt":"ruins","seed":1
            }))
            .unwrap();
            assert_eq!(validate(&r).unwrap(), "ruins");
            r.checkpoint = Some("addon-incorrect".into());
            assert!(validate(&r).is_err());
            r.checkpoint = Some("sd15-test".into());
            assert!(validate(&r).is_ok());
            r.quick = true;
            assert!(validate(&r).is_err());
            r.quick = false;
            r.variant = Variant::Turbo;
            assert!(validate(&r).is_err());
            r.checkpoint = None;
            assert!(validate(&r).is_err());
            r.lora = None;
            r.prompt = "<lora:other:1>".into();
            assert!(validate(&r).is_err());
        }
        assert!(serde_json::from_str::<Request>(
            r#"{"variant":"dreamshaper","lora":"../file","prompt":"cat","seed":1}"#
        )
        .is_err());
        assert!(serde_json::from_str::<Download>(r#""../file""#).is_err());
    }

    #[test]
    fn generation_limits() {
        for bad in [
            serde_json::json!({"steps":51}),
            serde_json::json!({"guidance":0}),
            serde_json::json!({"strength":3}),
            serde_json::json!({"negative":"<lora:other:1>"}),
            serde_json::json!({"second":"addon-x"}),
            serde_json::json!({"landscape":true,"portrait":true}),
        ] {
            let r:Request=serde_json::from_value(serde_json::json!({"variant":"dreamshaper","seed":1,"prompt":"bird","controls":bad})).unwrap();
            assert!(validate(&r).is_err());
        }
    }
    #[test]
    fn legacy_loras_only_appear_when_installed() {
        let root = tempfile::tempdir().unwrap();
        let store = Store(root.path().to_owned());
        let dir = root.path().join("images");
        let files = dir.join("loras");
        std::fs::create_dir_all(&files).unwrap();
        assert!(crate::hub::installed(&dir).is_empty());
        for (file, _, sha, bytes) in legacy_adapters() {
            let path = files.join(file);
            std::fs::File::create(&path)
                .unwrap()
                .set_len(bytes)
                .unwrap();
            let id = format!("addon-{sha}");
            assert_eq!(crate::hub::find(&dir, &id).unwrap().0, path);
            assert!(crate::hub::inventory(&dir, true).is_empty());
            remove(&store, &id).unwrap();
            assert!(crate::hub::installed(&dir).is_empty());
        }
    }

    #[tokio::test]
    async fn missing_or_corrupt_map_file() {
        let dir = tempfile::tempdir().unwrap();
        let work = tempfile::tempdir().unwrap();
        assert!(stage_lora(dir.path(), work.path(), Lora::Pira)
            .await
            .is_err());
        let a = Lora::Rousk.adapter();
        let path = dir.path().join("loras");
        std::fs::create_dir(&path).unwrap();
        std::fs::File::create(path.join(a.file))
            .unwrap()
            .set_len(a.size)
            .unwrap();
        assert!(stage_lora(dir.path(), work.path(), Lora::Rousk)
            .await
            .is_err());
        assert!(!work.path().join(a.file).exists());
    }

    #[tokio::test]
    #[ignore = "downloads both adapters into a temporary directory and renders with local DreamShaper"]
    async fn local_map_presets() {
        let dir = tempfile::tempdir().unwrap();
        let model = Variant::Dreamshaper.model();
        let images = std::env::var("ASHKEEPER_TEST_IMAGES").unwrap();
        std::fs::hard_link(
            Path::new(&images).join(model.file),
            dir.path().join(model.file),
        )
        .unwrap();
        let binary = executable("sd-cli").unwrap();
        for (name, description) in [
            (
                "rousk",
                "Top down battlemap, directly overhead, hand painted fantasy map, gridless, A ruined stone shrine in a sunlit forest with mossy stones and four paths",
            ),
            (
                "pira",
                "Top down dungeon map, overhead floor plan, roof removed, gridless, A tavern with oak tables, a long bar and a hearth",
            ),
        ] {
            let value = serde_json::json!(name);
            let download: Download = serde_json::from_value(value.clone()).unwrap();
            install(dir.path(), download, Channel::new(|_| Ok(())))
                .await
                .unwrap();
            let req = Request {project:None,controls:Controls::default(),description:None,preset:None,model_name:None,lora_name:None,
                variant: Variant::Dreamshaper,
                checkpoint:None, community:None,lora: Some(serde_json::from_value(value).unwrap()),
                prompt: description.into(),
                seed: 2718,
                quick: false,
            };
            let png = render(&binary, dir.path(), &req).await.unwrap();
            assert!(png.len() > 10000);
            if let Ok(out) = std::env::var("ASHKEEPER_TEST_OUTPUT") {
                std::fs::write(Path::new(&out).join(format!("{name}.png")), png).unwrap();
            }
        }
    }

    #[test]
    fn preview_keeps_rgb_and_drops_generation_notes() {
        for side in [512, 1024] {
            let mut bytes = Vec::new();
            let mut encoder = png::Encoder::new(&mut bytes, side, side);
            encoder.set_color(png::ColorType::Rgb);
            encoder
                .add_text_chunk("prompt".into(), "hidden prompt".into())
                .unwrap();
            let expected = vec![175; (side * side * 3) as usize];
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
            assert_eq!(reader.info().size(), (side, side));
        }
    }

    #[tokio::test]
    #[ignore = "requires sd-cli and the verified DreamShaper model"]
    async fn local_painted_path() {
        let dir = std::env::var("ASHKEEPER_TEST_IMAGES").unwrap();
        let draw = |mask: bool| {
            let mut buf = Vec::new();
            let mut enc = png::Encoder::new(&mut buf, 512, 512);
            enc.set_color(png::ColorType::Rgb);
            let mut rgb = vec![];
            for y in 0..512 {
                for x in 0..512i32 {
                    let path = (x - 256).abs() < y / 4 + 5;
                    rgb.extend_from_slice(&if mask {
                        [if path { 255 } else { 0 }; 3]
                    } else if path {
                        [202, 168, 113]
                    } else {
                        [42, 82, 56]
                    });
                }
            }
            enc.write_header().unwrap().write_image_data(&rgb).unwrap();
            STANDARD.encode(buf)
        };
        let r:Request=serde_json::from_value(serde_json::json!({"variant":"dreamshaper","prompt":"forest path between tall pines","seed":42,"controls":{"reference":draw(false),"mask":draw(true),"denoise":0.65}})).unwrap();
        assert!(!serde_json::to_string(&r).unwrap().contains("reference"));
        let png = render(&executable("sd-cli").unwrap(), Path::new(&dir), &r)
            .await
            .unwrap();
        assert!(png.len() > 5000);
    }
    #[tokio::test]
    #[ignore = "requires local model"]
    async fn local_canvas() {
        let dir = std::env::var("ASHKEEPER_TEST_IMAGES").unwrap();
        let req = Request {
            project: None,
            controls: Controls {
                landscape: true,
                negative: "blurry".into(),
                steps: Some(5),
                guidance: Some(2.0),
                ..Default::default()
            },
            description: None,
            preset: None,
            model_name: None,
            lora_name: None,
            variant: Variant::Dreamshaper,
            checkpoint: std::env::var("ASHKEEPER_TEST_CHECKPOINT").ok(),
            community: std::env::var("ASHKEEPER_TEST_LORA").ok(),
            lora: None,
            prompt: "a glowing amber lantern in a pine forest at twilight, digital painting".into(),
            seed: 42,
            quick: false,
        };
        let engine = Engine::default();
        let seen = std::sync::atomic::AtomicUsize::new(0);
        let sample = |data: String| {
            let png = STANDARD.decode(data).unwrap();
            assert!(png::Decoder::new(Cursor::new(&png)).read_info().is_ok());
            seen.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        };
        let bytes = engine
            .with_canvas(render_frames(
                &executable("sd-cli").unwrap(),
                Path::new(&dir),
                &req,
                Some(&sample),
            ))
            .await
            .unwrap()
            .unwrap();
        assert!(
            seen.load(std::sync::atomic::Ordering::Relaxed) >= 1,
            "missing live preview"
        );
        assert!(bytes.len() > 10000);
        assert_eq!(
            png::Decoder::new(Cursor::new(&bytes))
                .read_info()
                .unwrap()
                .info()
                .size(),
            (768, 512)
        );
        let tmp = tempfile::tempdir().unwrap();
        let db = Store(tmp.path().to_owned());
        db.init().unwrap();
        let id = gallery::save(&db, &req, 1.0, &bytes).unwrap();
        assert_eq!(gallery::read(&db, id).unwrap(), bytes);
        assert!(bytes.starts_with(b"\x89PNG"));
        assert!(!bytes.windows(7).any(|s| s == b"lantern"));
    }
}
