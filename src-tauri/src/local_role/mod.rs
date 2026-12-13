//! Optional, user-supplied local sprite sheet. The application ID stays unchanged:
//! %APPDATA%\app.lancompanion.beta3preview\local-roles\primary on Windows.
//! Tests pass a temporary root directly and never inspect an installed profile.
mod pack;

use tauri::{ipc::Response, Manager, WebviewWindow};

async fn load<T: Send + 'static>(
    window: WebviewWindow,
    read: fn(&std::path::Path) -> Result<T, &'static str>,
) -> Result<T, &'static str> {
    if !pack::allowed(window.label()) {
        return Err("local_role_forbidden");
    }
    let root = window.path().app_data_dir().map_err(|_| "local_role_unavailable")?;
    tauri::async_runtime::spawn_blocking(move || read(&root))
        .await
        .map_err(|_| "local_role_unavailable")?
}

#[tauri::command]
pub async fn local_role_manifest(window: WebviewWindow) -> Result<Option<serde_json::Value>, &'static str> {
    load(window, pack::manifest).await
}

#[tauri::command]
pub async fn local_role_sheet(window: WebviewWindow) -> Result<Response, &'static str> {
    load(window, pack::sheet).await.map(Response::new)
}
