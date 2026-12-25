use tauri::AppHandle;

use super::{after_account_change, find_account, run_blocking};

#[tauri::command]
pub async fn sign_in(
    app: AppHandle,
    steamid: String,
    force_invisible: Option<bool>,
) -> Result<String, String> {
    run_blocking(move || {
        let account = find_account(&steamid)?;
        let result = after_account_change(
            &app,
            crate::login::sign_in(&account, force_invisible.unwrap_or(false)),
        );
        if result.is_ok() {
            super::cs2::copy_settings_after_sign_in(&app, &account.steamid);
        }
        result
    })
    .await
}
