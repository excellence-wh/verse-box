use tauri::AppHandle;

use crate::domain::instance::{InstalledContent, InstanceStore};
use crate::domain::modrinth::{ModrinthProject, ModrinthSearchResponse, ModrinthVersion};
use crate::error::AppError;
use crate::infra::http;
use crate::services::instances;

const API_BASE: &str = "https://api.modrinth.com/v2";

pub fn search(
    client: &reqwest::blocking::Client,
    query: &str,
    project_type: Option<&str>,
    index: &str,
    limit: u32,
    offset: u32,
) -> Result<ModrinthSearchResponse, AppError> {
    let mut request = client.get(format!("{API_BASE}/search")).query(&[
        ("query", query),
        ("index", index),
        ("limit", &limit.to_string()),
        ("offset", &offset.to_string()),
    ]);

    if let Some(project_type) = project_type
        && !project_type.is_empty()
    {
        request = request.query(&[("facets", format!("[[\"project_type:{project_type}\"]]"))]);
    }

    request
        .send()
        .map_err(|error| AppError::new("MODRINTH_SEARCH", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("MODRINTH_SEARCH", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("MODRINTH_SEARCH", error.to_string()))
}

pub fn project(
    client: &reqwest::blocking::Client,
    id_or_slug: &str,
) -> Result<ModrinthProject, AppError> {
    client
        .get(format!("{API_BASE}/project/{id_or_slug}"))
        .send()
        .map_err(|error| AppError::new("MODRINTH_PROJECT", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("MODRINTH_PROJECT", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("MODRINTH_PROJECT", error.to_string()))
}

pub fn versions(
    client: &reqwest::blocking::Client,
    project_id: &str,
    game_version: Option<&str>,
    loader: Option<&str>,
) -> Result<Vec<ModrinthVersion>, AppError> {
    let mut request = client.get(format!("{API_BASE}/project/{project_id}/version"));

    if let Some(game_version) = game_version.filter(|value| !value.is_empty()) {
        request = request.query(&[("game_versions", format!("[\"{game_version}\"]"))]);
    }
    if let Some(loader) = loader.filter(|value| !value.is_empty()) {
        request = request.query(&[("loaders", format!("[\"{loader}\"]"))]);
    }

    request
        .send()
        .map_err(|error| AppError::new("MODRINTH_VERSIONS", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("MODRINTH_VERSIONS", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("MODRINTH_VERSIONS", error.to_string()))
}

pub fn install(
    app: &AppHandle,
    instance_id: &str,
    version_id: &str,
    project_type: &str,
) -> Result<InstanceStore, AppError> {
    let instance = instances::get(app, instance_id)?;
    let root = instances::resolve_directory(app, &instance)?;

    let folder = match project_type {
        "mod" => {
            if instance.loader != "fabric" {
                return Err(AppError::new(
                    "MOD_LOADER_REQUIRED",
                    "Mods require a Fabric instance.",
                ));
            }
            "mods"
        }
        "resourcepack" => "resourcepacks",
        "shader" | "modpack" => {
            return Err(AppError::new(
                "CONTENT_UNSUPPORTED",
                "This content type is not supported yet.",
            ));
        }
        _ => {
            return Err(AppError::new(
                "CONTENT_UNSUPPORTED",
                "Unsupported content type.",
            ));
        }
    };

    let client = http::create_client()?;
    let version: ModrinthVersion = client
        .get(format!("{API_BASE}/version/{version_id}"))
        .send()
        .map_err(|error| AppError::new("MODRINTH_VERSION", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("MODRINTH_VERSION", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("MODRINTH_VERSION", error.to_string()))?;

    let file = version
        .files
        .iter()
        .find(|file| file.primary)
        .or_else(|| version.files.first())
        .ok_or_else(|| AppError::new("MODRINTH_VERSION", "Version has no files."))?;
    let file_name = std::path::Path::new(&file.filename)
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| AppError::new("MODRINTH_VERSION", "Invalid file name."))?;
    let destination = root.join(folder).join(file_name);

    http::download_file(
        &client,
        &file.url,
        &destination,
        file.hashes.sha1.as_deref(),
    )?;

    let content = InstalledContent {
        id: version.id.clone(),
        project_id: version.project_id.clone(),
        version_id: version.id.clone(),
        project_type: project_type.to_string(),
        name: version.name.clone(),
        file_name: file_name.to_string(),
        installed_at: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|duration| duration.as_millis() as i64)
            .unwrap_or_default(),
    };

    instances::record_content(app, instance_id, content)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore = "requires network access to Modrinth"]
    fn searches_and_lists_versions() {
        let client = http::create_client().expect("client");
        let response =
            search(&client, "fabric api", Some("mod"), "downloads", 5, 0).expect("search");
        let project = response.hits.first().expect("project");
        let versions = versions(&client, &project.project_id, Some("1.21.4"), Some("fabric"))
            .expect("versions");

        assert!(!versions.is_empty());
    }
}
