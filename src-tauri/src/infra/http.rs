use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;

use sha1::{Digest, Sha1};

use crate::error::AppError;

pub fn create_client() -> Result<reqwest::blocking::Client, AppError> {
    reqwest::blocking::Client::builder()
        .user_agent("verse-box/0.1")
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|error| AppError::new("HTTP_CLIENT", error.to_string()))
}

pub fn download_file(
    client: &reqwest::blocking::Client,
    url: &str,
    destination: &Path,
    expected_sha1: Option<&str>,
) -> Result<(), AppError> {
    if destination.exists() {
        if let Some(expected) = expected_sha1
            && file_sha1(destination)?.eq_ignore_ascii_case(expected)
        {
            return Ok(());
        }
    }

    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| AppError::new("DOWNLOAD_PATH", error.to_string()))?;
    }

    let response = client
        .get(url)
        .send()
        .map_err(|error| AppError::new("DOWNLOAD", format!("{url}: {error}")))?
        .error_for_status()
        .map_err(|error| AppError::new("DOWNLOAD", format!("{url}: {error}")))?;

    let mut reader = response;
    let mut file = File::create(destination)
        .map_err(|error| AppError::new("DOWNLOAD_PATH", error.to_string()))?;
    let mut buffer = [0u8; 16 * 1024];

    loop {
        let read = reader
            .read(&mut buffer)
            .map_err(|error| AppError::new("DOWNLOAD", error.to_string()))?;
        if read == 0 {
            break;
        }
        file.write_all(&buffer[..read])
            .map_err(|error| AppError::new("DOWNLOAD_WRITE", error.to_string()))?;
    }

    if let Some(expected) = expected_sha1
        && !file_sha1(destination)?.eq_ignore_ascii_case(expected)
    {
        let _ = fs::remove_file(destination);
        return Err(AppError::new(
            "DOWNLOAD_HASH",
            format!("Hash mismatch for {url}"),
        ));
    }

    Ok(())
}

pub fn download_bytes(
    client: &reqwest::blocking::Client,
    url: &str,
    max_bytes: u64,
) -> Result<Vec<u8>, AppError> {
    let mut response = client
        .get(url)
        .send()
        .map_err(|error| AppError::new("DOWNLOAD", format!("{url}: {error}")))?
        .error_for_status()
        .map_err(|error| AppError::new("DOWNLOAD", format!("{url}: {error}")))?;

    if let Some(length) = response.content_length()
        && length > max_bytes
    {
        return Err(AppError::new(
            "DOWNLOAD_SIZE",
            format!("{url} exceeds the maximum allowed size."),
        ));
    }

    let mut bytes = Vec::new();
    let mut buffer = [0u8; 16 * 1024];

    loop {
        let read = response
            .read(&mut buffer)
            .map_err(|error| AppError::new("DOWNLOAD", error.to_string()))?;
        if read == 0 {
            break;
        }
        if bytes.len() as u64 + read as u64 > max_bytes {
            return Err(AppError::new(
                "DOWNLOAD_SIZE",
                format!("{url} exceeds the maximum allowed size."),
            ));
        }
        bytes.extend_from_slice(&buffer[..read]);
    }

    Ok(bytes)
}

pub fn file_sha1(path: &Path) -> Result<String, AppError> {
    let mut file =
        File::open(path).map_err(|error| AppError::new("HASH_READ", error.to_string()))?;
    let mut hasher = Sha1::new();
    let mut buffer = [0u8; 16 * 1024];

    loop {
        let read = file
            .read(&mut buffer)
            .map_err(|error| AppError::new("HASH_READ", error.to_string()))?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }

    Ok(format!("{:x}", hasher.finalize()))
}
