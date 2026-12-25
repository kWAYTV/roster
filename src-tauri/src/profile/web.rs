//! A steamcommunity.com sign-in made from the account's Steam connection.
//!
//! The access token comes from `Authentication.GenerateAccessTokenForApp`
//! asked over the signed-in connection, never the HTTP Web API, which
//! revokes client refresh tokens.

use std::time::Duration;

use serde_json::Value;
use ureq::Agent;

use crate::steam_cm::{wire, wire::Msg, Session};

const COMMUNITY: &str = "https://steamcommunity.com";
const GENERATE: &str = "Authentication.GenerateAccessTokenForApp#1";
/// Don't ask for a new refresh token: the saved one must keep working.
const NO_RENEWAL: u64 = 0;
const TIMEOUT: Duration = Duration::from_secs(30);
const SESSION_ID_LEN: usize = 24;

pub struct Web {
    pub steamid: u64,
    pub session_id: String,
    cookie: String,
    agent: Agent,
}

impl Web {
    pub fn sign_in(
        session: &mut Session,
        refresh_token: &str,
        steamid: u64,
    ) -> Result<Self, String> {
        let request = Msg::new()
            .text(1, refresh_token)
            .fixed64(2, steamid)
            .varint(3, NO_RENEWAL)
            .into_bytes();
        let (result, reply) = session.call(GENERATE, &request)?;
        let access = wire::bytes_at(&reply, 1)
            .and_then(|bytes| std::str::from_utf8(bytes).ok())
            .filter(|token| !token.is_empty());
        let Some(access) = access.filter(|_| result == 1) else {
            return Err(format!(
                "Steam would not sign in to the Community site (code {result})."
            ));
        };
        let mut session_id = uuid::Uuid::new_v4().simple().to_string();
        session_id.truncate(SESSION_ID_LEN);
        let cookie = format!("steamLoginSecure={steamid}%7C%7C{access}; sessionid={session_id}");
        let agent = Agent::config_builder()
            .timeout_global(Some(TIMEOUT))
            .build()
            .new_agent();
        Ok(Self {
            steamid,
            session_id,
            cookie,
            agent,
        })
    }

    pub fn profile_url(&self, path: &str) -> String {
        format!("{COMMUNITY}/profiles/{}/{path}", self.steamid)
    }

    pub fn community_url(path: &str) -> String {
        format!("{COMMUNITY}/{path}")
    }

    pub fn get_text(&self, url: &str) -> Result<String, String> {
        let mut response = self
            .agent
            .get(url)
            .header("Cookie", &self.cookie)
            .call()
            .map_err(|e| e.to_string())?;
        response
            .body_mut()
            .read_to_string()
            .map_err(|e| e.to_string())
    }

    pub fn post_form(&self, url: &str, fields: &[(&str, &str)]) -> Result<Value, String> {
        let response = self
            .agent
            .post(url)
            .header("Cookie", &self.cookie)
            .send_form(fields.iter().copied());
        read_json(response)
    }

    pub fn post_multipart(
        &self,
        url: &str,
        referer: &str,
        content_type: &str,
        body: &[u8],
    ) -> Result<Value, String> {
        let response = self
            .agent
            .post(url)
            .header("Cookie", &self.cookie)
            .header("Referer", referer)
            .content_type(content_type)
            .send(body);
        read_json(response)
    }
}

fn read_json(
    response: Result<ureq::http::Response<ureq::Body>, ureq::Error>,
) -> Result<Value, String> {
    let mut response = response.map_err(|e| e.to_string())?;
    let text = response
        .body_mut()
        .read_to_string()
        .map_err(|e| e.to_string())?;
    serde_json::from_str(&text)
        .map_err(|_| "Steam sent back a page instead of an answer.".to_string())
}

/// Steam answers `success` as `1`, `true` or an error number.
pub fn check(answer: &Value) -> Result<(), String> {
    let ok = match &answer["success"] {
        Value::Bool(ok) => *ok,
        Value::Number(n) => n.as_i64() == Some(1),
        _ => false,
    };
    if ok {
        return Ok(());
    }
    let message = ["errmsg", "message", "error"]
        .iter()
        .find_map(|key| answer[key].as_str().filter(|text| !text.is_empty()));
    Err(message.unwrap_or("Steam refused the change.").to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn reads_steam_answers() {
        assert!(check(&json!({"success": 1})).is_ok());
        assert!(check(&json!({"success": true})).is_ok());
        assert_eq!(
            check(&json!({"success": 2, "errmsg": "Too fast"})),
            Err("Too fast".to_string())
        );
        assert_eq!(
            check(&json!({"success": false})),
            Err("Steam refused the change.".to_string())
        );
    }
}
