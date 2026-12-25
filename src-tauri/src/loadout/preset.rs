//! The loadout Roster applies, saved next to the other app data.

use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::catalog::{factory_weapon, weapon_by_def, Group, Side};

const FILE: &str = "loadout.json";

/// One side's buy menu, row by row, in slot order.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SideLoadout {
    pub starter: Vec<u32>,
    pub pistols: Vec<u32>,
    pub mid: Vec<u32>,
    pub rifles: Vec<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Loadout {
    pub t: SideLoadout,
    pub ct: SideLoadout,
}

impl SideLoadout {
    fn row(&self, group: Group) -> &[u32] {
        match group {
            Group::Starter => &self.starter,
            Group::Pistols => &self.pistols,
            Group::Mid => &self.mid,
            Group::Rifles => &self.rifles,
        }
    }

    fn row_mut(&mut self, group: Group) -> &mut Vec<u32> {
        match group {
            Group::Starter => &mut self.starter,
            Group::Pistols => &mut self.pistols,
            Group::Mid => &mut self.mid,
            Group::Rifles => &mut self.rifles,
        }
    }

    fn factory(side: Side) -> Self {
        let mut out = SideLoadout {
            starter: Vec::new(),
            pistols: Vec::new(),
            mid: Vec::new(),
            rifles: Vec::new(),
        };
        for group in Group::ALL {
            let row = group
                .slots()
                .iter()
                .filter_map(|slot| factory_weapon(side, *slot))
                .collect();
            *out.row_mut(group) = row;
        }
        out
    }
}

impl Loadout {
    /// The game's own default buy menu.
    pub fn factory() -> Self {
        Self {
            t: SideLoadout::factory(Side::T),
            ct: SideLoadout::factory(Side::Ct),
        }
    }

    pub fn side(&self, side: Side) -> &SideLoadout {
        match side {
            Side::T => &self.t,
            Side::Ct => &self.ct,
        }
    }

    /// `(side, slot, item definition)` for every slot.
    pub fn assignments(&self) -> Vec<(Side, u32, u32)> {
        let mut out = Vec::new();
        for side in [Side::T, Side::Ct] {
            for group in Group::ALL {
                let row = self.side(side).row(group);
                for (slot, def) in group.slots().iter().zip(row) {
                    out.push((side, *slot, *def));
                }
            }
        }
        out
    }

    /// Every row full, every weapon allowed for its side and row, no repeats.
    pub fn validate(&self) -> Result<(), String> {
        for side in [Side::T, Side::Ct] {
            let mut seen = Vec::new();
            for group in Group::ALL {
                let row = self.side(side).row(group);
                if row.len() != group.slots().len() {
                    return Err(format!(
                        "{} {} needs {} weapons.",
                        side.label(),
                        row_name(group),
                        group.slots().len()
                    ));
                }
                for def in row {
                    let weapon = weapon_by_def(*def)
                        .ok_or_else(|| format!("Unknown weapon {def} in the loadout."))?;
                    if !weapon.usable_by(side) || !weapon.fits(group) {
                        return Err(format!(
                            "{} can't go in the {} {} row.",
                            weapon.name,
                            side.label(),
                            row_name(group)
                        ));
                    }
                    if seen.contains(def) {
                        return Err(format!(
                            "{} is picked twice for {}.",
                            weapon.name,
                            side.label()
                        ));
                    }
                    seen.push(*def);
                }
            }
        }
        Ok(())
    }
}

fn row_name(group: Group) -> &'static str {
    match group {
        Group::Starter => "starting pistol",
        Group::Pistols => "pistols",
        Group::Mid => "mid-tier",
        Group::Rifles => "rifles",
    }
}

/// The saved loadout, or the game default when none is saved or it no longer fits.
pub fn load() -> Loadout {
    fs::read_to_string(path())
        .ok()
        .and_then(|raw| serde_json::from_str::<Loadout>(&raw).ok())
        .filter(|loadout| loadout.validate().is_ok())
        .unwrap_or_else(Loadout::factory)
}

pub fn save(loadout: &Loadout) -> Result<(), String> {
    loadout.validate()?;
    let path = path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create the data folder: {e}"))?;
    }
    let json = serde_json::to_string_pretty(loadout)
        .map_err(|e| format!("Failed to encode the loadout: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Failed to save the loadout: {e}"))
}

fn path() -> PathBuf {
    crate::app_data::dir().join(FILE)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn factory_loadout_is_valid_and_complete() {
        let loadout = Loadout::factory();
        assert!(loadout.validate().is_ok());
        assert_eq!(loadout.assignments().len(), 30);
    }

    #[test]
    fn rejects_wrong_side_and_repeats() {
        let mut loadout = Loadout::factory();
        loadout.t.rifles[0] = 16; // M4A4 is CT only.
        assert!(loadout.validate().unwrap_err().contains("M4A4"));

        let mut loadout = Loadout::factory();
        loadout.ct.mid[1] = loadout.ct.mid[0];
        assert!(loadout.validate().unwrap_err().contains("twice"));
    }

    #[test]
    fn rejects_short_rows() {
        let mut loadout = Loadout::factory();
        loadout.t.pistols.pop();
        assert!(loadout.validate().unwrap_err().contains("needs 4"));
    }
}
