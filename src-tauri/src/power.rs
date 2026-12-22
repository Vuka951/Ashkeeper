// Probe on demand. A missing power monitor should not force a desktop into
// battery mode or silently change its performance settings.
#[tauri::command]
pub async fn on_battery() -> bool {
    detect().await.unwrap_or(false)
}

#[cfg(target_os = "macos")]
pub(crate) async fn detect() -> Option<bool> {
    let output = tokio::time::timeout(
        std::time::Duration::from_secs(2),
        tokio::process::Command::new("/usr/bin/pmset")
            .args(["-g", "batt"])
            .env("LC_ALL", "C")
            .kill_on_drop(true)
            .output(),
    )
    .await
    .ok()?
    .ok()?;
    if !output.status.success() {
        return None;
    }
    mac_source(std::str::from_utf8(&output.stdout).ok()?)
}

#[cfg(any(test, target_os = "macos"))]
fn mac_source(report: &str) -> Option<bool> {
    // Only the first line identifies the active power source. The rest can
    // contain a battery even when plugged in, charging or fully charged.
    match report.lines().next()?.split('\'').nth(1)? {
        "AC Power" => Some(false),
        "Battery Power" | "UPS Power" => Some(true),
        _ => None,
    }
}

#[cfg(target_os = "linux")]
pub(crate) async fn detect() -> Option<bool> {
    tauri::async_runtime::spawn_blocking(|| {
        let entries = std::fs::read_dir("/sys/class/power_supply").ok()?;
        let reports = entries
            .map(|entry| std::fs::read_to_string(entry?.path().join("uevent")))
            .collect::<std::io::Result<Vec<_>>>()
            .ok()?;
        Some(linux_battery(reports))
    })
    .await
    .ok()
    .flatten()
}

#[cfg(any(test, target_os = "linux"))]
fn linux_battery(reports: impl IntoIterator<Item = impl AsRef<str>>) -> bool {
    let mut battery = false;
    let mut discharging = false;
    let mut offline = false;
    for report in reports {
        let field = |key: &str| report.as_ref().lines().find_map(|s| s.strip_prefix(key));
        if field("POWER_SUPPLY_SCOPE=") == Some("Device")
            || field("POWER_SUPPLY_PRESENT=") == Some("0")
        {
            continue;
        }
        match field("POWER_SUPPLY_TYPE=") {
            Some("Battery") => {
                battery = true;
                match field("POWER_SUPPLY_STATUS=") {
                    Some("Charging") => return false,
                    Some("Discharging") => discharging = true,
                    _ => {}
                }
            }
            Some(kind) if kind == "Mains" || kind == "Wireless" || kind.starts_with("USB") => {
                match field("POWER_SUPPLY_ONLINE=") {
                    Some("1" | "2") => return false,
                    Some("0") => offline = true,
                    _ => {}
                }
            }
            _ => {}
        }
    }
    battery && (discharging || offline)
}

#[cfg(target_os = "windows")]
pub(crate) async fn detect() -> Option<bool> {
    #[repr(C)]
    #[derive(Default)]
    struct SystemPowerStatus {
        ac_line_status: u8,
        battery_flag: u8,
        _battery_life_percent: u8,
        _system_status_flag: u8,
        _battery_life_time: u32,
        _battery_full_life_time: u32,
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetSystemPowerStatus(status: *mut SystemPowerStatus) -> i32;
    }
    const _: () = assert!(std::mem::size_of::<SystemPowerStatus>() == 12);
    let mut status = SystemPowerStatus::default();
    // SAFETY: status is writable SYSTEM_POWER_STATUS storage for this
    // synchronous call. The API does not retain a pointer to the buffer.
    if unsafe { GetSystemPowerStatus(&mut status) } == 0 {
        return None;
    }
    windows_source(status.ac_line_status, status.battery_flag)
}

#[cfg(any(test, target_os = "windows"))]
fn windows_source(ac_line_status: u8, battery_flag: u8) -> Option<bool> {
    match ac_line_status {
        0 => Some(battery_flag != 128), // 128 = no system battery
        1 => Some(false),
        _ => None,
    }
}

#[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
pub(crate) async fn detect() -> Option<bool> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn mac_uses_source_instead_of_battery_presence() {
        assert_eq!(
            mac_source("Now drawing from 'Battery Power'\n -InternalBattery"),
            Some(true)
        );
        assert_eq!(
            mac_source("Now drawing from 'AC Power'\n -InternalBattery; not charging"),
            Some(false)
        );
        assert_eq!(mac_source(""), None);
    }
    #[test]
    fn linux_handles_docks_peripherals_and_multiple_batteries() {
        let battery = "POWER_SUPPLY_TYPE=Battery\nPOWER_SUPPLY_STATUS=Discharging\n";
        let dock = "POWER_SUPPLY_TYPE=USB_PD\nPOWER_SUPPLY_ONLINE=1\n";
        let mains = "POWER_SUPPLY_TYPE=Mains\nPOWER_SUPPLY_ONLINE=0\n";
        let full = "POWER_SUPPLY_TYPE=Battery\nPOWER_SUPPLY_STATUS=Full\n";
        assert!(linux_battery([battery]));
        assert!(linux_battery([full, mains]));
        assert!(!linux_battery([battery, mains, dock]));
        assert!(!linux_battery([mains]));
        assert!(!linux_battery([format!(
            "{battery}POWER_SUPPLY_SCOPE=Device"
        )]));
        assert!(!linux_battery([format!("{battery}POWER_SUPPLY_PRESENT=0")]));
        assert!(!linux_battery([
            battery,
            "POWER_SUPPLY_TYPE=Battery\nPOWER_SUPPLY_STATUS=Charging"
        ]));
    }
    #[test]
    fn windows_distinguishes_offline_from_unknown_and_absent() {
        assert_eq!(windows_source(0, 1), Some(true));
        assert_eq!(windows_source(1, 8), Some(false));
        assert_eq!(windows_source(0, 128), Some(false));
        assert_eq!(windows_source(255, 255), None);
    }
}
