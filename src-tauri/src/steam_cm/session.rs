//! One signed-in Steam connection, driven from a single thread.
//!
//! There is no background reader: callers pull packets with a deadline, and
//! heartbeats go out from inside that pull. Roster only ever holds a session
//! for the few seconds a task takes, so this keeps the client small.

use std::collections::VecDeque;
use std::io::ErrorKind;
use std::net::{TcpStream, ToSocketAddrs};
use std::time::{Duration, Instant};

use tungstenite::stream::MaybeTlsStream;
use tungstenite::{Message, WebSocket};

use super::error::CmError;
use super::frame::{self, emsg, GcMessage, Header, Packet};
use super::wire::Msg;

const PROTOCOL_VERSION: u64 = 65_580;
const OS_WINDOWS_11: u64 = 20;
const CHAT_MODE_NEW: u64 = 2;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(8);
const LOGON_TIMEOUT: Duration = Duration::from_secs(20);
const MAX_ENDPOINTS: usize = 5;
const POLL_SLICE: Duration = Duration::from_millis(500);
const CALL_TIMEOUT: Duration = Duration::from_secs(15);

type Socket = WebSocket<MaybeTlsStream<TcpStream>>;

pub struct Session {
    socket: Socket,
    tcp: TcpStream,
    steamid: u64,
    session_id: i32,
    heartbeat: Option<Duration>,
    last_sent: Instant,
    inbox: VecDeque<Packet>,
    next_job: u64,
}

impl Session {
    /// Connect to a CM and log on with a refresh token.
    pub fn sign_in(refresh_token: &str, steamid: u64) -> Result<Self, CmError> {
        let endpoints = super::servers::websocket_endpoints()?;
        let mut last_error = CmError::Network("No Steam server answered.".into());
        for endpoint in endpoints.iter().take(MAX_ENDPOINTS) {
            let attempt =
                Self::open(endpoint, steamid).and_then(|session| session.log_on(refresh_token));
            match attempt {
                Ok(session) => return Ok(session),
                // Steam already ruled on the token; asking another server only adds to rate limits.
                Err(error) if !error.worth_retrying() => return Err(error),
                Err(error) => last_error = error,
            }
        }
        Err(last_error)
    }

    fn open(endpoint: &str, steamid: u64) -> Result<Self, CmError> {
        let address = endpoint
            .to_socket_addrs()
            .map_err(|e| CmError::Network(format!("Could not resolve {endpoint}: {e}")))?
            .next()
            .ok_or_else(|| CmError::Network(format!("Could not resolve {endpoint}")))?;
        let tcp = TcpStream::connect_timeout(&address, CONNECT_TIMEOUT)
            .map_err(|e| CmError::Network(format!("Could not reach {endpoint}: {e}")))?;
        tcp.set_read_timeout(Some(CONNECT_TIMEOUT)).ok();
        tcp.set_write_timeout(Some(CONNECT_TIMEOUT)).ok();
        tcp.set_nodelay(true).ok();
        let handle = tcp
            .try_clone()
            .map_err(|e| CmError::Network(e.to_string()))?;
        let url = format!("wss://{endpoint}/cmsocket/");
        let (socket, _) = tungstenite::client_tls_with_config(url, tcp, None, None)
            .map_err(|e| CmError::Network(format!("Handshake with {endpoint} failed: {e}")))?;
        Ok(Self {
            socket,
            tcp: handle,
            steamid,
            session_id: 0,
            heartbeat: None,
            last_sent: Instant::now(),
            inbox: VecDeque::new(),
            next_job: 1,
        })
    }

    fn log_on(mut self, refresh_token: &str) -> Result<Self, CmError> {
        let logon = Msg::new()
            .varint(1, PROTOCOL_VERSION)
            .text(6, "english")
            .varint(7, OS_WINDOWS_11)
            .flag(8, true)
            .bytes(30, &machine_id(self.steamid))
            .varint(33, CHAT_MODE_NEW)
            .text(96, "Roster")
            .flag(102, true)
            .text(108, refresh_token)
            .into_bytes();
        self.send(emsg::LOGON, logon)?;

        let deadline = Instant::now() + LOGON_TIMEOUT;
        let reply = self
            .wait_for(deadline, |packet| packet.emsg == emsg::LOGON_RESPONSE)?
            .ok_or(CmError::Timeout("Steam did not answer the sign-in."))?;
        let result = super::wire::int_at(&reply.body, 1).unwrap_or(2) as i32;
        if result != 1 {
            return Err(CmError::Refused(result));
        }
        self.heartbeat = super::wire::int_at(&reply.body, 3)
            .filter(|seconds| *seconds > 0)
            .map(Duration::from_secs);
        Ok(self)
    }

    /// Tell Steam which apps this session is "playing". The GC only talks to players.
    pub fn set_playing(&mut self, apps: &[u32]) -> Result<(), CmError> {
        let mut body = Msg::new();
        for app in apps {
            body = body.nested(1, Msg::new().fixed64(2, u64::from(*app)));
        }
        self.send(
            emsg::GAMES_PLAYED,
            body.varint(2, OS_WINDOWS_11).into_bytes(),
        )
    }

    /// Call a unified service method, such as `PublishedFile.Unsubscribe#1`.
    /// Returns Steam's EResult with the response body.
    pub fn call(&mut self, method: &str, body: &[u8]) -> Result<(i32, Vec<u8>), CmError> {
        let job = self.next_job;
        self.next_job += 1;
        let header = Header {
            source_job: Some(job),
            job_name: Some(method.to_string()),
            ..self.header()
        };
        self.send_with(emsg::SERVICE_METHOD, &header, body)?;
        let deadline = Instant::now() + CALL_TIMEOUT;
        let reply = self
            .wait_for(deadline, |packet| packet.header.target_job == Some(job))?
            .ok_or(CmError::Timeout("Steam did not answer in time."))?;
        Ok((reply.header.eresult.unwrap_or(2), reply.body))
    }

    /// Send a plain client message, such as `ClientRemoveFriend`.
    pub fn send_message(&mut self, kind: u32, body: &[u8]) -> Result<(), CmError> {
        let header = self.header();
        self.send_with(kind, &header, body)
    }

    /// The next client message of `kind` that `accept` wants, or `None` at the
    /// deadline. Messages Steam pushed earlier wait in the inbox.
    pub fn wait_message(
        &mut self,
        kind: u32,
        deadline: Instant,
        mut accept: impl FnMut(&[u8]) -> bool,
    ) -> Result<Option<Vec<u8>>, CmError> {
        Ok(self
            .wait_for(deadline, |packet| {
                packet.emsg == kind && accept(&packet.body)
            })?
            .map(|packet| packet.body))
    }

    pub fn gc_send(&mut self, app: u32, kind: u32, body: &[u8]) -> Result<(), CmError> {
        let envelope = frame::gc_envelope(app, kind, body);
        let header = Header {
            routing_app: Some(app),
            ..self.header()
        };
        self.send_with(emsg::TO_GC, &header, &envelope)
    }

    /// The next GC message for `app` that `accept` wants, or `None` at the deadline.
    /// GC messages it passes over are dropped.
    pub fn gc_wait(
        &mut self,
        app: u32,
        deadline: Instant,
        mut accept: impl FnMut(&GcMessage) -> bool,
    ) -> Result<Option<GcMessage>, CmError> {
        loop {
            let Some(packet) = self.wait_for(deadline, |p| p.emsg == emsg::FROM_GC)? else {
                return Ok(None);
            };
            if let Some(message) = frame::gc_open(&packet.body) {
                if message.app == app && accept(&message) {
                    return Ok(Some(message));
                }
            }
        }
    }

    /// Every GC message for `app` until `deadline`, or until `quiet` passes with
    /// nothing new after the first one arrived.
    pub fn gc_drain(
        &mut self,
        app: u32,
        deadline: Instant,
        quiet: Duration,
    ) -> Result<Vec<GcMessage>, CmError> {
        let mut out = Vec::new();
        loop {
            let until = if out.is_empty() {
                deadline
            } else {
                deadline.min(Instant::now() + quiet)
            };
            match self.gc_wait(app, until, |_| true)? {
                Some(message) => out.push(message),
                None => return Ok(out),
            }
        }
    }

    /// Pull packets until `matches` accepts one. Others are parked for later waits,
    /// except GC traffic, which `gc_wait` reads in order.
    fn wait_for(
        &mut self,
        deadline: Instant,
        mut matches: impl FnMut(&Packet) -> bool,
    ) -> Result<Option<Packet>, CmError> {
        if let Some(index) = self.inbox.iter().position(&mut matches) {
            return Ok(self.inbox.remove(index));
        }
        loop {
            let now = Instant::now();
            if now >= deadline {
                return Ok(None);
            }
            self.beat_if_due()?;
            let slice = (deadline - now)
                .min(POLL_SLICE)
                .max(Duration::from_millis(1));
            for packet in self.read_frame(slice)? {
                self.observe(&packet)?;
                if matches(&packet) {
                    return Ok(Some(packet));
                }
                if packet.emsg != emsg::FROM_GC {
                    self.inbox.push_back(packet);
                }
            }
        }
    }

    fn observe(&mut self, packet: &Packet) -> Result<(), CmError> {
        if packet.header.session != 0 {
            self.session_id = packet.header.session;
        }
        if packet.header.steamid != 0 {
            self.steamid = packet.header.steamid;
        }
        if packet.emsg == emsg::LOGGED_OFF {
            let reason = super::wire::int_at(&packet.body, 1).unwrap_or(0) as i32;
            return Err(CmError::LoggedOff(reason));
        }
        Ok(())
    }

    fn read_frame(&mut self, wait: Duration) -> Result<Vec<Packet>, CmError> {
        self.tcp.set_read_timeout(Some(wait)).ok();
        match self.socket.read() {
            Ok(Message::Binary(bytes)) => Ok(frame::decode(&bytes)),
            Ok(Message::Close(_)) => Err(CmError::Closed),
            Ok(_) => Ok(Vec::new()),
            Err(tungstenite::Error::Io(e))
                if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) =>
            {
                Ok(Vec::new())
            }
            Err(tungstenite::Error::ConnectionClosed | tungstenite::Error::AlreadyClosed) => {
                Err(CmError::Closed)
            }
            Err(e) => Err(CmError::Network(e.to_string())),
        }
    }

    fn beat_if_due(&mut self) -> Result<(), CmError> {
        let Some(every) = self.heartbeat else {
            return Ok(());
        };
        if self.last_sent.elapsed() >= every {
            self.send(emsg::HEARTBEAT, Vec::new())?;
        }
        Ok(())
    }

    fn header(&self) -> Header {
        Header {
            steamid: self.steamid,
            session: self.session_id,
            ..Header::default()
        }
    }

    fn send(&mut self, kind: u32, body: Vec<u8>) -> Result<(), CmError> {
        let header = self.header();
        self.send_with(kind, &header, &body)
    }

    fn send_with(&mut self, kind: u32, header: &Header, body: &[u8]) -> Result<(), CmError> {
        let packet = frame::encode(kind, header, body);
        self.socket
            .send(Message::binary(packet))
            .map_err(|e| CmError::Network(e.to_string()))?;
        self.last_sent = Instant::now();
        Ok(())
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        let _ = self.send(emsg::LOG_OFF, Vec::new());
        let _ = self.socket.close(None);
        let _ = self.socket.flush();
    }
}

/// Steam wants a stable machine fingerprint in binary KeyValues form. Roster
/// derives one per account so repeated sessions look like the same device.
fn machine_id(steamid: u64) -> Vec<u8> {
    let mut out = vec![0u8];
    out.extend_from_slice(b"MessageObject\0");
    for key in ["BB3", "FF2", "3B3"] {
        let seed = format!("roster/{key}/{steamid}");
        let digest = sha1_smol::Sha1::from(seed.as_bytes()).digest().to_string();
        out.push(1);
        out.extend_from_slice(key.as_bytes());
        out.push(0);
        out.extend_from_slice(digest.as_bytes());
        out.push(0);
    }
    out.extend_from_slice(&[8, 8]);
    out
}

#[cfg(test)]
mod tests {
    use super::machine_id;

    #[test]
    fn machine_id_is_stable_and_well_formed() {
        let a = machine_id(76_561_198_000_000_001);
        assert_eq!(a, machine_id(76_561_198_000_000_001));
        assert_ne!(a, machine_id(76_561_198_000_000_002));
        assert!(a.starts_with(b"\0MessageObject\0\x01BB3\0"));
        assert!(a.ends_with(&[0, 8, 8]));
    }
}
