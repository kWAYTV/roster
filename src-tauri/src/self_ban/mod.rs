//! Permanently ban an account from CS2 on purpose.
//!
//! The CS2 game coordinator bans any account that sends it an empty
//! message 9144. The ban lands about 30 minutes later and cannot be undone.

use std::time::{Duration, Instant};

use crate::loadout::coordinator::{self, CS2_APP};
use crate::steam_cm::Session;

const BAN_TRIGGER: u32 = 9144;
const WELCOME_WAIT: Duration = Duration::from_secs(45);
// Keep the connection open briefly so the message leaves before we sign off.
const FLUSH_WAIT: Duration = Duration::from_secs(2);

/// Sign in, join the game coordinator, and send the ban trigger once.
pub fn ban(steamid: &str, refresh_token: &str) -> Result<(), String> {
    let steamid64: u64 = steamid
        .parse()
        .map_err(|_| "The SteamID is not a valid number.".to_string())?;
    let mut session = Session::sign_in(refresh_token, steamid64)?;
    session.set_playing(&[CS2_APP])?;
    let result = send_trigger(&mut session);
    let _ = session.set_playing(&[]);
    result
}

fn send_trigger(session: &mut Session) -> Result<(), String> {
    coordinator::welcome(session, WELCOME_WAIT)?;
    session.gc_send(CS2_APP, BAN_TRIGGER, &[])?;
    let _ = session.gc_drain(CS2_APP, Instant::now() + FLUSH_WAIT, FLUSH_WAIT);
    Ok(())
}
