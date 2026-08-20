// Database access for AnimePulse goes through `tauri-plugin-sql`, which is
// called directly from the TypeScript side (src/db/client.ts) using the
// `@tauri-apps/plugin-sql` JS API. This keeps all query logic in one
// language (TypeScript) and testable there, rather than splitting it
// across an IPC boundary.
//
// This module intentionally stays minimal. If a future feature needs
// native-side database access (e.g. a Rust-only background job querying
// SQLite directly instead of through the plugin), add it here.
