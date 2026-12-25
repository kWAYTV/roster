//! Put the saved loadout on an account through the CS2 game coordinator.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use crate::steam_cm::{wire::Msg, Session};

use super::catalog::{weapon_by_def, Side};
use super::coordinator::{self, CS2_APP};
use super::inventory::Equipped;
use super::preset::Loadout;

const SET_SLOTS: u32 = 2531;
const STOCK_ITEM_FLAG: u64 = 0xF000_0000_0000_0000;
const WELCOME_WAIT: Duration = Duration::from_secs(20);
const RECHECK_WAIT: Duration = Duration::from_secs(15);
const REPLY_WAIT: Duration = Duration::from_secs(8);
const REPLY_QUIET: Duration = Duration::from_millis(1500);

/// One game coordinator session at a time keeps a bulk apply from tripping
/// Steam's sign-in rate limit.
static GATE: Mutex<()> = Mutex::new(());

#[derive(Debug, PartialEq, Eq)]
pub struct Outcome {
    pub changed: usize,
    pub failed: Vec<String>,
}

pub fn apply(steamid: &str, refresh_token: &str, loadout: &Loadout) -> Result<Outcome, String> {
    loadout.validate()?;
    let steamid64: u64 = steamid
        .parse()
        .map_err(|_| "The SteamID is not a valid number.".to_string())?;
    let account_id = steamid64 as u32;
    let _gate = GATE.lock().unwrap_or_else(|p| p.into_inner());

    let mut session = Session::sign_in(refresh_token, steamid64)?;
    session.set_playing(&[CS2_APP])?;
    let result = run(&mut session, account_id, loadout);
    let _ = session.set_playing(&[]);
    result
}

fn run(session: &mut Session, account_id: u32, loadout: &Loadout) -> Result<Outcome, String> {
    let welcome = coordinator::welcome(session, WELCOME_WAIT)?;
    let mut equipped = Equipped::from_welcome(&welcome, account_id);
    let wanted = loadout.assignments();
    let pending = differences(&equipped, &wanted);
    if pending.is_empty() {
        return Ok(Outcome {
            changed: 0,
            failed: Vec::new(),
        });
    }

    let change = equipped
        .cache_version
        .map_or(1, |version| (version as u32).wrapping_add(1));
    session.gc_send(CS2_APP, SET_SLOTS, &set_slots_body(&pending, change))?;
    for update in session.gc_drain(CS2_APP, Instant::now() + REPLY_WAIT, REPLY_QUIET)? {
        equipped.apply(&update);
    }

    // Updates can arrive split or not at all; a fresh welcome is the full truth.
    if !differences(&equipped, &pending).is_empty() {
        if let Ok(fresh) = coordinator::welcome(session, RECHECK_WAIT) {
            equipped = Equipped::from_welcome(&fresh, account_id);
        }
    }
    let missed = differences(&equipped, &pending);
    Ok(Outcome {
        changed: pending.len() - missed.len(),
        failed: missed.iter().map(describe).collect(),
    })
}

fn differences(equipped: &Equipped, wanted: &[(Side, u32, u32)]) -> Vec<(Side, u32, u32)> {
    wanted
        .iter()
        .copied()
        .filter(|(side, slot, def)| equipped.weapon_in(*side, *slot) != Some(*def))
        .collect()
}

fn set_slots_body(slots: &[(Side, u32, u32)], change: u32) -> Vec<u8> {
    let mut body = Msg::new();
    for (side, slot, def) in slots {
        body = body.nested(
            1,
            Msg::new()
                .varint(1, u64::from(side.class_id()))
                .varint(2, u64::from(*slot))
                .varint(3, STOCK_ITEM_FLAG | u64::from(*def)),
        );
    }
    body.varint(2, u64::from(change)).into_bytes()
}

fn describe((side, _, def): &(Side, u32, u32)) -> String {
    let name = weapon_by_def(*def).map_or("Unknown weapon", |weapon| weapon.name);
    format!("{} {name}", side.label())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::steam_cm::wire;

    #[test]
    fn set_slots_body_carries_stock_item_ids() {
        let body = set_slots_body(&[(Side::Ct, 2, 61)], 78);
        let slot = wire::bytes_at(&body, 1).unwrap();
        assert_eq!(wire::int_at(slot, 1), Some(3));
        assert_eq!(wire::int_at(slot, 2), Some(2));
        assert_eq!(wire::int_at(slot, 3), Some(STOCK_ITEM_FLAG | 61));
        assert_eq!(wire::int_at(&body, 2), Some(78));
    }

    #[test]
    fn nothing_differs_on_a_factory_account() {
        let equipped = Equipped::new(1);
        let wanted = Loadout::factory().assignments();
        assert!(differences(&equipped, &wanted).is_empty());
    }
}

