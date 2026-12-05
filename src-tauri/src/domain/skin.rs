use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkinMarketPage {
    pub skins: Vec<SkinMarketSkin>,
    pub next_cursor: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkinMarketSkin {
    pub id: String,
    pub short_id: String,
    pub name: Option<String>,
    pub variant: Option<String>,
    pub texture: String,
    pub image_url: String,
    pub created_at: i64,
    pub source: String,
}

#[derive(Debug, Default, Deserialize)]
pub struct MineSkinSkinList {
    #[serde(default)]
    pub skins: Vec<MineSkinSkin>,
}

#[derive(Debug, Default, Deserialize)]
pub struct MineSkinSkin {
    #[serde(default)]
    pub uuid: String,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub variant: Option<String>,
    #[serde(default)]
    pub url: Option<String>,
    #[serde(default)]
    pub time: f64,
}
