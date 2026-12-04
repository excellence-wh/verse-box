use tauri::AppHandle;

use crate::domain::instance::InstanceStore;
use crate::domain::modrinth::{ModrinthProject, ModrinthSearchResponse, ModrinthVersion};
use crate::error::AppError;
use crate::infra::http;
use crate::services::modrinth;

#[tauri::command]
pub async fn search_marketplace(
    query: String,
    project_type: Option<String>,
    index: String,
    limit: u32,
    offset: u32,
) -> Result<ModrinthSearchResponse, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        let client = http::create_client()?;
        modrinth::search(
            &client,
            &query,
            project_type.as_deref(),
            &index,
            limit,
            offset,
        )
    })
    .await
    .map_err(|error| AppError::new("MODRINTH_TASK", error.to_string()))?
}

#[tauri::command]
pub async fn get_marketplace_project(id_or_slug: String) -> Result<ModrinthProject, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        let client = http::create_client()?;
        modrinth::project(&client, &id_or_slug)
    })
    .await
    .map_err(|error| AppError::new("MODRINTH_TASK", error.to_string()))?
}

#[tauri::command]
pub async fn get_marketplace_versions(
    project_id: String,
    game_version: Option<String>,
    loader: Option<String>,
) -> Result<Vec<ModrinthVersion>, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        let client = http::create_client()?;
        modrinth::versions(
            &client,
            &project_id,
            game_version.as_deref(),
            loader.as_deref(),
        )
    })
    .await
    .map_err(|error| AppError::new("MODRINTH_TASK", error.to_string()))?
}

#[tauri::command]
pub async fn install_marketplace_version(
    app: AppHandle,
    instance_id: String,
    version_id: String,
    project_type: String,
) -> Result<InstanceStore, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        modrinth::install(&app, &instance_id, &version_id, &project_type)
    })
    .await
    .map_err(|error| AppError::new("MODRINTH_TASK", error.to_string()))?
}
