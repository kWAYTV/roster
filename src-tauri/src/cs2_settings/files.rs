//! Where an account's CS2 settings live on disk.
//!
//! Steam mirrors each account's CS2 cloud files into
//! `userdata/<account id>/730/remote`. The `cs2_user_*.vcfg` files there hold
//! crosshair, sensitivity, viewmodel and key binds, under their cloud names.

use std::fs;
use std::path::{Path, PathBuf};

const PREFIX: &str = "cs2_user_";
const SUFFIX: &str = ".vcfg";

pub fn remote_dir(install: &Path, steamid: &str) -> Result<PathBuf, String> {
    let id3 = crate::steam_client::steamid3_from_steamid64(steamid)?;
    Ok(install
        .join("userdata")
        .join(id3)
        .join("730")
        .join("remote"))
}

/// Whether this account has CS2 settings saved on this PC.
pub fn has_settings(install: &Path, steamid: &str) -> bool {
    remote_dir(install, steamid)
        .ok()
        .and_then(|dir| fs::read_dir(dir).ok())
        .is_some_and(|mut entries| {
            entries.any(|entry| entry.is_ok_and(|entry| is_settings_file(&entry.path())))
        })
}

/// `(cloud file name, contents)` for every settings file in `dir`.
pub fn read_settings(dir: &Path) -> Result<Vec<(String, Vec<u8>)>, String> {
    let entries = fs::read_dir(dir)
        .map_err(|_| "That account has no CS2 settings on this PC.".to_string())?;
    let files: Vec<(String, Vec<u8>)> = entries
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| is_settings_file(path))
        .filter_map(|path| {
            let name = path.file_name()?.to_str()?.to_string();
            Some((name, fs::read(&path).ok()?))
        })
        .collect();
    if files.is_empty() {
        return Err("That account has no CS2 settings on this PC.".into());
    }
    Ok(files)
}

fn is_settings_file(path: &Path) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| {
            let lower = name.to_ascii_lowercase();
            lower.starts_with(PREFIX) && lower.ends_with(SUFFIX)
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_only_user_vcfg_files() {
        let dir = std::env::temp_dir().join(format!("roster-cs2-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("cs2_user_convars.vcfg"), b"a").unwrap();
        fs::write(dir.join("cs2_user_keys.vcfg"), b"b").unwrap();
        fs::write(dir.join("socache.dt"), b"c").unwrap();

        let mut names: Vec<String> = read_settings(&dir)
            .unwrap()
            .into_iter()
            .map(|f| f.0)
            .collect();
        names.sort();
        assert_eq!(names, vec!["cs2_user_convars.vcfg", "cs2_user_keys.vcfg"]);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn remote_dir_uses_the_account_id() {
        let dir = remote_dir(Path::new("C:/Steam"), "76561197960265729").unwrap();
        assert_eq!(dir, Path::new("C:/Steam/userdata/1/730/remote"));
    }
}
