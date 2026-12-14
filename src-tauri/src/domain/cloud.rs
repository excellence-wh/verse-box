use serde::{Deserialize, Serialize};

pub const DEFAULT_BRANCH: &str = "main";
pub const DEFAULT_PATH: &str = "verse-box-worlds";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
#[serde(rename_all = "camelCase")]
pub struct CloudConfig {
    pub owner: String,
    pub repo: String,
    pub branch: String,
    pub path: String,
}

impl Default for CloudConfig {
    fn default() -> Self {
        Self {
            owner: String::new(),
            repo: String::new(),
            branch: DEFAULT_BRANCH.to_string(),
            path: DEFAULT_PATH.to_string(),
        }
    }
}

impl CloudConfig {
    pub fn is_ready(&self) -> bool {
        !self.owner.is_empty() && !self.repo.is_empty() && !self.branch.is_empty()
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CloudSettings {
    pub config: CloudConfig,
    pub token_configured: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GithubConnection {
    pub login: String,
    pub owner: String,
    pub repo: String,
    pub branch: String,
    pub default_branch: String,
    pub private: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalWorld {
    pub instance_id: String,
    pub instance_name: String,
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub modified_at: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteBackup {
    pub name: String,
    pub path: String,
    pub sha: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadResult {
    pub world: LocalWorld,
    pub backup: RemoteBackup,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoredWorld {
    pub instance_id: String,
    pub instance_name: String,
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub modified_at: i64,
}

pub fn normalize_config(config: &CloudConfig) -> Result<CloudConfig, String> {
    let owner = config.owner.trim();
    if !valid_owner(owner) {
        return Err(
            "GitHub owner must be 1-39 letters, numbers or hyphens and cannot start or end with a hyphen."
                .to_string(),
        );
    }

    let repo = config.repo.trim().trim_end_matches(".git");
    if !valid_repo(repo) {
        return Err(
            "Repository name must be 1-100 letters, numbers, dots, hyphens or underscores."
                .to_string(),
        );
    }

    let branch = normalize_branch(&config.branch)?;
    let path = normalize_remote_path(&config.path)?;

    Ok(CloudConfig {
        owner: owner.to_string(),
        repo: repo.to_string(),
        branch,
        path,
    })
}

pub fn validate_world_name(name: &str) -> Result<(), String> {
    if name.is_empty() || name == "." || name == ".." {
        return Err("World name is invalid.".to_string());
    }

    if name.contains('/') || name.contains('\\') {
        return Err("World name cannot contain path separators.".to_string());
    }

    if name.chars().any(char::is_control) {
        return Err("World name contains invalid characters.".to_string());
    }

    if name.chars().count() > 128 {
        return Err("World name must be 128 characters or fewer.".to_string());
    }

    Ok(())
}

fn valid_owner(owner: &str) -> bool {
    !owner.is_empty()
        && owner.len() <= 39
        && owner
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || character == '-')
        && !owner.starts_with('-')
        && !owner.ends_with('-')
}

fn valid_repo(repo: &str) -> bool {
    !repo.is_empty()
        && repo.len() <= 100
        && repo != "."
        && repo != ".."
        && repo.chars().all(|character| {
            character.is_ascii_alphanumeric() || matches!(character, '-' | '_' | '.')
        })
}

fn normalize_branch(raw: &str) -> Result<String, String> {
    let branch = raw.trim();
    let branch = if branch.is_empty() {
        DEFAULT_BRANCH
    } else {
        branch
    };

    if branch.len() > 255
        || branch.starts_with('/')
        || branch.ends_with('/')
        || branch.starts_with('.')
        || branch.ends_with('.')
        || branch.contains("..")
        || branch.contains("//")
        || branch.contains('\\')
        || branch
            .chars()
            .any(|character| character.is_whitespace() || character.is_control())
    {
        return Err("Branch name is invalid.".to_string());
    }

    Ok(branch.to_string())
}

fn normalize_remote_path(raw: &str) -> Result<String, String> {
    let normalised = raw.trim().replace('\\', "/");
    let mut segments: Vec<&str> = Vec::new();

    for segment in normalised.split('/') {
        let segment = segment.trim();
        if segment.is_empty() {
            continue;
        }
        if segment == "." || segment == ".." || segment.chars().any(char::is_control) {
            return Err("Repository folder path is invalid.".to_string());
        }
        segments.push(segment);
    }

    if segments.is_empty() {
        Ok(DEFAULT_PATH.to_string())
    } else {
        Ok(segments.join("/"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_cloud_config() {
        let config = CloudConfig {
            owner: " Excellence-Technology ".to_string(),
            repo: " verse-box.git ".to_string(),
            branch: " ".to_string(),
            path: " /backups/worlds/ ".to_string(),
        };

        let normalized = normalize_config(&config).expect("config should be valid");
        assert_eq!(normalized.owner, "Excellence-Technology");
        assert_eq!(normalized.repo, "verse-box");
        assert_eq!(normalized.branch, DEFAULT_BRANCH);
        assert_eq!(normalized.path, "backups/worlds");
    }

    #[test]
    fn rejects_unsafe_paths_and_names() {
        let config = CloudConfig {
            owner: "owner".to_string(),
            repo: "repo".to_string(),
            branch: "main".to_string(),
            path: "../outside".to_string(),
        };
        assert!(normalize_config(&config).is_err());
        assert!(validate_world_name("../world").is_err());
        assert!(validate_world_name("New World").is_ok());
    }
}
