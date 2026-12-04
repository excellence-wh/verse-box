use std::collections::HashMap;
use std::fs::{self, File};
use std::io::copy;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};

use rayon::prelude::*;
use serde::Serialize;
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter};
use zip::ZipArchive;

use crate::domain::instance::InstanceStore;
use crate::domain::version::{AssetIndex, Library, VersionDetails, native_classifier, rules_allow};
use crate::error::AppError;
use crate::infra::http;
use crate::services::{instances, java_runtime, versions};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct InstallProgress {
    instance_id: String,
    stage: String,
    current: usize,
    total: usize,
    message: Option<String>,
}

pub fn install(app: &AppHandle, instance_id: &str) -> Result<InstanceStore, AppError> {
    let instance = instances::get(app, instance_id)?;
    if instance.loader != "vanilla" && instance.loader != "fabric" {
        return Err(AppError::new(
            "LOADER_UNSUPPORTED",
            format!(
                "{} instances are not supported yet. Create a Vanilla instance.",
                instance.loader
            ),
        ));
    }
    let client = http::create_client()?;
    let root = instances::resolve_directory(app, &instance)?;

    emit_progress(app, instance_id, "resolve", 0, 1, None);
    let (version, raw) =
        versions::fetch_version(&client, &instance.minecraft_version).map_err(|error| {
            AppError::new(
                error.code,
                format!(
                    "Could not resolve Minecraft {}: {}",
                    instance.minecraft_version, error.message
                ),
            )
        })?;

    let version_dir = root.join("versions").join(&version.id);
    fs::create_dir_all(&version_dir)
        .map_err(|error| AppError::new("INSTALL_PATH", error.to_string()))?;
    fs::write(version_dir.join(format!("{}.json", version.id)), &raw)
        .map_err(|error| AppError::new("INSTALL_PATH", error.to_string()))?;

    emit_progress(app, instance_id, "client", 0, 1, None);
    let client_jar = version_dir.join(format!("{}.jar", version.id));
    let client_download = version
        .downloads
        .as_ref()
        .and_then(|downloads| downloads.client.as_ref())
        .ok_or_else(|| {
            AppError::new(
                "VERSION_CLIENT",
                format!("Version {} does not provide a client download.", version.id),
            )
        })?;
    http::download_file(
        &client,
        &client_download.url,
        &client_jar,
        client_download.sha1.as_deref(),
    )?;
    emit_progress(app, instance_id, "client", 1, 1, None);

    if let Some(java_version) = &version.java_version
        && !java_version.component.is_empty()
    {
        emit_progress(app, instance_id, "java", 0, 1, None);
        java_runtime::ensure_runtime(app, &java_version.component)?;
        emit_progress(app, instance_id, "java", 1, 1, None);
    }

    install_libraries(app, instance_id, &client, &version, &root)?;
    install_logging(&client, &version, &root)?;
    install_assets(app, instance_id, &client, &version, &root)?;

    if instance.loader == "fabric" {
        install_fabric(app, instance_id, &client, &version, &root, &raw)?;
    }

    emit_progress(app, instance_id, "done", 1, 1, None);
    instances::mark_installed(app, instance_id)
}

fn install_fabric(
    app: &AppHandle,
    instance_id: &str,
    client: &reqwest::blocking::Client,
    version: &VersionDetails,
    root: &Path,
    raw: &str,
) -> Result<(), AppError> {
    let loaders_url = format!(
        "https://meta.fabricmc.net/v2/versions/loader/{}",
        version.id
    );
    let loaders: Value = client
        .get(&loaders_url)
        .send()
        .map_err(|error| AppError::new("FABRIC_META", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("FABRIC_META", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("FABRIC_META", error.to_string()))?;

    let entries = loaders
        .as_array()
        .ok_or_else(|| AppError::new("FABRIC_META", "Invalid Fabric loader list."))?;
    let entry = entries
        .iter()
        .find(|entry| {
            entry
                .pointer("/loader/stable")
                .and_then(Value::as_bool)
                .unwrap_or(false)
        })
        .or_else(|| entries.first())
        .ok_or_else(|| {
            AppError::new(
                "FABRIC_META",
                format!(
                    "No Fabric loader is available for Minecraft {}.",
                    version.id
                ),
            )
        })?;
    let loader_version = entry
        .pointer("/loader/version")
        .and_then(Value::as_str)
        .ok_or_else(|| AppError::new("FABRIC_META", "Fabric loader version is missing."))?;

    let profile_url = format!(
        "https://meta.fabricmc.net/v2/versions/loader/{}/{}/profile/json",
        version.id, loader_version
    );
    let profile: Value = client
        .get(&profile_url)
        .send()
        .map_err(|error| AppError::new("FABRIC_PROFILE", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("FABRIC_PROFILE", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("FABRIC_PROFILE", error.to_string()))?;

    let mut merged: Value = serde_json::from_str(raw)
        .map_err(|error| AppError::new("FABRIC_PROFILE", error.to_string()))?;
    merged["id"] = profile
        .get("id")
        .cloned()
        .unwrap_or_else(|| json!(format!("fabric-{}-{}", loader_version, version.id)));
    merged["mainClass"] = profile
        .get("mainClass")
        .cloned()
        .ok_or_else(|| AppError::new("FABRIC_PROFILE", "Fabric main class is missing."))?;
    if let Some(version_type) = profile.get("type") {
        merged["type"] = version_type.clone();
    }

    let profile_libraries = profile
        .get("libraries")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let libraries_dir = root.join("libraries");
    let total = profile_libraries.len();
    let mut merged_libraries = merged
        .get("libraries")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    for (index, library) in profile_libraries.iter().enumerate() {
        let name = library
            .get("name")
            .and_then(Value::as_str)
            .ok_or_else(|| AppError::new("FABRIC_PROFILE", "Fabric library name is missing."))?;
        let path = library_path(name, None).ok_or_else(|| {
            AppError::new(
                "FABRIC_PROFILE",
                "Fabric library path could not be resolved.",
            )
        })?;
        let base = library
            .get("url")
            .and_then(Value::as_str)
            .unwrap_or("https://maven.fabricmc.net/");
        let url = format!("{}/{}", base.trim_end_matches('/'), path);
        let sha1 = library.get("sha1").and_then(Value::as_str);
        let destination = libraries_dir.join(&path);

        http::download_file(client, &url, &destination, sha1)?;

        merged_libraries.push(json!({
            "name": name,
            "downloads": {
                "artifact": {
                    "path": path,
                    "url": url,
                    "sha1": sha1,
                }
            }
        }));

        emit_progress(
            app,
            instance_id,
            "fabric",
            index + 1,
            total,
            Some(name.to_string()),
        );
    }
    merged["libraries"] = Value::Array(merged_libraries);

    if !merged
        .get("arguments")
        .map(Value::is_object)
        .unwrap_or(false)
    {
        merged["arguments"] = json!({ "game": [], "jvm": [] });
    }
    if let Some(profile_arguments) = profile.get("arguments").and_then(Value::as_object)
        && let Some(merged_arguments) = merged.get_mut("arguments").and_then(Value::as_object_mut)
    {
        for key in ["game", "jvm"] {
            let target = merged_arguments.entry(key).or_insert_with(|| json!([]));
            if let (Some(target), Some(source)) = (
                target.as_array_mut(),
                profile_arguments.get(key).and_then(Value::as_array),
            ) {
                target.extend(source.clone());
            }
        }
    }

    let merged_path = root.join("versions").join(&version.id).join("fabric.json");
    fs::write(
        merged_path,
        serde_json::to_string_pretty(&merged)
            .map_err(|error| AppError::new("FABRIC_PROFILE", error.to_string()))?,
    )
    .map_err(|error| AppError::new("FABRIC_PROFILE", error.to_string()))
}

fn install_libraries(
    app: &AppHandle,
    instance_id: &str,
    client: &reqwest::blocking::Client,
    version: &VersionDetails,
    root: &Path,
) -> Result<(), AppError> {
    let features = HashMap::new();
    let libraries: Vec<&Library> = version
        .libraries
        .iter()
        .filter(|library| rules_allow(&library.rules, &features))
        .collect();
    let total = libraries.len();
    let libraries_dir = root.join("libraries");
    let natives_dir = root.join("natives");
    fs::create_dir_all(&natives_dir)
        .map_err(|error| AppError::new("INSTALL_PATH", error.to_string()))?;

    for (index, library) in libraries.iter().enumerate() {
        if let Some(downloads) = &library.downloads {
            if let Some(artifact) = &downloads.artifact {
                let path = artifact
                    .path
                    .clone()
                    .or_else(|| library_path(&library.name, None))
                    .ok_or_else(|| {
                        AppError::new("INSTALL_PATH", "Library path could not be resolved.")
                    })?;
                let destination = libraries_dir.join(path);
                http::download_file(
                    client,
                    &artifact.url,
                    &destination,
                    artifact.sha1.as_deref(),
                )?;
            }

            if let Some(classifier) = native_classifier(library)
                && let Some(native) = downloads.classifiers.get(&classifier)
            {
                let path = native
                    .path
                    .clone()
                    .or_else(|| library_path(&library.name, Some(&classifier)))
                    .ok_or_else(|| {
                        AppError::new("INSTALL_PATH", "Native path could not be resolved.")
                    })?;
                let destination = libraries_dir.join(path);
                http::download_file(client, &native.url, &destination, native.sha1.as_deref())?;
                extract_natives(&destination, &natives_dir)?;
            }
        }

        emit_progress(
            app,
            instance_id,
            "libraries",
            index + 1,
            total,
            Some(library.name.clone()),
        );
    }

    Ok(())
}

fn install_logging(
    client: &reqwest::blocking::Client,
    version: &VersionDetails,
    root: &Path,
) -> Result<(), AppError> {
    let Some(logging) = &version.logging else {
        return Ok(());
    };
    let Some(client_logging) = &logging.client else {
        return Ok(());
    };

    let destination = root.join("logging").join("client.xml");
    http::download_file(
        client,
        &client_logging.file.url,
        &destination,
        client_logging.file.sha1.as_deref(),
    )
}

fn install_assets(
    app: &AppHandle,
    instance_id: &str,
    client: &reqwest::blocking::Client,
    version: &VersionDetails,
    root: &Path,
) -> Result<(), AppError> {
    let Some(asset_index) = &version.asset_index else {
        return Ok(());
    };

    let index_path = root
        .join("assets")
        .join("indexes")
        .join(format!("{}.json", asset_index.id));
    http::download_file(
        client,
        &asset_index.url,
        &index_path,
        asset_index.sha1.as_deref(),
    )?;

    let contents = fs::read_to_string(&index_path)
        .map_err(|error| AppError::new("ASSETS_INDEX", error.to_string()))?;
    let index: AssetIndex = serde_json::from_str(&contents)
        .map_err(|error| AppError::new("ASSETS_INDEX", error.to_string()))?;

    let total = index.objects.len();
    let done = AtomicUsize::new(0);
    let objects_dir = root.join("assets").join("objects");

    index.objects.par_iter().try_for_each(|(_name, object)| {
        let prefix = object
            .hash
            .get(0..2)
            .ok_or_else(|| AppError::new("ASSETS_INDEX", "Invalid asset hash."))?;
        let destination = objects_dir.join(prefix).join(&object.hash);
        let url = format!(
            "https://resources.download.minecraft.net/{prefix}/{}",
            object.hash
        );
        http::download_file(client, &url, &destination, Some(&object.hash))?;

        let completed = done.fetch_add(1, Ordering::SeqCst) + 1;
        if completed % 100 == 0 || completed == total {
            emit_progress(app, instance_id, "assets", completed, total, None);
        }

        Ok(())
    })
}

fn extract_natives(archive_path: &Path, natives_dir: &Path) -> Result<(), AppError> {
    let file = File::open(archive_path)
        .map_err(|error| AppError::new("NATIVES_OPEN", error.to_string()))?;
    let mut archive =
        ZipArchive::new(file).map_err(|error| AppError::new("NATIVES_OPEN", error.to_string()))?;

    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|error| AppError::new("NATIVES_READ", error.to_string()))?;
        let Some(relative) = entry.enclosed_name() else {
            continue;
        };
        if relative.starts_with("META-INF") {
            continue;
        }

        let destination = natives_dir.join(relative);
        if entry.is_dir() {
            fs::create_dir_all(&destination)
                .map_err(|error| AppError::new("NATIVES_WRITE", error.to_string()))?;
            continue;
        }

        if let Some(parent) = destination.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| AppError::new("NATIVES_WRITE", error.to_string()))?;
        }

        let mut output = File::create(&destination)
            .map_err(|error| AppError::new("NATIVES_WRITE", error.to_string()))?;
        copy(&mut entry, &mut output)
            .map_err(|error| AppError::new("NATIVES_WRITE", error.to_string()))?;
    }

    Ok(())
}

pub fn library_path(name: &str, classifier: Option<&str>) -> Option<String> {
    let parts: Vec<&str> = name.split(':').collect();
    if parts.len() < 3 {
        return None;
    }

    let group = parts[0].replace('.', "/");
    let artifact = parts[1];
    let version = parts[2];
    let classifier = classifier.or_else(|| parts.get(3).copied());
    let file_name = match classifier {
        Some(classifier) => format!("{artifact}-{version}-{classifier}.jar"),
        None => format!("{artifact}-{version}.jar"),
    };

    Some(format!("{group}/{artifact}/{version}/{file_name}"))
}

fn emit_progress(
    app: &AppHandle,
    instance_id: &str,
    stage: &str,
    current: usize,
    total: usize,
    message: Option<String>,
) {
    let _ = app.emit(
        "install://progress",
        InstallProgress {
            instance_id: instance_id.to_string(),
            stage: stage.to_string(),
            current,
            total,
            message,
        },
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_maven_library_paths() {
        assert_eq!(
            library_path("com.mojang:logging:1.2.1", None).as_deref(),
            Some("com/mojang/logging/1.2.1/logging-1.2.1.jar")
        );
        assert_eq!(
            library_path("org.lwjgl:lwjgl:3.3.3", Some("natives-windows")).as_deref(),
            Some("org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-windows.jar")
        );
    }
}
