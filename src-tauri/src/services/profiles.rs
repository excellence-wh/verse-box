use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager};

use crate::domain::profile::{OfflineProfile, ProfileStore, offline_uuid, validate_username};
use crate::error::AppError;

pub fn list(app: &AppHandle) -> Result<ProfileStore, AppError> {
    load(app)
}

pub fn add_offline(app: &AppHandle, username: &str) -> Result<ProfileStore, AppError> {
    let username = username.trim();
    validate_username(username).map_err(|message| AppError::new("INVALID_USERNAME", message))?;

    let mut store = load(app)?;

    if store
        .profiles
        .iter()
        .any(|profile| profile.username.eq_ignore_ascii_case(username))
    {
        return Err(AppError::new(
            "PROFILE_EXISTS",
            "This username is already saved.",
        ));
    }

    let uuid = offline_uuid(username);
    let profile = OfflineProfile {
        id: uuid.clone(),
        username: username.to_string(),
        uuid,
        created_at: now_millis(),
    };

    store.active_profile_id = Some(profile.id.clone());
    store.profiles.push(profile);
    save(app, &store)?;

    Ok(store)
}

pub fn remove(app: &AppHandle, profile_id: &str) -> Result<ProfileStore, AppError> {
    let mut store = load(app)?;
    let previous_len = store.profiles.len();
    store.profiles.retain(|profile| profile.id != profile_id);

    if store.profiles.len() == previous_len {
        return Err(AppError::new("PROFILE_NOT_FOUND", "Profile not found."));
    }

    if store.active_profile_id.as_deref() == Some(profile_id) {
        store.active_profile_id = store.profiles.first().map(|profile| profile.id.clone());
    }

    save(app, &store)?;

    Ok(store)
}

pub fn set_active(app: &AppHandle, profile_id: Option<&str>) -> Result<ProfileStore, AppError> {
    let mut store = load(app)?;

    if let Some(profile_id) = profile_id
        && !store
            .profiles
            .iter()
            .any(|profile| profile.id == profile_id)
    {
        return Err(AppError::new("PROFILE_NOT_FOUND", "Profile not found."));
    }

    store.active_profile_id = profile_id.map(str::to_string);
    save(app, &store)?;

    Ok(store)
}

fn store_path(app: &AppHandle) -> Result<PathBuf, AppError> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| AppError::new("PROFILES_PATH", error.to_string()))?;

    fs::create_dir_all(&directory)
        .map_err(|error| AppError::new("PROFILES_PATH", error.to_string()))?;

    Ok(directory.join("profiles.json"))
}

fn load(app: &AppHandle) -> Result<ProfileStore, AppError> {
    let path = store_path(app)?;
    let contents = match fs::read_to_string(&path) {
        Ok(contents) => contents,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Ok(ProfileStore::default());
        }
        Err(error) => return Err(AppError::new("PROFILES_READ", error.to_string())),
    };

    serde_json::from_str(&contents)
        .map_err(|error| AppError::new("PROFILES_CORRUPT", error.to_string()))
}

fn save(app: &AppHandle, store: &ProfileStore) -> Result<(), AppError> {
    let path = store_path(app)?;
    let contents = serde_json::to_string_pretty(store)
        .map_err(|error| AppError::new("PROFILES_SERIALIZE", error.to_string()))?;

    fs::write(path, contents).map_err(|error| AppError::new("PROFILES_WRITE", error.to_string()))
}

fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or_default()
}
