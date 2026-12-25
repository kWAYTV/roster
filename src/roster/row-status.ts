import { formatRemaining, isCooldownActive } from "../cooldown/cooldown";
import type { AccountStatus } from "../status/status";
import type { AccountView } from "./account";
import { formatJwtExpiry, jwtExpiryTooltip } from "./jwt-label";
import { formatLastUsed } from "./last-used";

export type RowTone = "danger" | "warn" | "good" | "muted";

export interface RowStatus {
  label: string;
  tone: RowTone;
  tooltip?: string;
}

const DAY = 86_400;
const DEFAULT_WARN_DAYS = 7;

/// The one fact a row shows on its right, most urgent first.
export function rowStatus(
  account: AccountView,
  status: AccountStatus | undefined,
  now: number,
  warnJwtDays: number
): RowStatus | null {
  if (!account.has_token) {
    return {
      label: "No token",
      tone: "danger",
      tooltip: "Import a token for this account to sign in",
    };
  }
  if (account.jwt_expires_in < 0) {
    return {
      label: "Token expired",
      tone: "danger",
      tooltip: "Import a new token to sign in",
    };
  }
  if (isCooldownActive(account.cooldown_until, now)) {
    return {
      label: `Cooldown ${formatRemaining(account.cooldown_until, now)}`,
      tone: "warn",
      tooltip: new Date(account.cooldown_until * 1000).toLocaleString(),
    };
  }
  const warnWindow = (warnJwtDays > 0 ? warnJwtDays : DEFAULT_WARN_DAYS) * DAY;
  if (account.jwt_expires_in > 0 && account.jwt_expires_in <= warnWindow) {
    return {
      label: `Token ${formatJwtExpiry(account.jwt_expires_in)}`,
      tone: "warn",
      tooltip: jwtExpiryTooltip(account.jwt_expires_in),
    };
  }
  if (status?.state === "in-game") {
    return { label: status.game || "In game", tone: "good" };
  }
  if (account.is_autologin) {
    return {
      label: "Signed in",
      tone: "good",
      tooltip: "Steam is signed in to this account",
    };
  }
  const lastUsed = formatLastUsed(account.last_used, now);
  return lastUsed ? { label: lastUsed, tone: "muted" } : null;
}

/// Accounts that can't be signed in to as they are.
export function needsAttention(
  account: AccountView,
  now: number,
  warnJwtDays: number
): boolean {
  const tone = rowStatus(account, undefined, now, warnJwtDays)?.tone;
  return (
    tone === "danger" ||
    (tone === "warn" && !isCooldownActive(account.cooldown_until, now))
  );
}
