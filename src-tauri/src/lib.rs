//! Roster: a Windows Steam login switcher.
//!
//! Screaming architecture: modules are named for what the app *does*
//! (`roster`, `intake`, `login`, `forget`, `export`, `reset`, `preferences`,
//! `presence`, `status`, `tokens`, `cooldown` via `metadata`). Steam/Windows
//! integration stays behind capability edges (`vdf`, `steam_config`,
//! `steam_client`, `secret`). `bridge`, `tray`, `window`, `protocol`, and
//! `hotkey` are delivery edges — not domain.

mod app_data;
mod bridge;
mod cs2_settings;
mod export;
mod forget;
#[cfg(windows)]
mod hotkey;
mod intake;
mod log;
mod loadout;
mod login;
mod metadata;
mod preferences;
mod presence;
#[cfg(windows)]
mod protocol;
mod reset;
mod roster;
mod secret;
mod shop;
mod status;
mod steam_client;
mod steam_cm;
mod steam_config;
mod tokens;
mod tray;
mod vdf;
mod window;
mod workshop;

/// Run a helper mode instead of the app when the command line asks for one.
pub fn run_helper() -> Option<i32> {
    let args: Vec<String> = std::env::args().collect();
    cs2_settings::run_if_requested(&args)
}

pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init());

    #[cfg(windows)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            tray::focus_window(app);
            protocol::handle_args(app, &args);
        }))
        // Position only — size/maximize are fixed in tauri.conf.json.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::VISIBLE,
                )
                .build(),
        )
        .plugin(tauri_plugin_global_shortcut::Builder::new().build());

    builder
        .setup(|app| {
            app_data::init(app.handle()).map_err(std::io::Error::other)?;
            #[cfg(windows)]
            {
                tray::setup(app.handle())?;
                protocol::setup(app.handle());
                hotkey::setup(app.handle()).map_err(std::io::Error::other)?;
            }
            metadata::start_cooldown_watch(app.handle().clone());
            window::apply_capture_preferences(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bridge::roster::list_accounts,
            bridge::roster::remove_account,
            bridge::roster::remove_accounts,
            bridge::intake::read_clipboard,
            bridge::intake::classify_import,
            bridge::intake::import_accounts,
            bridge::login::sign_in,
            bridge::cs2::get_loadout,
            bridge::cs2::save_loadout,
            bridge::cs2::apply_loadout,
            bridge::cs2::clear_workshop,
            bridge::cs2::copy_cs2_settings,
            bridge::shop::shop_storefront,
            bridge::shop::save_shop_key,
            bridge::shop::forget_shop_key,
            bridge::shop::buy_accounts,
            bridge::cooldown::set_cooldown,
            bridge::cooldown::clear_cooldown,
            bridge::cooldown::set_cooldown_many,
            bridge::cooldown::clear_cooldown_many,
            bridge::metadata::set_pinned,
            bridge::metadata::set_pinned_many,
            bridge::metadata::set_note,
            bridge::metadata::clear_notes_many,
            bridge::metadata::set_tags,
            bridge::metadata::set_account_overrides,
            bridge::metadata::export_metadata,
            bridge::metadata::import_metadata,
            bridge::status::refresh_statuses,
            bridge::tokens::check_tokens,
            bridge::reset::clear_cache,
            bridge::preferences::get_preferences,
            bridge::preferences::save_preferences,
            bridge::export::export_token_entries,
            bridge::util::write_clipboard,
            bridge::util::write_text_file,
            bridge::util::read_text_file,
            bridge::util::is_steam_running,
            bridge::util::open_steam_profile,
            bridge::util::open_external_url,
            bridge::logs::get_logs,
            bridge::logs::clear_logs,
        ])
        .run(tauri::generate_context!())
        .expect("failed to start Roster");
}
