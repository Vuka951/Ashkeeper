use crate::{
    canvas,
    engine::{self, Engine},
    library,
    store::Store,
    studio::{self, Kind},
    vision,
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use std::time::Duration;
use tauri::State;

#[derive(serde::Deserialize)]
#[serde(tag = "id", rename_all = "lowercase")]
pub enum Example {
    Chat {
        model: String,
    },
    Vision {
        model: String,
    },
    Voice {
        model: String,
        question: String,
    },
    Ocr,
    Dictation,
    Search,
    Art {
        variant: canvas::Variant,
        checkpoint: Option<String>,
    },
    Music,
    Sfx,
}

async fn run(store: &Store, task: Example) -> Result<String, String> {
    use Example::*;
    Ok(match task {
        Chat { model } => {
            let answer = engine::example(
                store,
                &model,
                None,
                "What is 3 + 4? Reply with only the digit.",
            )
            .await?;
            if !matches!(
                answer.trim().trim_end_matches('.').to_lowercase().as_str(),
                "7" | "seven"
            ) {
                return Err("The model answered, but missed 3 + 4.".into());
            }
            "Answered 3 + 4 correctly."
        }
        Vision { model } => {
            let image = STANDARD.encode(include_bytes!("../examples/shapes.png"));
            let answer = engine::example(
                store,
                &model,
                Some(image),
                "What color is the triangle? Answer in one word.",
            )
            .await?;
            if !answer
                .to_lowercase()
                .split(|c: char| !c.is_alphabetic())
                .any(|x| x == "blue")
            {
                return Err("The model missed the blue triangle.".into());
            }
            "Identified the blue triangle."
        }
        Voice { model, question } => {
            if !crate::voice::test_question(&question) {
                return Err("Repeat the test question.".into());
            }
            let answer = engine::example(
                store,
                &model,
                None,
                &format!("{question} Answer in one word."),
            )
            .await?;
            if !matches!(
                answer.trim().trim_end_matches('.').to_lowercase().as_str(),
                "4" | "four"
            ) {
                return Err("The model missed the spoken question.".into());
            }
            return Ok(answer.trim().trim_end_matches('.').to_lowercase());
        }
        Ocr => {
            let text =
                vision::extract_text(STANDARD.encode(include_bytes!("../examples/invoice.png")))
                    .await?;
            if !text.contains("70429") {
                return Err("Couldn’t read the example invoice number.".into());
            }
            "Read invoice number 70429."
        }
        Dictation => {
            crate::voice::example(store).await?;
            "Whisper recognised the sample question."
        }
        Search => {
            library::example(store).await?;
            "Found the book passage ahead of the train schedule."
        }
        Art {
            variant,
            checkpoint,
        } => {
            canvas::example(store, variant, checkpoint).await?;
            "Rendered and decoded a test image."
        }
        Music | Sfx => {
            studio::example(
                store,
                if matches!(task, Music) {
                    Kind::Music
                } else {
                    Kind::Sfx
                },
            )
            .await?;
            "Generated two seconds of non-silent audio."
        }
    }
    .into())
}

#[tauri::command]
pub async fn offline_example(
    store: State<'_, Store>,
    engine: State<'_, Engine>,
    task: Example,
) -> Result<String, String> {
    engine
        .with_canvas(async {
            tokio::time::timeout(Duration::from_secs(180), run(&store, task))
                .await
                .map_err(|_| "Test exceeded three minutes.")?
        })
        .await?
        .ok_or("Test stopped.".into())
}

#[tauri::command]
pub async fn latest_release() -> Result<crate::installer::metadata::Release, String> {
    let response = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .https_only(true)
        .user_agent("Ashkeeper release check")
        .build()
        .map_err(|e| e.to_string())?
        .get("https://api.github.com/repos/Vuka951/Ashkeeper/releases/latest")
        .send()
        .await
        .map_err(|_| "Could not reach GitHub. Check your connection.")?;
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return Err("No published release available.".into());
    }
    let mut response = response
        .error_for_status()
        .map_err(|_| "GitHub could not check for releases. Try again later.")?;
    const MAX_METADATA: usize = 512 * 1024;
    let mut bytes = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| "Incomplete release information.")?
    {
        if chunk.len() > MAX_METADATA - bytes.len() {
            return Err("Release information exceeds the size limit.".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    let body = serde_json::from_slice(&bytes).map_err(|_| "Invalid release information.")?;
    crate::installer::metadata::release_info(&body)
}

#[tauri::command]
pub async fn resources() -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(||{
 let mut sys=sysinfo::System::new();
 sys.refresh_cpu_usage();std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);sys.refresh_cpu_usage();sys.refresh_memory();
 sys.refresh_processes_specifics(sysinfo::ProcessesToUpdate::All,true,sysinfo::ProcessRefreshKind::nothing().with_memory());
 let engines=sys.processes().values().filter_map(|p|{let n=p.name().to_string_lossy();(n.starts_with("ashkeeper")||n.starts_with("llama-server")||n.starts_with("sd-cli")||n.starts_with("whisper-cli")).then(||serde_json::json!({"name":n,"bytes":p.memory()}))}).collect::<Vec<_>>();
 serde_json::json!({"cpu":sys.global_cpu_usage().round(),"used":sys.used_memory(),"total":sys.total_memory(),"engines":engines})
 }).await.map_err(|e|e.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn accepts_only_the_test_question() {
        for text in ["What is two plus two?", "What's 2 + 2?", "Two plus two."] {
            assert!(crate::voice::test_question(text))
        }
        for text in ["", "two plus three", "two plus two and something else"] {
            assert!(!crate::voice::test_question(text))
        }
    }
    #[tokio::test]
    #[ignore = "requires isolated ASHKEEPER_TEST_ROOT with both Canvas models"]
    async fn local_canvas() {
        let store = Store(std::env::var("ASHKEEPER_TEST_ROOT").unwrap().into());
        store.init().unwrap();
        for variant in [canvas::Variant::Turbo, canvas::Variant::Dreamshaper] {
            let result = run(
                &store,
                Example::Art {
                    variant,
                    checkpoint: None,
                },
            )
            .await;
            println!("case canvas {result:?}");
            result.unwrap();
        }
        let count: i64 = store
            .open()
            .unwrap()
            .query_row("SELECT count(*) FROM canvas_images", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 0);
    }
    #[tokio::test]
    #[ignore = "requires isolated ASHKEEPER_TEST_ROOT with local models"]
    async fn local_examples() {
        use Example::*;
        let store = Store(std::env::var("ASHKEEPER_TEST_ROOT").unwrap().into());
        store.init().unwrap();
        let model = crate::models::inventory(&store).unwrap()[0].id.clone();
        let mut passed = true;
        for (name, task) in [
            ("ocr", Ocr),
            ("dictation", Dictation),
            ("search", Search),
            (
                "chat",
                Chat {
                    model: model.clone(),
                },
            ),
            (
                "vision",
                Vision {
                    model: model.clone(),
                },
            ),
            (
                "voice",
                Voice {
                    model,
                    question: "What is two plus two?".into(),
                },
            ),
            ("music", Music),
            ("effects", Sfx),
        ] {
            let result = run(&store, task).await;
            println!("case {name} {result:?}");
            passed &= result.is_ok()
        }
        let count:i64=store.open().unwrap().query_row("SELECT (SELECT count(*) FROM chats)+(SELECT count(*) FROM takes)+(SELECT count(*) FROM canvas_images)+(SELECT count(*) FROM books)",[],|r|r.get(0)).unwrap();
        assert_eq!(count, 0);
        assert!(passed)
    }
}

#[tauri::command]
pub fn job_attention(window: tauri::WebviewWindow) -> Result<(), String> {
    window
        .request_user_attention(Some(tauri::UserAttentionType::Informational))
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn check_budget(ac: bool, reserve: u32) -> Result<(), String> {
    if ac {
        match crate::power::detect().await {
            Some(true) => return Err("Paused. Connect power or disable the battery preference.".into()),
            None => return Err("Paused. Couldn’t verify power. Check the power source or disable the battery preference.".into()),
            Some(false) => {}
        }
    }
    if reserve > 0 {
        let mut sys = sysinfo::System::new();
        sys.refresh_memory();
        if sys.available_memory() < u64::from(reserve) * 1_073_741_824 {
            return Err("Paused. Less available memory than requested. Close other apps or adjust the minimum.".into());
        }
    }
    Ok(())
}
