use std::fs;
use std::path::{Component, Path, PathBuf};

use serde_json::Value;
use tauri::{AppHandle, Manager};

use crate::error::AppError;
use crate::infra::http;

const ALL_RUNTIMES_URL: &str = "https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json";

pub fn ensure_runtime(app: &AppHandle, component: &str) -> Result<PathBuf, AppError> {
    let root = runtime_root(app)?.join(component);
    let java = java_binary(&root);

    if java.exists() {
        return Ok(java);
    }

    let client = http::create_client()?;
    let runtimes: Value = client
        .get(ALL_RUNTIMES_URL)
        .send()
        .map_err(|error| AppError::new("JAVA_RUNTIME", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("JAVA_RUNTIME", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("JAVA_RUNTIME", error.to_string()))?;

    let platform = platform_key();
    let manifest_url = runtimes
        .get(platform)
        .and_then(|platform| platform.get(component))
        .and_then(|entries| entries.get(0))
        .and_then(|entry| entry.get("manifest"))
        .and_then(|manifest| manifest.get("url"))
        .and_then(Value::as_str)
        .ok_or_else(|| {
            AppError::new(
                "JAVA_RUNTIME",
                format!("No Java runtime manifest for {component} on {platform}."),
            )
        })?;

    let manifest: Value = client
        .get(manifest_url)
        .send()
        .map_err(|error| AppError::new("JAVA_RUNTIME", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("JAVA_RUNTIME", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("JAVA_RUNTIME", error.to_string()))?;

    let files = manifest
        .get("files")
        .and_then(Value::as_object)
        .ok_or_else(|| AppError::new("JAVA_RUNTIME", "Runtime manifest has no files."))?;

    for (relative, metadata) in files {
        if metadata.get("type").and_then(Value::as_str) != Some("file") {
            continue;
        }

        let Some(relative_path) = safe_relative_path(relative) else {
            continue;
        };
        let Some(raw) = metadata
            .get("downloads")
            .and_then(|downloads| downloads.get("raw"))
        else {
            continue;
        };
        let Some(url) = raw.get("url").and_then(Value::as_str) else {
            continue;
        };
        let sha1 = raw.get("sha1").and_then(Value::as_str);
        let destination = root.join(&relative_path);

        http::download_file(&client, url, &destination, sha1)?;

        if metadata
            .get("executable")
            .and_then(Value::as_bool)
            .unwrap_or(false)
        {
            make_executable(&destination)?;
        }
    }

    if !java.exists() {
        return Err(AppError::new(
            "JAVA_RUNTIME",
            "Java runtime download did not produce a java executable.",
        ));
    }

    Ok(java)
}

pub fn runtime_path(app: &AppHandle, component: &str) -> Option<PathBuf> {
    let java = java_binary(&runtime_root(app).ok()?.join(component));
    java.exists().then_some(java)
}

fn runtime_root(app: &AppHandle) -> Result<PathBuf, AppError> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| AppError::new("JAVA_RUNTIME", error.to_string()))?
        .join("runtime");
    fs::create_dir_all(&directory)
        .map_err(|error| AppError::new("JAVA_RUNTIME", error.to_string()))?;
    Ok(directory)
}

fn java_binary(root: &Path) -> PathBuf {
    if cfg!(target_os = "windows") {
        root.join("bin").join("java.exe")
    } else {
        root.join("bin").join("java")
    }
}

fn platform_key() -> &'static str {
    if cfg!(target_os = "windows") {
        if cfg!(target_arch = "aarch64") {
            "windows-arm64"
        } else if cfg!(target_arch = "x86") {
            "windows-x86"
        } else {
            "windows-x64"
        }
    } else if cfg!(target_os = "macos") {
        if cfg!(target_arch = "aarch64") {
            "mac-os-arm64"
        } else {
            "mac-os"
        }
    } else if cfg!(target_arch = "x86") {
        "linux-i386"
    } else {
        "linux"
    }
}

fn safe_relative_path(path: &str) -> Option<PathBuf> {
    let path = Path::new(path);

    if path.is_absolute()
        || path
            .components()
            .any(|component| matches!(component, Component::ParentDir | Component::RootDir))
    {
        return None;
    }

    Some(path.to_path_buf())
}

#[cfg(unix)]
fn make_executable(path: &Path) -> Result<(), AppError> {
    use std::os::unix::fs::PermissionsExt;

    let mut permissions = fs::metadata(path)
        .map_err(|error| AppError::new("JAVA_RUNTIME", error.to_string()))?
        .permissions();
    permissions.set_mode(0o755);
    fs::set_permissions(path, permissions)
        .map_err(|error| AppError::new("JAVA_RUNTIME", error.to_string()))
}

#[cfg(not(unix))]
fn make_executable(_path: &Path) -> Result<(), AppError> {
    Ok(())
}
