use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager};

use base64::{Engine, engine::general_purpose::STANDARD};

use crate::domain::profile::{
    OfflineProfile, ProfileSkin, ProfileStore, offline_uuid, validate_username,
};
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
        skins: Vec::new(),
        active_skin_id: None,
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

pub fn save_skin(
    app: &AppHandle,
    profile_id: &str,
    name: &str,
    model: &str,
    data_base64: &str,
    source: &str,
) -> Result<ProfileStore, AppError> {
    let bytes = STANDARD
        .decode(data_base64)
        .map_err(|error| AppError::new("SKIN_DATA", error.to_string()))?;
    validate_skin_png(&bytes)?;

    if model != "classic" && model != "slim" {
        return Err(AppError::new("SKIN_MODEL", "Unsupported skin model."));
    }

    if source != "local" && source != "mineskin" {
        return Err(AppError::new("SKIN_SOURCE", "Unsupported skin source."));
    }

    let name = name.trim();
    let name = if name.is_empty() { "Skin" } else { name };
    if name.chars().count() > 32 {
        return Err(AppError::new(
            "SKIN_NAME",
            "Skin name must be 32 characters or fewer.",
        ));
    }

    let mut store = load(app)?;
    let profile = store
        .profiles
        .iter_mut()
        .find(|profile| profile.id == profile_id)
        .ok_or_else(|| AppError::new("PROFILE_NOT_FOUND", "Profile not found."))?;

    let skin_id = uuid::Uuid::new_v4().to_string();
    let file_name = format!("{skin_id}.png");
    let directory = skin_directory(app, profile_id)?;
    fs::create_dir_all(&directory)
        .map_err(|error| AppError::new("SKIN_PATH", error.to_string()))?;
    fs::write(directory.join(&file_name), bytes)
        .map_err(|error| AppError::new("SKIN_WRITE", error.to_string()))?;

    let skin = ProfileSkin {
        id: skin_id.clone(),
        name: name.to_string(),
        file_name,
        model: model.to_string(),
        source: source.to_string(),
        created_at: now_millis(),
    };

    profile.skins.push(skin);
    profile.active_skin_id = Some(skin_id);
    save(app, &store)?;

    Ok(store)
}

pub fn read_skin(app: &AppHandle, profile_id: &str, skin_id: &str) -> Result<String, AppError> {
    let store = load(app)?;
    let profile = store
        .profiles
        .iter()
        .find(|profile| profile.id == profile_id)
        .ok_or_else(|| AppError::new("PROFILE_NOT_FOUND", "Profile not found."))?;
    let skin = profile
        .skins
        .iter()
        .find(|skin| skin.id == skin_id)
        .ok_or_else(|| AppError::new("SKIN_NOT_FOUND", "Skin not found."))?;
    let bytes = fs::read(skin_directory(app, profile_id)?.join(&skin.file_name))
        .map_err(|error| AppError::new("SKIN_READ", error.to_string()))?;

    Ok(STANDARD.encode(bytes))
}

pub fn set_active_skin(
    app: &AppHandle,
    profile_id: &str,
    skin_id: &str,
) -> Result<ProfileStore, AppError> {
    let mut store = load(app)?;
    let profile = store
        .profiles
        .iter_mut()
        .find(|profile| profile.id == profile_id)
        .ok_or_else(|| AppError::new("PROFILE_NOT_FOUND", "Profile not found."))?;

    if !profile.skins.iter().any(|skin| skin.id == skin_id) {
        return Err(AppError::new("SKIN_NOT_FOUND", "Skin not found."));
    }

    profile.active_skin_id = Some(skin_id.to_string());
    save(app, &store)?;

    Ok(store)
}

pub fn delete_skin(
    app: &AppHandle,
    profile_id: &str,
    skin_id: &str,
) -> Result<ProfileStore, AppError> {
    let mut store = load(app)?;
    let profile = store
        .profiles
        .iter_mut()
        .find(|profile| profile.id == profile_id)
        .ok_or_else(|| AppError::new("PROFILE_NOT_FOUND", "Profile not found."))?;
    let skin = profile
        .skins
        .iter()
        .find(|skin| skin.id == skin_id)
        .cloned()
        .ok_or_else(|| AppError::new("SKIN_NOT_FOUND", "Skin not found."))?;

    let path = skin_directory(app, profile_id)?.join(&skin.file_name);
    let _ = fs::remove_file(path);
    profile.skins.retain(|skin| skin.id != skin_id);
    if profile.active_skin_id.as_deref() == Some(skin_id) {
        profile.active_skin_id = profile.skins.first().map(|skin| skin.id.clone());
    }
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

fn skin_directory(app: &AppHandle, profile_id: &str) -> Result<PathBuf, AppError> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| AppError::new("SKIN_PATH", error.to_string()))?
        .join("skins")
        .join(profile_id);
    Ok(directory)
}

pub(crate) fn validate_skin_png(bytes: &[u8]) -> Result<(), AppError> {
    const PNG_SIGNATURE: [u8; 8] = [137, 80, 78, 71, 13, 10, 26, 10];

    if bytes.len() < 24 || bytes[..8] != PNG_SIGNATURE {
        return Err(AppError::new("SKIN_FORMAT", "Skin must be a PNG file."));
    }

    let width = u32::from_be_bytes(bytes[16..20].try_into().unwrap_or_default());
    let height = u32::from_be_bytes(bytes[20..24].try_into().unwrap_or_default());

    if !((width == 64 && height == 64) || (width == 64 && height == 32)) {
        return Err(AppError::new(
            "SKIN_DIMENSIONS",
            "Skin must be 64x64 or 64x32 pixels.",
        ));
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn png_header(width: u32, height: u32) -> Vec<u8> {
        let mut bytes = vec![0u8; 24];
        bytes[..8].copy_from_slice(&[137, 80, 78, 71, 13, 10, 26, 10]);
        bytes[16..20].copy_from_slice(&width.to_be_bytes());
        bytes[20..24].copy_from_slice(&height.to_be_bytes());
        bytes
    }

    #[test]
    fn validates_skin_dimensions() {
        assert!(validate_skin_png(&png_header(64, 64)).is_ok());
        assert!(validate_skin_png(&png_header(64, 32)).is_ok());
        assert!(validate_skin_png(&png_header(32, 32)).is_err());
        assert!(validate_skin_png(b"not a png").is_err());
    }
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
