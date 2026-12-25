//! Just enough protobuf to talk to Steam without generated code.
//!
//! `Msg` builds a message by chaining fields; `fields` walks one lazily.

/// A protobuf message under construction.
#[derive(Default)]
pub struct Msg(Vec<u8>);

impl Msg {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn varint(mut self, field: u32, value: u64) -> Self {
        self.tag(field, 0);
        put_varint(&mut self.0, value);
        self
    }

    pub fn flag(self, field: u32, value: bool) -> Self {
        self.varint(field, u64::from(value))
    }

    pub fn fixed64(mut self, field: u32, value: u64) -> Self {
        self.tag(field, 1);
        self.0.extend_from_slice(&value.to_le_bytes());
        self
    }

    pub fn bytes(mut self, field: u32, value: &[u8]) -> Self {
        self.tag(field, 2);
        put_varint(&mut self.0, value.len() as u64);
        self.0.extend_from_slice(value);
        self
    }

    pub fn text(self, field: u32, value: &str) -> Self {
        self.bytes(field, value.as_bytes())
    }

    pub fn nested(self, field: u32, inner: Msg) -> Self {
        self.bytes(field, &inner.0)
    }

    pub fn into_bytes(self) -> Vec<u8> {
        self.0
    }

    fn tag(&mut self, field: u32, wire_type: u8) {
        put_varint(&mut self.0, (u64::from(field) << 3) | u64::from(wire_type));
    }
}

fn put_varint(out: &mut Vec<u8>, mut value: u64) {
    while value >= 0x80 {
        out.push((value as u8) | 0x80);
        value >>= 7;
    }
    out.push(value as u8);
}

/// One decoded field value. Fixed-width numbers are widened to `u64`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Value<'a> {
    Int(u64),
    Bytes(&'a [u8]),
}

impl<'a> Value<'a> {
    pub fn int(self) -> Option<u64> {
        match self {
            Value::Int(value) => Some(value),
            Value::Bytes(_) => None,
        }
    }

    pub fn bytes(self) -> Option<&'a [u8]> {
        match self {
            Value::Bytes(value) => Some(value),
            Value::Int(_) => None,
        }
    }
}

/// Iterate `(field number, value)` pairs. Stops quietly at malformed input,
/// since a half-read message is more useful than none for Steam's extras.
pub fn fields(buf: &[u8]) -> Fields<'_> {
    Fields { buf, at: 0 }
}

pub struct Fields<'a> {
    buf: &'a [u8],
    at: usize,
}

impl<'a> Iterator for Fields<'a> {
    type Item = (u32, Value<'a>);

    fn next(&mut self) -> Option<Self::Item> {
        let key = self.varint()?;
        let field = u32::try_from(key >> 3).ok()?;
        let value = match key & 7 {
            0 => Value::Int(self.varint()?),
            1 => Value::Int(u64::from_le_bytes(self.take(8)?.try_into().ok()?)),
            2 => {
                let len = usize::try_from(self.varint()?).ok()?;
                Value::Bytes(self.take(len)?)
            }
            5 => Value::Int(u64::from(u32::from_le_bytes(
                self.take(4)?.try_into().ok()?,
            ))),
            _ => {
                self.at = self.buf.len();
                return None;
            }
        };
        Some((field, value))
    }
}

impl<'a> Fields<'a> {
    fn varint(&mut self) -> Option<u64> {
        let mut value = 0u64;
        for shift in (0..64).step_by(7) {
            let byte = *self.buf.get(self.at)?;
            self.at += 1;
            value |= u64::from(byte & 0x7f) << shift;
            if byte & 0x80 == 0 {
                return Some(value);
            }
        }
        None
    }

    fn take(&mut self, len: usize) -> Option<&'a [u8]> {
        let end = self.at.checked_add(len)?;
        let slice = self.buf.get(self.at..end)?;
        self.at = end;
        Some(slice)
    }
}

/// First integer stored under `field`.
pub fn int_at(buf: &[u8], field: u32) -> Option<u64> {
    fields(buf).find(|(f, _)| *f == field)?.1.int()
}

/// First length-delimited value stored under `field`.
pub fn bytes_at(buf: &[u8], field: u32) -> Option<&[u8]> {
    fields(buf).find(|(f, _)| *f == field)?.1.bytes()
}

/// Every length-delimited value stored under `field`, in order.
pub fn all_bytes(buf: &[u8], field: u32) -> impl Iterator<Item = &[u8]> {
    fields(buf).filter_map(move |(f, value)| (f == field).then_some(value.bytes()).flatten())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_every_wire_type() {
        let inner = Msg::new().varint(1, 7);
        let buf = Msg::new()
            .varint(1, 300)
            .fixed64(2, u64::MAX - 1)
            .text(4, "hi")
            .nested(5, inner)
            .into_bytes();

        assert_eq!(int_at(&buf, 1), Some(300));
        assert_eq!(int_at(&buf, 2), Some(u64::MAX - 1));
        assert_eq!(bytes_at(&buf, 4), Some(&b"hi"[..]));
        assert_eq!(int_at(bytes_at(&buf, 5).unwrap(), 1), Some(7));
    }

    #[test]
    fn collects_repeated_fields() {
        let buf = Msg::new()
            .text(2, "a")
            .varint(1, 1)
            .text(2, "b")
            .into_bytes();
        let all: Vec<&[u8]> = all_bytes(&buf, 2).collect();
        assert_eq!(all, vec![&b"a"[..], &b"b"[..]]);
    }

    #[test]
    fn stops_at_truncated_input() {
        let mut buf = Msg::new().text(1, "hello").into_bytes();
        buf.truncate(4);
        assert_eq!(fields(&buf).count(), 0);
    }
}
