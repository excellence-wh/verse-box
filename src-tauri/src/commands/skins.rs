use base64::{Engine, engine::general_purpose::STANDARD};

use crate::domain::skin::SkinMarketPage;
use crate::error::AppError;
use crate::infra::http;
use crate::services::skins;

#[tauri::command]
pub async fn list_market_skins(
    query: Option<String>,
    cursor: Option<String>,
    size: Option<u32>,
) -> Result<SkinMarketPage, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        let client = http::create_client()?;
        skins::market_page(
            &client,
            query.as_deref(),
            cursor.as_deref(),
            size.unwrap_or(24),
        )
    })
    .await
    .map_err(|error| AppError::new("SKIN_TASK", error.to_string()))?
}

#[tauri::command]
pub async fn download_market_skin(texture: String) -> Result<String, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        let client = http::create_client()?;
        let bytes = skins::download_skin_png(&client, &texture)?;
        Ok::<String, AppError>(STANDARD.encode(bytes))
    })
    .await
    .map_err(|error| AppError::new("SKIN_TASK", error.to_string()))?
}
