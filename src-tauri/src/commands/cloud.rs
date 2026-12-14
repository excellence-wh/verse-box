use tauri::AppHandle;

use crate::domain::cloud::{
    CloudConfig, CloudSettings, GithubConnection, LocalWorld, RemoteBackup, RestoredWorld,
    UploadResult,
};
use crate::error::AppError;
use crate::services::cloud;

fn task_error(error: impl std::fmt::Display) -> AppError {
    AppError::new("CLOUD_TASK", error.to_string())
}

#[tauri::command]
pub fn get_cloud_settings(app: AppHandle) -> Result<CloudSettings, AppError> {
    cloud::settings(&app)
}

#[tauri::command]
pub fn save_cloud_config(app: AppHandle, config: CloudConfig) -> Result<CloudSettings, AppError> {
    cloud::save_config(&app, config)
}

#[tauri::command]
pub fn save_github_token(app: AppHandle, token: String) -> Result<CloudSettings, AppError> {
    cloud::save_token(&app, &token)
}

#[tauri::command]
pub fn clear_github_token(app: AppHandle) -> Result<CloudSettings, AppError> {
    cloud::clear_token(&app)
}

#[tauri::command]
pub async fn test_github_connection(app: AppHandle) -> Result<GithubConnection, AppError> {
    tauri::async_runtime::spawn_blocking(move || cloud::test_connection(&app))
        .await
        .map_err(task_error)?
}

#[tauri::command]
pub async fn list_local_worlds(app: AppHandle) -> Result<Vec<LocalWorld>, AppError> {
    tauri::async_runtime::spawn_blocking(move || cloud::list_local_worlds(&app))
        .await
        .map_err(task_error)?
}

#[tauri::command]
pub async fn list_remote_backups(app: AppHandle) -> Result<Vec<RemoteBackup>, AppError> {
    tauri::async_runtime::spawn_blocking(move || cloud::list_remote_backups(&app))
        .await
        .map_err(task_error)?
}

#[tauri::command]
pub async fn upload_world(
    app: AppHandle,
    instance_id: String,
    world_name: String,
) -> Result<UploadResult, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        cloud::upload_world(&app, &instance_id, &world_name)
    })
    .await
    .map_err(task_error)?
}

#[tauri::command]
pub async fn restore_world(
    app: AppHandle,
    instance_id: String,
    remote_path: String,
) -> Result<RestoredWorld, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        cloud::restore_world(&app, &instance_id, &remote_path)
    })
    .await
    .map_err(task_error)?
}

#[tauri::command]
pub async fn delete_remote_backup(app: AppHandle, remote_path: String) -> Result<(), AppError> {
    tauri::async_runtime::spawn_blocking(move || cloud::delete_remote_backup(&app, &remote_path))
        .await
        .map_err(task_error)?
}
