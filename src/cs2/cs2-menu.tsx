import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
} from "react";

import type { AccountView } from "@/roster/account";
import { IconSubTrigger } from "@/roster/menu-icon-item";
import { CrosshairIcon } from "@/ui/icons/crosshair";
import {
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/ui/primitives/context-menu";

export interface Cs2MenuActions {
  /** Open the loadout editor, applying to these accounts on save. */
  onApplyLoadout: (steamids: string[]) => void;
  onClearWorkshop: (steamids: string[]) => void;
  onCopySettings: (source: string, target: string) => void;
  /** Open the setup dialog for these accounts. */
  onSetUp: (steamids: string[]) => void;
}

/// An account whose CS2 settings are saved on this PC.
export interface Cs2Source {
  account: AccountView;
  /** Roster position, for the streamer-mode label. */
  position: number;
}

interface Cs2MenuState extends Cs2MenuActions {
  sources: Cs2Source[];
  streamer: boolean;
}

const Cs2MenuContext = createContext<Cs2MenuState | null>(null);

export function Cs2MenuProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: Cs2MenuState;
}) {
  return (
    <Cs2MenuContext.Provider value={value}>{children}</Cs2MenuContext.Provider>
  );
}

export function useCs2Menu(): Cs2MenuState | null {
  return useContext(Cs2MenuContext);
}

/// The CS2 submenu of an account's right-click menu.
export function Cs2Submenu({ targets }: { targets: AccountView[] }) {
  const state = useContext(Cs2MenuContext);
  const steamids = useMemo(
    () => targets.map((account) => account.steamid),
    [targets]
  );
  const single = targets.length === 1 ? targets[0] : null;
  // Steam Cloud only takes files for the account that is signed in now.
  const copyTarget = single?.is_autologin ? single : null;

  const setUp = useCallback(() => {
    state?.onSetUp(steamids);
  }, [state, steamids]);
  const applyLoadout = useCallback(() => {
    state?.onApplyLoadout(steamids);
  }, [state, steamids]);
  const clearWorkshop = useCallback(() => {
    state?.onClearWorkshop(steamids);
  }, [state, steamids]);

  if (!state) {
    return null;
  }

  return (
    <ContextMenuSub>
      <IconSubTrigger icon={<CrosshairIcon />}>CS2</IconSubTrigger>
      <ContextMenuSubContent className="w-56">
        <ContextMenuItem onClick={setUp}>Set up…</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={applyLoadout}>Apply loadout…</ContextMenuItem>
        <ContextMenuItem onClick={clearWorkshop}>
          Clear Workshop subscriptions
        </ContextMenuItem>
        {copyTarget ? (
          <>
            <ContextMenuSeparator />
            <CopySettingsSubmenu state={state} target={copyTarget} />
          </>
        ) : null}
      </ContextMenuSubContent>
    </ContextMenuSub>
  );
}

function CopySettingsSubmenu({
  state,
  target,
}: {
  state: Cs2MenuState;
  target: AccountView;
}) {
  const sources = state.sources.filter(
    (source) => source.account.steamid !== target.steamid
  );
  const { onCopySettings } = state;

  const copyFrom = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      const source = event.currentTarget.dataset.steamid;
      if (source) {
        onCopySettings(source, target.steamid);
      }
    },
    [onCopySettings, target.steamid]
  );

  if (sources.length === 0) {
    return (
      <ContextMenuItem
        disabled
        title="No other account has CS2 settings on this PC"
      >
        Copy settings from
      </ContextMenuItem>
    );
  }

  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>Copy settings from</ContextMenuSubTrigger>
      <ContextMenuSubContent className="max-h-72 w-52 overflow-y-auto">
        {sources.map((source) => (
          <ContextMenuItem
            data-steamid={source.account.steamid}
            key={source.account.steamid}
            onClick={copyFrom}
          >
            <span className="truncate">
              {sourceLabel(source, state.streamer)}
            </span>
          </ContextMenuItem>
        ))}
      </ContextMenuSubContent>
    </ContextMenuSub>
  );
}

export function sourceLabel(source: Cs2Source, streamer: boolean): string {
  return streamer
    ? `Account ${source.position + 1}`
    : source.account.display_name;
}

export function cs2Sources(accounts: AccountView[]): Cs2Source[] {
  const sources: Cs2Source[] = [];
  for (const [position, account] of accounts.entries()) {
    if (account.has_cs2_settings) {
      sources.push({ account, position });
    }
  }
  return sources;
}
