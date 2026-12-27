import { useCallback, useMemo } from "react";

import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/ui/primitives/context-menu";
import { COOLDOWN_PRESETS, isCooldownActive } from "../cooldown/cooldown";
import { isExportable } from "../export/use-export";
import type { AccountView } from "./account";
import type { AccountRowActions } from "./account-row-actions";

interface AccountContextMenuProps {
  account: AccountView;
  actions: AccountRowActions;
  index: number;
  streamer: boolean;
  /** This row, or the selection it belongs to. */
  targets: AccountView[];
}

/// Right-click menu: the things people do without opening the account.
export function AccountContextMenu({
  account,
  actions,
  targets,
  streamer,
}: AccountContextMenuProps) {
  const many = targets.length > 1;
  const steamids = useMemo(
    () => targets.map((target) => target.steamid),
    [targets]
  );
  const exportable = useMemo(
    () => targets.filter(isExportable).length,
    [targets]
  );
  const anyPinned = targets.some((target) => target.pinned);
  const anyCooldown = targets.some((target) =>
    isCooldownActive(target.cooldown_until)
  );

  const signIn = useCallback(
    () => actions.onSignIn(account.steamid),
    [actions, account.steamid]
  );
  const signInInvisible = useCallback(
    () => actions.onSignIn(account.steamid, true),
    [actions, account.steamid]
  );
  const setUp = useCallback(
    () => actions.onSetUp(steamids),
    [actions, steamids]
  );
  const togglePin = useCallback(
    () => actions.onPin(steamids, !anyPinned),
    [actions, anyPinned, steamids]
  );
  const customCooldown = useCallback(
    () => actions.onCustomCooldown(steamids),
    [actions, steamids]
  );
  const clearCooldown = useCallback(
    () => actions.onClearCooldown(steamids),
    [actions, steamids]
  );
  const copyLogin = useCallback(
    () => actions.onCopyUsername(account),
    [actions, account]
  );
  const copySteamId = useCallback(
    () => actions.onCopySteamId(account),
    [actions, account]
  );
  const copyTokens = useCallback(
    () => actions.onCopyExport(steamids),
    [actions, steamids]
  );
  const saveTokens = useCallback(
    () => actions.onExportFile(steamids),
    [actions, steamids]
  );
  const openProfile = useCallback(
    () => actions.onOpenProfile(account.steamid),
    [actions, account.steamid]
  );
  const banFromCs2 = useCallback(
    () => actions.onBanFromCs2(targets),
    [actions, targets]
  );
  const remove = useCallback(
    () => actions.onRemove(targets),
    [actions, targets]
  );

  return (
    <ContextMenuContent className="w-52">
      {many ? null : (
        <>
          <ContextMenuItem onClick={signIn}>
            Sign in
            <ContextMenuShortcut>Enter</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem onClick={signInInvisible}>
            Sign in invisible
          </ContextMenuItem>
          <ContextMenuSeparator />
        </>
      )}
      <ContextMenuItem onClick={setUp}>
        {many ? `Set up ${targets.length} accounts…` : "Set up…"}
      </ContextMenuItem>
      <ContextMenuSub>
        <ContextMenuSubTrigger>Cooldown</ContextMenuSubTrigger>
        <ContextMenuSubContent className="w-40">
          {COOLDOWN_PRESETS.map((preset) => (
            <CooldownItem
              actions={actions}
              key={preset.seconds}
              label={preset.label}
              seconds={preset.seconds}
              steamids={steamids}
            />
          ))}
          <ContextMenuItem onClick={customCooldown}>Custom…</ContextMenuItem>
          {anyCooldown ? (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem onClick={clearCooldown}>
                End cooldown
              </ContextMenuItem>
            </>
          ) : null}
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuItem onClick={togglePin}>
        {anyPinned ? "Unpin" : "Pin to top"}
      </ContextMenuItem>
      <ContextMenuSeparator />
      {many ? (
        <ContextMenuItem disabled={exportable === 0} onClick={copyTokens}>
          Copy tokens
        </ContextMenuItem>
      ) : (
        <ContextMenuSub>
          <ContextMenuSubTrigger>Copy</ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-36">
            <ContextMenuItem disabled={streamer} onClick={copyLogin}>
              Login
            </ContextMenuItem>
            <ContextMenuItem disabled={streamer} onClick={copySteamId}>
              SteamID
            </ContextMenuItem>
            <ContextMenuItem disabled={exportable === 0} onClick={copyTokens}>
              Token
            </ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
      )}
      <ContextMenuItem disabled={exportable === 0} onClick={saveTokens}>
        {many ? "Save tokens to file…" : "Save token to file…"}
      </ContextMenuItem>
      {many ? null : (
        <ContextMenuItem onClick={openProfile}>
          Open Steam profile
        </ContextMenuItem>
      )}
      <ContextMenuSeparator />
      <ContextMenuItem onClick={banFromCs2} variant="destructive">
        {many ? `Ban ${targets.length} accounts from CS2…` : "Ban from CS2…"}
      </ContextMenuItem>
      <ContextMenuItem onClick={remove} variant="destructive">
        {many ? `Remove ${targets.length} accounts` : "Remove"}
        <ContextMenuShortcut>Del</ContextMenuShortcut>
      </ContextMenuItem>
    </ContextMenuContent>
  );
}

function CooldownItem({
  actions,
  label,
  seconds,
  steamids,
}: {
  actions: AccountRowActions;
  label: string;
  seconds: number;
  steamids: string[];
}) {
  const start = useCallback(
    () => actions.onCooldown(steamids, seconds),
    [actions, seconds, steamids]
  );
  return <ContextMenuItem onClick={start}>{label}</ContextMenuItem>;
}
