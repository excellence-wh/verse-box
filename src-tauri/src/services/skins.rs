use sha2::{Digest, Sha256};

use crate::domain::skin::{MineSkinSkinList, SkinMarketPage, SkinMarketSkin};
use crate::error::AppError;
use crate::infra::http;
use crate::services::profiles;

const API_BASE: &str = "https://api.mineskin.org";
const TEXTURE_BASE: &str = "https://textures.minecraft.net/texture";
const MAX_IMAGE_BYTES: u64 = 1024 * 1024;
const MAX_PAGE_SIZE: u32 = 48;

/// MineSkin's v1 list endpoint is the only variant that supports text
/// search (`filter`) and cursor pagination by UUID.
pub fn market_page(
    client: &reqwest::blocking::Client,
    query: Option<&str>,
    cursor: Option<&str>,
    size: u32,
) -> Result<SkinMarketPage, AppError> {
    let size = size.clamp(1, MAX_PAGE_SIZE);
    let anchor = cursor
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("start");
    validate_anchor(anchor)?;

    let mut request = client
        .get(format!("{API_BASE}/get/list/{anchor}"))
        .query(&[("size", size.to_string())]);

    if let Some(query) = query.map(str::trim).filter(|value| !value.is_empty()) {
        request = request.query(&[("filter", query)]);
    }

    let response: MineSkinSkinList = request
        .send()
        .map_err(|error| AppError::new("MINESKIN_LIST", error.to_string()))?
        .error_for_status()
        .map_err(|error| AppError::new("MINESKIN_LIST", error.to_string()))?
        .json()
        .map_err(|error| AppError::new("MINESKIN_LIST", error.to_string()))?;

    Ok(map_page(response, size))
}

pub fn download_skin_png(
    client: &reqwest::blocking::Client,
    texture: &str,
) -> Result<Vec<u8>, AppError> {
    validate_texture(texture)?;

    let bytes = http::download_bytes(
        client,
        &format!("{TEXTURE_BASE}/{texture}"),
        MAX_IMAGE_BYTES,
    )?;

    if !sha256_hex(&bytes).eq_ignore_ascii_case(texture) {
        return Err(AppError::new(
            "SKIN_HASH",
            "Skin texture hash does not match.",
        ));
    }

    profiles::validate_skin_png(&bytes)?;

    Ok(bytes)
}

fn sha256_hex(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn map_page(response: MineSkinSkinList, size: u32) -> SkinMarketPage {
    let entry_count = response.skins.len();
    let last_uuid = response
        .skins
        .last()
        .map(|skin| skin.uuid.clone())
        .filter(|uuid| !uuid.is_empty());
    let mut skins = Vec::with_capacity(entry_count);

    for entry in response.skins {
        if entry.uuid.is_empty() {
            continue;
        }

        let Some(texture) = entry.url.as_deref().and_then(texture_from_url) else {
            continue;
        };
        let short_id = entry.uuid.get(..8).unwrap_or_default().to_string();

        skins.push(SkinMarketSkin {
            id: entry.uuid,
            short_id,
            name: entry
                .name
                .filter(|name| !name.trim().is_empty())
                .map(|name| name.trim().to_string()),
            variant: entry
                .variant
                .filter(|variant| variant == "classic" || variant == "slim"),
            texture: texture.to_string(),
            image_url: format!("{TEXTURE_BASE}/{texture}"),
            created_at: (entry.time * 1000.0).round() as i64,
            source: "mineskin".to_string(),
        });
    }

    SkinMarketPage {
        skins,
        next_cursor: if entry_count >= size as usize {
            last_uuid
        } else {
            None
        },
    }
}

fn texture_from_url(url: &str) -> Option<&str> {
    let texture = url.rsplit('/').next()?;
    is_hex(texture, 64).then_some(texture)
}

fn validate_texture(texture: &str) -> Result<(), AppError> {
    if is_hex(texture, 64) {
        Ok(())
    } else {
        Err(AppError::new("SKIN_TEXTURE", "Invalid skin texture."))
    }
}

fn validate_anchor(anchor: &str) -> Result<(), AppError> {
    if anchor == "start" {
        return Ok(());
    }

    let valid_length = anchor.len() == 32 || anchor.len() == 36;
    if valid_length
        && anchor
            .chars()
            .all(|character| character.is_ascii_hexdigit() || character == '-')
    {
        Ok(())
    } else {
        Err(AppError::new("SKIN_CURSOR", "Invalid skin cursor."))
    }
}

fn is_hex(value: &str, length: usize) -> bool {
    value.len() == length && value.bytes().all(|byte| byte.is_ascii_hexdigit())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::skin::MineSkinSkin;

    fn texture() -> String {
        "a".repeat(64)
    }

    #[test]
    fn validates_texture_hashes() {
        assert!(validate_texture(&texture()).is_ok());
        assert!(validate_texture("not-a-texture").is_err());
        assert!(validate_texture(&"Z".repeat(64)).is_err());
    }

    #[test]
    fn computes_sha256() {
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn validates_cursors() {
        assert!(validate_anchor("start").is_ok());
        assert!(validate_anchor("5d8fcbe06e0a419bb985b53c2c8f01dc").is_ok());
        assert!(validate_anchor("5d8fcbe0-6e0a-419b-b985-b53c2c8f01dc").is_ok());
        assert!(validate_anchor("../../etc/passwd").is_err());
        assert!(validate_anchor("not-a-uuid").is_err());
    }

    #[test]
    fn maps_mineskin_entries() {
        let response = MineSkinSkinList {
            skins: vec![MineSkinSkin {
                uuid: "5d8fcbe06e0a419bb985b53c2c8f01dc".to_string(),
                name: Some("  Water Ghost  ".to_string()),
                variant: Some("slim".to_string()),
                url: Some(format!(
                    "http://textures.minecraft.net/texture/{}",
                    texture()
                )),
                time: 1_722_692_660.258,
            }],
        };

        let page = map_page(response, 1);

        assert_eq!(page.next_cursor.as_deref(), Some("5d8fcbe06e0a419bb985b53c2c8f01dc"));
        assert_eq!(page.skins.len(), 1);
        assert_eq!(page.skins[0].name.as_deref(), Some("Water Ghost"));
        assert_eq!(page.skins[0].variant.as_deref(), Some("slim"));
        assert_eq!(page.skins[0].created_at, 1_722_692_660_258);
        assert_eq!(page.skins[0].source, "mineskin");
    }

    #[test]
    fn skips_entries_without_texture() {
        let response = MineSkinSkinList {
            skins: vec![MineSkinSkin {
                uuid: "5d8fcbe06e0a419bb985b53c2c8f01dc".to_string(),
                url: Some("http://textures.minecraft.net/texture/broken".to_string()),
                ..Default::default()
            }],
        };

        let page = map_page(response, 1);

        assert!(page.skins.is_empty());
        assert_eq!(page.next_cursor.as_deref(), Some("5d8fcbe06e0a419bb985b53c2c8f01dc"));
    }

    #[test]
    #[ignore = "requires network access to MineSkin"]
    fn searches_public_skins() {
        let client = http::create_client().expect("client");
        let page = market_page(&client, Some("steve"), None, 5).expect("skins");

        assert!(!page.skins.is_empty());
        assert!(page.skins.iter().all(|skin| skin.source == "mineskin"));
    }

    #[test]
    #[ignore = "requires network access to MineSkin"]
    fn downloads_a_public_skin() {
        let client = http::create_client().expect("client");
        let page = market_page(&client, Some("steve"), None, 1).expect("skins");
        let skin = page.skins.first().expect("skin");
        let bytes = download_skin_png(&client, &skin.texture).expect("download");

        assert!(bytes.len() > 8);
    }
}
