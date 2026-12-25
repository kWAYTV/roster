//! Get an account ready before its first sign-in: one Steam connection runs
//! every chosen step in turn, and one failed step doesn't stop the rest.

use serde::Deserialize;

use crate::loadout::{self, Loadout};
use crate::profile::{self, Avatar, ProfileEdit};
use crate::steam_cm::Session;

#[derive(Debug, Clone, Default, Deserialize)]
pub struct Steps {
    #[serde(default)]
    pub workshop: bool,
    #[serde(default)]
    pub friends: bool,
    #[serde(default)]
    pub loadout: bool,
    /// Profile changes, when that step is on.
    #[serde(default)]
    pub profile: Option<ProfileEdit>,
}

impl Steps {
    pub fn any(&self) -> bool {
        self.workshop || self.friends || self.loadout || self.profile.is_some()
    }
}

#[derive(Debug, Default, PartialEq, Eq)]
pub struct Report {
    /// What got done, in step order.
    pub done: Vec<String>,
    /// What went wrong, in step order.
    pub failed: Vec<String>,
}

pub fn run(
    steamid: &str,
    refresh_token: &str,
    steps: &Steps,
    chosen: &Loadout,
) -> Result<Report, String> {
    if !steps.any() {
        return Err("Pick at least one step.".into());
    }
    if steps.loadout {
        chosen.validate()?;
    }
    if let Some(edit) = &steps.profile {
        edit.validate()?;
    }
    // Read the picture before signing in, so a bad file fails fast.
    let avatar = match &steps.profile {
        Some(edit) if !edit.avatar.trim().is_empty() => Some(Avatar::load(&edit.avatar)?),
        _ => None,
    };
    let steamid64: u64 = steamid
        .parse()
        .map_err(|_| "The SteamID is not a valid number.".to_string())?;
    let mut session = Session::sign_in(refresh_token, steamid64)?;
    let mut report = Report::default();

    if steps.workshop {
        match crate::workshop::clear(&mut session, steamid64) {
            Ok(c) if c.removed < c.total => report.failed.push(format!(
                "{} of {} Workshop items stayed",
                c.total - c.removed,
                c.total
            )),
            Ok(c) => report
                .done
                .push(count(c.removed, "Workshop item", "Workshop items")),
            Err(e) => report.failed.push(format!("Workshop: {e}")),
        }
    }
    if steps.friends {
        match crate::friends::clear(&mut session) {
            Ok(r) if r.removed < r.total => report.failed.push(format!(
                "{} of {} friends stayed",
                r.total - r.removed,
                r.total
            )),
            Ok(r) => report.done.push(count(r.removed, "friend", "friends")),
            Err(e) => report.failed.push(format!("Friends: {e}")),
        }
    }
    if let Some(edit) = &steps.profile {
        match profile::apply(
            &mut session,
            refresh_token,
            steamid64,
            edit,
            avatar.as_ref(),
        ) {
            Ok(failed) if failed.is_empty() => report.done.push(PROFILE.into()),
            Ok(failed) => report.failed.extend(failed),
            Err(e) => report.failed.push(format!("Profile: {e}")),
        }
    }
    // Last: it tells Steam the account is playing CS2.
    if steps.loadout {
        match loadout::apply(&mut session, steamid64, chosen) {
            Ok(o) if o.failed.is_empty() => report.done.push(LOADOUT.into()),
            Ok(o) => report
                .failed
                .push(format!("{} didn't take", o.failed.join(", "))),
            Err(e) => report.failed.push(format!("Loadout: {e}")),
        }
    }
    Ok(report)
}

const LOADOUT: &str = "loadout";
const PROFILE: &str = "profile";

fn count(n: usize, one: &str, many: &str) -> String {
    match n {
        1 => format!("1 {one}"),
        _ => format!("{n} {many}"),
    }
}

impl Report {
    /// "Removed 12 friends and 3 Workshop items, updated profile, applied loadout"
    pub fn summary(&self) -> String {
        let removed: Vec<&str> = self
            .done
            .iter()
            .map(String::as_str)
            .filter(|item| ![LOADOUT, PROFILE].contains(item))
            .collect();
        let mut parts = Vec::new();
        if !removed.is_empty() {
            parts.push(format!("removed {}", removed.join(" and ")));
        }
        if self.done.iter().any(|item| item == PROFILE) {
            parts.push("updated profile".to_string());
        }
        if self.done.iter().any(|item| item == LOADOUT) {
            parts.push("applied loadout".to_string());
        }
        let sentence = parts.join(", ");
        let mut chars = sentence.chars();
        chars.next().map_or_else(String::new, |first| {
            first.to_uppercase().chain(chars).collect()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sums_up_what_got_done() {
        let report = Report {
            done: vec![
                "12 friends".into(),
                "1 Workshop item".into(),
                "loadout".into(),
            ],
            failed: Vec::new(),
        };
        assert_eq!(
            report.summary(),
            "Removed 12 friends and 1 Workshop item, applied loadout"
        );
        let only_loadout = Report {
            done: vec!["loadout".into()],
            failed: Vec::new(),
        };
        assert_eq!(only_loadout.summary(), "Applied loadout");
        let profile_and_loadout = Report {
            done: vec!["profile".into(), "loadout".into()],
            failed: Vec::new(),
        };
        assert_eq!(
            profile_and_loadout.summary(),
            "Updated profile, applied loadout"
        );
    }
}
