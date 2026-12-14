use crate::{
    models::{inventory, Model},
    store::Store,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{net::TcpListener, path::PathBuf, process::Stdio, time::Duration};
use tauri::{ipc::Channel, State};
use tokio::{
    process::{Child, Command},
    sync::{watch, Mutex},
    time::sleep,
};

struct Server {
    child: Child,
    id: String,
    endpoint: String,
    key: String,
    client: reqwest::Client,
}

#[derive(Default)]
pub struct Engine {
    server: Mutex<Option<Server>>,
    stop: watch::Sender<u64>,
}
impl Engine {
    pub fn shutdown(&self) {
        self.stop.send_modify(|v| *v += 1);
        if let Ok(mut guard) = self.server.try_lock() {
            guard.take();
        }
    }
}

fn binary() -> Option<PathBuf> {
    executable("llama-server")
}
pub(crate) fn executable(name: &str) -> Option<PathBuf> {
    let exe = format!("{name}{}", std::env::consts::EXE_SUFFIX);
    let mut dirs = vec![];
    if let Some(home) = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(PathBuf::from))
    {
        if matches!(name, "llama-server" | "whisper-cli") {
            let bundled = home.join(format!("ashkeeper-{exe}"));
            if bundled.is_file() {
                return Some(bundled);
            }
        }
        dirs.push(home);
    }
    if cfg!(target_os = "macos") {
        dirs.extend([
            PathBuf::from("/opt/homebrew/bin"),
            PathBuf::from("/usr/local/bin"),
        ]);
    }
    dirs.extend(std::env::split_paths(
        &std::env::var_os("PATH").unwrap_or_default(),
    ));
    dirs.into_iter()
        .filter(|d| d.is_absolute())
        .map(|d| d.join(&exe))
        .find(|p| p.is_file())
}
#[tauri::command]
pub fn ready() -> bool {
    binary().is_some()
}

async fn start(model: &Model) -> Result<Server, String> {
    let binary = binary().ok_or("Install llama.cpp and restart Ashkeeper.")?;
    let port = TcpListener::bind("127.0.0.1:0")
        .and_then(|l| l.local_addr())
        .map_err(|e| e.to_string())?
        .port();
    let key = uuid::Uuid::new_v4().to_string();
    let endpoint = format!("http://127.0.0.1:{port}");
    let mut cmd = Command::new(binary);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    let mut child = cmd
        .arg("--model")
        .arg(&model.path)
        .args([
            "--host",
            "127.0.0.1",
            "--port",
            &port.to_string(),
            "--offline",
            "--no-ui",
            "--no-mmproj",
            "--alias",
            "local",
            "--parallel",
            "1",
            "--ctx-size",
            "4096",
            "--threads",
            "4",
            "--jinja",
            "--sleep-idle-seconds",
            "600",
        ])
        .env("LLAMA_API_KEY", &key)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(if cfg!(test) {
            Stdio::inherit()
        } else {
            Stdio::null()
        })
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| e.to_string())?;
    let client = reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .read_timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;
    for _ in 0..600 {
        if child.try_wait().map_err(|e| e.to_string())?.is_some() {
            return Err("llama-server stopped during startup. Check your model, available memory and llama.cpp version.".into());
        }
        if client
            .get(format!("{endpoint}/v1/models"))
            .bearer_auth(&key)
            .timeout(Duration::from_secs(1))
            .send()
            .await
            .is_ok_and(|r| r.status().is_success())
        {
            return Ok(Server {
                child,
                id: model.id.clone(),
                endpoint,
                key,
                client,
            });
        }
        sleep(Duration::from_millis(150)).await;
    }
    Err("Model startup timed out. Try a smaller model.".into())
}

#[derive(Deserialize)]
pub struct Request {
    model: String,
    thinking: bool,
    messages: Vec<Value>,
}

fn delta(line: &[u8]) -> Result<Option<String>, String> {
    let raw = std::str::from_utf8(line).map_err(|e| e.to_string())?.trim();
    let Some(data) = raw.strip_prefix("data:") else {
        return Ok(Some(String::new()));
    };
    if data.trim() == "[DONE]" {
        return Ok(None);
    }
    let packet: Value = serde_json::from_str(data).map_err(|e| e.to_string())?;
    if packet.get("error").is_some() {
        return Err("Model stream failed. Try a shorter prompt.".into());
    }
    Ok(Some(
        packet["choices"][0]["delta"]["content"]
            .as_str()
            .unwrap_or_default()
            .into(),
    ))
}
async fn generate(
    server: &Server,
    req: Request,
    thinking: bool,
    mut emit: impl FnMut(String),
) -> Result<(), String> {
    let mut body = json!({"model":"local","messages":req.messages,"stream":true,"max_tokens":1536,"temperature":0.65});
    if thinking {
        body["chat_template_kwargs"] = json!({"enable_thinking":req.thinking});
        if req.thinking {
            body["reasoning_budget"] = json!(768);
        }
    }
    let mut response = server
        .client
        .post(format!("{}/v1/chat/completions", server.endpoint))
        .bearer_auth(&server.key)
        .json(&body)
        .send()
        .await
        .map_err(|_| "Lost contact with llama-server. Try again.")?;
    if !response.status().is_success() {
        return Err(format!(
            "The model rejected this request ({}). Try a shorter message or a new chat.",
            response.status()
        ));
    }
    let mut buffer = Vec::new();
    let mut printed = false;
    while let Some(bytes) = response
        .chunk()
        .await
        .map_err(|_| "The reply was interrupted.")?
    {
        buffer.extend_from_slice(&bytes);
        while let Some(end) = buffer.iter().position(|b| *b == b'\n') {
            let line: Vec<u8> = buffer.drain(..=end).collect();
            match delta(&line)? {
                None if printed => return Ok(()),
                None => {
                    return Err(
                        "No answer returned. Try turning off reasoning or shortening the message."
                            .into(),
                    )
                }
                Some(s) if !s.is_empty() => {
                    emit(s);
                    printed = true;
                }
                _ => {}
            }
        }
    }
    Err("The connection closed before the reply finished.".into())
}

#[tauri::command]
pub async fn reply(
    engine: State<'_, Engine>,
    store: State<'_, Store>,
    request: Request,
    tokens: Channel<String>,
) -> Result<bool, String> {
    let mut cancel = engine.stop.subscribe();
    let mut guard = engine.server.try_lock().map_err(|_| "Already replying.")?;
    let model = inventory(&store)?
        .into_iter()
        .find(|m| m.id == request.model)
        .ok_or("Select a model in the library.")?;
    tokio::select! {
        _=cancel.changed()=>{guard.take();Ok(false)}
        res=async {
            let restart=match guard.as_mut(){
                Some(s)=>s.id!=model.id||!matches!(s.child.try_wait(),Ok(None)),
                None=>true
            };
            if restart{
                if let Some(mut old)=guard.take(){let _=old.child.kill().await;}
                *guard=Some(start(&model).await?);
            }
            generate(guard.as_ref().unwrap(),request,model.thinking,|s|{let _=tokens.send(s);}).await
        }=>res.map(|_|true)
    }
}
#[tauri::command]
pub fn stop(engine: State<Engine>) {
    engine.stop.send_modify(|v| *v += 1);
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_visible_answer_reaches_chat() {
        assert_eq!(
            delta(br#"data: {"choices":[{"delta":{"reasoning_content":"hidden"}}]}"#).unwrap(),
            Some(String::new())
        );
        assert_eq!(
            delta(br#"data: {"choices":[{"delta":{"content":"hi"}}]}"#).unwrap(),
            Some("hi".into())
        );
        assert!(delta(b"data: [DONE]").unwrap().is_none());
        assert!(delta(b"data: invalid").is_err());
    }
    #[tokio::test]
    #[ignore = "requires ASHKEEPER_TEST_MODEL and llama-server"]
    async fn local_inference() {
        let path = PathBuf::from(std::env::var("ASHKEEPER_TEST_MODEL").unwrap());
        let model = Model {
            id: "test".into(),
            path,
            name: "test".into(),
            size: 0,
            thinking: true,
        };
        let mut server = start(&model).await.unwrap();
        let mut answer = String::new();
        generate(&server,Request{model:"test".into(),thinking:false,messages:vec![json!({"role":"user","content":"Reply with the number that equals 12 + 19. Just digits."})]},true,|s|answer.push_str(&s)).await.unwrap();
        server.child.kill().await.unwrap();
        assert!(answer.contains("31"), "{answer}");
    }
}
