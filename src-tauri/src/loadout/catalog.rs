//! CS2 stock weapons and the buy-menu slots they can sit in.
//!
//! Item definition indexes and slot numbers come from the game's item schema.
//! Knives and the Zeus are left out: every loadout carries them anyway.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    T,
    Ct,
}

impl Side {
    /// The class id the game coordinator uses for this side.
    pub fn class_id(self) -> u32 {
        match self {
            Side::T => 2,
            Side::Ct => 3,
        }
    }

    pub fn from_class_id(class_id: u32) -> Option<Self> {
        match class_id {
            2 => Some(Side::T),
            3 => Some(Side::Ct),
            _ => None,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Side::T => "T",
            Side::Ct => "CT",
        }
    }
}

/// A row of the buy menu: a fixed run of loadout slots.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Group {
    Starter,
    Pistols,
    Mid,
    Rifles,
}

impl Group {
    pub const ALL: [Group; 4] = [Group::Starter, Group::Pistols, Group::Mid, Group::Rifles];

    /// Loadout slot numbers for this row, left to right.
    pub fn slots(self) -> &'static [u32] {
        match self {
            Group::Starter => &[2],
            Group::Pistols => &[3, 4, 5, 6],
            Group::Mid => &[8, 9, 10, 11, 12],
            Group::Rifles => &[14, 15, 16, 17, 18],
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct Weapon {
    pub def: u32,
    pub name: &'static str,
    pub group: Group,
    pub t: bool,
    pub ct: bool,
}

impl Weapon {
    pub fn usable_by(&self, side: Side) -> bool {
        match side {
            Side::T => self.t,
            Side::Ct => self.ct,
        }
    }

    pub fn fits(&self, group: Group) -> bool {
        self.group == group
    }
}

const fn weapon(def: u32, name: &'static str, group: Group, t: bool, ct: bool) -> Weapon {
    Weapon {
        def,
        name,
        group,
        t,
        ct,
    }
}

use Group::{Mid, Pistols, Rifles, Starter};

pub const WEAPONS: &[Weapon] = &[
    weapon(4, "Glock-18", Starter, true, false),
    weapon(32, "P2000", Starter, false, true),
    weapon(61, "USP-S", Starter, false, true),
    weapon(2, "Dual Berettas", Pistols, true, true),
    weapon(36, "P250", Pistols, true, true),
    weapon(63, "CZ75-Auto", Pistols, true, true),
    weapon(1, "Desert Eagle", Pistols, true, true),
    weapon(64, "R8 Revolver", Pistols, true, true),
    weapon(30, "Tec-9", Pistols, true, false),
    weapon(3, "Five-SeveN", Pistols, false, true),
    weapon(35, "Nova", Mid, true, true),
    weapon(25, "XM1014", Mid, true, true),
    weapon(29, "Sawed-Off", Mid, true, false),
    weapon(27, "MAG-7", Mid, false, true),
    weapon(14, "M249", Mid, true, true),
    weapon(28, "Negev", Mid, true, true),
    weapon(17, "MAC-10", Mid, true, false),
    weapon(34, "MP9", Mid, false, true),
    weapon(33, "MP7", Mid, true, true),
    weapon(23, "MP5-SD", Mid, true, true),
    weapon(24, "UMP-45", Mid, true, true),
    weapon(19, "P90", Mid, true, true),
    weapon(26, "PP-Bizon", Mid, true, true),
    weapon(13, "Galil AR", Rifles, true, false),
    weapon(10, "FAMAS", Rifles, false, true),
    weapon(7, "AK-47", Rifles, true, false),
    weapon(16, "M4A4", Rifles, false, true),
    weapon(60, "M4A1-S", Rifles, false, true),
    weapon(39, "SG 553", Rifles, true, false),
    weapon(8, "AUG", Rifles, false, true),
    weapon(40, "SSG 08", Rifles, true, true),
    weapon(9, "AWP", Rifles, true, true),
    weapon(11, "G3SG1", Rifles, true, false),
    weapon(38, "SCAR-20", Rifles, false, true),
];

pub fn weapon_by_def(def: u32) -> Option<&'static Weapon> {
    WEAPONS.iter().find(|weapon| weapon.def == def)
}

/// What a slot holds when the account never changed it. The game coordinator
/// stores nothing for these, so an empty slot means this weapon.
pub fn factory_weapon(side: Side, slot: u32) -> Option<u32> {
    let row: &[u32] = match side {
        Side::T => &[4, 2, 36, 30, 1, 35, 25, 23, 19, 17, 13, 7, 40, 39, 9],
        Side::Ct => &[32, 2, 36, 3, 1, 35, 25, 23, 19, 34, 10, 60, 40, 8, 9],
    };
    let index = Group::ALL
        .iter()
        .flat_map(|group| group.slots())
        .position(|candidate| *candidate == slot)?;
    row.get(index).copied()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn factory_rows_fit_their_slots() {
        for side in [Side::T, Side::Ct] {
            for group in Group::ALL {
                for slot in group.slots() {
                    let def = factory_weapon(side, *slot).unwrap();
                    let weapon = weapon_by_def(def).unwrap();
                    assert!(weapon.usable_by(side), "{} on {:?}", weapon.name, side);
                    assert!(weapon.fits(group), "{} in {:?}", weapon.name, group);
                }
            }
        }
    }

    #[test]
    fn slots_outside_the_menu_have_no_factory_weapon() {
        assert_eq!(factory_weapon(Side::T, 1), None);
        assert_eq!(factory_weapon(Side::Ct, 34), None);
    }

    #[test]
    fn defs_are_unique() {
        let mut defs: Vec<u32> = WEAPONS.iter().map(|w| w.def).collect();
        defs.sort_unstable();
        defs.dedup();
        assert_eq!(defs.len(), WEAPONS.len());
    }
}
