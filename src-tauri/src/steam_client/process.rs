use std::ffi::OsStr;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::Command;
use std::time::Duration;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const DETACHED_PROCESS: u32 = 0x0000_0008;

const CLIENT_NAME: &str = "steam.exe";
const ALL_NAMES: [&str; 2] = [CLIENT_NAME, "steamwebhelper.exe"];

const SHUTDOWN_POLL: Duration = Duration::from_millis(200);
const SHUTDOWN_BUDGET: Duration = Duration::from_secs(6);
const KILL_BUDGET: Duration = Duration::from_secs(4);

const OTHER_SESSION: &str = "Steam is open in another Windows user account on this PC. Quit Steam there, or sign that user out, then try again.";
const ELEVATED: &str = "Steam is running as administrator, so Roster cannot close it. Quit Steam yourself, or run Roster as administrator, then try again.";
const STILL_RUNNING: &str = "Steam did not close. Quit it yourself, then try again.";

/// Ask Steam to quit, then force-kill anything left in this Windows session.
/// Returning while steamwebhelper is still alive is what leaves sign-in stuck
/// on "Loading user data".
pub fn stop() -> Result<(), String> {
    if !any_steam_process() {
        return Ok(());
    }

    request_shutdown();
    if wait_until_stopped(SHUTDOWN_BUDGET) {
        return Ok(());
    }

    block_if_unstoppable()?;
    kill_our_steam();
    if wait_until_stopped(KILL_BUDGET) {
        return Ok(());
    }

    kill_our_steam();
    if wait_until_stopped(Duration::from_secs(2)) {
        return Ok(());
    }
    block_if_unstoppable()?;
    Err(STILL_RUNNING.to_string())
}

/// Another Windows user's Steam, or an elevated Steam we cannot kill.
fn block_if_unstoppable() -> Result<(), String> {
    let Some(presence) = super::access::presence() else {
        return Ok(());
    };
    match presence {
        super::access::Presence::OnlyOtherSession => Err(OTHER_SESSION.to_string()),
        super::access::Presence::Ours { elevated: true } if !super::access::we_are_elevated() => {
            Err(ELEVATED.to_string())
        }
        super::access::Presence::Clear | super::access::Presence::Ours { .. } => Ok(()),
    }
}

fn kill_our_steam() {
    let Some(pids) = super::access::our_steam_pids() else {
        kill_by_name();
        return;
    };
    for pid in pids {
        let _ = taskkill(&["/F", "/PID", &pid.to_string(), "/T"]);
    }
}

fn wait_until_stopped(budget: Duration) -> bool {
    let started = std::time::Instant::now();
    while started.elapsed() < budget {
        if !any_steam_process() {
            // Brief settle so file locks drop before we rewrite config.
            std::thread::sleep(Duration::from_millis(300));
            return !any_steam_process();
        }
        std::thread::sleep(SHUTDOWN_POLL);
    }
    !any_steam_process()
}

/// True when `steam.exe` is alive (helpers alone do not count).
pub fn is_running() -> bool {
    image_running(CLIENT_NAME)
}

pub fn is_cs2_running() -> bool {
    image_running("cs2.exe")
}

pub fn launch(install: &Path, minimized: bool) -> Result<(), String> {
    spawn_steam(install, minimized, &[])
}

pub fn launch_cs2(install: &Path, options: &str) -> Result<(), String> {
    let mut args = vec!["-applaunch", "730"];
    if !options.trim().is_empty() {
        for part in options.split_whitespace() {
            args.push(part);
        }
    }
    spawn_steam(install, false, &args)
}

fn spawn_steam(install: &Path, minimized: bool, extra: &[&str]) -> Result<(), String> {
    let exe = install.join("steam.exe");
    if !exe.exists() {
        return Err("steam.exe was not found in the install directory.".to_string());
    }
    let mut cmd = Command::new(&exe);
    if minimized {
        cmd.arg("-silent");
    }
    for arg in extra {
        cmd.arg(arg);
    }
    cmd.creation_flags(DETACHED_PROCESS)
        .spawn()
        .map_err(|_| "Failed to start Steam.".to_string())?;
    Ok(())
}

fn request_shutdown() {
    let Ok(install) = super::install_dir() else {
        return;
    };
    let exe = install.join("steam.exe");
    if !exe.exists() {
        return;
    }
    let _ = silent(&exe).arg("-shutdown").spawn();
}

fn kill_by_name() {
    for name in ALL_NAMES {
        let _ = taskkill(&["/F", "/IM", name, "/T"]);
    }
}

fn any_steam_process() -> bool {
    ALL_NAMES.iter().any(|name| image_running(name))
}

fn image_running(name: &str) -> bool {
    let Ok(output) = silent("tasklist")
        .args(["/FI", &format!("IMAGENAME eq {name}"), "/NH"])
        .output()
    else {
        return false;
    };
    let text = String::from_utf8_lossy(&output.stdout).to_ascii_lowercase();
    text.contains(&name.to_ascii_lowercase())
}

fn taskkill(args: &[&str]) -> bool {
    silent("taskkill")
        .args(args)
        .output()
        .map(|out| out.status.success())
        .unwrap_or(false)
}

fn silent(program: impl AsRef<OsStr>) -> Command {
    let mut cmd = Command::new(program);
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}
