import { useMemo } from "react";

import { Button } from "@/ui/primitives/button";
import type { StatusMap } from "../status/status";
import type { AccountView } from "./account";
import { AccountRow } from "./account-row";
import type { AccountRowActions } from "./account-row-actions";

const SKELETON_ROWS = ["a", "b", "c", "d", "e", "f"] as const;

interface RosterListProps {
  accounts: AccountView[];
  actions: AccountRowActions;
  /** No account matches the search or filter, though some exist. */
  filteredOut: boolean;
  loading: boolean;
  now: number;
  onClearFilters: () => void;
  onImport: () => void;
  pending: string | null;
  selectedIds: Set<string>;
  statuses: StatusMap;
  streamer: boolean;
  warnJwtDays: number;
}

export function RosterList({
  accounts,
  actions,
  filteredOut,
  loading,
  now,
  onClearFilters,
  onImport,
  pending,
  selectedIds,
  statuses,
  streamer,
  warnJwtDays,
}: RosterListProps) {
  const selection = useMemo(
    () => accounts.filter((account) => selectedIds.has(account.steamid)),
    [accounts, selectedIds]
  );
  const selecting = selectedIds.size > 0;

  if (accounts.length === 0 && loading) {
    return <ListSkeleton />;
  }
  if (accounts.length === 0) {
    return filteredOut ? (
      <Empty
        action={
          <Button onClick={onClearFilters} size="sm" variant="outline">
            Show all accounts
          </Button>
        }
        title="No accounts match"
      />
    ) : (
      <Empty
        action={
          <Button onClick={onImport} size="sm">
            Import accounts
          </Button>
        }
        hint="Paste refresh tokens or a token file to add accounts."
        title="No accounts yet"
      />
    );
  }

  return (
    <div className="flex flex-col gap-0.5 px-1.5 py-1.5">
      {accounts.map((account, index) => (
        <AccountRow
          account={account}
          actions={actions}
          busy={pending === account.steamid}
          index={index}
          key={account.steamid}
          now={now}
          selected={selectedIds.has(account.steamid)}
          selecting={selecting}
          selection={selection}
          status={statuses[account.steamid]}
          streamer={streamer}
          warnJwtDays={warnJwtDays}
        />
      ))}
    </div>
  );
}

function Empty({
  title,
  hint,
  action,
}: {
  action: React.ReactNode;
  hint?: string;
  title: string;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-8 pb-10 text-center">
      <p className="font-medium text-md">{title}</p>
      {hint ? <p className="text-muted-foreground text-sm">{hint}</p> : null}
      <div className="pt-2">{action}</div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-0.5 px-1.5 py-1.5">
      {SKELETON_ROWS.map((row) => (
        <div className="flex h-[52px] items-center gap-3 pr-2 pl-2.5" key={row}>
          <span className="size-8 rounded-md bg-secondary" />
          <span className="flex flex-1 flex-col gap-1.5">
            <span className="h-3 w-28 rounded bg-secondary" />
            <span className="h-2.5 w-20 rounded bg-secondary/70" />
          </span>
          <span className="h-2.5 w-14 rounded bg-secondary/70" />
        </div>
      ))}
    </div>
  );
}
