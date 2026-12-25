//! Empty an account's friends list: friends and pending requests both ways.
//! Blocked and ignored players stay as they are.

use std::time::{Duration, Instant};

use crate::steam_cm::{emsg, wire, wire::Msg, CmError, Session};

const LIST_WAIT: Duration = Duration::from_secs(10);
const CONFIRM_WAIT: Duration = Duration::from_secs(4);
const PACE: Duration = Duration::from_millis(120);
const INDIVIDUAL: u64 = 1;
const REQUEST_RECIPIENT: u64 = 2;
const FRIEND: u64 = 3;
const REQUEST_INITIATOR: u64 = 4;
const NONE: u64 = 0;

#[derive(Debug, PartialEq, Eq)]
pub struct Removed {
    pub removed: usize,
    pub total: usize,
}

/// Remove everyone on the signed-in account's friends list.
pub fn clear(session: &mut Session) -> Result<Removed, String> {
    let full = session
        .wait_message(emsg::FRIENDS_LIST, Instant::now() + LIST_WAIT, |body| {
            !is_incremental(body)
        })?
        .ok_or_else(|| String::from("Steam did not send the friends list."))?;
    let targets: Vec<u64> = entries(&full)
        .filter(|(id, relationship)| is_person(*id) && removable(*relationship))
        .map(|(id, _)| id)
        .collect();

    for id in &targets {
        let body = Msg::new().fixed64(1, *id).into_bytes();
        session.send_message(emsg::REMOVE_FRIEND, &body)?;
        std::thread::sleep(PACE);
    }

    let removed = confirmations(session, &targets)?;
    Ok(Removed {
        removed,
        total: targets.len(),
    })
}

/// Steam answers each removal with an incremental list update that drops
/// the relationship to none. Count those.
fn confirmations(session: &mut Session, targets: &[u64]) -> Result<usize, CmError> {
    let mut pending: Vec<u64> = targets.to_vec();
    let deadline = Instant::now() + CONFIRM_WAIT;
    while !pending.is_empty() {
        let Some(update) = session.wait_message(emsg::FRIENDS_LIST, deadline, is_incremental)?
        else {
            break;
        };
        for (id, relationship) in entries(&update) {
            if relationship == NONE {
                pending.retain(|target| *target != id);
            }
        }
    }
    Ok(targets.len() - pending.len())
}

fn is_incremental(body: &[u8]) -> bool {
    wire::int_at(body, 1) == Some(1)
}

fn entries(body: &[u8]) -> impl Iterator<Item = (u64, u64)> + '_ {
    wire::all_bytes(body, 2).filter_map(|friend| {
        let id = wire::int_at(friend, 1)?;
        Some((id, wire::int_at(friend, 2).unwrap_or(NONE)))
    })
}

/// Groups share the list with people; only individual accounts are friends.
fn is_person(steamid: u64) -> bool {
    (steamid >> 52) & 0xF == INDIVIDUAL
}

fn removable(relationship: u64) -> bool {
    matches!(relationship, FRIEND | REQUEST_RECIPIENT | REQUEST_INITIATOR)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PERSON: u64 = 76_561_198_000_000_001;
    const GROUP: u64 = 103_582_791_400_000_000;

    fn friend(id: u64, relationship: u64) -> Msg {
        Msg::new().fixed64(1, id).varint(2, relationship)
    }

    #[test]
    fn picks_friends_and_requests_but_not_groups_or_blocks() {
        let body = Msg::new()
            .flag(1, false)
            .nested(2, friend(PERSON, FRIEND))
            .nested(2, friend(PERSON + 1, REQUEST_RECIPIENT))
            .nested(2, friend(PERSON + 2, REQUEST_INITIATOR))
            .nested(2, friend(PERSON + 3, 1))
            .nested(2, friend(GROUP, FRIEND))
            .into_bytes();
        let picked: Vec<u64> = entries(&body)
            .filter(|(id, relationship)| is_person(*id) && removable(*relationship))
            .map(|(id, _)| id)
            .collect();
        assert_eq!(picked, vec![PERSON, PERSON + 1, PERSON + 2]);
        assert!(!is_incremental(&body));
    }

    #[test]
    fn reads_an_update() {
        let body = Msg::new()
            .flag(1, true)
            .nested(2, friend(PERSON, NONE))
            .into_bytes();
        assert!(is_incremental(&body));
        assert_eq!(entries(&body).collect::<Vec<_>>(), vec![(PERSON, NONE)]);
    }
}
