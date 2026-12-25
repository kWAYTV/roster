import { type MouseEvent, useCallback, useMemo } from "react";

import { COOLDOWN_PRESETS, isCooldownActive } from "@/cooldown/cooldown";
import { useCs2Menu } from "@/cs2/cs2-menu";
import { isExportable } from "@/export/use-export";
import type { AccountView } from "@/roster/account";
import type { AccountRowActions } from "@/roster/account-row-actions";
import { Button } from "@/ui/primitives/button";

import { PaneBody, PaneHead, Section } from "./pane";

const AVATAR_STACK = 8;

interface SelectionPaneProps {
  accounts: AccountView[];
  actions: AccountRowActions;
  onClear: () => void;
  onClearNotes: (steamids: string[]) => void;
  streamer: boolean;
}

/// What the pane shows when several accounts are selected.
export function SelectionPane({
  accounts,
  actions,
  onClear,
  onClearNotes,
  streamer,
}: SelectionPaneProps) {
  const cs2 = useCs2Menu();
  const steamids = useMemo(
    () => accounts.map((account) => account.steamid),
    [accounts]
  );
  const count = accounts.length;
  const exportable = accounts.filter(isExportable).length;
  const anyUnpinned = accounts.some((account) => !account.pinned);
  const anyCooling = accounts.some((account) =>
    isCooldownActive(account.cooldown_until)
  );
  const anyNotes = accounts.some((account) => account.note.trim());

  const startCooldown = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const seconds = Number(event.currentTarget.dataset.seconds);
      if (Number.isFinite(seconds)) {
        actions.onCooldown(steamids, seconds);
      }
    },
    [actions, steamids]
  );
  const customCooldown = useCallback(() => {
    actions.onCustomCooldown(steamids);
  }, [actions, steamids]);
  const clearCooldown = useCallback(() => {
    actions.onClearCooldown(steamids);
  }, [actions, steamids]);
  const togglePin = useCallback(() => {
    actions.onPin(steamids, anyUnpinned);
  }, [actions, anyUnpinned, steamids]);
  const clearNotes = useCallback(() => {
    onClearNotes(steamids);
  }, [onClearNotes, steamids]);
  const copyTokens = useCallback(() => {
    actions.onCopyExport(steamids);
  }, [actions, steamids]);
  const saveTokens = useCallback(() => {
    actions.onExportFile(steamids);
  }, [actions, steamids]);
  const applyLoadout = useCallback(() => {
    cs2?.onApplyLoadout(steamids);
  }, [cs2, steamids]);
  const clearWorkshop = useCallback(() => {
    cs2?.onClearWorkshop(steamids);
  }, [cs2, steamids]);
  const remove = useCallback(() => {
    actions.onRemove(accounts);
  }, [accounts, actions]);

  return (
    <>
      <PaneHead
        actions={
          <Button onClick={onClear} size="sm" variant="ghost">
            Clear selection
          </Button>
        }
        leading={<AvatarStack accounts={accounts} streamer={streamer} />}
        title={`${count} accounts selected`}
      />
      <PaneBody>
        <Section
          aside={
            anyCooling ? (
              <Button onClick={clearCooldown} size="xs" variant="ghost">
                Clear cooldowns
              </Button>
            ) : null
          }
          title="Start a cooldown"
        >
          <div className="flex flex-wrap gap-1.5">
            {COOLDOWN_PRESETS.map((preset) => (
              <Button
                data-seconds={preset.seconds}
                key={preset.seconds}
                onClick={startCooldown}
                size="sm"
                variant="outline"
              >
                {preset.label}
              </Button>
            ))}
            <Button onClick={customCooldown} size="sm" variant="ghost">
              Custom…
            </Button>
          </div>
        </Section>

        {cs2 ? (
          <Section title="CS2">
            <div className="flex flex-wrap gap-1.5">
              <Button onClick={applyLoadout} size="sm" variant="outline">
                Apply loadout
              </Button>
              <Button onClick={clearWorkshop} size="sm" variant="outline">
                Clear Workshop subscriptions
              </Button>
            </div>
          </Section>
        ) : null}

        <Section title="Tokens">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              disabled={exportable === 0}
              onClick={copyTokens}
              size="sm"
              title={
                exportable < count
                  ? `${count - exportable} of these have no usable token`
                  : undefined
              }
              variant="outline"
            >
              {exportable === count
                ? "Copy token lines"
                : `Copy ${exportable} token lines`}
            </Button>
            <Button
              disabled={exportable === 0}
              onClick={saveTokens}
              size="sm"
              variant="outline"
            >
              Save to file…
            </Button>
          </div>
        </Section>

        <Section title="Organize">
          <div className="flex flex-wrap gap-1.5">
            <Button onClick={togglePin} size="sm" variant="outline">
              {anyUnpinned ? "Pin all" : "Unpin all"}
            </Button>
            {anyNotes ? (
              <Button onClick={clearNotes} size="sm" variant="outline">
                Clear notes
              </Button>
            ) : null}
          </div>
        </Section>

        <div className="mt-auto pt-2">
          <Button onClick={remove} size="sm" variant="destructive">
            Remove {count} accounts
          </Button>
        </div>
      </PaneBody>
    </>
  );
}

function AvatarStack({
  accounts,
  streamer,
}: {
  accounts: AccountView[];
  streamer: boolean;
}) {
  const shown = accounts.slice(0, AVATAR_STACK);
  return (
    <div aria-hidden="true" className="flex shrink-0 pl-2">
      {shown.map((account, index) => (
        <div
          className="-ml-2 flex size-8 items-center justify-center overflow-hidden rounded-lg bg-muted text-[10px] text-muted-foreground shadow-[0_0_0_2px_var(--background)]"
          key={account.steamid}
        >
          {!streamer && account.avatar ? (
            <img
              alt=""
              className="size-full object-cover"
              height={32}
              src={account.avatar}
              width={32}
            />
          ) : (
            <span>{streamer ? index + 1 : account.initials}</span>
          )}
        </div>
      ))}
    </div>
  );
}
