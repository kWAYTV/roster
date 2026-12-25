//! Find installed games across every Steam library folder.

use std::path::{Path, PathBuf};

use crate::vdf::quoted_fields;

const CS2_FOLDER: &str = "Counter-Strike Global Offensive";

/// Every library root Steam knows about, the install itself first.
pub fn library_roots(install: &Path) -> Vec<PathBuf> {
    let mut roots = vec![install.to_path_buf()];
    let listing = install.join("steamapps").join("libraryfolders.vdf");
    if let Ok(text) = std::fs::read_to_string(listing) {
        roots.extend(parse_library_paths(&text));
    }
    let mut seen = Vec::<String>::new();
    roots.retain(|root| {
        let key = root
            .to_string_lossy()
            .to_ascii_lowercase()
            .replace('/', "\\");
        let key = key.trim_end_matches('\\').to_string();
        if seen.contains(&key) {
            return false;
        }
        seen.push(key);
        true
    });
    roots
}

fn parse_library_paths(text: &str) -> Vec<PathBuf> {
    text.lines()
        .filter_map(|line| match quoted_fields(line).as_slice() {
            [key, value] if key.eq_ignore_ascii_case("path") => {
                Some(PathBuf::from(value.replace("\\\\", "\\")))
            }
            _ => None,
        })
        .collect()
}

/// The CS2 install folder, when one exists in any library.
pub fn cs2_dir(install: &Path) -> Option<PathBuf> {
    library_roots(install)
        .into_iter()
        .map(|root| root.join("steamapps").join("common").join(CS2_FOLDER))
        .find(|dir| dir.join("game").is_dir())
}

#[cfg(test)]
mod tests {
    use super::parse_library_paths;
    use std::path::PathBuf;

    #[test]
    fn reads_library_paths() {
        let text = r#""libraryfolders"
{
	"0"
	{
		"path"		"C:\\Program Files (x86)\\Steam"
		"label"		""
	}
	"1"
	{
		"path"		"K:\\SteamLibrary"
	}
}"#;
        assert_eq!(
            parse_library_paths(text),
            vec![
                PathBuf::from("C:\\Program Files (x86)\\Steam"),
                PathBuf::from("K:\\SteamLibrary")
            ]
        );
    }
}
