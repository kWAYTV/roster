use serde::Serialize;
use tauri::AppHandle;

use super::{after_account_change, run_blocking};
use crate::intake::Imported;

#[derive(Serialize)]
pub struct ClassifyResult {
    pub importable: Vec<String>,
    pub expired: Vec<String>,
    pub new_count: usize,
    pub update_count: usize,
}

#[tauri::command]
pub fn read_clipboard() -> Result<String, String> {
    crate::intake::read_clipboard()
}

#[tauri::command]
pub fn classify_import(payload: String) -> ClassifyResult {
    let outcome = crate::intake::classify(&payload);
    ClassifyResult {
        importable: outcome.importable,
        expired: outcome.expired,
        new_count: outcome.new_count,
        update_count: outcome.update_count,
    }
}

#[tauri::command]
pub async fn import_accounts(
    app: AppHandle,
    payload: String,
    without_sign_in: bool,
) -> Result<Imported, String> {
    run_blocking(move || {
        let imported = import_and_refresh(&app, &payload, without_sign_in)?;
        if !without_sign_in {
            if let Some(steamid) = signed_in_steamid() {
                super::cs2::copy_settings_after_sign_in(&app, &steamid);
            }
        }
        Ok(imported)
    })
    .await
}

/// Import, then refresh the tray and window like any other account change.
pub(crate) fn import_and_refresh(
    app: &AppHandle,
    payload: &str,
    without_sign_in: bool,
) -> Result<Imported, String> {
    let mut steamids = Vec::new();
    let message = after_account_change(
        app,
        crate::intake::import_text(payload, without_sign_in).map(|imported| {
            steamids = imported.steamids;
            imported.message
        }),
    )?;
    Ok(Imported { message, steamids })
}

/// The roster account Steam will sign in to next.
fn signed_in_steamid() -> Option<String> {
    let name = crate::steam_client::autologin_user()?;
    crate::roster::list()
        .ok()?
        .into_iter()
        .find(|account| account.account_name.eq_ignore_ascii_case(&name))
        .map(|account| account.steamid)
}
