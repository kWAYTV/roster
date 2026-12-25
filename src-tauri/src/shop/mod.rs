//! Buy CS2 accounts from nfa.pub and add them to the roster.

mod api;
mod key;

pub use api::{balance, buy, products, Product};
pub use key::{forget as forget_key, load as saved_key, save as save_key};
