//! The child process that does the actual cloud write.
//!
//! Started as `roster.exe --push-cs2-settings <remote dir> <steamid|-> <dll> <seconds>`
//! with `SteamAppId=730`. It prints one result line and exits, which is what
//! makes Steam stop showing CS2 as running.

use std::path::Path;
use std::thread;
use std::time::{Duration, Instant};

use super::files::read_settings;
use super::steamworks::Steamworks;

pub const FLAG: &str = "--push-cs2-settings";
const RETRY: Duration = Duration::from_secs(2);

/// Run the helper when `args` ask for it. Returns the exit code, or `None` for a normal launch.
pub fn run_if_requested(args: &[String]) -> Option<i32> {
    if args.get(1).map(String::as_str) != Some(FLAG) {
        return None;
    }
    let line = match push(&args[2..]) {
        Ok(line) => line,
        Err(message) => format!("err {message}"),
    };
    println!("{line}");
    Some(0)
}

fn push(args: &[String]) -> Result<String, String> {
    let [remote, expected, dll, seconds] = args else {
        return Err("Bad helper arguments.".into());
    };
    let expected: Option<u64> = expected.parse().ok();
    let wait = Duration::from_secs(seconds.parse().unwrap_or(5));
    let files = read_settings(Path::new(remote))?;
    let steamworks = Steamworks::load(Path::new(dll))?;

    let give_up = Instant::now() + wait;
    let mut last = "Steam isn't running or isn't signed in.".to_string();
    loop {
        if let Some(connected) = steamworks.connect() {
            let current = connected.steam_id();
            if expected.is_none() || current == expected {
                let cloud = connected.enable_cloud();
                let written = files
                    .iter()
                    .filter(|(name, data)| connected.write(name, data))
                    .count();
                if written == 0 {
                    return Err("Steam Cloud refused the settings files.".into());
                }
                return Ok(format!("ok {written} {} {}", files.len(), u8::from(cloud)));
            }
            last = "Steam is signed in to a different account.".into();
        }
        if Instant::now() + RETRY > give_up {
            return Err(last);
        }
        thread::sleep(RETRY);
    }
}
