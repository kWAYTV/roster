import { useCallback, useMemo } from "react";

import type { Preferences } from "@/preferences/preferences";
import { PageRow } from "@/ui/page-view";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/primitives/select";

import { sourceLabel, useCs2Sources } from "./cs2-sources";

const FIELD_ID = "cs2-settings-from";
const OFF = "off";

interface Cs2SettingsSourceProps {
  onPatch: (patch: Partial<Preferences>) => void;
  value: string;
}

/// Settings row: whose CS2 settings every sign-in copies, or none.
export function Cs2SettingsSource({ value, onPatch }: Cs2SettingsSourceProps) {
  const cs2 = useCs2Sources();
  const sources = cs2?.sources ?? [];
  const streamer = cs2?.streamer ?? false;

  const labels = useMemo(() => {
    const map: Record<string, string> = { [OFF]: "No one" };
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
    <PageRow
      htmlFor={FIELD_ID}
      label="Copy CS2 settings from"
      title="After each sign-in, copies crosshair, sensitivity, viewmodel and binds through Steam Cloud"
    >
      <Select items={labels} onValueChange={handleChange} value={current}>
        <SelectTrigger className="w-36" id={FIELD_ID} size="sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          <SelectItem value={OFF}>No one</SelectItem>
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
    </PageRow>
  );
}
