//! What an account has equipped, read from the game coordinator's object cache.
//!
//! Each slot the account changed has an "equipped" object naming either a stock
//! weapon definition or an inventory item (a skin). Slots without one hold the
//! factory weapon.

use std::collections::HashMap;

use crate::steam_cm::{wire, GcMessage};

use super::catalog::{factory_weapon, Side};

const TYPE_ITEM: u64 = 1;
const TYPE_EQUIPPED: u64 = 3;
const STOCK_ITEM_FLAG: u64 = 0xF000_0000_0000_0000;

pub mod kind {
    pub const CREATE: u32 = 21;
    pub const UPDATE: u32 = 22;
    pub const DESTROY: u32 = 23;
    pub const CACHE: u32 = 24;
    pub const MULTIPLE: u32 = 26;
}

type Slot = (Side, u32);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Equip {
    def: u32,
    item: u64,
}

#[derive(Debug, Default, Clone)]
pub struct Equipped {
    account_id: u32,
    slots: HashMap<Slot, Equip>,
    /// Inventory item id -> item definition, to name equipped skins.
    items: HashMap<u64, u32>,
    pub cache_version: Option<u64>,
}

impl Equipped {
    pub fn new(account_id: u32) -> Self {
        Self {
            account_id,
            ..Self::default()
        }
    }

    /// Read every cache the welcome message carries.
    pub fn from_welcome(welcome: &[u8], account_id: u32) -> Self {
        let mut out = Self::new(account_id);
        for cache in wire::all_bytes(welcome, 3) {
            out.load_cache(cache);
        }
        out
    }

    fn load_cache(&mut self, cache: &[u8]) {
        if self.cache_version.is_none() {
            self.cache_version = wire::int_at(cache, 3);
        }
        for group in wire::all_bytes(cache, 2) {
            let type_id = wire::int_at(group, 1).unwrap_or(0);
            for object in wire::all_bytes(group, 2) {
                self.upsert(type_id, object);
            }
        }
    }

    /// The weapon in a slot right now.
    pub fn weapon_in(&self, side: Side, slot: u32) -> Option<u32> {
        let Some(equip) = self.slots.get(&(side, slot)) else {
            return factory_weapon(side, slot);
        };
        if equip.def > 0 {
            return Some(equip.def);
        }
        if equip.item & STOCK_ITEM_FLAG == STOCK_ITEM_FLAG {
            return Some((equip.item & !STOCK_ITEM_FLAG) as u32);
        }
        self.items.get(&equip.item).copied()
    }

    /// Fold in one cache update from the game coordinator.
    pub fn apply(&mut self, message: &GcMessage) {
        let body = message.body.as_slice();
        let single = || Some((wire::int_at(body, 2)?, wire::bytes_at(body, 3)?));
        match message.kind {
            kind::CACHE => self.load_cache(body),
            kind::CREATE | kind::UPDATE => {
                if let Some((type_id, data)) = single() {
                    self.upsert(type_id, data);
                }
            }
            kind::DESTROY => {
                if let Some((type_id, data)) = single() {
                    self.remove(type_id, data);
                }
            }
            kind::MULTIPLE => {
                for (field, value) in wire::fields(body) {
                    let Some(object) = value.bytes() else {
                        continue;
                    };
                    let (Some(type_id), Some(data)) =
                        (wire::int_at(object, 1), wire::bytes_at(object, 2))
                    else {
                        continue;
                    };
                    match field {
                        2 | 4 => self.upsert(type_id, data),
                        5 => self.remove(type_id, data),
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    }

    fn owned(&self, type_id: u64, data: &[u8]) -> bool {
        // Equipped records carry the owner in field 1, items in field 2.
        let field = if type_id == TYPE_ITEM { 2 } else { 1 };
        let owner = wire::int_at(data, field).unwrap_or(0) as u32;
        owner == 0 || owner == self.account_id
    }

    fn upsert(&mut self, type_id: u64, data: &[u8]) {
        if !self.owned(type_id, data) {
            return;
        }
        match type_id {
            TYPE_EQUIPPED => {
                if let Some(slot) = equipped_slot(data) {
                    let equip = Equip {
                        item: wire::int_at(data, 4).unwrap_or(0),
                        def: wire::int_at(data, 5).unwrap_or(0) as u32,
                    };
                    self.slots.insert(slot, equip);
                }
            }
            TYPE_ITEM => {
                if let (Some(id), Some(def)) = (wire::int_at(data, 1), wire::int_at(data, 4)) {
                    self.items.insert(id, def as u32);
                }
            }
            _ => {}
        }
    }

    fn remove(&mut self, type_id: u64, data: &[u8]) {
        if !self.owned(type_id, data) {
            return;
        }
        match type_id {
            TYPE_EQUIPPED => {
                if let Some(slot) = equipped_slot(data) {
                    self.slots.remove(&slot);
                }
            }
            TYPE_ITEM => {
                if let Some(id) = wire::int_at(data, 1) {
                    self.items.remove(&id);
                }
            }
            _ => {}
        }
    }
}

fn equipped_slot(data: &[u8]) -> Option<Slot> {
    let side = Side::from_class_id(wire::int_at(data, 2)? as u32)?;
    let slot = wire::int_at(data, 3)? as u32;
    Some((side, slot))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::steam_cm::wire::Msg;

    const ACCOUNT: u32 = 39_734_272;

    fn equip_for(account: u32, side: Side, slot: u32, item: u64, def: u32) -> Vec<u8> {
        Msg::new()
            .varint(1, u64::from(account))
            .varint(2, u64::from(side.class_id()))
            .varint(3, u64::from(slot))
            .varint(4, item)
            .varint(5, u64::from(def))
            .into_bytes()
    }

    fn equip(side: Side, slot: u32, def: u32) -> Vec<u8> {
        equip_for(ACCOUNT, side, slot, 0, def)
    }

    fn welcome(objects: &[(u64, Vec<u8>)]) -> Vec<u8> {
        let mut cache = Msg::new();
        for (type_id, data) in objects {
            cache = cache.nested(2, Msg::new().varint(1, *type_id).bytes(2, data));
        }
        cache = cache.fixed64(3, 77);
        Msg::new().nested(3, cache).into_bytes()
    }

    fn message(kind: u32, body: Vec<u8>) -> GcMessage {
        GcMessage {
            app: 730,
            kind,
            body,
        }
    }

    #[test]
    fn empty_slots_hold_the_factory_weapon() {
        let equipped = Equipped::from_welcome(&welcome(&[]), ACCOUNT);
        assert_eq!(equipped.weapon_in(Side::T, 15), Some(7));
        assert_eq!(equipped.weapon_in(Side::Ct, 2), Some(32));
    }

    #[test]
    fn equipped_records_override_the_factory_weapon() {
        let equipped = Equipped::from_welcome(&welcome(&[(3, equip(Side::Ct, 2, 61))]), ACCOUNT);
        assert_eq!(equipped.weapon_in(Side::Ct, 2), Some(61));
        assert_eq!(equipped.cache_version, Some(77));
    }

    #[test]
    fn names_equipped_skins_and_stock_item_ids() {
        let skin = Msg::new()
            .varint(1, 9_000_000_001)
            .varint(2, u64::from(ACCOUNT))
            .varint(4, 60)
            .into_bytes();
        let equipped = Equipped::from_welcome(
            &welcome(&[
                (1, skin),
                (3, equip_for(ACCOUNT, Side::Ct, 15, 9_000_000_001, 0)),
                (3, equip_for(ACCOUNT, Side::T, 3, STOCK_ITEM_FLAG | 63, 0)),
            ]),
            ACCOUNT,
        );
        assert_eq!(equipped.weapon_in(Side::Ct, 15), Some(60));
        assert_eq!(equipped.weapon_in(Side::T, 3), Some(63));
    }

    #[test]
    fn reads_a_create_as_the_gc_sends_it() {
        // Captured from a live equip of a CZ75-Auto into T slot 3.
        let body = vec![
            0x10, 0x03, 0x1a, 0x0e, 0x08, 0xdc, 0xfb, 0x88, 0xe2, 0x04, 0x10, 0x02, 0x18, 0x03,
            0x20, 0x00, 0x28, 0x3f,
        ];
        let mut equipped = Equipped::new(0x4c42_3ddc);
        equipped.apply(&message(kind::CREATE, body));
        assert_eq!(equipped.weapon_in(Side::T, 3), Some(63));
    }

    #[test]
    fn updates_and_removals_apply_in_order() {
        let mut equipped = Equipped::new(ACCOUNT);
        let multiple = Msg::new()
            .nested(2, Msg::new().varint(1, 3).bytes(2, &equip(Side::T, 14, 39)))
            .into_bytes();
        equipped.apply(&message(kind::MULTIPLE, multiple));
        assert_eq!(equipped.weapon_in(Side::T, 14), Some(39));

        let destroy = Msg::new()
            .varint(2, 3)
            .bytes(3, &equip(Side::T, 14, 0))
            .into_bytes();
        equipped.apply(&message(kind::DESTROY, destroy));
        assert_eq!(equipped.weapon_in(Side::T, 14), Some(13));
    }

    #[test]
    fn ignores_other_accounts() {
        let foreign = equip_for(ACCOUNT + 1, Side::T, 14, 0, 39);
        let equipped = Equipped::from_welcome(&welcome(&[(3, foreign)]), ACCOUNT);
        assert_eq!(equipped.weapon_in(Side::T, 14), Some(13));
    }
}
