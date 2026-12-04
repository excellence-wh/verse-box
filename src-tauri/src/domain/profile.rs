use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OfflineProfile {
    pub id: String,
    pub username: String,
    pub uuid: String,
    pub created_at: i64,
    #[serde(default)]
    pub skins: Vec<ProfileSkin>,
    #[serde(default)]
    pub active_skin_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileSkin {
    pub id: String,
    pub name: String,
    pub file_name: String,
    pub model: String,
    pub source: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileStore {
    #[serde(default)]
    pub profiles: Vec<OfflineProfile>,
    #[serde(default)]
    pub active_profile_id: Option<String>,
}

pub fn validate_username(username: &str) -> Result<(), &'static str> {
    let length = username.chars().count();

    if !(3..=16).contains(&length) {
        return Err("Username must be 3-16 characters.");
    }

    if !username
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || character == '_')
    {
        return Err("Username can only contain letters, numbers and underscores.");
    }

    Ok(())
}

/// Mirrors Java's `UUID.nameUUIDFromBytes("OfflinePlayer:<name>")`, which is
/// what offline-mode Minecraft servers use.
pub fn offline_uuid(username: &str) -> String {
    let digest = md5::compute(format!("OfflinePlayer:{username}").as_bytes());
    let mut bytes = digest.0;
    bytes[6] = (bytes[6] & 0x0f) | 0x30;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    let hex: String = bytes.iter().map(|byte| format!("{byte:02x}")).collect();
    format!(
        "{}-{}-{}-{}-{}",
        &hex[0..8],
        &hex[8..12],
        &hex[12..16],
        &hex[16..20],
        &hex[20..32]
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offline_uuid_matches_java() {
        assert_eq!(
            offline_uuid("Notch"),
            "b50ad385-829d-3141-a216-7e7d7539ba7f"
        );
    }

    #[test]
    fn validates_offline_usernames() {
        assert!(validate_username("Steve").is_ok());
        assert!(validate_username("Test_User").is_ok());
        assert!(validate_username("ab").is_err());
        assert!(validate_username("this_name_is_too_long").is_err());
        assert!(validate_username("bad name").is_err());
        assert!(validate_username("bad-name").is_err());
    }
}
