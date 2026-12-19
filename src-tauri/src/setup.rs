use crate::{models::download_file, store::Store};
use std::path::{Path, PathBuf};
use tauri::{ipc::Channel, State};
use tokio::process::Command;

const PY: &str = if cfg!(windows) {
    "python/python.exe"
} else {
    "python/bin/python3"
};
// Fixed CPython 3.12 install-only archives from python-build-standalone.
// Each digest belongs to the archive, before extraction.
fn archive() -> Option<(&'static str, &'static str, u64)> {
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("macos", "aarch64") => Some((
            "aarch64-apple-darwin",
            "608715a9847420a9928bdf8d2fb8138b85fdd688880a5f957c25513160597255",
            22754654,
        )),
        ("windows", "aarch64") => Some((
            "aarch64-pc-windows-msvc",
            "64477f2573a4acc1c61310ea50e5d02320da04c0529a61e1f93bc52325b53fcc",
            21431264,
        )),
        ("linux", "aarch64") => Some((
            "aarch64-unknown-linux-gnu",
            "377068f63325422b75679c9c1b3f9a73d5630ea545b289cfe4bc6b969dfd1c20",
            27197460,
        )),
        ("macos", "x86_64") => Some((
            "x86_64-apple-darwin",
            "c6383b7e07bfda82bde259e716b1a66b57e794601bc883c4a60a14d5685fa995",
            22298272,
        )),
        ("windows", "x86_64") => Some((
            "x86_64-pc-windows-msvc",
            "51ce1061f62891598a63d3adefd55d4e6381ac82f2d2dbc7fe352511789831da",
            22404750,
        )),
        ("linux", "x86_64") => Some((
            "x86_64-unknown-linux-gnu",
            "482ab7e324d42b0701f9ae88a8a86e9591b84a9a89d69e91d760796474609aad",
            31010528,
        )),
        _ => None,
    }
}
pub fn python(root: &Path) -> Option<PathBuf> {
    let path = root.join(PY);
    path.is_file().then_some(path)
}

#[tauri::command]
pub async fn setup_device(store: State<'_, Store>) -> Result<serde_json::Value, String> {
    let root = store.0.clone();
    tauri::async_runtime::spawn_blocking(move || device(&root))
        .await
        .map_err(|e| e.to_string())
}

fn device(root: &Path) -> serde_json::Value {
    let mut system = sysinfo::System::new();
    system.refresh_memory();
    system.refresh_cpu_list(sysinfo::CpuRefreshKind::nothing());
    let cpu = system
        .cpus()
        .first()
        .map(|cpu| cpu.brand().trim())
        .unwrap_or("");
    serde_json::json!({
        "microphone":crate::voice::microphone_access(),
        "ocr": cfg!(target_os="macos") || crate::engine::executable("tesseract").is_some(),
        "ram":system.total_memory(), "free":fs2::available_space(root).ok(),
        "cpu":cpu, "os":std::env::consts::OS, "arch":std::env::consts::ARCH,
        "python":python(root).is_some(), "package":archive().map(|(_,_,size)|size)
    })
}

#[tauri::command]
pub async fn install_python(store: State<'_, Store>, progress: Channel<u64>) -> Result<(), String> {
    install(&store.0, progress).await
}
async fn install(root: &Path, progress: Channel<u64>) -> Result<(), String> {
    static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _guard = LOCK
        .try_lock()
        .map_err(|_| "Python setup is already running.")?;
    if python(root).is_some() {
        return Ok(());
    }
    let (platform, sha, size) = archive().ok_or("No Python package for this platform.")?;
    let url=format!("https://github.com/astral-sh/python-build-standalone/releases/download/20261215/cpython-3.12.16%2B20261215-{platform}-install_only_stripped.tar.gz");
    let tmp = tempfile::tempdir_in(root).map_err(|e| e.to_string())?;
    let file = download_file(
        tmp.path().into(),
        "python.tar.gz",
        &url,
        sha,
        size,
        progress,
    )
    .await?;
    #[cfg(windows)]
    let mut tar = Command::new(
        PathBuf::from(
            std::env::var_os("SystemRoot").ok_or("Windows system directory unavailable.")?,
        )
        .join("System32/tar.exe"),
    );
    #[cfg(windows)]
    tar.creation_flags(0x08000000);
    #[cfg(not(windows))]
    let mut tar = Command::new("/usr/bin/tar");
    if !tar
        .env_remove("TAR_OPTIONS")
        .current_dir(tmp.path())
        .arg("-xzf")
        .arg(file)
        .kill_on_drop(true)
        .status()
        .await
        .map_err(|_| "Could not run tar to extract Python.")?
        .success()
    {
        return Err("Could not unpack Python. Check disk space.".into());
    }
    let exe = python(tmp.path()).ok_or("Missing Python executable.")?;
    let mut check = Command::new(exe);
    #[cfg(windows)]
    check.creation_flags(0x08000000);
    if !check
        .args(["-I", "-c", "import venv, ssl, ensurepip, tarfile"])
        .status()
        .await
        .map_err(|e| e.to_string())?
        .success()
    {
        return Err("The downloaded Python runtime could not start.".into());
    }
    std::fs::rename(tmp.path().join("python"), root.join("python")).map_err(|e| e.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_local_hardware() {
        let tmp = tempfile::tempdir().unwrap();
        let info = device(tmp.path());
        println!("{info}");
        assert!(info["ram"].as_u64().unwrap() > 0);
        assert!(info["free"].is_number());
    }
    #[tokio::test]
    #[ignore = "downloads the pinned runtime in a temporary directory"]
    async fn portable_runtime() {
        let dir = tempfile::tempdir().unwrap();
        install(dir.path(), Channel::new(|_| Ok(()))).await.unwrap();
        let status = Command::new(python(dir.path()).unwrap())
            .current_dir(dir.path())
            .args(["-I", "-m", "venv", "test-env"])
            .status()
            .await
            .unwrap();
        assert!(status.success());
        install(
            dir.path(),
            Channel::new(|_| panic!("runtime downloaded twice")),
        )
        .await
        .unwrap();
    }
}
