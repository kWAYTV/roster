import { createContext, type ReactNode, useContext } from "react";

import type { AccountView } from "@/roster/account";

/// An account whose CS2 settings are saved on this PC.
export interface Cs2Source {
  account: AccountView;
  /** Roster position, for the streamer-mode label. */
  position: number;
}

interface Cs2SourcesState {
  sources: Cs2Source[];
  streamer: boolean;
}

const Cs2SourcesContext = createContext<Cs2SourcesState | null>(null);

export function Cs2SourcesProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: Cs2SourcesState;
}) {
  return (
    <Cs2SourcesContext.Provider value={value}>
      {children}
    </Cs2SourcesContext.Provider>
  );
}

export function useCs2Sources(): Cs2SourcesState | null {
  return useContext(Cs2SourcesContext);
}

export function sourceLabel(source: Cs2Source, streamer: boolean): string {
  return streamer
    ? `Account ${source.position + 1}`
    : source.account.display_name;
}

export function cs2Sources(accounts: AccountView[]): Cs2Source[] {
  return accounts.flatMap((account, position) =>
    account.has_cs2_settings ? [{ account, position }] : []
  );
}
