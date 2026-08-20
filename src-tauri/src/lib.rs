mod db;
mod commands;
mod ticker;

use tauri_plugin_sql::{Migration, MigrationKind};

pub fn run() {
    let migrations = vec![Migration {
        version: 1,
        description: "init_schema",
        sql: include_str!("../migrations/0001_init.sql"),
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:animepulse.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            commands::set_monitor_interval_minutes,
            commands::get_app_version,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            // Background ticker: fires a `monitor://tick` event to the
            // frontend on the configured interval, even while the window is
            // minimized (subject to OS power-saving policies). The actual
            // "what to check and how" logic stays in TypeScript
            // (src/services/monitor.ts) so it's unit-testable and so all
            // providers stay in one language.
            ticker::spawn_ticker(handle);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running AnimePulse");
}
