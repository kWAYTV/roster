import { useCallback, useMemo } from "react";

import type { Preferences } from "@/preferences/preferences";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/primitives/select";

import { sourceLabel, useCs2Menu } from "./cs2-menu";

const FIELD_ID = "cs2-settings-from";
const OFF = "off";

interface Cs2SettingsSourceProps {
  onPatch: (patch: Partial<Preferences>) => void;
  value: string;
}

/// Settings row: whose CS2 settings every sign-in copies, or none.
export function Cs2SettingsSource({ value, onPatch }: Cs2SettingsSourceProps) {
  const cs2 = useCs2Menu();
  const sources = cs2?.sources ?? [];
  const streamer = cs2?.streamer ?? false;

  const labels = useMemo(() => {
    const map: Record<string, string> = { [OFF]: "Off" };
    for (const source of sources) {
      map[source.account.steamid] = sourceLabel(source, streamer);
    }
    return map;
  }, [sources, streamer]);

  const handleChange = useCallback(
    (next: string | null) => {
      if (next === null) {
        return;
      }
      onPatch({ cs2_settings_from: next === OFF ? "" : next });
    },
    [onPatch]
  );

  // A source whose settings left this PC still shows, so it can be turned off.
  const current = value && value in labels ? value : OFF;
  if (sources.length === 0 && !value) {
    return null;
  }

  return (
    <div className="flex items-center justify-between gap-3 border-border/80 border-t py-2.5">
      <label
        className="min-w-0 flex-1 font-medium text-sm leading-snug tracking-tight"
        htmlFor={FIELD_ID}
        title="Crosshair, sensitivity, viewmodel and binds, through Steam Cloud"
      >
        Copy CS2 settings on sign-in
      </label>
      <Select items={labels} onValueChange={handleChange} value={current}>
        <SelectTrigger className="w-32" id={FIELD_ID} size="sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          <SelectItem value={OFF}>Off</SelectItem>
          {sources.map((source) => (
            <SelectItem
              key={source.account.steamid}
              value={source.account.steamid}
            >
              {sourceLabel(source, streamer)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
