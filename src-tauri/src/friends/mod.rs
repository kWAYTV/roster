//! Empty an account's friends list: friends and pending requests both ways.
//! Blocked and ignored players stay as they are.

use std::time::Duration;

use crate::steam_cm::{emsg, wire, wire::Msg, Session};

/// Steam does not push the friends list to this kind of session, so ask for it.
const GET_FRIENDS_LIST: &str = "FriendsList.GetFriendsList#1";
const SETTLE: Duration = Duration::from_secs(2);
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
    let targets = removable_ids(&friends_list(session)?);
    for id in &targets {
        let body = Msg::new().fixed64(1, *id).into_bytes();
        session.send_message(emsg::REMOVE_FRIEND, &body)?;
        std::thread::sleep(PACE);
    }
    if targets.is_empty() {
        return Ok(Removed {
            removed: 0,
            total: 0,
        });
    }

    // Count from a fresh list rather than trusting that each send landed.
    std::thread::sleep(SETTLE);
    let left = removable_ids(&friends_list(session)?);
    let removed = targets.iter().filter(|id| !left.contains(id)).count();
    Ok(Removed {
        removed,
        total: targets.len(),
    })
}

/// The list as a `CMsgClientFriendsList` body.
fn friends_list(session: &mut Session) -> Result<Vec<u8>, String> {
    let (result, reply) = session.call(GET_FRIENDS_LIST, &[])?;
    if result != 1 {
        return Err(format!(
            "Steam would not send the friends list (code {result})."
        ));
    }
    Ok(wire::bytes_at(&reply, 1)
        .map(<[u8]>::to_vec)
        .unwrap_or_default())
}

fn removable_ids(list: &[u8]) -> Vec<u64> {
    entries(list)
        .filter(|(id, relationship)| is_person(*id) && removable(*relationship))
        .map(|(id, _)| id)
        .collect()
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
        assert_eq!(removable_ids(&body), vec![PERSON, PERSON + 1, PERSON + 2]);
    }
}
