//! Which Windows session owns `steam.exe`, and whether that process is elevated.

use windows_sys::Win32::Foundation::{
    CloseHandle, GetLastError, ERROR_ACCESS_DENIED, FALSE, INVALID_HANDLE_VALUE,
};
use windows_sys::Win32::Security::{
    GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY,
};
use windows_sys::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
};
use windows_sys::Win32::System::Threading::{
    GetCurrentProcess, GetCurrentProcessId, OpenProcess, OpenProcessToken,
    PROCESS_QUERY_LIMITED_INFORMATION,
};

#[link(name = "kernel32")]
extern "system" {
    fn ProcessIdToSessionId(process_id: u32, session_id: *mut u32) -> i32;
}

const STEAM_EXE: &str = "steam.exe";
const HELPER_EXE: &str = "steamwebhelper.exe";

pub enum Presence {
    /// No `steam.exe` at all.
    Clear,
    /// `steam.exe` exists, and none of it is in this Windows session.
    OnlyOtherSession,
    /// At least one `steam.exe` is in this session.
    Ours { elevated: bool },
}

/// `None` when the process list cannot be read. Callers then keep the old kill path.
pub fn presence() -> Option<Presence> {
    let ours = our_session()?;
    let mut saw_steam = false;
    let mut saw_ours = false;
    let mut elevated = false;

    for (pid, name) in snapshot()? {
        if !name.eq_ignore_ascii_case(STEAM_EXE) {
            continue;
        }
        let Some(session) = session_of(pid) else {
            continue;
        };
        saw_steam = true;
        if session != ours {
            continue;
        }
        saw_ours = true;
        elevated |= process_is_elevated(pid);
    }

    Some(match (saw_steam, saw_ours) {
        (false, _) => Presence::Clear,
        (true, false) => Presence::OnlyOtherSession,
        (true, true) => Presence::Ours { elevated },
    })
}

pub fn we_are_elevated() -> bool {
    unsafe { token_is_elevated(GetCurrentProcess()) }
}

/// PIDs of Steam and its helper in this Windows session. `None` if the snapshot fails.
pub fn our_steam_pids() -> Option<Vec<u32>> {
    let ours = our_session()?;
    let mut pids = Vec::new();
    for (pid, name) in snapshot()? {
        let steam = name.eq_ignore_ascii_case(STEAM_EXE) || name.eq_ignore_ascii_case(HELPER_EXE);
        if steam && session_of(pid) == Some(ours) {
            pids.push(pid);
        }
    }
    Some(pids)
}

fn our_session() -> Option<u32> {
    session_of(unsafe { GetCurrentProcessId() })
}

fn session_of(pid: u32) -> Option<u32> {
    let mut session = 0_u32;
    let ok = unsafe { ProcessIdToSessionId(pid, &mut session) };
    (ok != FALSE).then_some(session)
}

fn snapshot() -> Option<Vec<(u32, String)>> {
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE {
            return None;
        }
        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        if Process32FirstW(snap, &mut entry) == FALSE {
            CloseHandle(snap);
            return None;
        }
        let mut rows = Vec::new();
        loop {
            rows.push((entry.th32ProcessID, exe_name(&entry)));
            if Process32NextW(snap, &mut entry) == FALSE {
                break;
            }
        }
        CloseHandle(snap);
        Some(rows)
    }
}

fn exe_name(entry: &PROCESSENTRY32W) -> String {
    let wide = &entry.szExeFile;
    let end = wide
        .iter()
        .position(|unit| *unit == 0)
        .unwrap_or(wide.len());
    String::from_utf16_lossy(&wide[..end])
}

/// Elevated, or inaccessible (an elevated process we cannot query).
fn process_is_elevated(pid: u32) -> bool {
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
        if process.is_null() {
            return GetLastError() == ERROR_ACCESS_DENIED;
        }
        let elevated = token_is_elevated(process);
        CloseHandle(process);
        elevated
    }
}

unsafe fn token_is_elevated(process: windows_sys::Win32::Foundation::HANDLE) -> bool {
    let mut token = std::ptr::null_mut();
    if OpenProcessToken(process, TOKEN_QUERY, &mut token) == FALSE {
        return false;
    }
    let mut elevation = TOKEN_ELEVATION { TokenIsElevated: 0 };
    let mut length = 0_u32;
    let ok = GetTokenInformation(
        token,
        TokenElevation,
        &mut elevation as *mut TOKEN_ELEVATION as *mut _,
        std::mem::size_of::<TOKEN_ELEVATION>() as u32,
        &mut length,
    );
    CloseHandle(token);
    ok != FALSE && elevation.TokenIsElevated != 0
}
