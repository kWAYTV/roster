use std::fmt;

/// Why a Steam connection task stopped.
#[derive(Debug)]
pub enum CmError {
    /// The socket or HTTP layer failed before Steam ruled on anything.
    Network(String),
    /// Steam refused the sign-in with this EResult.
    Refused(i32),
    /// Steam ended the session with this EResult.
    LoggedOff(i32),
    Closed,
    Timeout(&'static str),
}

// EResult values Roster tells apart.
const NO_CONNECTION: i32 = 3;
const INVALID_PASSWORD: i32 = 5;
const LOGGED_IN_ELSEWHERE: i32 = 6;
const INVALID_PARAM: i32 = 8;
const BUSY: i32 = 10;
const ACCESS_DENIED: i32 = 15;
const TIMEOUT: i32 = 16;
const BANNED: i32 = 17;
const SERVICE_UNAVAILABLE: i32 = 20;
const REVOKED: i32 = 26;
const EXPIRED: i32 = 27;
const SESSION_REPLACED: i32 = 34;
const ACCOUNT_DISABLED: i32 = 43;
const TRY_ANOTHER_CM: i32 = 48;
const ALREADY_LOGGED_IN_ELSEWHERE: i32 = 50;
const LOGON_DENIED: i32 = 63;
const LOCKED_DOWN: i32 = 73;
const RATE_LIMITED: i32 = 84;
const LOGIN_THROTTLED: i32 = 87;

impl CmError {
    /// Whether another server might do better. A verdict on the token is final.
    pub fn worth_retrying(&self) -> bool {
        match self {
            CmError::Network(_) | CmError::Closed | CmError::Timeout(_) => true,
            CmError::Refused(code) => matches!(
                *code,
                NO_CONNECTION | BUSY | TIMEOUT | SERVICE_UNAVAILABLE | TRY_ANOTHER_CM
            ),
            CmError::LoggedOff(_) => false,
        }
    }

    /// Whether the saved login token itself is the problem.
    pub fn token_rejected(&self) -> bool {
        matches!(
            self,
            CmError::Refused(
                INVALID_PASSWORD | INVALID_PARAM | ACCESS_DENIED | REVOKED | EXPIRED | LOGON_DENIED
            )
        )
    }
}

impl fmt::Display for CmError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            CmError::Network(detail) => write!(f, "Could not reach Steam: {detail}"),
            CmError::Closed => f.write_str("Steam closed the connection."),
            CmError::Timeout(what) => f.write_str(what),
            CmError::Refused(code) => f.write_str(&refusal(*code)),
            CmError::LoggedOff(code) => f.write_str(&logged_off(*code)),
        }
    }
}

fn refusal(code: i32) -> String {
    match code {
        EXPIRED => "Login token expired. Re-import this account.".into(),
        REVOKED => "Login token was revoked. Re-import this account.".into(),
        INVALID_PASSWORD | INVALID_PARAM | ACCESS_DENIED | LOGON_DENIED => {
            "Steam rejected the login token. Re-import this account.".into()
        }
        BANNED => "This account is banned from signing in.".into(),
        ACCOUNT_DISABLED => "This account is disabled.".into(),
        LOCKED_DOWN => "This account is locked.".into(),
        RATE_LIMITED | LOGIN_THROTTLED => {
            "Steam is limiting sign-ins from this network. Try again in a few minutes.".into()
        }
        other => format!("Steam refused the sign-in (code {other})."),
    }
}

fn logged_off(code: i32) -> String {
    match code {
        LOGGED_IN_ELSEWHERE | SESSION_REPLACED | ALREADY_LOGGED_IN_ELSEWHERE => {
            "This account started playing somewhere else. Close CS2 on it and try again.".into()
        }
        other => format!("Steam signed the account out (code {other})."),
    }
}

impl From<CmError> for String {
    fn from(error: CmError) -> Self {
        error.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_verdicts_are_final() {
        assert!(!CmError::Refused(EXPIRED).worth_retrying());
        assert!(CmError::Refused(EXPIRED).token_rejected());
        assert!(CmError::Refused(TRY_ANOTHER_CM).worth_retrying());
        assert!(CmError::Closed.worth_retrying());
    }

    #[test]
    fn session_conflict_reads_plainly() {
        let text = CmError::LoggedOff(LOGGED_IN_ELSEWHERE).to_string();
        assert!(text.contains("somewhere else"));
    }
}
