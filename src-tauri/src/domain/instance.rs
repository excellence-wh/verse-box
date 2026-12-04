use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameInstance {
    pub id: String,
    pub name: String,
    pub minecraft_version: String,
    pub loader: String,
    pub directory: String,
    pub created_at: i64,
    pub last_played_at: Option<i64>,
    #[serde(default)]
    pub installed: bool,
    #[serde(default)]
    pub installed_at: Option<i64>,
    #[serde(default)]
    pub installed_content: Vec<InstalledContent>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledContent {
    pub id: String,
    pub project_id: String,
    pub version_id: String,
    pub project_type: String,
    pub name: String,
    pub file_name: String,
    pub installed_at: i64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstanceStore {
    #[serde(default)]
    pub instances: Vec<GameInstance>,
    #[serde(default)]
    pub active_instance_id: Option<String>,
}

pub const LOADERS: [&str; 5] = ["vanilla", "fabric", "forge", "neoforge", "quilt"];

pub fn validate_name(name: &str) -> Result<(), &'static str> {
    let name = name.trim();

    if name.is_empty() {
        return Err("Instance name is required.");
    }

    if name.chars().count() > 32 {
        return Err("Instance name must be 32 characters or fewer.");
    }

    Ok(())
}

pub fn validate_version(version: &str) -> Result<(), &'static str> {
    let version = version.trim();

    if version.is_empty() {
        return Err("Minecraft version is required.");
    }

    if version.chars().count() > 32
        || !version
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || "._+-".contains(character))
    {
        return Err("Minecraft version contains invalid characters.");
    }

    Ok(())
}

pub fn validate_loader(loader: &str) -> Result<(), &'static str> {
    if !LOADERS.contains(&loader) {
        return Err("Unsupported mod loader.");
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_instance_inputs() {
        assert!(validate_name("Survival").is_ok());
        assert!(validate_name("   ").is_err());
        assert!(validate_version("1.21.4").is_ok());
        assert!(validate_version("bad version").is_err());
        assert!(validate_loader("fabric").is_ok());
        assert!(validate_loader("unknown").is_err());
    }
}
