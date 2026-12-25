//! A small Steam connection-manager client: refresh-token logon, "now playing",
//! and game coordinator messages. Capability edge, like `steam_config`.

mod error;
mod frame;
mod servers;
mod session;
pub mod wire;

pub use error::CmError;
pub use frame::{emsg, GcMessage};
pub use session::Session;
