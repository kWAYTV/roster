use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use super::{find_account, run_blocking};
use crate::cs2_settings;
use crate::loadout::{self, Loadout, Weapon};
use crate::roster::Account;

const COPY_NOW_WAIT: Duration = Duration::from_secs(10);
const COPY_AFTER_SIGN_IN_WAIT: Duration = Duration::from_secs(90);

#[derive(Serialize)]
pub struct LoadoutEditor {
    loadout: Loadout,
    weapons: &'static [Weapon],
}

#[tauri::command]
pub fn get_loadout() -> LoadoutEditor {
    LoadoutEditor {
        loadout: loadout::load(),
        weapons: loadout::WEAPONS,
    }
}

#[tauri::command]
pub fn save_loadout(loadout: Loadout) -> Result<(), String> {
    loadout::save(&loadout)
}

#[tauri::command]
pub async fn apply_loadout(app: AppHandle, steamids: Vec<String>) -> Result<String, String> {
    run_blocking(move || {
        let chosen = loadout::load();
        each_account(&app, &steamids, ("Loadout", "Loadout applied"), |account| {
            refuse_if_playing(account)?;
            let token = token_for(account)?;
            let outcome = loadout::apply(&account.steamid, &token, &chosen)?;
            if outcome.failed.is_empty() {
                Ok(())
            } else {
                Err(format!("{} didn't take", outcome.failed.join(", ")))
            }
        })
    })
    .await
}

#[tauri::command]
pub async fn clear_workshop(app: AppHandle, steamids: Vec<String>) -> Result<String, String> {
    run_blocking(move || {
        let mut removed = 0;
        let summary = each_account(
            &app,
            &steamids,
            ("Workshop", "Workshop cleared"),
            |account| {
                let token = token_for(account)?;
                let cleared = crate::workshop::clear(&account.steamid, &token)?;
                removed += cleared.removed;
                if cleared.removed < cleared.total {
                    return Err(format!(
                        "{} of {} Workshop items stayed",
                        cleared.total - cleared.removed,
                        cleared.total
                    ));
                }
                Ok(())
            },
        )?;
        Ok(match (steamids.len(), removed) {
            (1, 0) => "No Workshop subscriptions to clear".to_string(),
            (1, 1) => "Removed 1 Workshop subscription".to_string(),
            (1, n) => format!("Removed {n} Workshop subscriptions"),
            _ => summary,
        })
    })
    .await
}

/// Copy `source`'s CS2 settings to `target`, which must be signed in to Steam now.
#[tauri::command]
pub async fn copy_cs2_settings(source: String, target: String) -> Result<String, String> {
    run_blocking(move || {
        let result = cs2_settings::copy_settings(&source, &target, COPY_NOW_WAIT);
        log(&result);
        result
    })
    .await
}

/// After a sign-in, copy the chosen account's CS2 settings in the background.
pub(crate) fn copy_settings_after_sign_in(app: &AppHandle, steamid: &str) {
    let source = crate::preferences::load().cs2_settings_from;
    if source.is_empty() || source == steamid {
        return;
    }
    let app = app.clone();
    let target = steamid.to_string();
    std::thread::spawn(move || {
        let result = cs2_settings::copy_settings(&source, &target, COPY_AFTER_SIGN_IN_WAIT);
        log(&result);
        match result {
            Ok(message) => {
                let _ = app.emit("status", message);
            }
            // Another sign-in started; that one copies instead.
            Err(error) if error.starts_with("A newer sign-in") => {}
            Err(error) => {
                let _ = app.emit("status-error", format!("CS2 settings: {error}"));
            }
        }
    });
}

/// Run `task` for each account in order and sum it up in one line.
fn each_account(
    app: &AppHandle,
    steamids: &[String],
    (what, done_label): (&str, &str),
    mut task: impl FnMut(&Account) -> Result<(), String>,
) -> Result<String, String> {
    let total = steamids.len();
    let mut failures = Vec::new();
    for (index, steamid) in steamids.iter().enumerate() {
        if total > 1 {
            let _ = app.emit("status", format!("{what} {} of {total}", index + 1));
        }
        let outcome = match find_account(steamid) {
            Ok(account) => {
                task(&account).map_err(|error| (account.display_name().to_string(), error))
            }
            Err(error) => Err((steamid.clone(), error)),
        };
        if let Err((name, error)) = outcome {
            crate::log::append(format!("Error: {what} for {name}: {error}"));
            failures.push((name, error));
        }
    }
    let done = total - failures.len();
    match (total, failures.as_slice()) {
        (1, []) => Ok(done_label.to_string()),
        (1, [(_, error)]) => Err(error.clone()),
        (_, []) => Ok(format!("{done_label} on {total} accounts")),
        (_, [(name, error), ..]) if done == 0 => Err(format!("{what} failed. {name}: {error}")),
        (_, [(name, error), ..]) => Err(format!(
            "{done_label} on {done} of {total} accounts. {name}: {error}"
        )),
    }
}

fn token_for(account: &Account) -> Result<String, String> {
    crate::login::usable_token(&account.account_name, &account.steamid)
}

/// Joining the CS2 item server as an account kicks that account out of a live match.
fn refuse_if_playing(account: &Account) -> Result<(), String> {
    let signed_in = crate::steam_client::autologin_user()
        .is_some_and(|name| name.eq_ignore_ascii_case(&account.account_name));
    if signed_in && crate::steam_client::is_cs2_running() {
        return Err("Close CS2 first, it's running on this account".into());
    }
    Ok(())
}

fn log(result: &Result<String, String>) {
    match result {
        Ok(message) => crate::log::append(message.clone()),
        Err(error) => crate::log::append(format!("Error: CS2 settings: {error}")),
    }
}
