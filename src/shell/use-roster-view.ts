import { useCallback, useState } from "react";

import type { RosterFilter, RosterSort } from "./filter-accounts";

const FILTERS: readonly RosterFilter[] = [
  "all",
  "ready",
  "cooldown",
  "attention",
];
const SORTS: readonly RosterSort[] = ["default", "last_used", "name"];

function readHash(): { filter: RosterFilter; sort: RosterSort } {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const filter = params.get("filter") as RosterFilter | null;
  const sort = params.get("sort") as RosterSort | null;
  return {
    filter: filter && FILTERS.includes(filter) ? filter : "all",
    sort: sort && SORTS.includes(sort) ? sort : "default",
  };
}

function writeHash(filter: RosterFilter, sort: RosterSort) {
  const params = new URLSearchParams();
  if (filter !== "all") {
    params.set("filter", filter);
  }
  if (sort !== "default") {
    params.set("sort", sort);
  }
  const hash = params.toString();
  window.history.replaceState(
    null,
    "",
    hash ? `#${hash}` : window.location.pathname
  );
}

/// Filter and sort, kept in the URL so a reload keeps the view.
export function useRosterView() {
  const [view, setView] = useState(readHash);

  const setFilter = useCallback((filter: RosterFilter) => {
    setView((current) => {
      writeHash(filter, current.sort);
      return { ...current, filter };
    });
  }, []);

  const setSort = useCallback((sort: RosterSort) => {
    setView((current) => {
      writeHash(current.filter, sort);
      return { ...current, sort };
    });
  }, []);

  return { filter: view.filter, setFilter, setSort, sort: view.sort };
}
