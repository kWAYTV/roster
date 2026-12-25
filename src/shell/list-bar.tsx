import { useCallback, useMemo } from "react";

import { SortGlyph, XGlyph } from "@/ui/glyphs";
import { Button } from "@/ui/primitives/button";
import { cn } from "@/ui/primitives/cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/primitives/dropdown-menu";
import { COOLDOWN_PRESETS, isCooldownActive } from "../cooldown/cooldown";
import { isExportable } from "../export/use-export";
import type { AccountView } from "../roster/account";
import type { AccountRowActions } from "../roster/account-row-actions";
import type { RosterFilter, RosterSort } from "./filter-accounts";

const FILTERS: { id: RosterFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "ready", label: "Ready" },
  { id: "cooldown", label: "Cooldown" },
  { id: "attention", label: "Needs a token" },
];

const SORTS: { id: RosterSort; label: string }[] = [
  { id: "default", label: "Pinned, then recent" },
  { id: "last_used", label: "Last used" },
  { id: "name", label: "Name" },
];

interface FilterBarProps {
  counts: Record<RosterFilter, number>;
  filter: RosterFilter;
  onFilter: (filter: RosterFilter) => void;
  onSort: (sort: RosterSort) => void;
  sort: RosterSort;
}

/// Filters that would show nothing are hidden, unless one is the current filter.
export function FilterBar({
  counts,
  filter,
  onFilter,
  onSort,
  sort,
}: FilterBarProps) {
  const visible = FILTERS.filter(
    (item) => item.id === "all" || item.id === filter || counts[item.id] > 0
  );
  const handleSort = useCallback(
    (value: unknown) => onSort(value as RosterSort),
    [onSort]
  );

  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b px-3">
      <div className="flex min-w-0 flex-1 items-center gap-1" role="tablist">
        {visible.map((item) => (
          <FilterTab
            active={item.id === filter}
            id={item.id}
            key={item.id}
            label={item.label}
            onSelect={onFilter}
          />
        ))}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label="Sort"
              size="icon-xs"
              title="Sort"
              variant="ghost"
            >
              <SortGlyph size={14} />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuRadioGroup onValueChange={handleSort} value={sort}>
            {SORTS.map((item) => (
              <DropdownMenuRadioItem key={item.id} value={item.id}>
                {item.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function FilterTab({
  active,
  id,
  label,
  onSelect,
}: {
  active: boolean;
  id: RosterFilter;
  label: string;
  onSelect: (filter: RosterFilter) => void;
}) {
  const select = useCallback(() => onSelect(id), [id, onSelect]);
  return (
    <button
      aria-selected={active}
      className={cn(
        "h-6 shrink-0 rounded-md px-2 font-medium text-sm transition-colors duration-100",
        active
          ? "bg-secondary text-foreground"
          : "text-muted-foreground hover:text-foreground"
      )}
      onClick={select}
      role="tab"
      type="button"
    >
      {label}
    </button>
  );
}

interface SelectionBarProps {
  actions: AccountRowActions;
  onClear: () => void;
  onClearNotes: (steamids: string[]) => void;
  onSelectAll: () => void;
  selected: AccountView[];
}

/// Takes the filter bar's place while accounts are selected.
export function SelectionBar({
  actions,
  onClear,
  onClearNotes,
  onSelectAll,
  selected,
}: SelectionBarProps) {
  const steamids = useMemo(
    () => selected.map((account) => account.steamid),
    [selected]
  );
  const exportable = selected.filter(isExportable).length;
  const anyCooldown = selected.some((account) =>
    isCooldownActive(account.cooldown_until)
  );

  const setUp = useCallback(
    () => actions.onSetUp(steamids),
    [actions, steamids]
  );
  const custom = useCallback(
    () => actions.onCustomCooldown(steamids),
    [actions, steamids]
  );
  const endCooldown = useCallback(
    () => actions.onClearCooldown(steamids),
    [actions, steamids]
  );
  const pin = useCallback(
    () => actions.onPin(steamids, true),
    [actions, steamids]
  );
  const unpin = useCallback(
    () => actions.onPin(steamids, false),
    [actions, steamids]
  );
  const copyTokens = useCallback(
    () => actions.onCopyExport(steamids),
    [actions, steamids]
  );
  const saveTokens = useCallback(
    () => actions.onExportFile(steamids),
    [actions, steamids]
  );
  const clearNotes = useCallback(
    () => onClearNotes(steamids),
    [onClearNotes, steamids]
  );
  const remove = useCallback(
    () => actions.onRemove(selected),
    [actions, selected]
  );

  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b bg-selected px-2">
      <Button
        aria-label="Clear selection"
        onClick={onClear}
        size="icon-xs"
        title="Clear selection"
        variant="ghost"
      >
        <XGlyph size={13} />
      </Button>
      <span className="flex-1 truncate font-medium text-sm">
        {selected.length} selected
      </span>
      <Button onClick={setUp} size="xs" variant="ghost">
        Set up…
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button size="xs" variant="ghost">
              Cooldown
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-40">
          {COOLDOWN_PRESETS.map((preset) => (
            <PresetItem
              actions={actions}
              key={preset.seconds}
              label={preset.label}
              seconds={preset.seconds}
              steamids={steamids}
            />
          ))}
          <DropdownMenuItem onClick={custom}>Custom…</DropdownMenuItem>
          {anyCooldown ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={endCooldown}>
                End cooldown
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button size="xs" variant="ghost">
              More
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={onSelectAll}>Select all</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={pin}>Pin to top</DropdownMenuItem>
          <DropdownMenuItem onClick={unpin}>Unpin</DropdownMenuItem>
          <DropdownMenuItem onClick={clearNotes}>Clear notes</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={exportable === 0} onClick={copyTokens}>
            Copy tokens
          </DropdownMenuItem>
          <DropdownMenuItem disabled={exportable === 0} onClick={saveTokens}>
            Save tokens to file…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={remove} variant="destructive">
            Remove {selected.length} accounts
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function PresetItem({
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
  return <DropdownMenuItem onClick={start}>{label}</DropdownMenuItem>;
}
