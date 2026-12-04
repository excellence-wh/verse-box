use crate::domain::version::{VersionDetails, VersionManifest};
use crate::error::AppError;

const MANIFEST_URL: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

pub fn fetch_version(
    client: &reqwest::blocking::Client,
    version_id: &str,
) -> Result<(VersionDetails, String), AppError> {
    let manifest: VersionManifest = client
        .get(MANIFEST_URL)
        .send()
        .map_err(|error| AppError::new("VERSION_MANIFEST", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("VERSION_MANIFEST", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("VERSION_MANIFEST", error.to_string()))?;

    let summary = manifest
        .versions
        .iter()
        .find(|version| version.id == version_id)
        .ok_or_else(|| {
            AppError::new(
                "VERSION_NOT_FOUND",
                format!("Minecraft version {version_id} was not found."),
            )
        })?;

    let raw = client
        .get(&summary.url)
        .send()
        .map_err(|error| AppError::new("VERSION_DETAILS", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("VERSION_DETAILS", error.to_string()))?
        .text()
        .map_err(|error| AppError::new("VERSION_DETAILS", error.to_string()))?;

    let details = serde_json::from_str(&raw)
        .map_err(|error| AppError::new("VERSION_DETAILS", error.to_string()))?;

    Ok((details, raw))
}

pub fn list_releases(client: &reqwest::blocking::Client) -> Result<Vec<String>, AppError> {
    let manifest: VersionManifest = client
        .get(MANIFEST_URL)
        .send()
        .map_err(|error| AppError::new("VERSION_MANIFEST", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("VERSION_MANIFEST", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("VERSION_MANIFEST", error.to_string()))?;

    Ok(manifest
        .versions
        .into_iter()
        .filter(|version| version.version_type == "release")
        .map(|version| version.id)
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore = "requires network access to Mojang"]
    fn fetches_a_real_version() {
        let client = crate::infra::http::create_client().expect("client");
        let (version, raw) = fetch_version(&client, "1.21.4").expect("version");

        assert_eq!(version.id, "1.21.4");
        assert!(!version.main_class.is_empty());
        assert!(!version.libraries.is_empty());
        assert!(!raw.is_empty());
    }

    #[test]
    #[ignore = "requires network access to Mojang"]
    fn lists_real_releases() {
        let client = crate::infra::http::create_client().expect("client");
        let versions = list_releases(&client).expect("versions");

        assert!(versions.iter().any(|version| version == "1.21.4"));
        assert!(versions.len() > 100);
    }
}
