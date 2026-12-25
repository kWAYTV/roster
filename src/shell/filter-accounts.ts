import { isCooldownActive } from "../cooldown/cooldown";
import type { AccountView } from "../roster/account";
import { needsAttention } from "../roster/row-status";

/** "attention": the token is missing, expired or about to expire. */
export type RosterFilter = "all" | "ready" | "cooldown" | "attention";

export type RosterSort = "default" | "last_used" | "name";

export function filterAccounts(
  accounts: AccountView[],
  query: string,
  filter: RosterFilter,
  nowSeconds: number,
  warnJwtDays = 0
): AccountView[] {
  const needle = query.trim().toLowerCase();
  const tagNeedle = needle.startsWith("#") ? needle.slice(1) : "";
  return accounts.filter((account) => {
    if (!matchesFilter(account, filter, nowSeconds, warnJwtDays)) {
      return false;
    }
    if (!needle) {
      return true;
    }
    if (tagNeedle) {
      return account.tags.some((tag) => tag.toLowerCase().includes(tagNeedle));
    }
    return `${account.display_name} ${account.account_name} ${account.note} ${account.steamid} ${account.tags.join(" ")}`
      .toLowerCase()
      .includes(needle);
  });
}

export function sortAccounts(
  accounts: AccountView[],
  sort: RosterSort
): AccountView[] {
  if (sort === "default") {
    return accounts;
  }
  const next = [...accounts];
  next.sort((a, b) => {
    const pin = Number(b.pinned) - Number(a.pinned);
    if (pin !== 0) {
      return pin;
    }
    switch (sort) {
      case "last_used":
        return b.last_used - a.last_used || nameCmp(a, b);
      case "name":
        return nameCmp(a, b);
      default:
        return 0;
    }
  });
  return next;
}

function matchesFilter(
  account: AccountView,
  filter: RosterFilter,
  nowSeconds: number,
  warnJwtDays: number
): boolean {
  switch (filter) {
    case "ready":
      return !(
        isCooldownActive(account.cooldown_until, nowSeconds) ||
        needsAttention(account, nowSeconds, warnJwtDays)
      );
    case "cooldown":
      return isCooldownActive(account.cooldown_until, nowSeconds);
    case "attention":
      return needsAttention(account, nowSeconds, warnJwtDays);
    default:
      return true;
  }
}

function nameCmp(a: AccountView, b: AccountView): number {
  return a.display_name.localeCompare(b.display_name);
}

/// How many accounts each filter would show, for hiding empty filters.
export function filterCounts(
  accounts: AccountView[],
  nowSeconds: number,
  warnJwtDays: number
): Record<RosterFilter, number> {
  const counts: Record<RosterFilter, number> = {
    all: accounts.length,
    attention: 0,
    cooldown: 0,
    ready: 0,
  };
  for (const account of accounts) {
    for (const filter of ["ready", "cooldown", "attention"] as const) {
      if (matchesFilter(account, filter, nowSeconds, warnJwtDays)) {
        counts[filter] += 1;
      }
    }
  }
  return counts;
}
