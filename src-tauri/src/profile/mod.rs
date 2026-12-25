//! Change an account's Steam profile: name, real name, summary and avatar,
//! and clear its name history.

mod avatar;
mod web;

use serde::Deserialize;
use serde_json::Value;

pub use avatar::Avatar;
use web::{check, Web};

use crate::steam_cm::Session;

const MAX_NAME: usize = 32;
const MAX_REAL_NAME: usize = 64;

/// Blank fields keep what the profile has now.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct ProfileEdit {
    #[serde(default)]
    pub persona_name: String,
    #[serde(default)]
    pub real_name: String,
    #[serde(default)]
    pub summary: String,
    /// Path of the picture to upload; blank keeps the avatar.
    #[serde(default)]
    pub avatar: String,
    #[serde(default)]
    pub clear_name_history: bool,
}

impl ProfileEdit {
    fn edits_text(&self) -> bool {
        [&self.persona_name, &self.real_name, &self.summary]
            .iter()
            .any(|field| !field.trim().is_empty())
    }

    /// Catch mistakes before signing in to anything.
    pub fn validate(&self) -> Result<(), String> {
        if !self.edits_text() && self.avatar.trim().is_empty() && !self.clear_name_history {
            return Err("Fill in at least one profile change.".into());
        }
        if self.persona_name.trim().chars().count() > MAX_NAME {
            return Err(format!("Steam names are at most {MAX_NAME} characters."));
        }
        if self.real_name.trim().chars().count() > MAX_REAL_NAME {
            return Err(format!(
                "Real names are at most {MAX_REAL_NAME} characters."
            ));
        }
        Ok(())
    }
}

/// Apply `edit`; each part that fails is listed, the rest still run.
pub fn apply(
    session: &mut Session,
    refresh_token: &str,
    steamid: u64,
    edit: &ProfileEdit,
    avatar: Option<&Avatar>,
) -> Result<Vec<String>, String> {
    let web = Web::sign_in(session, refresh_token, steamid)?;
    let mut failed = Vec::new();
    if edit.edits_text() {
        if let Err(e) = save_text(&web, edit) {
            failed.push(format!("Profile: {e}"));
        }
    }
    if let Some(avatar) = avatar {
        if let Err(e) = upload_avatar(&web, avatar) {
            failed.push(format!("Avatar: {e}"));
        }
    }
    // Last, so a name changed above is cleared too.
    if edit.clear_name_history {
        let url = web.profile_url("ajaxclearaliashistory/");
        let answer = web.post_form(&url, &[("sessionid", &web.session_id)]);
        if let Err(e) = answer.and_then(|a| check(&a)) {
            failed.push(format!("Name history: {e}"));
        }
    }
    Ok(failed)
}

fn save_text(web: &Web, edit: &ProfileEdit) -> Result<(), String> {
    let page = web.get_text(&web.profile_url("edit/info"))?;
    let current = current_profile(&page)
        .ok_or_else(|| "Steam did not open the profile editor.".to_string())?;
    let pick = |wanted: &str, key: &str| -> String {
        match wanted.trim() {
            "" => text(&current, key),
            value => value.to_string(),
        }
    };
    let persona = pick(&edit.persona_name, "strPersonaName");
    let real = pick(&edit.real_name, "strRealName");
    let summary = match edit.summary.trim() {
        "" => text(&current, "strSummary"),
        _ => edit.summary.replace("\r\n", "\n"),
    };
    let custom_url = text(&current, "strCustomURL");
    let location = &current["LocationData"];
    let country = text(location, "locCountryCode");
    let state = text(location, "locStateCode");
    let city = text(location, "locCityCode");
    let awards = current["ProfilePreferences"]["hide_profile_awards"]
        .as_i64()
        .unwrap_or(0)
        .to_string();
    let fields = [
        ("sessionID", web.session_id.as_str()),
        ("type", "profileSave"),
        ("personaName", persona.as_str()),
        ("real_name", real.as_str()),
        ("customURL", custom_url.as_str()),
        ("country", country.as_str()),
        ("state", state.as_str()),
        ("city", city.as_str()),
        ("summary", summary.as_str()),
        ("hide_profile_awards", awards.as_str()),
        ("json", "1"),
    ];
    check(&web.post_form(&web.profile_url("edit/"), &fields)?)
}

fn upload_avatar(web: &Web, avatar: &Avatar) -> Result<(), String> {
    let steamid = web.steamid.to_string();
    let (content_type, body) = avatar.multipart(&[
        ("type", "player_avatar_image"),
        ("sId", &steamid),
        ("sessionid", &web.session_id),
        ("doSub", "1"),
        ("json", "1"),
    ]);
    let answer = web.post_multipart(
        &Web::community_url("actions/FileUploader"),
        &web.profile_url("edit/avatar"),
        &content_type,
        &body,
    )?;
    check(&answer)
}

fn text(value: &Value, key: &str) -> String {
    value[key].as_str().unwrap_or_default().to_string()
}

/// The editor keeps the current profile as JSON in `data-profile-edit`.
fn current_profile(page: &str) -> Option<Value> {
    let start = page.find("data-profile-edit=\"")? + "data-profile-edit=\"".len();
    let end = start + page[start..].find('"')?;
    serde_json::from_str(&unescape(&page[start..end])).ok()
}

fn unescape(attribute: &str) -> String {
    attribute
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_current_profile() {
        let page = r#"<div id="profile_edit_config" data-profile-edit="{&quot;strPersonaName&quot;:&quot;A &amp;amp; B&quot;,&quot;strRealName&quot;:&quot;&quot;}"></div>"#;
        let current = current_profile(page).unwrap();
        assert_eq!(text(&current, "strPersonaName"), "A &amp; B");
        assert_eq!(text(&current, "strRealName"), "");
        assert!(current_profile("<html></html>").is_none());
    }

    #[test]
    fn refuses_an_empty_edit() {
        assert!(ProfileEdit::default().validate().is_err());
        let rename = ProfileEdit {
            persona_name: "Someone".into(),
            ..ProfileEdit::default()
        };
        assert!(rename.validate().is_ok());
        let long = ProfileEdit {
            persona_name: "x".repeat(MAX_NAME + 1),
            ..ProfileEdit::default()
        };
        assert!(long.validate().is_err());
    }
}
