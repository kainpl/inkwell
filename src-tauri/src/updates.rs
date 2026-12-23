use tauri::{AppHandle, State};

/// A portable copy has no installer, so it only announces new versions.
pub struct Portable(pub bool);

#[tauri::command]
pub fn is_portable(portable: State<Portable>) -> bool {
    portable.0
}

// Unlike a restart on the main thread, a request also releases the single-instance
// lock. Otherwise the new process would hand over to this one and exit.
#[tauri::command]
pub fn restart(app: AppHandle) {
    app.request_restart();
}
