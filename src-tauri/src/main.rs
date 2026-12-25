// Hide the console window in release builds; keep it for debug.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(not(windows))]
compile_error!("Roster only supports Windows.");

fn main() {
    // Helper modes must run before Tauri: the single-instance plugin would
    // otherwise hand the command line to the already-open window.
    if let Some(code) = roster_lib::run_helper() {
        std::process::exit(code);
    }
    roster_lib::run();
}
