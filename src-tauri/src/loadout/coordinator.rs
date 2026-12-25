//! Opening a CS2 game coordinator session on top of a signed-in connection.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use crate::steam_cm::{wire::Msg, CmError, Session};

pub const CS2_APP: u32 = 730;
const HELLO: u32 = 4006;
const WELCOME: u32 = 4004;
const HELLO_EVERY: Duration = Duration::from_secs(4);
const VERSION_TTL: Duration = Duration::from_secs(30 * 60);
// The newest build the GC is tracked to expect, kept current by SteamDB.
const TRACKED_STEAM_INF: &str =
    "https://raw.githubusercontent.com/SteamDatabase/GameTracking-CS2/master/game/csgo/steam.inf";

static VERSION: Mutex<Option<(u32, Instant)>> = Mutex::new(None);

/// Say hello until the GC welcomes us, and return the welcome body.
/// The GC ignores clients that report an outdated build, so the version matters.
pub fn welcome(session: &mut Session, within: Duration) -> Result<Vec<u8>, CmError> {
    let hello = Msg::new()
        .varint(1, u64::from(client_version()))
        .varint(3, 0)
        .varint(4, 0)
        .varint(9, 0)
        .into_bytes();
    let give_up = Instant::now() + within;
    while Instant::now() < give_up {
        session.gc_send(CS2_APP, HELLO, &hello)?;
        let wait_until = give_up.min(Instant::now() + HELLO_EVERY);
        if let Some(message) = session.gc_wait(CS2_APP, wait_until, |m| m.kind == WELCOME)? {
            return Ok(message.body);
        }
    }
    Err(CmError::Timeout(
        "CS2's item server did not answer. Try again in a minute.",
    ))
}

/// The CS2 build to report: the newer of the tracked build and the installed one.
fn client_version() -> u32 {
    let mut cached = VERSION.lock().unwrap_or_else(|p| p.into_inner());
    if let Some((version, at)) = *cached {
        if at.elapsed() < VERSION_TTL {
            return version;
        }
    }
    let tracked = ureq::get(TRACKED_STEAM_INF)
        .config()
        .timeout_global(Some(Duration::from_secs(5)))
        .build()
        .call()
        .ok()
        .and_then(|mut response| response.body_mut().read_to_string().ok())
        .and_then(|text| parse_version(&text));
    let installed = crate::steam_client::install_dir()
        .ok()
        .and_then(|install| crate::steam_client::cs2_dir(&install))
        .and_then(|dir| std::fs::read_to_string(dir.join("game/csgo/steam.inf")).ok())
        .and_then(|text| parse_version(&text));
    let version = tracked.max(installed).unwrap_or(0);
    if version > 0 {
        *cached = Some((version, Instant::now()));
    }
    version
}

fn parse_version(steam_inf: &str) -> Option<u32> {
    steam_inf.lines().find_map(|line| {
        let (key, value) = line.split_once('=')?;
        key.trim()
            .eq_ignore_ascii_case("ClientVersion")
            .then(|| value.trim().parse().ok())
            .flatten()
    })
}

#[cfg(test)]
mod tests {
    use super::parse_version;

    #[test]
    fn reads_client_version_line() {
        let inf = "ClientVersion=2000955\nServerVersion=2000955\nPatchVersion=1.41.2.5\n";
        assert_eq!(parse_version(inf), Some(2_000_955));
        assert_eq!(parse_version("PatchVersion=1"), None);
    }
}
