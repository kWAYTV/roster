import { formatRemaining } from "../cooldown/cooldown";
import type { AccountView } from "../roster/account";

export function removeMessage(
  accounts: AccountView[],
  streamer: boolean
): string {
  if (!accounts.length) {
    return "";
  }
  if (accounts.length > 1) {
    return `Remove ${accounts.length} accounts? Steam will close.`;
  }
  const name = streamer ? "this account" : accounts[0].display_name;
  return `Remove ${name}? Steam will close.`;
}

export function banMessage(accounts: AccountView[], streamer: boolean): string {
  if (!accounts.length) {
    return "";
  }
  let who = streamer ? "this account" : accounts[0].display_name;
  if (accounts.length > 1) {
    who = `${accounts.length} accounts`;
  }
  return `Permanently ban ${who} from CS2? The ban lands in about 30 minutes, locks CS2 items and can't be undone.`;
}

export function cooldownMessage(
  account: AccountView | null,
  streamer: boolean
): string {
  if (!account) {
    return "";
  }
  const name = streamer ? "This account" : account.display_name;
  const remaining = formatRemaining(account.cooldown_until);
  return remaining
    ? `${name} is on cooldown for another ${remaining}. Sign in anyway?`
    : `${name} is on cooldown. Sign in anyway?`;
}
