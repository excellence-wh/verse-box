use std::collections::HashMap;

use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
pub struct VersionManifest {
    pub versions: Vec<VersionSummary>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct VersionSummary {
    pub id: String,
    #[serde(rename = "type")]
    pub version_type: String,
    pub url: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionDetails {
    pub id: String,
    #[serde(rename = "type", default)]
    pub version_type: String,
    #[serde(default)]
    pub main_class: String,
    #[serde(default)]
    pub assets: String,
    #[serde(default)]
    pub asset_index: Option<AssetIndexRef>,
    #[serde(default)]
    pub downloads: Option<VersionDownloads>,
    #[serde(default)]
    pub libraries: Vec<Library>,
    #[serde(default)]
    pub arguments: Option<Arguments>,
    #[serde(default)]
    pub minecraft_arguments: Option<String>,
    #[serde(default)]
    pub java_version: Option<JavaVersion>,
    #[serde(default)]
    pub logging: Option<LoggingConfig>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetIndexRef {
    pub id: String,
    #[serde(default)]
    pub sha1: Option<String>,
    #[serde(default)]
    pub url: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionDownloads {
    #[serde(default)]
    pub client: Option<DownloadInfo>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadInfo {
    #[serde(default)]
    pub sha1: Option<String>,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub path: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Library {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub downloads: Option<LibraryDownloads>,
    #[serde(default)]
    pub rules: Vec<Rule>,
    #[serde(default)]
    pub natives: Option<HashMap<String, String>>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LibraryDownloads {
    #[serde(default)]
    pub artifact: Option<DownloadInfo>,
    #[serde(default)]
    pub classifiers: HashMap<String, DownloadInfo>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Rule {
    pub action: String,
    #[serde(default)]
    pub os: Option<OsRule>,
    #[serde(default)]
    pub features: Option<HashMap<String, bool>>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct OsRule {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub arch: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Arguments {
    #[serde(default)]
    pub game: Vec<ArgumentValue>,
    #[serde(default)]
    pub jvm: Vec<ArgumentValue>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum ArgumentValue {
    Plain(String),
    Conditional {
        #[serde(default)]
        rules: Vec<Rule>,
        value: ArgValue,
    },
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum ArgValue {
    Single(String),
    Many(Vec<String>),
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JavaVersion {
    #[serde(default)]
    pub component: String,
    pub major_version: u32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoggingConfig {
    #[serde(default)]
    pub client: Option<LoggingClient>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoggingClient {
    #[serde(default)]
    pub argument: String,
    pub file: DownloadInfo,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AssetIndex {
    #[serde(default)]
    pub objects: HashMap<String, AssetObject>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AssetObject {
    pub hash: String,
}

pub fn current_os_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "osx"
    } else {
        "linux"
    }
}

pub fn rules_allow(rules: &[Rule], features: &HashMap<String, bool>) -> bool {
    if rules.is_empty() {
        return true;
    }

    let mut allowed = false;

    for rule in rules {
        if rule_matches(rule, features) {
            allowed = rule.action == "allow";
        }
    }

    allowed
}

fn rule_matches(rule: &Rule, features: &HashMap<String, bool>) -> bool {
    if let Some(os) = &rule.os {
        if let Some(name) = &os.name
            && name != current_os_name()
        {
            return false;
        }

        if let Some(arch) = &os.arch {
            let current = std::env::consts::ARCH;
            if arch != current {
                return false;
            }
        }
    }

    if let Some(required) = &rule.features {
        for (name, expected) in required {
            if features.get(name).copied().unwrap_or(false) != *expected {
                return false;
            }
        }
    }

    true
}

pub fn argument_values(
    arguments: &[ArgumentValue],
    features: &HashMap<String, bool>,
) -> Vec<String> {
    let mut values = Vec::new();

    for argument in arguments {
        match argument {
            ArgumentValue::Plain(value) => values.push(value.clone()),
            ArgumentValue::Conditional { rules, value } => {
                if rules_allow(rules, features) {
                    match value {
                        ArgValue::Single(value) => values.push(value.clone()),
                        ArgValue::Many(values_list) => values.extend(values_list.clone()),
                    }
                }
            }
        }
    }

    values
}

pub fn native_classifier(library: &Library) -> Option<String> {
    let os = current_os_name();

    if let Some(natives) = &library.natives {
        if let Some(classifier) = natives.get(os) {
            let arch = if cfg!(target_arch = "x86_64") {
                "64"
            } else {
                "32"
            };
            return Some(classifier.replace("${arch}", arch));
        }
    }

    library.downloads.as_ref().and_then(|downloads| {
        downloads
            .classifiers
            .keys()
            .find(|key| key.starts_with(&format!("natives-{os}")))
            .cloned()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_platform_rules() {
        let features = HashMap::new();
        let windows_only = Rule {
            action: "allow".to_string(),
            os: Some(OsRule {
                name: Some("windows".to_string()),
                arch: None,
            }),
            features: None,
        };

        assert_eq!(
            rules_allow(&[windows_only], &features),
            cfg!(target_os = "windows")
        );
    }

    #[test]
    fn collects_conditional_arguments() {
        let features = HashMap::new();
        let arguments = vec![
            ArgumentValue::Plain("--username".to_string()),
            ArgumentValue::Conditional {
                rules: vec![Rule {
                    action: "allow".to_string(),
                    os: Some(OsRule {
                        name: Some("windows".to_string()),
                        arch: None,
                    }),
                    features: None,
                }],
                value: ArgValue::Single("--demo".to_string()),
            },
        ];

        let values = argument_values(&arguments, &features);
        assert!(values.contains(&"--username".to_string()));
        assert_eq!(
            values.contains(&"--demo".to_string()),
            cfg!(target_os = "windows")
        );
    }
}
