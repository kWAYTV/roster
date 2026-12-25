import { useCallback, useMemo, useState } from "react";

import type { AccountView } from "@/roster/account";
import { Button } from "@/ui/primitives/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/primitives/select";
import { Section } from "@/workspace/pane";

import { sourceLabel, useCs2Menu } from "./cs2-menu";
import { LoadoutEditor } from "./loadout-editor";

const SOURCE_ID = "cs2-copy-source";

/// CS2 tab: the shared loadout, settings copy and Workshop cleanup.
export function AccountCs2({ account }: { account: AccountView }) {
  const cs2 = useCs2Menu();
  const [complete, setComplete] = useState(false);
  const steamids = useMemo(() => [account.steamid], [account.steamid]);

  const apply = useCallback(() => {
    cs2?.onApplyLoadout(steamids);
  }, [cs2, steamids]);
  const clear = useCallback(() => {
    cs2?.onClearWorkshop(steamids);
  }, [cs2, steamids]);

  return (
    <>
      <Section
        aside={
          <Button
            disabled={!complete}
            onClick={apply}
            size="sm"
            title={complete ? undefined : "Fill every slot on both sides"}
            variant="outline"
          >
            Apply to this account
          </Button>
        }
        title="Loadout"
      >
        <LoadoutEditor onComplete={setComplete} />
      </Section>

      {account.is_autologin && cs2 ? <CopySettings account={account} /> : null}

      <Section
        aside={
          <Button onClick={clear} size="sm" variant="outline">
            Clear subscriptions
          </Button>
        }
        title="Workshop"
      />
    </>
  );
}

function CopySettings({ account }: { account: AccountView }) {
  const cs2 = useCs2Menu();
  const sources = (cs2?.sources ?? []).filter(
    (item) => item.account.steamid !== account.steamid
  );
  const streamer = cs2?.streamer ?? false;
  const [source, setSource] = useState<string | null>(
    sources[0]?.account.steamid ?? null
  );
  const labels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of sources) {
      map[item.account.steamid] = sourceLabel(item, streamer);
    }
    return map;
  }, [sources, streamer]);

  const copy = useCallback(() => {
    if (source) {
      cs2?.onCopySettings(source, account.steamid);
    }
  }, [account.steamid, cs2, source]);

  if (sources.length === 0) {
    return null;
  }

  return (
    <Section title="Settings">
      <div className="flex items-center gap-2">
        <label
          className="text-muted-foreground text-sm"
          htmlFor={SOURCE_ID}
          title="Crosshair, sensitivity, viewmodel and binds, through Steam Cloud"
        >
          Copy from
        </label>
        <Select items={labels} onValueChange={setSource} value={source}>
          <SelectTrigger className="w-52" id={SOURCE_ID} size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sources.map((item) => (
              <SelectItem
                key={item.account.steamid}
                value={item.account.steamid}
              >
                {sourceLabel(item, streamer)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button disabled={!source} onClick={copy} size="sm" variant="outline">
          Copy settings
        </Button>
      </div>
    </Section>
  );
}
