use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{LazyLock, Mutex},
    time::Duration,
};
use tauri::ipc::Channel;
use tokio::{
    io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt},
    sync::watch,
};

#[derive(Clone, Copy, PartialEq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    Pause,
    Resume,
    Cancel,
}

// Webview channel IDs change on launch. Each queue entry keeps its own UUID.
type Session = (PathBuf, Channel<u32>);
static SESSIONS: LazyLock<Mutex<HashMap<u32, Session>>> = LazyLock::new(Default::default);
pub(crate) fn directory(store: &crate::store::Store, token: &str) -> Result<PathBuf, String> {
    let uuid = uuid::Uuid::parse_str(token).map_err(|_| "Invalid download ID.")?;
    Ok(store.0.join("transfers").join(uuid.to_string()))
}
#[tauri::command]
pub fn transfer_prepare(
    store: tauri::State<crate::store::Store>,
    id: u32,
    token: String,
    retry: Channel<u32>,
) -> Result<(), String> {
    let dir = directory(&store, &token)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    SESSIONS.lock().unwrap().insert(id, (dir, retry));
    Ok(())
}
#[tauri::command]
pub fn transfer_finish(
    store: tauri::State<crate::store::Store>,
    id: Option<u32>,
    token: String,
) -> Result<(), String> {
    let dir = directory(&store, &token)?;
    if let Some(id) = id {
        SESSIONS.lock().unwrap().remove(&id);
    }
    if dir.exists() {
        std::fs::remove_dir_all(dir).map_err(|e| e.to_string())?;
    }
    Ok(())
}
type Active = HashMap<u32, (PathBuf, watch::Sender<Action>)>;
static ACTIVE: LazyLock<Mutex<Active>> = LazyLock::new(Default::default);
struct Slot(u32);
impl Drop for Slot {
    fn drop(&mut self) {
        ACTIVE.lock().unwrap().remove(&self.0);
    }
}
#[tauri::command]
pub fn transfer_control(id: u32, action: Action) -> Result<(), String> {
    let map = ACTIVE.lock().unwrap();
    let (_, tx) = map
        .get(&id)
        .ok_or("Preparing or finishing setup. Try again during the download.")?;
    tx.send(action)
        .map_err(|_| "The transfer finished.".to_string())
}

pub async fn download(
    dir: PathBuf,
    filename: &str,
    url: &str,
    sha: &str,
    max: u64,
    progress: &Channel<u64>,
    offset: u64,
) -> Result<PathBuf, String> {
    let target = dir.join(filename);
    let id = progress.id();
    let (tx, rx) = watch::channel(Action::Resume);
    let _slot = {
        let mut map = ACTIVE.lock().unwrap();
        if map.contains_key(&id) || map.values().any(|(path, _)| path == &target) {
            return Err("This file is already downloading.".into());
        }
        map.insert(id, (target.clone(), tx));
        Slot(id)
    };
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| e.to_string())?;
    let session = SESSIONS.lock().unwrap().get(&id).cloned();
    // A previous launch may have published the file before updating the queue.
    if target.exists() {
        if session.is_some()
            && target
                .symlink_metadata()
                .is_ok_and(|m| m.is_file() && m.len() <= max)
        {
            let mut file = tokio::fs::File::open(&target)
                .await
                .map_err(|e| e.to_string())?;
            if format!("{:x}", prefix(&mut file).await?.finalize()) == sha {
                return Ok(target);
            }
        }
        return Err("A file with this name already exists in the models folder.".into());
    }
    let client = reqwest::Client::builder()
        .https_only(true)
        .user_agent(concat!("Ashkeeper/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(30))
        .read_timeout(Duration::from_secs(90))
        .build()
        .map_err(|e| e.to_string())?;
    let fallback;
    let cache = if let Some((path, _)) = &session {
        path
    } else {
        fallback = tempfile::tempdir_in(&dir).map_err(|e| e.to_string())?;
        fallback.path()
    };
    if sha.len() != 64 || !sha.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Invalid model checksum.".into());
    }
    let part = cache.join(format!("{sha}.part"));
    if part
        .symlink_metadata()
        .is_ok_and(|m| !m.is_file() || m.len() > max)
    {
        return Err("Invalid partial download.".into());
    }
    fetch(
        &client,
        &part,
        url,
        sha,
        max,
        rx,
        |n| progress.send(offset + n).map_err(|e| e.to_string()),
        |delay| {
            if let Some((_, retry)) = &session {
                let _ = retry.send(delay);
            }
        },
    )
    .await?;
    // Only publish fully verified files and never replace an existing target.
    if let Err(e) = std::fs::hard_link(&part, &target) {
        if target.exists() {
            return Err(e.to_string());
        }
        let mut staged = tempfile::NamedTempFile::new_in(&dir).map_err(|e| e.to_string())?;
        std::io::copy(
            &mut std::fs::File::open(&part).map_err(|e| e.to_string())?,
            &mut staged,
        )
        .map_err(|e| e.to_string())?;
        staged
            .persist_noclobber(&target)
            .map_err(|e| e.to_string())?;
    }
    let _ = std::fs::remove_file(&part);
    Ok(target)
}
async fn prefix(file: &mut tokio::fs::File) -> Result<Sha256, String> {
    let mut hash = Sha256::new();
    let mut buf = vec![0; 256 * 1024];
    loop {
        let n = file.read(&mut buf).await.map_err(|e| e.to_string())?;
        if n == 0 {
            return Ok(hash);
        }
        hash.update(&buf[..n]);
    }
}
async fn backoff(attempt: &mut u32, controls: &mut watch::Receiver<Action>, retry: &impl Fn(u32)) {
    let seconds = (2u32 << (*attempt).min(5)).min(60);
    *attempt = attempt.saturating_add(1);
    retry(seconds);
    tokio::select! {
        _=controls.changed()=>{},
        _=tokio::time::sleep(Duration::from_secs(seconds.into()))=>{},
    }
    retry(0);
}

#[allow(clippy::too_many_arguments)]
async fn fetch(
    client: &reqwest::Client,
    part: &Path,
    url: &str,
    sha: &str,
    max: u64,
    mut controls: watch::Receiver<Action>,
    report: impl Fn(u64) -> Result<(), String>,
    retry: impl Fn(u32),
) -> Result<(), String> {
    let provider = if url.starts_with("https://github.com/") {
        "GitHub"
    } else if url.starts_with("https://civitai.com/") {
        "Civitai"
    } else {
        "Hugging Face"
    };
    let mut output = tokio::fs::OpenOptions::new()
        .read(true)
        .create(true)
        .truncate(false)
        .write(true)
        .open(part)
        .await
        .map_err(|e| e.to_string())?;
    let mut hash = prefix(&mut output).await?;
    let mut total = output.stream_position().await.map_err(|e| e.to_string())?;
    let mut sent = total;
    let mut attempts = 0;
    report(total)?;
    // A pause closes the connection but retains the file and incremental checksum.
    'connect: loop {
        let state = *controls.borrow_and_update();
        match state {
            Action::Cancel => return Err("Download cancelled.".into()),
            Action::Pause => {
                controls
                    .changed()
                    .await
                    .map_err(|_| "Download cancelled.")?;
                continue;
            }
            Action::Resume => {}
        }
        // Pause can arrive between the last byte and the end-of-stream marker.
        if total > 0 && format!("{:x}", hash.clone().finalize()) == sha {
            break 'connect;
        }
        let request = || async {
            let mut req = client.get(url);
            if total > 0 {
                req = req.header(reqwest::header::RANGE, format!("bytes={total}-"));
            }
            req.send()
                .await
                .and_then(reqwest::Response::error_for_status)
        };
        let response = tokio::select! {
            biased;
            _=controls.changed()=>continue,
            result=request()=>result,
        };
        let mut response = match response {
            Ok(r) => r,
            Err(e)
                if e.status()
                    .is_none_or(|s| s.is_server_error() || matches!(s.as_u16(), 408 | 429)) =>
            {
                backoff(&mut attempts, &mut controls, &retry).await;
                continue;
            }
            Err(e) if total > 0 && e.status().is_some_and(|s| s.as_u16() == 416) => {
                output.set_len(0).await.map_err(|e| e.to_string())?;
                output.rewind().await.map_err(|e| e.to_string())?;
                hash = Sha256::new();
                total = 0;
                sent = 0;
                report(0)?;
                continue;
            }
            Err(e) => {
                return Err(format!(
                    "{provider} returned {}. Try again later.",
                    e.status().unwrap()
                ))
            }
        };
        if response.status() == reqwest::StatusCode::PARTIAL_CONTENT {
            let expected = format!("bytes {total}-");
            if !response
                .headers()
                .get(reqwest::header::CONTENT_RANGE)
                .and_then(|v| v.to_str().ok())
                .is_some_and(|s| s.starts_with(&expected))
            {
                return Err("Unexpected resume offset.".into());
            }
        } else if total > 0 {
            // Some mirrors ignore Range. Never append a full response to a partial file.
            output.set_len(0).await.map_err(|e| e.to_string())?;
            output.rewind().await.map_err(|e| e.to_string())?;
            total = 0;
            sent = 0;
            hash = Sha256::new();
            report(0)?;
        }
        loop {
            let chunk = tokio::select! {
            biased;
            _=controls.changed()=>continue 'connect,
            result=response.chunk()=>match result{
                Ok(chunk)=>chunk,
                Err(_)=>{backoff(&mut attempts,&mut controls,&retry).await;continue 'connect;}
            }
            };
            let Some(bytes) = chunk else { break 'connect };
            total += bytes.len() as u64;
            if total > max {
                return Err("Unexpected model size.".into());
            }
            output.write_all(&bytes).await.map_err(|e| e.to_string())?;
            hash.update(&bytes);
            if total - sent >= 512_000 {
                attempts = 0;
                report(total)?;
                sent = total;
            }
        }
    }
    output.flush().await.map_err(|e| e.to_string())?;
    if format!("{:x}", hash.finalize()) != sha {
        return Err("The model failed verification. Try downloading it again.".into());
    }
    report(total)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Write};
    // A loopback fixture exercises actual HTTP reads without external downloads.
    async fn fixture(ignore_range: bool, cancel: bool) {
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", server.local_addr().unwrap());
        let (tx, rx) = watch::channel(Action::Resume);
        let control = tx.clone();
        let (ready, paused_rx) = std::sync::mpsc::channel();
        let worker = std::thread::spawn(move || {
            for round in 0..if cancel { 1 } else { 2 } {
                let (mut socket, _) = server.accept().unwrap();
                let headers = BufReader::new(&socket)
                    .lines()
                    .map_while(Result::ok)
                    .take_while(|line| !line.is_empty())
                    .collect::<Vec<_>>()
                    .join(" ")
                    .to_lowercase();
                if round == 1 {
                    assert!(headers.contains("range: bytes=512000-"));
                }
                if round == 0 || ignore_range {
                    write!(
                        socket,
                        "HTTP/1.1 200 OK\r\nContent-Length: 512003\r\nConnection: close\r\n\r\n"
                    )
                    .unwrap();
                    socket.write_all(&vec![42; 512000]).unwrap();
                } else {
                    write!(socket,"HTTP/1.1 206 Partial Content\r\nContent-Length: 3\r\nContent-Range: bytes 512000-512002/512003\r\nConnection: close\r\n\r\n").unwrap();
                }
                if round == 1 {
                    socket.write_all(b"end").unwrap();
                } else {
                    paused_rx.recv_timeout(Duration::from_secs(4)).unwrap();
                    if !cancel {
                        let _ = control.send(Action::Resume);
                    }
                }
            }
        });
        let temp = tempfile::NamedTempFile::new().unwrap();
        let mut expected = vec![42; 512000];
        expected.extend(b"end");
        let sha = format!("{:x}", Sha256::digest(&expected));
        let paused = std::sync::atomic::AtomicBool::new(false);
        let result = tokio::time::timeout(
            Duration::from_secs(5),
            fetch(
                &reqwest::Client::builder().no_proxy().build().unwrap(),
                temp.path(),
                &url,
                &sha,
                512003,
                rx,
                |n| {
                    if n == 512000 && !paused.swap(true, std::sync::atomic::Ordering::SeqCst) {
                        tx.send(if cancel {
                            Action::Cancel
                        } else {
                            Action::Pause
                        })
                        .unwrap();
                        ready.send(()).unwrap();
                    }
                    Ok(())
                },
                |_| {},
            ),
        )
        .await
        .unwrap();
        if cancel {
            assert_eq!(result.unwrap_err(), "Download cancelled.");
        } else {
            result.unwrap();
            assert_eq!(std::fs::read(temp.path()).unwrap().len(), expected.len());
        }
        worker.join().unwrap();
    }
    #[tokio::test]
    async fn resumes_at_exact_offset() {
        fixture(false, false).await
    }
    #[tokio::test]
    async fn restarts_if_range_ignored() {
        fixture(true, false).await
    }
    #[tokio::test]
    async fn cancel_during_read() {
        fixture(false, true).await
    }
    #[tokio::test]
    async fn restart_then_reconnect() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("model.part");
        std::fs::write(&path, b"abc").unwrap();
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", server.local_addr().unwrap());
        let worker = std::thread::spawn(move || {
            for start in [3, 6] {
                let (mut socket, _) = server.accept().unwrap();
                let headers = BufReader::new(&socket)
                    .lines()
                    .map_while(Result::ok)
                    .take_while(|line| !line.is_empty())
                    .collect::<Vec<_>>()
                    .join(" ")
                    .to_lowercase();
                assert!(headers.contains(&format!("range: bytes={start}-")));
                write!(socket,"HTTP/1.1 206 Partial Content\r\nContent-Length: {}\r\nContent-Range: bytes {start}-8/9\r\nConnection: close\r\n\r\n",9-start).unwrap();
                socket
                    .write_all(if start == 3 { b"def" } else { b"ghi" })
                    .unwrap();
            }
        });
        let (_tx, rx) = watch::channel(Action::Resume);
        let delays = Mutex::new(Vec::new());
        let sha = format!("{:x}", Sha256::digest(b"abcdefghi"));
        tokio::time::timeout(
            Duration::from_secs(8),
            fetch(
                &reqwest::Client::builder().no_proxy().build().unwrap(),
                &path,
                &url,
                &sha,
                9,
                rx,
                |_| Ok(()),
                |s| delays.lock().unwrap().push(s),
            ),
        )
        .await
        .unwrap()
        .unwrap();
        worker.join().unwrap();
        assert_eq!(*delays.lock().unwrap(), vec![2, 0]);
        assert_eq!(std::fs::read(path).unwrap(), b"abcdefghi");
    }
    #[tokio::test]
    async fn cancel_interrupts_reconnect_wait() {
        let (tx, mut rx) = watch::channel(Action::Resume);
        let mut attempt = 8;
        tokio::time::timeout(
            Duration::from_secs(1),
            backoff(&mut attempt, &mut rx, &|n| {
                if n > 0 {
                    assert_eq!(n, 60);
                    tx.send(Action::Cancel).unwrap();
                }
            }),
        )
        .await
        .unwrap();
        assert!(*rx.borrow() == Action::Cancel);
    }
}
