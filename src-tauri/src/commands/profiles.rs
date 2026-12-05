use tauri::AppHandle;

use crate::domain::profile::ProfileStore;
use crate::error::AppError;
use crate::services::profiles;

#[tauri::command]
pub fn list_profiles(app: AppHandle) -> Result<ProfileStore, AppError> {
    profiles::list(&app)
}

#[tauri::command]
pub fn add_offline_profile(app: AppHandle, username: String) -> Result<ProfileStore, AppError> {
    profiles::add_offline(&app, &username)
}

#[tauri::command]
pub fn remove_profile(app: AppHandle, profile_id: String) -> Result<ProfileStore, AppError> {
    profiles::remove(&app, &profile_id)
}

#[tauri::command]
pub fn set_active_profile(
    app: AppHandle,
    profile_id: Option<String>,
) -> Result<ProfileStore, AppError> {
    profiles::set_active(&app, profile_id.as_deref())
}

#[tauri::command]
pub fn save_profile_skin(
    app: AppHandle,
    profile_id: String,
    name: String,
    model: String,
    data: String,
    source: Option<String>,
) -> Result<ProfileStore, AppError> {
    profiles::save_skin(
        &app,
        &profile_id,
        &name,
        &model,
        &data,
        source.as_deref().unwrap_or("local"),
    )
}

#[tauri::command]
pub fn read_profile_skin(
    app: AppHandle,
    profile_id: String,
    skin_id: String,
) -> Result<String, AppError> {
    profiles::read_skin(&app, &profile_id, &skin_id)
}

#[tauri::command]
pub fn set_active_profile_skin(
    app: AppHandle,
    profile_id: String,
    skin_id: String,
) -> Result<ProfileStore, AppError> {
    profiles::set_active_skin(&app, &profile_id, &skin_id)
}

#[tauri::command]
pub fn delete_profile_skin(
    app: AppHandle,
    profile_id: String,
    skin_id: String,
) -> Result<ProfileStore, AppError> {
    profiles::delete_skin(&app, &profile_id, &skin_id)
}
