use std::fs::{self, File};
use std::io::{Cursor, Read, copy};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use base64::{Engine, engine::general_purpose::STANDARD};
use reqwest::blocking::{Client, RequestBuilder, Response};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::domain::cloud::{
    CloudConfig, CloudSettings, GithubConnection, LocalWorld, RemoteBackup, RestoredWorld,
    UploadResult, normalize_config, validate_world_name,
};
use crate::domain::instance::GameInstance;
use crate::error::AppError;
use crate::infra::{http, keychain};
use crate::services::instances;
use crate::state::AppState;

const API_BASE: &str = "https://api.github.com";
const API_VERSION: &str = "2022-11-28";
const MAX_BACKUP_BYTES: u64 = 95 * 1024 * 1024;
const MAX_RESTORE_BYTES: u64 = 2 * 1024 * 1024 * 1024;

#[derive(Deserialize)]
struct GithubRepo {
    #[serde(default)]
    private: bool,
    default_branch: String,
}

#[derive(Deserialize)]
struct GithubUser {
    login: String,
}

#[derive(Deserialize)]
struct GithubContent {
    name: String,
    path: String,
    sha: String,
    #[serde(default)]
    size: u64,
    #[serde(rename = "type")]
    kind: String,
}

#[derive(Deserialize)]
struct GithubPutResponse {
    content: GithubContent,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct CloudProgress {
    instance_id: String,
    world_name: String,
    phase: String,
    message: Option<String>,
}

pub fn settings(app: &AppHandle) -> Result<CloudSettings, AppError> {
    Ok(CloudSettings {
        config: load_config(app)?,
        token_configured: keychain::has_github_token(),
    })
}

pub fn save_config(app: &AppHandle, config: CloudConfig) -> Result<CloudSettings, AppError> {
    let config =
        normalize_config(&config).map_err(|message| AppError::new("CLOUD_CONFIG", message))?;
    write_config(app, &config)?;
    settings(app)
}

pub fn save_token(app: &AppHandle, token: &str) -> Result<CloudSettings, AppError> {
    let token = token.trim();
    if token.is_empty() {
        return Err(AppError::new(
            "CLOUD_TOKEN_EMPTY",
            "GitHub token is required.",
        ));
    }

    keychain::set_github_token(token)?;
    settings(app)
}

pub fn clear_token(app: &AppHandle) -> Result<CloudSettings, AppError> {
    keychain::delete_github_token()?;
    settings(app)
}

pub fn test_connection(app: &AppHandle) -> Result<GithubConnection, AppError> {
    let config = require_config(app)?;
    let token = require_token()?;
    let client = cloud_client()?;

    let repo_url = format!("{API_BASE}/repos/{}/{}", config.owner, config.repo);
    let repo: GithubRepo = send_json(auth(client.get(&repo_url), &token), "read the repository")?;

    let branch_url = format!(
        "{API_BASE}/repos/{}/{}/branches/{}",
        config.owner,
        config.repo,
        encode_segment(&config.branch)
    );
    let branch_response = auth(client.get(&branch_url), &token)
        .send()
        .map_err(|error| {
            AppError::new("GITHUB_NETWORK", format!("Could not reach GitHub: {error}"))
        })?;

    if branch_response.status().as_u16() == 404 {
        return Err(AppError::new(
            "GITHUB_BRANCH",
            format!(
                "Branch '{}' was not found in {}/{}.",
                config.branch, config.owner, config.repo
            ),
        ));
    }
    if !branch_response.status().is_success() {
        return Err(github_failure("check the branch", branch_response));
    }

    let user: GithubUser = send_json(
        auth(client.get(format!("{API_BASE}/user")), &token),
        "read the GitHub account",
    )?;

    Ok(GithubConnection {
        login: user.login,
        owner: config.owner.clone(),
        repo: config.repo.clone(),
        branch: config.branch.clone(),
        default_branch: repo.default_branch,
        private: repo.private,
    })
}

pub fn list_local_worlds(app: &AppHandle) -> Result<Vec<LocalWorld>, AppError> {
    let store = instances::list(app)?;
    let mut worlds = Vec::new();

    for instance in store.instances {
        let saves = instances::resolve_directory(app, &instance)?.join("saves");
        let Ok(entries) = fs::read_dir(&saves) else {
            continue;
        };

        for entry in entries.flatten() {
            let path = entry.path();
            let Ok(file_type) = entry.file_type() else {
                continue;
            };
            if !file_type.is_dir() {
                continue;
            }

            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') || !path.join("level.dat").is_file() {
                continue;
            }

            let (size_bytes, modified_at) = tree_stats(&path);
            worlds.push(LocalWorld {
                instance_id: instance.id.clone(),
                instance_name: instance.name.clone(),
                name,
                path: path.to_string_lossy().to_string(),
                size_bytes,
                modified_at,
            });
        }
    }

    worlds.sort_by_key(|world| std::cmp::Reverse(world.modified_at));
    Ok(worlds)
}

pub fn list_remote_backups(app: &AppHandle) -> Result<Vec<RemoteBackup>, AppError> {
    let config = require_config(app)?;
    let token = require_token()?;
    let client = cloud_client()?;

    let response = auth(client.get(contents_url(&config, &config.path)), &token)
        .query(&[("ref", config.branch.as_str())])
        .send()
        .map_err(|error| {
            AppError::new("GITHUB_NETWORK", format!("Could not reach GitHub: {error}"))
        })?;

    if response.status().as_u16() == 404 {
        return Ok(Vec::new());
    }
    if !response.status().is_success() {
        return Err(github_failure("list backups", response));
    }

    let entries: Vec<GithubContent> = response
        .json()
        .map_err(|error| AppError::new("GITHUB_RESPONSE", error.to_string()))?;

    let mut backups: Vec<RemoteBackup> = entries
        .into_iter()
        .filter(|entry| entry.kind == "file" && entry.name.to_ascii_lowercase().ends_with(".zip"))
        .map(|entry| RemoteBackup {
            name: entry.name,
            path: entry.path,
            sha: entry.sha,
            size_bytes: entry.size,
        })
        .collect();

    backups.sort_by_key(|backup| std::cmp::Reverse(backup_timestamp(&backup.name)));
    Ok(backups)
}

pub fn upload_world(
    app: &AppHandle,
    instance_id: &str,
    world_name: &str,
) -> Result<UploadResult, AppError> {
    let instance = instances::get(app, instance_id)?;
    ensure_instance_not_running(app, instance_id)?;
    validate_world_name(world_name).map_err(|message| AppError::new("WORLD_NAME", message))?;

    let config = require_config(app)?;
    let token = require_token()?;
    let world_path = resolve_world_path(app, &instance, world_name)?;
    if !world_path.join("level.dat").is_file() {
        return Err(AppError::new(
            "WORLD_NOT_FOUND",
            "This folder is not a Minecraft world.",
        ));
    }

    let client = cloud_client()?;
    let zip_path = temp_directory(app)?.join(format!("{}.zip", uuid::Uuid::new_v4()));

    emit_progress(
        app,
        instance_id,
        world_name,
        "zip",
        Some("Compressing world files."),
    );
    if let Err(error) = zip_world(&world_path, world_name, &zip_path) {
        let _ = fs::remove_file(&zip_path);
        return Err(error);
    }

    let size = match fs::metadata(&zip_path) {
        Ok(metadata) => metadata.len(),
        Err(error) => {
            let _ = fs::remove_file(&zip_path);
            return Err(AppError::new("BACKUP_WRITE", error.to_string()));
        }
    };

    if size > MAX_BACKUP_BYTES {
        let _ = fs::remove_file(&zip_path);
        return Err(AppError::new(
            "WORLD_TOO_LARGE",
            format!(
                "This backup is {} MB. The GitHub Contents API accepts files up to 95 MB.",
                size / (1024 * 1024)
            ),
        ));
    }

    let bytes = match fs::read(&zip_path) {
        Ok(bytes) => bytes,
        Err(error) => {
            let _ = fs::remove_file(&zip_path);
            return Err(AppError::new("BACKUP_READ", error.to_string()));
        }
    };
    let _ = fs::remove_file(&zip_path);

    let remote_name = format!(
        "{}--{}--{}.zip",
        slugify(&instance.name),
        slugify(world_name),
        now_millis()
    );
    let remote_path = format!("{}/{}", config.path, remote_name);
    let payload = json!({
        "message": format!("Back up world {} from Verse Box", world_name),
        "content": STANDARD.encode(bytes),
        "branch": config.branch,
    });

    emit_progress(
        app,
        instance_id,
        world_name,
        "upload",
        Some("Uploading to GitHub."),
    );
    let response = auth(client.put(contents_url(&config, &remote_path)), &token)
        .header("Content-Type", "application/json")
        .body(payload.to_string())
        .send()
        .map_err(|error| {
            AppError::new("GITHUB_NETWORK", format!("Could not reach GitHub: {error}"))
        })?;

    if !response.status().is_success() {
        return Err(github_failure("upload the backup", response));
    }

    let put: GithubPutResponse = response
        .json()
        .map_err(|error| AppError::new("GITHUB_RESPONSE", error.to_string()))?;
    let uploaded_size = if put.content.size > 0 {
        put.content.size
    } else {
        size
    };
    let world = local_world(&instance, &world_path);
    let backup = RemoteBackup {
        name: put.content.name,
        path: put.content.path,
        sha: put.content.sha,
        size_bytes: uploaded_size,
    };

    emit_progress(app, instance_id, world_name, "done", None);
    Ok(UploadResult { world, backup })
}

pub fn restore_world(
    app: &AppHandle,
    instance_id: &str,
    remote_path: &str,
) -> Result<RestoredWorld, AppError> {
    let instance = instances::get(app, instance_id)?;
    ensure_instance_not_running(app, instance_id)?;

    let config = require_config(app)?;
    let token = require_token()?;
    let remote_path = validate_remote_backup_path(&config, remote_path)?;
    let client = cloud_client()?;

    let response = auth_raw(client.get(contents_url(&config, &remote_path)), &token)
        .query(&[("ref", config.branch.as_str())])
        .send()
        .map_err(|error| {
            AppError::new("GITHUB_NETWORK", format!("Could not reach GitHub: {error}"))
        })?;

    if !response.status().is_success() {
        return Err(github_failure("download the backup", response));
    }

    let bytes = response
        .bytes()
        .map_err(|error| AppError::new("GITHUB_RESPONSE", error.to_string()))?;
    if bytes.len() as u64 > MAX_RESTORE_BYTES {
        return Err(AppError::new(
            "BACKUP_TOO_LARGE",
            "This backup is too large to restore.",
        ));
    }

    let root = instances::resolve_directory(app, &instance)?;
    let saves = root.join("saves");
    fs::create_dir_all(&saves).map_err(|error| AppError::new("WORLD_PATH", error.to_string()))?;

    let (target, size_bytes, modified_at) = extract_world(&bytes, &saves)?;
    let name = target
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| "Restored world".to_string());

    Ok(RestoredWorld {
        instance_id: instance.id,
        instance_name: instance.name,
        name,
        path: target.to_string_lossy().to_string(),
        size_bytes,
        modified_at,
    })
}

pub fn delete_remote_backup(app: &AppHandle, remote_path: &str) -> Result<(), AppError> {
    let config = require_config(app)?;
    let token = require_token()?;
    let remote_path = validate_remote_backup_path(&config, remote_path)?;
    let client = cloud_client()?;

    let metadata: GithubContent = send_json(
        auth(client.get(contents_url(&config, &remote_path)), &token)
            .query(&[("ref", config.branch.as_str())]),
        "read the backup",
    )?;

    let payload = json!({
        "message": format!("Delete {} from Verse Box cloud storage", metadata.name),
        "sha": metadata.sha,
        "branch": config.branch,
    });

    let response = auth(client.delete(contents_url(&config, &remote_path)), &token)
        .header("Content-Type", "application/json")
        .body(payload.to_string())
        .send()
        .map_err(|error| {
            AppError::new("GITHUB_NETWORK", format!("Could not reach GitHub: {error}"))
        })?;

    if !response.status().is_success() {
        return Err(github_failure("delete the backup", response));
    }

    Ok(())
}

fn load_config(app: &AppHandle) -> Result<CloudConfig, AppError> {
    let path = config_path(app)?;
    let contents = match fs::read_to_string(&path) {
        Ok(contents) => contents,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Ok(CloudConfig::default());
        }
        Err(error) => return Err(AppError::new("CLOUD_CONFIG_READ", error.to_string())),
    };

    let parsed: CloudConfig = serde_json::from_str(&contents)
        .map_err(|error| AppError::new("CLOUD_CONFIG_PARSE", error.to_string()))?;
    normalize_config(&parsed).map_err(|message| AppError::new("CLOUD_CONFIG", message))
}

fn write_config(app: &AppHandle, config: &CloudConfig) -> Result<(), AppError> {
    let path = config_path(app)?;
    let contents = serde_json::to_string_pretty(config)
        .map_err(|error| AppError::new("CLOUD_CONFIG_SERIALIZE", error.to_string()))?;
    fs::write(path, contents)
        .map_err(|error| AppError::new("CLOUD_CONFIG_WRITE", error.to_string()))
}

fn config_path(app: &AppHandle) -> Result<PathBuf, AppError> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| AppError::new("CLOUD_CONFIG_PATH", error.to_string()))?;
    fs::create_dir_all(&directory)
        .map_err(|error| AppError::new("CLOUD_CONFIG_PATH", error.to_string()))?;
    Ok(directory.join("cloud.json"))
}

fn temp_directory(app: &AppHandle) -> Result<PathBuf, AppError> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| AppError::new("CLOUD_TEMP_PATH", error.to_string()))?
        .join("cloud-tmp");
    fs::create_dir_all(&directory)
        .map_err(|error| AppError::new("CLOUD_TEMP_PATH", error.to_string()))?;
    Ok(directory)
}

fn require_config(app: &AppHandle) -> Result<CloudConfig, AppError> {
    let config = load_config(app)?;
    if !config.is_ready() {
        return Err(AppError::new(
            "CLOUD_NOT_CONFIGURED",
            "Configure the GitHub owner and repository first.",
        ));
    }
    Ok(config)
}

fn require_token() -> Result<String, AppError> {
    keychain::get_github_token()?.ok_or_else(|| {
        AppError::new(
            "CLOUD_NO_TOKEN",
            "Save a GitHub token before using cloud storage.",
        )
    })
}

fn cloud_client() -> Result<Client, AppError> {
    http::create_client_with_timeout(300)
}

fn contents_url(config: &CloudConfig, path: &str) -> String {
    let mut url = format!("{API_BASE}/repos/{}/{}/contents", config.owner, config.repo);
    for segment in path.split('/').filter(|segment| !segment.is_empty()) {
        url.push('/');
        url.push_str(&encode_segment(segment));
    }
    url
}

fn encode_segment(value: &str) -> String {
    let mut encoded = String::new();
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => {
                encoded.push(byte as char);
            }
            _ => encoded.push_str(&format!("%{byte:02X}")),
        }
    }
    encoded
}

fn auth(request: RequestBuilder, token: &str) -> RequestBuilder {
    request
        .header("Authorization", format!("Bearer {token}"))
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", API_VERSION)
}

fn auth_raw(request: RequestBuilder, token: &str) -> RequestBuilder {
    request
        .header("Authorization", format!("Bearer {token}"))
        .header("Accept", "application/vnd.github.raw")
        .header("X-GitHub-Api-Version", API_VERSION)
}

fn send_json<T: DeserializeOwned>(request: RequestBuilder, action: &str) -> Result<T, AppError> {
    let response = request.send().map_err(|error| {
        AppError::new("GITHUB_NETWORK", format!("Could not reach GitHub: {error}"))
    })?;

    if !response.status().is_success() {
        return Err(github_failure(action, response));
    }

    response
        .json()
        .map_err(|error| AppError::new("GITHUB_RESPONSE", error.to_string()))
}

fn github_failure(action: &str, response: Response) -> AppError {
    let status = response.status();
    let body = response.text().unwrap_or_default();
    let message = serde_json::from_str::<Value>(&body)
        .ok()
        .and_then(|value| {
            value
                .get("message")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .unwrap_or_else(|| body.trim().to_string());

    let (code, hint) = match status.as_u16() {
        401 => ("GITHUB_AUTH", "The GitHub token is invalid or expired."),
        403 => (
            "GITHUB_FORBIDDEN",
            "The token cannot access this repository or the rate limit was reached.",
        ),
        404 => (
            "GITHUB_NOT_FOUND",
            "The repository, branch or backup was not found. Check the repository name and token permissions.",
        ),
        409 | 422 => (
            "GITHUB_CONFLICT",
            "GitHub rejected the request. The file may already exist or the branch is invalid.",
        ),
        413 => (
            "GITHUB_TOO_LARGE",
            "The backup is too large for the GitHub Contents API.",
        ),
        _ => ("GITHUB_REQUEST", "GitHub returned an error."),
    };

    let details = if message.is_empty() {
        hint.to_string()
    } else {
        format!("{hint} {message}")
    };

    AppError::new(
        code,
        format!("GitHub could not {action} ({}). {details}", status.as_u16()),
    )
}

fn validate_remote_backup_path(config: &CloudConfig, raw: &str) -> Result<String, AppError> {
    let path = raw.trim().replace('\\', "/");
    let prefix = format!("{}/", config.path);

    if !path.starts_with(&prefix)
        || path.len() <= prefix.len()
        || !path.to_ascii_lowercase().ends_with(".zip")
        || path.contains("..")
        || path.starts_with('/')
        || path.chars().any(char::is_control)
    {
        return Err(AppError::new(
            "CLOUD_BACKUP_PATH",
            "Backup path is invalid.",
        ));
    }

    Ok(path)
}

fn ensure_instance_not_running(app: &AppHandle, instance_id: &str) -> Result<(), AppError> {
    let state = app.state::<AppState>();
    let running = state
        .running_instance
        .lock()
        .map_err(|error| AppError::new("GAME_STATE", error.to_string()))?;

    if running.as_deref() == Some(instance_id) {
        return Err(AppError::new(
            "GAME_RUNNING",
            "Stop the running game before backing up or restoring this instance's worlds.",
        ));
    }

    Ok(())
}

fn resolve_world_path(
    app: &AppHandle,
    instance: &GameInstance,
    world_name: &str,
) -> Result<PathBuf, AppError> {
    let root = instances::resolve_directory(app, instance)?;
    let saves = root.join("saves");
    let path = saves.join(world_name);

    let saves = saves
        .canonicalize()
        .map_err(|_| AppError::new("WORLD_NOT_FOUND", "World folder was not found."))?;
    let path = path
        .canonicalize()
        .map_err(|_| AppError::new("WORLD_NOT_FOUND", "World folder was not found."))?;

    if !path.starts_with(&saves) {
        return Err(AppError::new(
            "WORLD_PATH",
            "World path is outside the saves folder.",
        ));
    }

    Ok(path)
}

fn local_world(instance: &GameInstance, path: &Path) -> LocalWorld {
    let (size_bytes, modified_at) = tree_stats(path);
    LocalWorld {
        instance_id: instance.id.clone(),
        instance_name: instance.name.clone(),
        name: path
            .file_name()
            .map(|value| value.to_string_lossy().to_string())
            .unwrap_or_default(),
        path: path.to_string_lossy().to_string(),
        size_bytes,
        modified_at,
    }
}

fn zip_world(world_path: &Path, world_name: &str, destination: &Path) -> Result<(), AppError> {
    let file = File::create(destination)
        .map_err(|error| AppError::new("BACKUP_CREATE", error.to_string()))?;
    let mut archive = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    let root = safe_directory_name(world_name);
    let mut files = Vec::new();

    collect_files(world_path, world_path, &mut files)?;
    files.sort_by(|left, right| left.0.cmp(&right.0));

    for (relative, path) in files {
        archive
            .start_file(format!("{root}/{relative}"), options)
            .map_err(|error| AppError::new("BACKUP_ZIP", error.to_string()))?;
        let mut source =
            File::open(&path).map_err(|error| AppError::new("BACKUP_READ", error.to_string()))?;
        copy(&mut source, &mut archive)
            .map_err(|error| AppError::new("BACKUP_ZIP", error.to_string()))?;
    }

    archive
        .finish()
        .map_err(|error| AppError::new("BACKUP_ZIP", error.to_string()))?;
    Ok(())
}

fn collect_files(
    root: &Path,
    current: &Path,
    files: &mut Vec<(String, PathBuf)>,
) -> Result<(), AppError> {
    let entries =
        fs::read_dir(current).map_err(|error| AppError::new("BACKUP_READ", error.to_string()))?;

    for entry in entries {
        let entry = entry.map_err(|error| AppError::new("BACKUP_READ", error.to_string()))?;
        let file_type = entry
            .file_type()
            .map_err(|error| AppError::new("BACKUP_READ", error.to_string()))?;

        if file_type.is_symlink() {
            continue;
        }

        let path = entry.path();
        if file_type.is_dir() {
            collect_files(root, &path, files)?;
            continue;
        }

        if !file_type.is_file() || entry.file_name().to_string_lossy() == "session.lock" {
            continue;
        }

        let relative = path
            .strip_prefix(root)
            .map_err(|error| AppError::new("BACKUP_PATH", error.to_string()))?
            .to_string_lossy()
            .replace('\\', "/");

        if relative.is_empty() || relative.contains("..") {
            continue;
        }

        files.push((relative, path));
    }

    Ok(())
}

fn extract_world(bytes: &[u8], saves: &Path) -> Result<(PathBuf, u64, i64), AppError> {
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|error| AppError::new("BACKUP_ZIP", error.to_string()))?;
    let mut root_name: Option<String> = None;
    let mut total_size = 0u64;

    for index in 0..archive.len() {
        let entry = archive
            .by_index(index)
            .map_err(|error| AppError::new("BACKUP_ZIP", error.to_string()))?;
        total_size = total_size.saturating_add(entry.size());
        if total_size > MAX_RESTORE_BYTES {
            return Err(AppError::new(
                "BACKUP_TOO_LARGE",
                "This backup is too large to restore.",
            ));
        }
        if is_symlink(&entry) {
            return Err(AppError::new(
                "BACKUP_PATH",
                "Backup contains a symbolic link.",
            ));
        }

        let Some(enclosed) = entry.enclosed_name() else {
            return Err(AppError::new(
                "BACKUP_PATH",
                "Backup contains an unsafe path.",
            ));
        };
        let Some(first) = enclosed.components().next() else {
            continue;
        };
        let first = first.as_os_str().to_string_lossy().to_string();
        if first.is_empty() || first == "." || first == ".." {
            continue;
        }

        match &root_name {
            None => root_name = Some(first),
            Some(existing) if existing != &first => {
                return Err(AppError::new(
                    "BACKUP_LAYOUT",
                    "Backup contains files outside its world folder.",
                ));
            }
            _ => {}
        }
    }

    let root_name = root_name
        .ok_or_else(|| AppError::new("BACKUP_EMPTY", "Backup does not contain any files."))?;
    let target = unique_target(saves, &safe_directory_name(&root_name));
    fs::create_dir_all(&target).map_err(|error| AppError::new("WORLD_PATH", error.to_string()))?;

    if let Err(error) = extract_entries(&mut archive, &root_name, &target) {
        let _ = fs::remove_dir_all(&target);
        return Err(error);
    }

    let (size_bytes, modified_at) = tree_stats(&target);
    Ok((target, size_bytes, modified_at))
}

fn extract_entries(
    archive: &mut ZipArchive<Cursor<&[u8]>>,
    root_name: &str,
    target: &Path,
) -> Result<(), AppError> {
    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|error| AppError::new("BACKUP_ZIP", error.to_string()))?;

        let Some(enclosed) = entry.enclosed_name() else {
            return Err(AppError::new(
                "BACKUP_PATH",
                "Backup contains an unsafe path.",
            ));
        };
        let mut components = enclosed.components();
        let Some(first) = components.next() else {
            continue;
        };
        if first.as_os_str() != std::ffi::OsStr::new(root_name) {
            return Err(AppError::new(
                "BACKUP_LAYOUT",
                "Backup contains files outside its world folder.",
            ));
        }

        let relative: PathBuf = components.collect();
        if relative.as_os_str().is_empty() {
            continue;
        }
        if relative
            .file_name()
            .map(|name| name.to_string_lossy() == "session.lock")
            .unwrap_or(false)
        {
            continue;
        }

        let destination = target.join(&relative);
        if !destination.starts_with(target) {
            return Err(AppError::new(
                "BACKUP_PATH",
                "Backup contains an unsafe path.",
            ));
        }

        if entry.is_dir() {
            fs::create_dir_all(&destination)
                .map_err(|error| AppError::new("WORLD_PATH", error.to_string()))?;
            continue;
        }

        if let Some(parent) = destination.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| AppError::new("WORLD_PATH", error.to_string()))?;
        }
        let mut file = File::create(&destination)
            .map_err(|error| AppError::new("WORLD_WRITE", error.to_string()))?;
        copy(&mut entry, &mut file)
            .map_err(|error| AppError::new("WORLD_WRITE", error.to_string()))?;
    }

    Ok(())
}

fn is_symlink<R: Read>(entry: &zip::read::ZipFile<'_, R>) -> bool {
    entry
        .unix_mode()
        .map(|mode| mode & 0o170000 == 0o120000)
        .unwrap_or(false)
}

fn unique_target(saves: &Path, name: &str) -> PathBuf {
    let candidate = saves.join(name);
    if !candidate.exists() {
        return candidate;
    }

    for index in 2..10_000 {
        let candidate = saves.join(format!("{name} (restored {index})"));
        if !candidate.exists() {
            return candidate;
        }
    }

    saves.join(format!("{name} (restored {})", now_millis()))
}

fn tree_stats(path: &Path) -> (u64, i64) {
    let mut size_bytes = 0u64;
    let mut modified_at = 0i64;
    let mut stack = vec![path.to_path_buf()];

    while let Some(directory) = stack.pop() {
        let Ok(entries) = fs::read_dir(directory) else {
            continue;
        };

        for entry in entries.flatten() {
            let Ok(file_type) = entry.file_type() else {
                continue;
            };
            if file_type.is_symlink() {
                continue;
            }

            let Ok(metadata) = entry.metadata() else {
                continue;
            };
            if file_type.is_dir() {
                stack.push(entry.path());
            } else if file_type.is_file() {
                size_bytes = size_bytes.saturating_add(metadata.len());
            }
            if let Ok(modified) = metadata.modified() {
                modified_at = modified_at.max(millis(modified));
            }
        }
    }

    (size_bytes, modified_at)
}

fn safe_directory_name(name: &str) -> String {
    let mut output: String = name
        .chars()
        .map(|character| {
            if character.is_control()
                || matches!(
                    character,
                    '<' | '>' | ':' | '"' | '|' | '?' | '*' | '/' | '\\'
                )
            {
                '_'
            } else {
                character
            }
        })
        .collect();

    output = output.trim().trim_end_matches([' ', '.']).to_string();

    if output.is_empty() || output == "." || output == ".." {
        output = "world".to_string();
    }
    if output.chars().count() > 80 {
        output = output.chars().take(80).collect();
    }

    let upper = output.to_ascii_uppercase();
    if matches!(
        upper.as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    ) {
        output.push('_');
    }

    output
}

fn slugify(value: &str) -> String {
    let mut output = String::new();
    let mut previous_dash = false;

    for character in value.chars() {
        if character.is_alphanumeric() {
            output.push(character);
            previous_dash = false;
        } else if !previous_dash {
            output.push('-');
            previous_dash = true;
        }
    }

    let output = output.trim_matches('-');
    let output = if output.is_empty() { "world" } else { output };
    output.chars().take(48).collect()
}

fn backup_timestamp(name: &str) -> i64 {
    name.strip_suffix(".zip")
        .and_then(|name| name.rsplit("--").next())
        .and_then(|timestamp| timestamp.parse().ok())
        .unwrap_or_default()
}

fn emit_progress(
    app: &AppHandle,
    instance_id: &str,
    world_name: &str,
    phase: &str,
    message: Option<&str>,
) {
    let _ = app.emit(
        "cloud://progress",
        CloudProgress {
            instance_id: instance_id.to_string(),
            world_name: world_name.to_string(),
            phase: phase.to_string(),
            message: message.map(str::to_string),
        },
    );
}

fn millis(time: SystemTime) -> i64 {
    time.duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or_default()
}

fn now_millis() -> i64 {
    millis(SystemTime::now())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_world_folder_names() {
        assert_eq!(safe_directory_name("My: World?"), "My_ World_");
        assert_eq!(safe_directory_name("..."), "world");
        assert_eq!(safe_directory_name("CON"), "CON_");
    }

    #[test]
    fn creates_slug_from_world_name() {
        assert_eq!(slugify("New World"), "New-World");
        assert_eq!(slugify("  "), "world");
    }

    #[test]
    fn reads_backup_timestamps() {
        assert_eq!(
            backup_timestamp("survival--new-world--1700000000000.zip"),
            1_700_000_000_000
        );
        assert_eq!(backup_timestamp("not-a-backup.zip"), 0);
    }

    #[test]
    fn rejects_backup_paths_outside_cloud_folder() {
        let config = CloudConfig {
            owner: "owner".to_string(),
            repo: "repo".to_string(),
            branch: "main".to_string(),
            path: "verse-box-worlds".to_string(),
        };

        assert!(validate_remote_backup_path(&config, "verse-box-worlds/a--b--1.zip").is_ok());
        assert!(validate_remote_backup_path(&config, "other/a--b--1.zip").is_err());
        assert!(validate_remote_backup_path(&config, "verse-box-worlds/../root.zip").is_err());
    }

    #[test]
    fn zips_and_restores_a_world() {
        let base = std::env::temp_dir().join(format!("verse-box-cloud-{}", uuid::Uuid::new_v4()));
        let world = base.join("Test World");
        fs::create_dir_all(world.join("region")).expect("create world");
        fs::write(world.join("level.dat"), b"level").expect("write level");
        fs::write(world.join("region").join("r.0.0.mca"), b"region").expect("write region");
        fs::write(world.join("session.lock"), b"lock").expect("write lock");

        let archive = base.join("world.zip");
        zip_world(&world, "Test World", &archive).expect("zip world");
        let bytes = fs::read(&archive).expect("read archive");

        let saves = base.join("saves");
        fs::create_dir_all(&saves).expect("create saves");
        let (target, size_bytes, _) = extract_world(&bytes, &saves).expect("extract world");

        assert_eq!(
            target.file_name().and_then(|name| name.to_str()),
            Some("Test World")
        );
        assert_eq!(fs::read(target.join("level.dat")).unwrap(), b"level");
        assert_eq!(
            fs::read(target.join("region").join("r.0.0.mca")).unwrap(),
            b"region"
        );
        assert!(!target.join("session.lock").exists());
        assert_eq!(size_bytes, 11);

        let _ = fs::remove_dir_all(base);
    }
}
