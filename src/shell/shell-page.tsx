import type { Preferences } from "@/preferences/preferences";
import type { AccountView } from "@/roster/account";
import type { AccountRowActions } from "@/roster/account-row-actions";
import { BuyPane } from "@/shop/buy-pane";
import type { AccountStatus } from "@/status/status";
import { type AccountEdits, AccountPane } from "@/workspace/account-pane";
import { ActivityPane } from "@/workspace/activity-pane";
import { SelectionPane } from "@/workspace/selection-pane";
import { SettingsPane } from "@/workspace/settings-pane";
import type { AccountTab, Route } from "@/workspace/workspace";

interface OpenAccount {
  account: AccountView;
  busy: boolean;
  index: number;
  status?: AccountStatus;
  tab: AccountTab;
}

interface ShellPageProps {
  account: OpenAccount | null;
  actions: AccountRowActions;
  clock: number;
  currentVersion: string | null;
  edits: AccountEdits;
  onChangePreference: (key: keyof Preferences, value: boolean) => void;
  onCheckForUpdates: () => void;
  onClearNotes: (steamids: string[]) => void;
  onClearSelection: () => void;
  onExportMetadata: () => void;
  onImportMetadata: () => void;
  onPatchPreferences: (patch: Partial<Preferences>) => void;
  onTab: (tab: AccountTab) => void;
  preferences: Preferences;
  route: Route;
  selected: AccountView[];
  updateBusy: boolean;
}

/// The page that replaces the account list for the current route.
export function ShellPage(props: ShellPageProps) {
  const { route, preferences, account } = props;
  switch (route.view) {
    case "settings":
      return (
        <SettingsPane
          currentVersion={props.currentVersion}
          onChange={props.onChangePreference}
          onCheckForUpdates={props.onCheckForUpdates}
          onExportMetadata={props.onExportMetadata}
          onImportMetadata={props.onImportMetadata}
          onPatch={props.onPatchPreferences}
          preferences={preferences}
          updateBusy={props.updateBusy}
        />
      );
    case "activity":
      return <ActivityPane />;
    case "buy":
      return <BuyPane />;
    case "selection":
      return (
        <SelectionPane
          accounts={props.selected}
          actions={props.actions}
          onClear={props.onClearSelection}
          onClearNotes={props.onClearNotes}
        />
      );
    case "account":
      return account ? (
        <AccountPane
          account={account.account}
          actions={props.actions}
          busy={account.busy}
          edits={props.edits}
          index={account.index}
          now={props.clock}
          onTab={props.onTab}
          status={account.status}
          streamer={preferences.streamer_mode}
          tab={account.tab}
          warnJwtDays={preferences.warn_jwt_expiry_days}
        />
      ) : null;
    default:
      return null;
  }
}
