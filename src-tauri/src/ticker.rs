use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

use tauri::{AppHandle, Emitter};

// Shared, mutable check interval (in minutes). 0 means "manual only" -> ticker idles.
// Default matches the product spec: 1 hour.
pub static INTERVAL_MINUTES: AtomicU64 = AtomicU64::new(60);

pub fn spawn_ticker(app: AppHandle) {
    let app = Arc::new(app);
    tauri::async_runtime::spawn(async move {
        loop {
            let minutes = INTERVAL_MINUTES.load(Ordering::Relaxed);

            if minutes == 0 {
                // Manual mode: check back periodically in case the user
                // changes the setting, but don't emit tick events.
                tokio::time::sleep(Duration::from_secs(30)).await;
                continue;
            }

            tokio::time::sleep(Duration::from_secs(minutes * 60)).await;

            // Re-check in case the interval changed while we were sleeping.
            if INTERVAL_MINUTES.load(Ordering::Relaxed) == 0 {
                continue;
            }

            if let Err(err) = app.emit("monitor://tick", ()) {
                eprintln!("[ticker] failed to emit monitor tick: {err}");
            }
        }
    });
}
