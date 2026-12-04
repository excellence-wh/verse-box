use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager};

use crate::domain::instance::{
    GameInstance, InstalledContent, InstanceStore, validate_loader, validate_name, validate_version,
};
use crate::error::AppError;

pub fn list(app: &AppHandle) -> Result<InstanceStore, AppError> {
    load(app)
}

pub fn create(
    app: &AppHandle,
    name: &str,
    minecraft_version: &str,
    loader: &str,
) -> Result<InstanceStore, AppError> {
    let name = name.trim();
    let minecraft_version = minecraft_version.trim();

    validate_name(name).map_err(|message| AppError::new("INVALID_INSTANCE_NAME", message))?;
    validate_version(minecraft_version)
        .map_err(|message| AppError::new("INVALID_VERSION", message))?;
    validate_loader(loader).map_err(|message| AppError::new("INVALID_LOADER", message))?;

    let mut store = load(app)?;

    if store
        .instances
        .iter()
        .any(|instance| instance.name.eq_ignore_ascii_case(name))
    {
        return Err(AppError::new(
            "INSTANCE_EXISTS",
            "An instance with this name already exists.",
        ));
    }

    let id = uuid::Uuid::new_v4().to_string();
    let directory = instance_root(app)?.join(&id);
    fs::create_dir_all(&directory)
        .map_err(|error| AppError::new("INSTANCE_DIRECTORY", error.to_string()))?;

    let instance = GameInstance {
        id: id.clone(),
        name: name.to_string(),
        minecraft_version: minecraft_version.to_string(),
        loader: loader.to_string(),
        directory: directory.to_string_lossy().to_string(),
        created_at: now_millis(),
        last_played_at: None,
        installed: false,
        installed_at: None,
        installed_content: Vec::new(),
    };

    store.active_instance_id = Some(id);
    store.instances.push(instance);
    save(app, &store)?;

    Ok(store)
}

pub fn remove(app: &AppHandle, instance_id: &str) -> Result<InstanceStore, AppError> {
    let mut store = load(app)?;
    let previous_len = store.instances.len();
    store
        .instances
        .retain(|instance| instance.id != instance_id);

    if store.instances.len() == previous_len {
        return Err(AppError::new("INSTANCE_NOT_FOUND", "Instance not found."));
    }

    if store.active_instance_id.as_deref() == Some(instance_id) {
        store.active_instance_id = store.instances.first().map(|instance| instance.id.clone());
    }

    save(app, &store)?;

    Ok(store)
}

pub fn set_active(app: &AppHandle, instance_id: Option<&str>) -> Result<InstanceStore, AppError> {
    let mut store = load(app)?;

    if let Some(instance_id) = instance_id
        && !store
            .instances
            .iter()
            .any(|instance| instance.id == instance_id)
    {
        return Err(AppError::new("INSTANCE_NOT_FOUND", "Instance not found."));
    }

    store.active_instance_id = instance_id.map(str::to_string);
    save(app, &store)?;

    Ok(store)
}

pub fn get(app: &AppHandle, instance_id: &str) -> Result<GameInstance, AppError> {
    let store = load(app)?;
    store
        .instances
        .into_iter()
        .find(|instance| instance.id == instance_id)
        .ok_or_else(|| AppError::new("INSTANCE_NOT_FOUND", "Instance not found."))
}

pub fn resolve_directory(app: &AppHandle, instance: &GameInstance) -> Result<PathBuf, AppError> {
    let directory = if instance.directory.trim().is_empty() {
        instance_root(app)?.join(&instance.id)
    } else {
        PathBuf::from(&instance.directory)
    };

    fs::create_dir_all(&directory)
        .map_err(|error| AppError::new("INSTANCE_DIRECTORY", error.to_string()))?;

    Ok(directory)
}

pub fn mark_installed(app: &AppHandle, instance_id: &str) -> Result<InstanceStore, AppError> {
    let mut store = load(app)?;
    let instance = store
        .instances
        .iter_mut()
        .find(|instance| instance.id == instance_id)
        .ok_or_else(|| AppError::new("INSTANCE_NOT_FOUND", "Instance not found."))?;

    instance.installed = true;
    instance.installed_at = Some(now_millis());
    save(app, &store)?;

    Ok(store)
}

pub fn touch_played(app: &AppHandle, instance_id: &str) -> Result<(), AppError> {
    let mut store = load(app)?;
    let instance = store
        .instances
        .iter_mut()
        .find(|instance| instance.id == instance_id)
        .ok_or_else(|| AppError::new("INSTANCE_NOT_FOUND", "Instance not found."))?;

    instance.last_played_at = Some(now_millis());
    save(app, &store)
}

pub fn record_content(
    app: &AppHandle,
    instance_id: &str,
    content: InstalledContent,
) -> Result<InstanceStore, AppError> {
    let mut store = load(app)?;
    let instance = store
        .instances
        .iter_mut()
        .find(|instance| instance.id == instance_id)
        .ok_or_else(|| AppError::new("INSTANCE_NOT_FOUND", "Instance not found."))?;

    instance
        .installed_content
        .retain(|entry| entry.version_id != content.version_id);
    instance.installed_content.push(content);
    save(app, &store)?;

    Ok(store)
}

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_data_dir()
        .map_err(|error| AppError::new("INSTANCES_PATH", error.to_string()))
}

fn instance_root(app: &AppHandle) -> Result<PathBuf, AppError> {
    let directory = app_data_dir(app)?.join("instances");
    fs::create_dir_all(&directory)
        .map_err(|error| AppError::new("INSTANCES_PATH", error.to_string()))?;
    Ok(directory)
}

fn store_path(app: &AppHandle) -> Result<PathBuf, AppError> {
    Ok(app_data_dir(app)?.join("instances.json"))
}

fn load(app: &AppHandle) -> Result<InstanceStore, AppError> {
    let path = store_path(app)?;
    let contents = match fs::read_to_string(&path) {
        Ok(contents) => contents,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Ok(InstanceStore::default());
        }
        Err(error) => return Err(AppError::new("INSTANCES_READ", error.to_string())),
    };

    serde_json::from_str(&contents)
        .map_err(|error| AppError::new("INSTANCES_CORRUPT", error.to_string()))
}

fn save(app: &AppHandle, store: &InstanceStore) -> Result<(), AppError> {
    let path = store_path(app)?;
    let contents = serde_json::to_string_pretty(store)
        .map_err(|error| AppError::new("INSTANCES_SERIALIZE", error.to_string()))?;

    write_file(&path, &contents)
}

fn write_file(path: &Path, contents: &str) -> Result<(), AppError> {
    fs::write(path, contents).map_err(|error| AppError::new("INSTANCES_WRITE", error.to_string()))
}

fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or_default()
}
