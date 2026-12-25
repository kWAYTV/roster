export type Side = "t" | "ct";
export type Row = "starter" | "pistols" | "mid" | "rifles";

/// One stock weapon, mirrored from the Rust catalog.
export interface Weapon {
  ct: boolean;
  def: number;
  group: Row;
  name: string;
  t: boolean;
}

/// One side's buy menu, row by row, in slot order.
export type SideLoadout = Record<Row, number[]>;

/// A row while editing: an emptied slot keeps its place until refilled.
export type DraftRow = (number | null)[];
export type DraftSide = Record<Row, DraftRow>;

export interface Draft {
  ct: DraftSide;
  t: DraftSide;
}

export interface Loadout {
  ct: SideLoadout;
  t: SideLoadout;
}

export interface LoadoutEditor {
  loadout: Loadout;
  weapons: Weapon[];
}

export const ROWS: readonly { id: Row; label: string; slots: number }[] = [
  { id: "starter", label: "Starting pistol", slots: 1 },
  { id: "pistols", label: "Pistols", slots: 4 },
  { id: "mid", label: "Mid-tier", slots: 5 },
  { id: "rifles", label: "Rifles", slots: 5 },
];

export function weaponsFor(weapons: Weapon[], side: Side, row: Row): Weapon[] {
  return weapons.filter((weapon) => weapon.group === row && weapon[side]);
}

/// Pick or drop a weapon. Dropping empties its slot; picking fills the first
/// empty slot, so the rest of the buy menu keeps its order. A one-slot row swaps.
export function togglePick(row: DraftRow, def: number): DraftRow {
  if (row.length === 1) {
    return [def];
  }
  if (row.includes(def)) {
    return row.map((item) => (item === def ? null : item));
  }
  const free = row.indexOf(null);
  if (free === -1) {
    return row;
  }
  return row.map((item, index) => (index === free ? def : item));
}

export function toDraft(loadout: Loadout): Draft {
  return { ct: { ...loadout.ct }, t: { ...loadout.t } };
}

/// The finished loadout, or `null` while any slot is empty.
export function fromDraft(draft: Draft): Loadout | null {
  const sides = (["t", "ct"] as const).map((side) => {
    const out: Partial<SideLoadout> = {};
    for (const row of ROWS) {
      const picks = draft[side][row.id];
      if (picks.includes(null)) {
        return null;
      }
      out[row.id] = picks as number[];
    }
    return out as SideLoadout;
  });
  const [t, ct] = sides;
  return t && ct ? { ct, t } : null;
}
