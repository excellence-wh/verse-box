use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Read};
use std::path::PathBuf;
use std::process::{Command, Stdio};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::domain::version::{VersionDetails, argument_values, rules_allow};
use crate::error::AppError;
use crate::infra::java;
use crate::services::{instances, java_runtime, profiles};
use crate::state::AppState;

use super::install::library_path;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct GameLog {
    instance_id: String,
    stream: String,
    line: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct GameExit {
    instance_id: String,
    code: Option<i32>,
}

pub fn launch(
    app: &AppHandle,
    state: &State<'_, AppState>,
    instance_id: &str,
) -> Result<u32, AppError> {
    {
        let running = state
            .running_instance
            .lock()
            .map_err(|error| AppError::new("GAME_STATE", error.to_string()))?;

        if let Some(running_id) = running.as_ref() {
            return Err(AppError::new(
                "GAME_RUNNING",
                format!("Instance {running_id} is already running."),
            ));
        }
    }

    let instance = instances::get(app, instance_id)?;
    if !instance.installed {
        return Err(AppError::new(
            "INSTANCE_NOT_INSTALLED",
            "Install the instance before launching it.",
        ));
    }

    let root = instances::resolve_directory(app, &instance)?;
    let version_file = if instance.loader == "fabric" {
        "fabric.json".to_string()
    } else {
        format!("{}.json", instance.minecraft_version)
    };
    let version_json = root
        .join("versions")
        .join(&instance.minecraft_version)
        .join(version_file);
    let version_raw = fs::read_to_string(&version_json).map_err(|error| {
        AppError::new("VERSION_MISSING", format!("Missing version data: {error}"))
    })?;
    let version: VersionDetails = serde_json::from_str(&version_raw)
        .map_err(|error| AppError::new("VERSION_DETAILS", error.to_string()))?;

    let profile_store = profiles::list(app)?;
    let profile = profile_store
        .profiles
        .iter()
        .find(|profile| Some(&profile.id) == profile_store.active_profile_id.as_ref())
        .ok_or_else(|| {
            AppError::new(
                "PROFILE_REQUIRED",
                "Select an offline profile before launching.",
            )
        })?;

    let features = HashMap::new();
    let libraries_dir = root.join("libraries");
    let natives_dir = root.join("natives");
    let assets_dir = root.join("assets");
    let client_jar = root
        .join("versions")
        .join(&instance.minecraft_version)
        .join(format!("{}.jar", instance.minecraft_version));

    let mut classpath_entries: Vec<PathBuf> = Vec::new();
    for library in &version.libraries {
        if !rules_allow(&library.rules, &features) {
            continue;
        }

        if let Some(artifact) = library
            .downloads
            .as_ref()
            .and_then(|downloads| downloads.artifact.as_ref())
        {
            if let Some(path) = artifact
                .path
                .clone()
                .or_else(|| library_path(&library.name, None))
            {
                classpath_entries.push(libraries_dir.join(path));
            }
        }
    }
    classpath_entries.push(client_jar.clone());

    let separator = if cfg!(target_os = "windows") {
        ";"
    } else {
        ":"
    };
    let classpath = classpath_entries
        .iter()
        .map(|path| path.to_string_lossy().to_string())
        .collect::<Vec<_>>()
        .join(separator);

    let required_java = version
        .java_version
        .as_ref()
        .map(|value| value.major_version)
        .unwrap_or(8);
    let java_path = if let Some(component) = version
        .java_version
        .as_ref()
        .map(|value| value.component.as_str())
        .filter(|component| !component.is_empty())
    {
        match java_runtime::runtime_path(app, component) {
            Some(path) => path,
            None => java::find_java(required_java)?.path,
        }
    } else {
        java::find_java(required_java)?.path
    };

    let uuid = profile.uuid.replace('-', "");
    let mut variables: HashMap<&str, String> = HashMap::new();
    variables.insert("auth_player_name", profile.username.clone());
    variables.insert("version_name", version.id.clone());
    variables.insert("game_directory", root.to_string_lossy().to_string());
    variables.insert("assets_root", assets_dir.to_string_lossy().to_string());
    variables.insert("assets_index_name", version.assets.clone());
    variables.insert("auth_uuid", uuid);
    variables.insert("auth_access_token", "0".to_string());
    variables.insert("user_type", "legacy".to_string());
    variables.insert("user_properties", "{}".to_string());
    variables.insert("version_type", version.version_type.clone());
    variables.insert(
        "natives_directory",
        natives_dir.to_string_lossy().to_string(),
    );
    variables.insert(
        "library_directory",
        libraries_dir.to_string_lossy().to_string(),
    );
    variables.insert("classpath", classpath.clone());
    variables.insert("classpath_separator", separator.to_string());
    variables.insert("launcher_name", "verse-box".to_string());
    variables.insert("launcher_version", env!("CARGO_PKG_VERSION").to_string());
    variables.insert("clientid", String::new());
    variables.insert("auth_xuid", String::new());
    variables.insert("resolution_width", "854".to_string());
    variables.insert("resolution_height", "480".to_string());
    variables.insert("quickPlayPath", String::new());
    variables.insert("quickPlaySingleplayer", String::new());
    variables.insert("quickPlayMultiplayer", String::new());
    variables.insert("quickPlayRealms", String::new());

    let mut jvm_args: Vec<String> = Vec::new();

    if let Some(arguments) = &version.arguments {
        jvm_args.extend(
            argument_values(&arguments.jvm, &features)
                .into_iter()
                .map(|value| replace_placeholders(&value, &variables)),
        );
    } else {
        jvm_args.push(format!(
            "-Djava.library.path={}",
            natives_dir.to_string_lossy()
        ));
        jvm_args.push("-cp".to_string());
        jvm_args.push(classpath);
    }

    jvm_args.push("-Xmx2G".to_string());
    jvm_args.push("-Xms512M".to_string());

    if let Some(logging) = &version.logging
        && let Some(client_logging) = &logging.client
    {
        let log_config = root.join("logging").join("client.xml");
        if log_config.exists() {
            jvm_args.push(
                client_logging
                    .argument
                    .replace("${path}", &log_config.to_string_lossy()),
            );
        }
    }

    let mut game_args: Vec<String> = if let Some(arguments) = &version.arguments {
        argument_values(&arguments.game, &features)
            .into_iter()
            .map(|value| replace_placeholders(&value, &variables))
            .collect()
    } else {
        version
            .minecraft_arguments
            .as_deref()
            .unwrap_or_default()
            .split_whitespace()
            .map(|value| replace_placeholders(value, &variables))
            .collect()
    };

    if version.main_class.is_empty() {
        return Err(AppError::new(
            "VERSION_MAIN_CLASS",
            "Version data does not define a main class.",
        ));
    }
    game_args.insert(0, version.main_class.clone());

    let mut command = Command::new(&java_path);
    command
        .current_dir(&root)
        .args(&jvm_args)
        .args(&game_args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = command
        .spawn()
        .map_err(|error| AppError::new("GAME_SPAWN", format!("Could not start Java: {error}")))?;
    let pid = child.id();

    {
        let mut running = state
            .running_instance
            .lock()
            .map_err(|error| AppError::new("GAME_STATE", error.to_string()))?;
        *running = Some(instance_id.to_string());
    }

    instances::touch_played(app, instance_id)?;

    if let Some(stdout) = child.stdout.take() {
        spawn_log_reader(app.clone(), instance_id.to_string(), stdout, "stdout");
    }
    if let Some(stderr) = child.stderr.take() {
        spawn_log_reader(app.clone(), instance_id.to_string(), stderr, "stderr");
    }

    let handle = app.clone();
    let exit_instance_id = instance_id.to_string();
    std::thread::spawn(move || {
        let code = child.wait().ok().and_then(|status| status.code());
        let _ = handle.emit(
            "game://exited",
            GameExit {
                instance_id: exit_instance_id,
                code,
            },
        );

        if let Some(state) = handle.try_state::<AppState>()
            && let Ok(mut running) = state.running_instance.lock()
        {
            *running = None;
        }
    });

    Ok(pid)
}

fn spawn_log_reader<R: Read + Send + 'static>(
    app: AppHandle,
    instance_id: String,
    stream: R,
    stream_name: &'static str,
) {
    std::thread::spawn(move || {
        let reader = BufReader::new(stream);
        for line in reader.lines().map_while(Result::ok) {
            let _ = app.emit(
                "game://log",
                GameLog {
                    instance_id: instance_id.clone(),
                    stream: stream_name.to_string(),
                    line,
                },
            );
        }
    });
}

fn replace_placeholders(value: &str, variables: &HashMap<&str, String>) -> String {
    variables
        .iter()
        .fold(value.to_string(), |result, (name, value)| {
            result.replace(&format!("${{{name}}}"), value)
        })
}
