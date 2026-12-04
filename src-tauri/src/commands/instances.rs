use tauri::AppHandle;

use crate::domain::instance::InstanceStore;
use crate::error::AppError;
use crate::services::instances;

#[tauri::command]
pub fn list_instances(app: AppHandle) -> Result<InstanceStore, AppError> {
    instances::list(&app)
}

#[tauri::command]
pub fn create_instance(
    app: AppHandle,
    name: String,
    minecraft_version: String,
    loader: String,
) -> Result<InstanceStore, AppError> {
    instances::create(&app, &name, &minecraft_version, &loader)
}

#[tauri::command]
pub fn remove_instance(app: AppHandle, instance_id: String) -> Result<InstanceStore, AppError> {
    instances::remove(&app, &instance_id)
}

#[tauri::command]
pub fn set_active_instance(
    app: AppHandle,
    instance_id: Option<String>,
) -> Result<InstanceStore, AppError> {
    instances::set_active(&app, instance_id.as_deref())
}
