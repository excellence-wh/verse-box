use keyring::Entry;

use crate::error::AppError;

const SERVICE: &str = "verse-box";
const GITHUB_TOKEN_ACCOUNT: &str = "github-token";

fn github_entry() -> Result<Entry, AppError> {
    Entry::new(SERVICE, GITHUB_TOKEN_ACCOUNT)
        .map_err(|error| AppError::new("KEYCHAIN_ENTRY", error.to_string()))
}

pub fn set_github_token(token: &str) -> Result<(), AppError> {
    github_entry()?
        .set_password(token)
        .map_err(|error| AppError::new("KEYCHAIN_WRITE", error.to_string()))
}

pub fn get_github_token() -> Result<Option<String>, AppError> {
    match github_entry()?.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(AppError::new("KEYCHAIN_READ", error.to_string())),
    }
}

pub fn has_github_token() -> bool {
    matches!(get_github_token(), Ok(Some(_)))
}

pub fn delete_github_token() -> Result<(), AppError> {
    match github_entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(AppError::new("KEYCHAIN_DELETE", error.to_string())),
    }
}
