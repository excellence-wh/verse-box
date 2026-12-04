use tauri::{AppHandle, State};

use crate::domain::instance::InstanceStore;
use crate::error::AppError;
use crate::infra::http;
use crate::services::{install, launch, versions};
use crate::state::AppState;

#[tauri::command]
pub async fn install_instance(
    app: AppHandle,
    instance_id: String,
) -> Result<InstanceStore, AppError> {
    let task_app = app.clone();
    tauri::async_runtime::spawn_blocking(move || install::install(&task_app, &instance_id))
        .await
        .map_err(|error| AppError::new("INSTALL_TASK", error.to_string()))?
}

#[tauri::command]
pub fn launch_instance(
    app: AppHandle,
    state: State<'_, AppState>,
    instance_id: String,
) -> Result<u32, AppError> {
    launch::launch(&app, &state, &instance_id)
}

#[tauri::command]
pub async fn list_minecraft_versions() -> Result<Vec<String>, AppError> {
    tauri::async_runtime::spawn_blocking(|| {
        let client = http::create_client()?;
        versions::list_releases(&client)
    })
    .await
    .map_err(|error| AppError::new("VERSION_TASK", error.to_string()))?
}
