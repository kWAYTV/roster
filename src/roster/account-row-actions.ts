import type { AccountView } from "./account";

/// Every callback a row, its menu or the account page can fire. The shell
/// builds this once (memoized) so rows can be `memo`'d.
export interface AccountRowActions {
  onBanFromCs2: (accounts: AccountView[]) => void;
  onClearCooldown: (steamids: string[]) => void;
  onCooldown: (steamids: string[], seconds: number) => void;
  onCopyExport: (steamids: string[]) => void;
  onCopySteamId: (account: AccountView) => void;
  onCopyUsername: (account: AccountView) => void;
  onCustomCooldown: (steamids: string[]) => void;
  onExportFile: (steamids: string[]) => void;
  /** Open the account page. */
  onOpen: (account: AccountView) => void;
  onOpenProfile: (steamid: string) => void;
  onPin: (steamids: string[], pinned: boolean) => void;
  onReimport: (account: AccountView) => void;
  onRemove: (accounts: AccountView[]) => void;
  onSelect: (account: AccountView, additive: boolean) => void;
  onSetUp: (steamids: string[]) => void;
  onSignIn: (steamid: string, forceInvisible?: boolean) => void;
}
