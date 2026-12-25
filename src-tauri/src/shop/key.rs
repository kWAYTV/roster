//! The nfa.pub API key, encrypted with Windows DPAPI before it touches disk.

use std::fs;
use std::path::PathBuf;

const FILE: &str = "shop-key.dat";
const ENTROPY: &str = "roster/nfa.pub";

pub fn load() -> Option<String> {
    let sealed = fs::read_to_string(path()).ok()?;
    crate::secret::decrypt_token(&sealed, ENTROPY)
        .ok()
        .filter(|key| !key.is_empty())
}

pub fn save(key: &str) -> Result<(), String> {
    let sealed = crate::secret::encrypt_token(key.trim(), ENTROPY)?;
    let path = path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create the data folder: {e}"))?;
    }
    fs::write(path, sealed).map_err(|e| format!("Failed to save the API key: {e}"))
}

pub fn forget() -> Result<(), String> {
    match fs::remove_file(path()) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("Failed to remove the API key: {e}")),
    }
}

fn path() -> PathBuf {
    crate::app_data::dir().join(FILE)
}
