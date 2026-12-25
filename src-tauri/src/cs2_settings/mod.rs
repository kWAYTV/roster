//! Copy one account's CS2 settings (crosshair, sensitivity, viewmodel, binds)
//! to another through Steam Cloud.

mod files;
mod helper;
mod push;
mod steamworks;

pub use files::has_settings;
pub use helper::run_if_requested;
pub use push::copy_settings;
