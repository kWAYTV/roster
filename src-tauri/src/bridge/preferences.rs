use tauri::{AppHandle, Emitter};

use crate::preferences::Preferences;

#[tauri::command]
pub fn get_preferences() -> Preferences {
    crate::preferences::load()
}

#[tauri::command]
pub fn save_preferences(app: AppHandle, mut preferences: Preferences) -> Result<(), String> {
    preferences.steam_install_path = preferences.steam_install_path.trim().to_string();
    if !preferences.steam_install_path.is_empty() {
        crate::steam_client::require_install(std::path::Path::new(
            &preferences.steam_install_path,
        ))?;
    }
    crate::preferences::save(&preferences)?;
    crate::window::apply_capture(&app, preferences.hide_from_capture);
    let _ = crate::tray::rebuild(&app);
    let _ = app.emit("preferences-changed", ());
    Ok(())
}
