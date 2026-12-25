//! Drop every CS2 Workshop subscription on an account, so Steam stops
//! downloading maps it never asked for.
//!
//! This goes over the client connection on purpose. Sending a client refresh
//! token to Steam's web token endpoint gets the token revoked.

use crate::steam_cm::{wire, wire::Msg, CmError, Session};

const CS2_APP: u64 = 730;
const PAGE_SIZE: u64 = 100;
const MAX_PAGES: u64 = 20;
const SUBSCRIPTIONS_LIST: u64 = 1;
const OK: i32 = 1;

#[derive(Debug, PartialEq, Eq)]
pub struct Cleared {
    pub removed: usize,
    pub total: usize,
}

/// Unsubscribe from every CS2 Workshop item on the account.
pub fn clear(steamid: &str, refresh_token: &str) -> Result<Cleared, String> {
    let steamid64: u64 = steamid
        .parse()
        .map_err(|_| "The SteamID is not a valid number.".to_string())?;
    let mut session = Session::sign_in(refresh_token, steamid64)?;
    let items = subscriptions(&mut session, steamid64)?;
    let mut removed = 0;
    for item in &items {
        let request = Msg::new()
            .varint(1, *item)
            .varint(2, SUBSCRIPTIONS_LIST)
            .varint(3, CS2_APP)
            .flag(4, true)
            .into_bytes();
        if matches!(
            session.call("PublishedFile.Unsubscribe#1", &request),
            Ok((OK, _))
        ) {
            removed += 1;
        }
    }
    Ok(Cleared {
        removed,
        total: items.len(),
    })
}

fn subscriptions(session: &mut Session, steamid: u64) -> Result<Vec<u64>, CmError> {
    let mut ids = Vec::new();
    for page in 1..=MAX_PAGES {
        let request = Msg::new()
            .fixed64(1, steamid)
            .varint(2, CS2_APP)
            .varint(4, page)
            .varint(5, PAGE_SIZE)
            .text(6, "mysubscriptions")
            .flag(18, true)
            .into_bytes();
        let (result, body) = session.call("PublishedFile.GetUserFiles#1", &request)?;
        if result != OK {
            return Err(CmError::Network(format!(
                "Steam would not list Workshop items (code {result})."
            )));
        }
        let total = wire::int_at(&body, 1).unwrap_or(0) as usize;
        let found = page_ids(&body);
        let last_page = (found.len() as u64) < PAGE_SIZE;
        ids.extend(found);
        if last_page || ids.len() >= total {
            break;
        }
    }
    Ok(ids)
}

fn page_ids(body: &[u8]) -> Vec<u64> {
    wire::all_bytes(body, 3)
        .filter_map(|details| wire::int_at(details, 2))
        .filter(|id| *id != 0)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_ids_from_a_page() {
        let body = Msg::new()
            .varint(1, 2)
            .nested(3, Msg::new().varint(1, 1).varint(2, 111))
            .nested(3, Msg::new().varint(1, 1).varint(2, 222))
            .into_bytes();
        assert_eq!(page_ids(&body), vec![111, 222]);
        assert!(page_ids(&[]).is_empty());
    }
}
