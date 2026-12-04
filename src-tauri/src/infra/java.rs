use std::path::{Path, PathBuf};
use std::process::Command;

use crate::error::AppError;

#[derive(Debug, Clone)]
pub struct JavaRuntime {
    pub path: PathBuf,
    pub major: u32,
}

pub fn find_java(required_major: u32) -> Result<JavaRuntime, AppError> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(home) = std::env::var("JAVA_HOME") {
        let java = java_binary(Path::new(&home));
        if java.exists() {
            candidates.push(java);
        }
    }

    candidates.push(PathBuf::from(if cfg!(target_os = "windows") {
        "java.exe"
    } else {
        "java"
    }));

    collect_common_java_paths(&mut candidates);

    let mut closest: Option<JavaRuntime> = None;

    for candidate in candidates {
        let Some(major) = java_major(&candidate) else {
            continue;
        };

        if major >= required_major {
            return Ok(JavaRuntime {
                path: candidate,
                major,
            });
        }

        if closest.as_ref().map(|runtime| runtime.major).unwrap_or(0) < major {
            closest = Some(JavaRuntime {
                path: candidate,
                major,
            });
        }
    }

    if let Some(runtime) = closest {
        return Err(AppError::new(
            "JAVA_VERSION",
            format!(
                "Minecraft requires Java {required_major}, but only Java {} was found.",
                runtime.major
            ),
        ));
    }

    Err(AppError::new(
        "JAVA_NOT_FOUND",
        format!("Java {required_major} was not found. Install a compatible JDK/JRE and try again."),
    ))
}

fn java_binary(home: &Path) -> PathBuf {
    if cfg!(target_os = "windows") {
        home.join("bin").join("java.exe")
    } else {
        home.join("bin").join("java")
    }
}

fn java_major(path: &Path) -> Option<u32> {
    let output = Command::new(path).arg("-version").output().ok()?;
    let text = format!(
        "{}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    let version = text.split('"').nth(1)?;

    if version.starts_with("1.8") {
        return Some(8);
    }

    version.split('.').next()?.parse::<u32>().ok()
}

fn collect_common_java_paths(candidates: &mut Vec<PathBuf>) {
    let mut roots: Vec<PathBuf> = Vec::new();

    if cfg!(target_os = "windows") {
        if let Ok(program_files) = std::env::var("ProgramFiles") {
            let program_files = PathBuf::from(program_files);
            roots.push(program_files.join("Java"));
            roots.push(program_files.join("Eclipse Adoptium"));
            roots.push(program_files.join("Microsoft"));
        }
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            roots.push(
                PathBuf::from(&local_app_data)
                    .join("Programs")
                    .join("Eclipse Adoptium"),
            );
        }
        if let Ok(user_profile) = std::env::var("USERPROFILE") {
            roots.push(PathBuf::from(user_profile).join(".jdks"));
        }
    } else if cfg!(target_os = "macos") {
        roots.push(PathBuf::from("/Library/Java/JavaVirtualMachines"));
    } else {
        roots.push(PathBuf::from("/usr/lib/jvm"));
    }

    for root in roots {
        let Ok(entries) = std::fs::read_dir(root) else {
            continue;
        };

        for entry in entries.flatten() {
            let path = entry.path();
            let home = if cfg!(target_os = "macos") {
                path.join("Contents").join("Home")
            } else {
                path
            };
            let java = java_binary(&home);
            if java.exists() {
                candidates.push(java);
            }
        }
    }
}
