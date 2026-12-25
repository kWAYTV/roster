//! Steam CM packet framing: the EMsg word, the protobuf header, and `Multi`
//! bundles. Pure byte work so it stays testable without a socket.

use std::io::Read;

use super::wire::{self, Msg};

const PROTO_FLAG: u32 = 0x8000_0000;
pub const NO_JOB: u64 = u64::MAX;

pub mod emsg {
    pub const MULTI: u32 = 1;
    pub const SERVICE_METHOD: u32 = 151;
    pub const HEARTBEAT: u32 = 703;
    pub const REMOVE_FRIEND: u32 = 714;
    pub const FRIENDS_LIST: u32 = 767;
    pub const LOG_OFF: u32 = 706;
    pub const LOGON_RESPONSE: u32 = 751;
    pub const LOGGED_OFF: u32 = 757;
    pub const GAMES_PLAYED: u32 = 5410;
    pub const TO_GC: u32 = 5452;
    pub const FROM_GC: u32 = 5453;
    pub const LOGON: u32 = 5514;
}

/// The routing fields Roster sets or reads on a CM header.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Header {
    pub steamid: u64,
    pub session: i32,
    pub source_job: Option<u64>,
    pub target_job: Option<u64>,
    pub job_name: Option<String>,
    pub routing_app: Option<u32>,
    pub eresult: Option<i32>,
}

impl Header {
    fn encode(&self) -> Vec<u8> {
        let mut msg = Msg::new()
            .fixed64(1, self.steamid)
            .varint(2, self.session as u32 as u64)
            .fixed64(10, self.source_job.unwrap_or(NO_JOB))
            .fixed64(11, self.target_job.unwrap_or(NO_JOB));
        if let Some(app) = self.routing_app {
            msg = msg.varint(3, u64::from(app));
        }
        if let Some(name) = &self.job_name {
            msg = msg.text(12, name);
        }
        msg.into_bytes()
    }

    fn decode(buf: &[u8]) -> Self {
        let mut header = Header::default();
        for (field, value) in wire::fields(buf) {
            match (field, value.int()) {
                (1, Some(id)) => header.steamid = id,
                (2, Some(session)) => header.session = session as i32,
                (10, Some(job)) => header.source_job = Some(job),
                (11, Some(job)) => header.target_job = Some(job),
                (13, Some(result)) => header.eresult = Some(result as i32),
                _ => {}
            }
        }
        header
    }
}

/// A decoded CM packet. Non-protobuf packets are dropped before this point:
/// nothing Roster needs arrives in the legacy struct format.
#[derive(Debug, Clone)]
pub struct Packet {
    pub emsg: u32,
    pub header: Header,
    pub body: Vec<u8>,
}

pub fn encode(emsg: u32, header: &Header, body: &[u8]) -> Vec<u8> {
    let head = header.encode();
    let mut out = Vec::with_capacity(8 + head.len() + body.len());
    out.extend_from_slice(&(emsg | PROTO_FLAG).to_le_bytes());
    out.extend_from_slice(&(head.len() as u32).to_le_bytes());
    out.extend_from_slice(&head);
    out.extend_from_slice(body);
    out
}

/// Decode one frame. `Multi` bundles are expanded, so this may yield several.
pub fn decode(raw: &[u8]) -> Vec<Packet> {
    let mut out = Vec::new();
    decode_into(raw, &mut out, 0);
    out
}

fn decode_into(raw: &[u8], out: &mut Vec<Packet>, depth: u8) {
    let Some((word, rest)) = split_u32(raw) else {
        return;
    };
    if word & PROTO_FLAG == 0 {
        return;
    }
    let Some((head_len, rest)) = split_u32(rest) else {
        return;
    };
    let Some((head, body)) = rest.split_at_checked(head_len as usize) else {
        return;
    };
    let emsg = word & !PROTO_FLAG;
    if emsg == emsg::MULTI {
        if depth < 2 {
            for inner in unpack_multi(body) {
                decode_into(&inner, out, depth + 1);
            }
        }
        return;
    }
    out.push(Packet {
        emsg,
        header: Header::decode(head),
        body: body.to_vec(),
    });
}

fn unpack_multi(body: &[u8]) -> Vec<Vec<u8>> {
    let Some(payload) = wire::bytes_at(body, 2) else {
        return Vec::new();
    };
    let unzipped_size = wire::int_at(body, 1).unwrap_or(0);
    let data = if unzipped_size > 0 {
        let mut buf = Vec::with_capacity(unzipped_size.min(16 << 20) as usize);
        if flate2::read::GzDecoder::new(payload)
            .read_to_end(&mut buf)
            .is_err()
        {
            return Vec::new();
        }
        buf
    } else {
        payload.to_vec()
    };

    let mut parts = Vec::new();
    let mut rest = data.as_slice();
    while let Some((len, tail)) = split_u32(rest) {
        let Some((part, tail)) = tail.split_at_checked(len as usize) else {
            break;
        };
        parts.push(part.to_vec());
        rest = tail;
    }
    parts
}

fn split_u32(buf: &[u8]) -> Option<(u32, &[u8])> {
    let (word, rest) = buf.split_at_checked(4)?;
    Some((u32::from_le_bytes(word.try_into().ok()?), rest))
}

/// Wrap a game coordinator message for `EMsgClientToGC`.
pub fn gc_envelope(app: u32, kind: u32, body: &[u8]) -> Vec<u8> {
    // An empty GC header is valid: every field in it is optional.
    let mut inner = Vec::with_capacity(8 + body.len());
    inner.extend_from_slice(&(kind | PROTO_FLAG).to_le_bytes());
    inner.extend_from_slice(&0u32.to_le_bytes());
    inner.extend_from_slice(body);
    Msg::new()
        .varint(1, u64::from(app))
        .varint(2, u64::from(kind | PROTO_FLAG))
        .bytes(3, &inner)
        .into_bytes()
}

/// A message the game coordinator sent back.
#[derive(Debug, Clone)]
pub struct GcMessage {
    pub app: u32,
    pub kind: u32,
    pub body: Vec<u8>,
}

/// Unwrap `EMsgClientFromGC`.
pub fn gc_open(packet_body: &[u8]) -> Option<GcMessage> {
    let app = u32::try_from(wire::int_at(packet_body, 1)?).ok()?;
    let raw_kind = u32::try_from(wire::int_at(packet_body, 2)?).ok()?;
    let payload = wire::bytes_at(packet_body, 3)?;
    let body = if raw_kind & PROTO_FLAG != 0 {
        let (_, rest) = split_u32(payload)?;
        let (head_len, rest) = split_u32(rest)?;
        rest.get(head_len as usize..)?.to_vec()
    } else {
        // Legacy GC header: u16 version + two u64 job ids.
        payload.get(18..)?.to_vec()
    };
    Some(GcMessage {
        app,
        kind: raw_kind & !PROTO_FLAG,
        body,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn encodes_and_decodes_a_packet() {
        let header = Header {
            steamid: 76_561_198_000_000_000,
            session: 42,
            target_job: Some(9),
            ..Header::default()
        };
        let raw = encode(emsg::LOGON, &header, b"body");
        let packets = decode(&raw);
        assert_eq!(packets.len(), 1);
        assert_eq!(packets[0].emsg, emsg::LOGON);
        assert_eq!(packets[0].header.session, 42);
        assert_eq!(packets[0].header.target_job, Some(9));
        assert_eq!(packets[0].body, b"body");
    }

    #[test]
    fn expands_gzipped_multi() {
        let a = encode(emsg::HEARTBEAT, &Header::default(), b"a");
        let b = encode(emsg::LOGGED_OFF, &Header::default(), b"bb");
        let mut joined = Vec::new();
        for part in [&a, &b] {
            joined.extend_from_slice(&(part.len() as u32).to_le_bytes());
            joined.extend_from_slice(part);
        }
        let mut gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
        gz.write_all(&joined).unwrap();
        let zipped = gz.finish().unwrap();
        let multi_body = Msg::new()
            .varint(1, joined.len() as u64)
            .bytes(2, &zipped)
            .into_bytes();
        let raw = encode(emsg::MULTI, &Header::default(), &multi_body);

        let packets = decode(&raw);
        assert_eq!(packets.len(), 2);
        assert_eq!(packets[1].emsg, emsg::LOGGED_OFF);
        assert_eq!(packets[1].body, b"bb");
    }

    #[test]
    fn gc_envelope_round_trips() {
        let wrapped = gc_envelope(730, 4006, b"hello");
        let opened = gc_open(&wrapped).unwrap();
        assert_eq!((opened.app, opened.kind), (730, 4006));
        assert_eq!(opened.body, b"hello");
    }

    #[test]
    fn ignores_short_frames() {
        assert!(decode(&[1, 2, 3]).is_empty());
    }
}
