//! After Steam starts, read `logs/connection_log.txt` to see if the login landed.

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

use crate::steam_client::steamid3_from_steamid64;

const STEAMID64_BASE: u64 = 76_561_197_960_265_728;
const WAIT: Duration = Duration::from_secs(25);
const POLL: Duration = Duration::from_millis(400);

const REFUSALS: [&str; 9] = [
    "invalidpassword",
    "invalidparam",
    "invalidparameter",
    "accessdenied",
    "revoked",
    "expired",
    "accountlogondenied",
    "banned",
    "accountdisabled",
];

const LIMITS: [&str; 2] = ["ratelimitexceeded", "accountlogindeniedthrottle"];

pub struct Mark {
    path: PathBuf,
    offset: u64,
    account_id: u32,
}

enum Outcome {
    SignedIn,
    Refused(String),
    OtherAccount(String),
    Throttled,
    ServerTrouble(String),
    NoAttempt,
    Unknown,
}

struct Scan {
    pending: String,
    logging_on: Option<u32>,
    last_temporary: Option<String>,
}

#[derive(Debug)]
enum Hit {
    SignedIn,
    Refused(String),
    Other(u32),
}

/// Byte offset of the connection log before this launch. `None` when the SteamID is unusable.
pub fn mark(install: &Path, steamid: &str) -> Option<Mark> {
    let account_id = steamid3_from_steamid64(steamid).ok()?.parse().ok()?;
    let path = install.join("logs").join("connection_log.txt");
    let offset = std::fs::metadata(&path).map(|meta| meta.len()).unwrap_or(0);
    Some(Mark {
        path,
        offset,
        account_id,
    })
}

/// Block until Steam's log settles this login, or the wait expires.
pub fn wait(mark: &Mark) -> Result<(), String> {
    match poll(mark) {
        Outcome::SignedIn | Outcome::Unknown => Ok(()),
        other => Err(message(other)),
    }
}

fn poll(mark: &Mark) -> Outcome {
    let started = Instant::now();
    let mut offset = mark.offset;
    let mut scan = Scan {
        pending: String::new(),
        logging_on: None,
        last_temporary: None,
    };
    let mut saw_log = mark.path.is_file();

    while started.elapsed() < WAIT {
        if let Some(chunk) = read_since(&mark.path, &mut offset) {
            saw_log = true;
            if let Some(hit) = scan.push(&chunk, mark.account_id) {
                return finish(hit);
            }
        }
        thread::sleep(POLL);
    }

    if let Some(detail) = scan.last_temporary {
        let word = normalize(&detail);
        if LIMITS.contains(&word.as_str()) {
            return Outcome::Throttled;
        }
        return Outcome::ServerTrouble(detail);
    }
    if saw_log {
        Outcome::NoAttempt
    } else {
        Outcome::Unknown
    }
}

fn finish(hit: Hit) -> Outcome {
    match hit {
        Hit::SignedIn => Outcome::SignedIn,
        Hit::Refused(detail) => Outcome::Refused(detail),
        Hit::Other(account) => {
            let steamid = STEAMID64_BASE + u64::from(account);
            Outcome::OtherAccount(steamid.to_string())
        }
    }
}

fn message(outcome: Outcome) -> String {
    match outcome {
        Outcome::Refused(detail) => {
            format!("Steam refused the login ({detail}). This token no longer works.")
        }
        Outcome::OtherAccount(steamid) => format!(
            "Steam signed into a different account ({steamid}). Close Steam and try again."
        ),
        Outcome::Throttled => {
            "Steam is limiting sign-ins from this network. The token was not refused. Try again in a while.".to_string()
        }
        Outcome::ServerTrouble(detail) => format!(
            "Steam has not signed in yet (last answer: {detail}). It may still retry on its own."
        ),
        Outcome::NoAttempt => {
            "Steam did not sign in. If Steam is showing its login screen, this PC did not accept the saved login.".to_string()
        }
        Outcome::SignedIn | Outcome::Unknown => String::new(),
    }
}

impl Scan {
    fn push(&mut self, chunk: &str, target: u32) -> Option<Hit> {
        let text = self.pending.clone() + chunk;
        let Some(break_at) = text.rfind('\n') else {
            self.pending = text;
            return None;
        };
        self.pending = text[break_at + 1..].to_string();
        for line in text[..break_at].split('\n') {
            if let Some(hit) = self.line(line, target) {
                return Some(hit);
            }
        }
        None
    }

    fn line(&mut self, line: &str, target: u32) -> Option<Hit> {
        if line.contains("Using JWT") {
            if let Some(account) = bracket_account(line) {
                self.logging_on = Some(account);
            }
            return None;
        }
        if !line.contains("RecvMsgClientLogOnResponse") {
            return None;
        }
        let result = last_quoted(line)?;
        let responder = bracket_account(line).unwrap_or(0);
        let account = if responder == 0 {
            self.logging_on.unwrap_or(0)
        } else {
            responder
        };
        if result.eq_ignore_ascii_case("OK") {
            if account == target {
                return Some(Hit::SignedIn);
            }
            if account != 0 {
                return Some(Hit::Other(account));
            }
            return None;
        }
        if account != target && account != 0 {
            return None;
        }
        let word = normalize(result);
        if REFUSALS.contains(&word.as_str()) {
            return Some(Hit::Refused(result.to_string()));
        }
        self.last_temporary = Some(result.to_string());
        None
    }
}

fn read_since(path: &Path, offset: &mut u64) -> Option<String> {
    let mut file = File::open(path).ok()?;
    let len = file.metadata().ok()?.len();
    if len < *offset {
        *offset = 0;
    }
    file.seek(SeekFrom::Start(*offset)).ok()?;
    let mut buf = Vec::new();
    file.read_to_end(&mut buf).ok()?;
    *offset += buf.len() as u64;
    Some(String::from_utf8_lossy(&buf).into_owned())
}

fn bracket_account(line: &str) -> Option<u32> {
    let start = line.find("[U:1:").or_else(|| line.find("[I:"))?;
    let rest = &line[start + 1..];
    let close = rest.find(']')?;
    let body = &rest[..close];
    let id = body.rsplit(':').next()?;
    id.parse().ok()
}

fn last_quoted(line: &str) -> Option<&str> {
    let end = line.rfind('\'')?;
    let start = line[..end].rfind('\'')?;
    Some(&line[start + 1..end])
}

fn normalize(result: &str) -> String {
    result
        .chars()
        .filter(|c| c.is_ascii_alphabetic())
        .flat_map(|c| c.to_lowercase())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::Scan;

    const TARGET: u32 = 362_013_613;

    #[test]
    fn ok_for_the_target_account() {
        let mut scan = Scan {
            pending: String::new(),
            logging_on: None,
            last_temporary: None,
        };
        let chunk = "Using JWT eyJ, persistence: 1, steamid: [U:1:362013613]\nRecvMsgClientLogOnResponse() : [U:1:362013613] 'OK'\n";
        assert!(matches!(
            scan.push(chunk, TARGET),
            Some(super::Hit::SignedIn)
        ));
    }

    #[test]
    fn refusal_names_steams_answer() {
        let mut scan = Scan {
            pending: String::new(),
            logging_on: Some(TARGET),
            last_temporary: None,
        };
        let chunk = "RecvMsgClientLogOnResponse() : [I:0:0] 'Invalid Password'\n";
        match scan.push(chunk, TARGET) {
            Some(super::Hit::Refused(detail)) => assert_eq!(detail, "Invalid Password"),
            other => panic!("expected refusal, got {other:?}"),
        }
    }

    #[test]
    fn ok_for_someone_else_is_not_ours() {
        let mut scan = Scan {
            pending: String::new(),
            logging_on: None,
            last_temporary: None,
        };
        let chunk = "RecvMsgClientLogOnResponse() : [U:1:5] 'OK'\n";
        assert!(matches!(
            scan.push(chunk, TARGET),
            Some(super::Hit::Other(5))
        ));
    }

    #[test]
    fn another_accounts_refusal_is_ignored() {
        let mut scan = Scan {
            pending: String::new(),
            logging_on: None,
            last_temporary: None,
        };
        let chunk = "RecvMsgClientLogOnResponse() : [U:1:5] 'Invalid Password'\n";
        assert!(scan.push(chunk, TARGET).is_none());
    }
}
