import { useCallback, useEffect, useState } from "react";

export type AccountTab = "overview" | "setup" | "cs2" | "notes" | "sign-in";
export type Page = "settings" | "activity" | "buy" | "selection";

/// Where the window is: the account list, one account, or a page.
export type Route =
  | { view: "list" }
  | { steamid: string; tab: AccountTab; view: "account" }
  | { view: Page };

const PAGES: readonly Page[] = ["settings", "activity", "buy", "selection"];
const TABS: readonly AccountTab[] = [
  "overview",
  "setup",
  "cs2",
  "notes",
  "sign-in",
];
const HASH_PREFIX = /^#\/?/;
const LIST: Route = { view: "list" };

function parse(hash: string): Route {
  const [head, id, tab] = hash.replace(HASH_PREFIX, "").split("/");
  if (head === "account" && id) {
    return {
      steamid: id,
      tab: TABS.includes(tab as AccountTab) ? (tab as AccountTab) : "overview",
      view: "account",
    };
  }
  if (PAGES.includes(head as Page)) {
    return { view: head as Page };
  }
  return LIST;
}

function format(route: Route): string {
  if (route.view === "list") {
    return "#/";
  }
  if (route.view === "account") {
    return `#/account/${route.steamid}/${route.tab}`;
  }
  return `#/${route.view}`;
}

/// The window's single-column navigation, kept in the URL hash so a reload
/// lands on the same page.
export function useWorkspace() {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));

  useEffect(() => {
    const onHash = () => setRoute(parse(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = useCallback((next: Route) => {
    window.history.replaceState(null, "", format(next));
    setRoute(next);
  }, []);

  const back = useCallback(() => go(LIST), [go]);

  const openAccount = useCallback(
    (steamid: string, tab: AccountTab = "overview") =>
      go({ steamid, tab, view: "account" }),
    [go]
  );

  /// Open a page, or return to the list when it is already open.
  const togglePage = useCallback((page: Page) => {
    setRoute((current) => {
      const next: Route = current.view === page ? LIST : { view: page };
      window.history.replaceState(null, "", format(next));
      return next;
    });
  }, []);

  return { back, go, openAccount, route, togglePage };
}
