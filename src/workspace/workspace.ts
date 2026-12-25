import { useCallback, useEffect, useState } from "react";

export type AccountTab = "overview" | "setup" | "cs2" | "notes" | "sign-in";
export type View = "account" | "settings" | "activity" | "buy";

export interface WorkspaceState {
  tab: AccountTab;
  view: View;
}

const VIEWS: readonly View[] = ["account", "settings", "activity", "buy"];
const TABS: readonly AccountTab[] = [
  "overview",
  "setup",
  "cs2",
  "notes",
  "sign-in",
];
const DEFAULT: WorkspaceState = { tab: "overview", view: "account" };

const HASH_PREFIX = /^#\/?/;

function parse(hash: string): WorkspaceState {
  const [view, tab] = hash.replace(HASH_PREFIX, "").split("/");
  return {
    tab: TABS.includes(tab as AccountTab) ? (tab as AccountTab) : DEFAULT.tab,
    view: VIEWS.includes(view as View) ? (view as View) : DEFAULT.view,
  };
}

function format(state: WorkspaceState): string {
  return state.view === "account"
    ? `#/account/${state.tab}`
    : `#/${state.view}`;
}

/// What the right-hand pane shows. Kept in the URL hash so a reload lands
/// back on the same view and tab.
export function useWorkspace() {
  const [state, setState] = useState<WorkspaceState>(() =>
    parse(window.location.hash)
  );

  useEffect(() => {
    const onHash = () => setState(parse(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = useCallback((next: Partial<WorkspaceState>) => {
    setState((current) => {
      const merged = { ...current, ...next };
      window.history.replaceState(null, "", format(merged));
      return merged;
    });
  }, []);

  const showAccount = useCallback(
    (tab?: AccountTab) =>
      go(tab ? { tab, view: "account" } : { view: "account" }),
    [go]
  );

  /// Open a view, or go back to the account when it is already open.
  const toggleView = useCallback((view: Exclude<View, "account">) => {
    setState((current) => {
      const merged: WorkspaceState = {
        ...current,
        view: current.view === view ? "account" : view,
      };
      window.history.replaceState(null, "", format(merged));
      return merged;
    });
  }, []);

  return { ...state, go, showAccount, toggleView };
}
