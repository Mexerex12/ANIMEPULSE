use std::sync::atomic::Ordering;

use crate::ticker::INTERVAL_MINUTES;

/// Called from Settings when the user changes the monitoring interval.
/// `minutes = 0` means manual-only (ticker goes idle).
#[tauri::command]
pub fn set_monitor_interval_minutes(minutes: u64) {
    INTERVAL_MINUTES.store(minutes, Ordering::Relaxed);
}

#[tauri::command]
pub fn get_app_version(app_handle: tauri::AppHandle) -> String {
    app_handle.package_info().version.to_string()
}
