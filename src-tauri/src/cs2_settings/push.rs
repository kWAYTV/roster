//! Start the helper process and read back what it did.

use std::io::Read;
use std::os::windows::process::CommandExt;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use super::files::remote_dir;
use super::helper::FLAG;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const SLACK: Duration = Duration::from_secs(15);
const POLL: Duration = Duration::from_millis(250);

/// One helper at a time: two processes initializing as CS2 would race on the same files.
static GATE: Mutex<()> = Mutex::new(());
/// Bumped by every copy, so a copy still waiting on an older sign-in steps aside.
static LATEST: AtomicU64 = AtomicU64::new(0);

/// Copy `source`'s CS2 settings into `target`'s cloud. Waits up to `wait` for
/// Steam to be signed in to `target`, and never writes to another account.
pub fn copy_settings(source: &str, target: &str, wait: Duration) -> Result<String, String> {
    let install = crate::steam_client::install_dir()?;
    let cs2 =
        crate::steam_client::cs2_dir(&install).ok_or("Install CS2 on this PC to copy settings.")?;
    let dll = cs2
        .join("game")
        .join("bin")
        .join("win64")
        .join("steam_api64.dll");
    if !dll.is_file() {
        return Err("CS2's Steam library is missing. Verify CS2's files in Steam.".into());
    }
    let remote = remote_dir(&install, source)?;
    let generation = LATEST.fetch_add(1, Ordering::SeqCst) + 1;

    let _gate = GATE.lock().unwrap_or_else(|p| p.into_inner());
    if superseded(generation) {
        return Err("A newer sign-in took over.".into());
    }
    let exe = std::env::current_exe().map_err(|e| format!("Could not find Roster: {e}"))?;
    let mut child = Command::new(exe)
        .arg(FLAG)
        .arg(&remote)
        .arg(target)
        .arg(&dll)
        .arg(wait.as_secs().to_string())
        .env("SteamAppId", "730")
        .env("SteamGameId", "730")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Could not start the settings copy: {e}"))?;

    let deadline = Instant::now() + wait + SLACK;
    loop {
        if child.try_wait().ok().flatten().is_some() {
            return read_result(&mut child);
        }
        if superseded(generation) {
            stop(&mut child);
            return Err("A newer sign-in took over.".into());
        }
        if Instant::now() > deadline {
            stop(&mut child);
            return Err("Copying CS2 settings timed out.".into());
        }
        thread::sleep(POLL);
    }
}

fn superseded(generation: u64) -> bool {
    LATEST.load(Ordering::SeqCst) != generation
}

fn stop(child: &mut Child) {
    let _ = child.kill();
    let _ = child.wait();
}

fn read_result(child: &mut Child) -> Result<String, String> {
    let mut output = String::new();
    if let Some(stdout) = child.stdout.as_mut() {
        let _ = stdout.read_to_string(&mut output);
    }
    parse_result(output.trim())
}

fn parse_result(line: &str) -> Result<String, String> {
    if let Some(message) = line.strip_prefix("err ") {
        return Err(message.to_string());
    }
    let parts: Vec<&str> = line
        .strip_prefix("ok ")
        .unwrap_or_default()
        .split(' ')
        .collect();
    let [written, total, cloud] = parts.as_slice() else {
        return Err("The settings copy stopped without a result.".into());
    };
    if *cloud == "0" {
        return Ok(
            "CS2 settings saved, but Steam Cloud is off for this account. Turn it on in Steam settings."
                .into(),
        );
    }
    if written != total {
        return Ok(format!("Copied {written} of {total} CS2 settings files"));
    }
    Ok("CS2 settings copied".into())
}

#[cfg(test)]
mod tests {
    use super::parse_result;

    #[test]
    fn reads_helper_lines() {
        assert_eq!(parse_result("ok 2 2 1").unwrap(), "CS2 settings copied");
        assert!(parse_result("ok 1 2 1").unwrap().contains("1 of 2"));
        assert!(parse_result("ok 2 2 0")
            .unwrap()
            .contains("Steam Cloud is off"));
        assert_eq!(parse_result("err nope").unwrap_err(), "nope");
        assert!(parse_result("").is_err());
    }
}
