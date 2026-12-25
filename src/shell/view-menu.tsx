import { useCallback } from "react";

import { CheckIcon } from "@/ui/icons/check";
import { ListFilterIcon } from "@/ui/icons/list-filter";
import { Button } from "@/ui/primitives/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/ui/primitives/dropdown-menu";
import {
  RowAnimateIcon,
  useRowIconAnimation,
} from "@/ui/widgets/row-animate-icon";

import type { RosterFilter, RosterSort } from "./filter-accounts";

const FILTERS: { id: RosterFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pinned", label: "Pinned" },
  { id: "tagged", label: "Tagged" },
  { id: "cooldown", label: "Cooldown" },
  { id: "expiring", label: "Expiring soon" },
  { id: "expired", label: "Expired" },
  { id: "online", label: "Online" },
  { id: "offline", label: "Offline" },
];

const SORTS: { id: RosterSort; label: string }[] = [
  { id: "default", label: "Default" },
  { id: "last_used", label: "Last used" },
  { id: "name", label: "Name" },
  { id: "jwt", label: "Token expiry" },
  { id: "cooldown", label: "Cooldown" },
];

interface ViewMenuProps {
  filter: RosterFilter;
  groupByTag: boolean;
  onFilter: (filter: RosterFilter) => void;
  onInvertSelection: () => void;
  onSelectAll: () => void;
  onSort: (sort: RosterSort) => void;
  onToggleGroupByTag: () => void;
  sort: RosterSort;
  visible: boolean;
}

export function ViewMenu({
  visible,
  filter,
  sort,
  groupByTag,
  onFilter,
  onSort,
  onToggleGroupByTag,
  onSelectAll,
  onInvertSelection,
}: ViewMenuProps) {
  const anim = useRowIconAnimation(1);
  const active = filter !== "all" || sort !== "default" || !groupByTag;

  const handleFilterClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const id = event.currentTarget.dataset.filter as RosterFilter | undefined;
      if (id) {
        onFilter(id);
      }
    },
    [onFilter]
  );

  const handleSortClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const id = event.currentTarget.dataset.sort as RosterSort | undefined;
      if (id) {
        onSort(id);
      }
    },
    [onSort]
  );

  if (!visible) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={active ? viewHint(filter, sort, groupByTag) : "View"}
            onMouseEnter={anim.onMouseEnter}
            onMouseLeave={anim.onMouseLeave}
            size="icon-sm"
            title={active ? viewHint(filter, sort, groupByTag) : "View"}
            type="button"
            variant={active ? "secondary" : "ghost"}
          />
        }
      >
        <RowAnimateIcon iconRef={anim.setRef(0)} size={16}>
          <ListFilterIcon />
        </RowAnimateIcon>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Filter</DropdownMenuLabel>
          {FILTERS.map((item) => (
            <DropdownMenuItem
              data-filter={item.id}
              key={item.id}
              onClick={handleFilterClick}
            >
              <span className="w-4 shrink-0">
                {filter === item.id ? <CheckIcon size={14} /> : null}
              </span>
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Sort</DropdownMenuLabel>
          {SORTS.map((item) => (
            <DropdownMenuItem
              data-sort={item.id}
              key={item.id}
              onClick={handleSortClick}
            >
              <span className="w-4 shrink-0">
                {sort === item.id ? <CheckIcon size={14} /> : null}
              </span>
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onToggleGroupByTag}>
          <span className="w-4 shrink-0">
            {groupByTag ? <CheckIcon size={14} /> : null}
          </span>
          Group by tag
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSelectAll}>
          Select all
          <DropdownMenuShortcut>Ctrl+A</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onInvertSelection}>
          Invert selection
          <DropdownMenuShortcut>Ctrl+I</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function viewHint(
  filter: RosterFilter,
  sort: RosterSort,
  groupByTag: boolean
): string {
  const filterLabel =
    FILTERS.find((item) => item.id === filter)?.label ?? "All";
  const sortLabel = SORTS.find((item) => item.id === sort)?.label ?? "Default";
  const parts: string[] = [];
  if (filter !== "all") {
    parts.push(filterLabel);
  }
  if (sort !== "default") {
    parts.push(sortLabel);
  }
  if (!groupByTag) {
    parts.push("Ungrouped");
  }
  return parts.join(" · ");
}
