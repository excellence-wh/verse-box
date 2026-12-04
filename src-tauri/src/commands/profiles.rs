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
