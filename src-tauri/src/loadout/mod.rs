//! Choose which stock weapons fill the CS2 buy menu, and put that choice on
//! accounts without opening the game.

mod catalog;
pub(crate) mod coordinator;
mod equip;
mod inventory;
mod preset;

pub use catalog::{Weapon, WEAPONS};
pub use equip::apply;
pub use preset::{load, save, Loadout};
