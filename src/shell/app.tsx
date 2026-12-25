import { useCallback, useMemo, useRef } from "react";

import { isCooldownActive, nowSeconds } from "../cooldown/cooldown";
import { useCooldown } from "../cooldown/use-cooldown";
import { useNow } from "../cooldown/use-now";
import { Cs2MenuProvider, cs2Sources } from "../cs2/cs2-menu";
import { useCs2 } from "../cs2/use-cs2";
import { useExport } from "../export/use-export";
import { notify } from "../feedback/status";
import { useForget } from "../forget/use-forget";
import { ClipboardImportButton } from "../intake/clipboard-import-button";
import { useSignIn } from "../login/use-login";
import { commands } from "../platform/invoke";
import { useMetadataBackup } from "../preferences/use-metadata-backup";
import { usePreferences } from "../preferences/use-preferences";
import type { AccountView } from "../roster/account";
import type { AccountRowActions } from "../roster/account-row-actions";
import { liveJwtExpiresIn } from "../roster/jwt-label";
import { RosterList } from "../roster/roster-list";
import { useAccountMeta } from "../roster/use-account-meta";
import { useRoster } from "../roster/use-roster";
import type { StatusMap } from "../status/status";
import { useStatus } from "../status/use-status";
import { useTheme } from "../theme/use-theme";
import { useEnterStagger } from "../ui/widgets/use-enter-stagger";
import { useUpdater } from "../updater/use-updater";
import { BackProvider, Page } from "../workspace/pane";
import { SelectionBar } from "../workspace/selection-bar";
import {
  type AccountTab,
  type Route,
  useWorkspace,
} from "../workspace/workspace";
import { CommandPalette } from "./command-palette";
import { ShellDialogs } from "./dialogs";
import { ErrorStatusGate } from "./error-status-gate";
import { filterAccounts, sortAccounts } from "./filter-accounts";
import { Footer } from "./footer";
import { JwtWarningGate } from "./jwt-warning-gate";
import styles from "./shell.module.css";
import { ShellPage } from "./shell-page";
import { Toolbar } from "./toolbar";
import { useRosterView } from "./use-roster-view";
import { useSelection } from "./use-selection";
import { useShellEvents } from "./use-shell-events";
import { useShellShortcuts } from "./use-shell-shortcuts";
import { useShellUi } from "./use-shell-ui";

export function App() {
  const { accounts, listedAt, loading, error, patchAccount, patchProfile } =
    useRoster();
  const rosterKey = useMemo(
    () => accounts.map((account) => account.steamid).join(","),
    [accounts]
  );
  const statuses = useStatus(!loading, rosterKey, patchProfile);
  const { preferences, setPreference, patchPreferences } = usePreferences();
  useTheme(preferences.theme);
  const { signIn, pending } = useSignIn();
  const { remove, removeMany } = useForget();
  const { startMany, clearMany } = useCooldown();
  const {
    setPinned,
    setPinnedMany,
    setNote,
    setTags,
    setOverrides,
    clearNotesMany,
  } = useAccountMeta();
  const { exportBackup, importBackup } = useMetadataBackup();
  const {
    copyExport,
    exportFile,
    copyUsername,
    copySteamId,
    pendingExport,
    confirmExport,
    cancelExport,
  } = useExport(!preferences.streamer_mode);
  const { busy, currentVersion, checkForUpdate } = useUpdater();
  const { applyLoadout, clearWorkshop, copySettings, setUp } = useCs2();
  const { back, openAccount, route, togglePage } = useWorkspace();
  const {
    selectedIds,
    selectAccount,
    clearSelection,
    selectAll,
    invertSelection,
  } = useSelection();
  const { filter, sort, groupByTag, setFilter, setSort, toggleGroupByTag } =
    useRosterView();
  // Coarse shell clock: token and last-used labels and filters. Cooldowns tick themselves.
  const now = useNow(30_000);
  const {
    ui,
    openSearch,
    closeSearch,
    setQuery,
    openImport,
    closeImport,
    askRemove,
    closeRemove,
    askCooldownSignIn,
    closeCooldown,
    askBulkCooldown,
    closeBulkCooldown,
    setCommandOpen,
    toggleCommand,
  } = useShellUi();

  const clock = now || nowSeconds();

  const searchRef = useRef<HTMLInputElement>(null);
  const focusSearch = useCallback(() => {
    searchRef.current?.focus();
    searchRef.current?.select();
  }, []);
  const dismissSearch = useCallback(() => {
    closeSearch();
    searchRef.current?.blur();
  }, [closeSearch]);
  const handleSearchBlur = useCallback(() => {
    if (!ui.query) {
      closeSearch();
    }
  }, [closeSearch, ui.query]);

  // Tick token time down from the last list snapshot so expiry labels flip
  // without waiting for another accounts-changed refresh.
  const accountsLive = useMemo(
    () =>
      accounts.map((account) => ({
        ...account,
        jwt_expires_in: liveJwtExpiresIn(
          account.jwt_expires_in,
          listedAt,
          clock
        ),
      })),
    [accounts, clock, listedAt]
  );

  const filtered = useMemo(() => {
    const matched = filterAccounts(
      accountsLive,
      ui.query,
      filter,
      statuses,
      clock,
      preferences.warn_jwt_expiry_days
    );
    return sortAccounts(matched, sort, clock);
  }, [
    accountsLive,
    clock,
    filter,
    preferences.warn_jwt_expiry_days,
    sort,
    statuses,
    ui.query,
  ]);

  const selectedAccounts = useMemo(
    () => filtered.filter((account) => selectedIds.has(account.steamid)),
    [filtered, selectedIds]
  );

  // The account whose page is open, if any.
  const focused = useMemo(
    () =>
      route.view === "account"
        ? (accountsLive.find((account) => account.steamid === route.steamid) ??
          null)
        : null,
    [accountsLive, route]
  );

  // Keyboard actions apply to the open account, or else to the selection.
  const targetIds = useMemo(() => {
    if (focused) {
      return new Set([focused.steamid]);
    }
    return new Set(selectedAccounts.map((account) => account.steamid));
  }, [focused, selectedAccounts]);

  const requestSignIn = useCallback(
    (steamid: string, forceInvisible = false) => {
      const account = accountsLive.find(
        (candidate) => candidate.steamid === steamid
      );
      if (!account || forceInvisible) {
        signIn(steamid, forceInvisible);
        return;
      }
      if (isCooldownActive(account.cooldown_until)) {
        askCooldownSignIn(account);
        return;
      }
      signIn(steamid, forceInvisible);
    },
    [accountsLive, askCooldownSignIn, signIn]
  );

  const openProfile = useCallback(async (steamid: string) => {
    try {
      await commands.openSteamProfile(steamid);
    } catch (cause) {
      notify(String(cause), "error");
    }
  }, []);

  const handleReimport = useCallback(
    (account: AccountView) => {
      const label = account.account_name || account.steamid;
      openImport(`${label}----`);
    },
    [openImport]
  );

  const handleTogglePin = useCallback(
    (account: AccountView) => {
      const next = !account.pinned;
      patchAccount(account.steamid, { pinned: next });
      setPinned(account.steamid, next).then((ok) => {
        if (!ok) {
          patchAccount(account.steamid, { pinned: account.pinned });
        }
      });
    },
    [patchAccount, setPinned]
  );

  const openAccountTab = useCallback(
    (account: AccountView, tab: AccountTab = "overview") => {
      clearSelection();
      openAccount(account.steamid, tab);
    },
    [clearSelection, openAccount]
  );
  const handleOpen = useCallback(
    (account: AccountView) => openAccountTab(account),
    [openAccountTab]
  );
  const openNotes = useCallback(
    (account: AccountView) => openAccountTab(account, "notes"),
    [openAccountTab]
  );
  const openOverrides = useCallback(
    (account: AccountView) => openAccountTab(account, "sign-in"),
    [openAccountTab]
  );

  const edits = useMemo(
    () => ({
      onSaveNote: setNote,
      onSaveOverrides: setOverrides,
      onSaveTags: setTags,
    }),
    [setNote, setOverrides, setTags]
  );

  const handleSelectAll = useCallback(() => {
    selectAll(filtered);
  }, [filtered, selectAll]);

  const handleInvertSelection = useCallback(() => {
    invertSelection(filtered);
  }, [filtered, invertSelection]);

  const requestRemoveSelection = useCallback(() => {
    const targets = accountsLive.filter((account) =>
      targetIds.has(account.steamid)
    );
    if (targets.length > 0) {
      askRemove(targets);
    }
  }, [askRemove, accountsLive, targetIds]);

  const rowActions = useMemo<AccountRowActions>(
    () => ({
      onClearCooldown: clearMany,
      onCooldown: startMany,
      onCopyExport: copyExport,
      onCopySteamId: copySteamId,
      onCopyUsername: copyUsername,
      onCustomCooldown: askBulkCooldown,
      onEditDetails: openNotes,
      onEditOverrides: openOverrides,
      onExportFile: exportFile,
      onOpen: handleOpen,
      onOpenProfile: openProfile,
      onPin: setPinnedMany,
      onReimport: handleReimport,
      onRemove: askRemove,
      onSelect: selectAccount,
      onSignIn: requestSignIn,
      onTogglePin: handleTogglePin,
    }),
    [
      askBulkCooldown,
      askRemove,
      clearMany,
      copyExport,
      copySteamId,
      copyUsername,
      exportFile,
      handleOpen,
      handleReimport,
      handleTogglePin,
      openNotes,
      openOverrides,
      openProfile,
      requestSignIn,
      selectAccount,
      setPinnedMany,
      startMany,
    ]
  );

  const openSettings = useCallback(() => togglePage("settings"), [togglePage]);
  const openBuy = useCallback(() => togglePage("buy"), [togglePage]);
  const openSelection = useCallback(
    () => togglePage("selection"),
    [togglePage]
  );
  const toggleActivity = useCallback(
    () => togglePage("activity"),
    [togglePage]
  );
  const openLoadout = useCallback(() => {
    const account = focused ?? accountsLive.find((a) => a.most_recent);
    if (account) {
      openAccountTab(account, "cs2");
    }
  }, [accountsLive, focused, openAccountTab]);
  const handleQuery = useCallback(
    (query: string) => {
      setQuery(query);
      back();
    },
    [back, setQuery]
  );
  // Esc leaves a page before it clears a selection.
  const handleBack = useCallback(() => {
    if (route.view === "list") {
      return false;
    }
    back();
    return true;
  }, [back, route.view]);

  useShellEvents({ openImport });
  useShellShortcuts({
    clearSelection,
    closeSearch: dismissSearch,
    commandOpen: ui.commandOpen,
    onBack: handleBack,
    onInvertSelection: handleInvertSelection,
    onSelectAll: handleSelectAll,
    openSearch: focusSearch,
    requestRemoveSelection,
    requestSignIn,
    searchOpen: ui.searchOpen,
    selectedIds: targetIds,
    toggleCommand,
  });

  const countLabel =
    filtered.length === accounts.length
      ? `${accounts.length}`
      : `${filtered.length}/${accounts.length}`;

  const handleCheckForUpdates = useCallback(() => {
    checkForUpdate(true).catch(() => undefined);
  }, [checkForUpdate]);

  const handleConfirmCooldownSignIn = useCallback(() => {
    if (!ui.cooldownTarget) {
      return;
    }
    signIn(ui.cooldownTarget.steamid);
  }, [ui.cooldownTarget, signIn]);

  const handleConfirmRemove = useCallback(() => {
    const ids = ui.removeTargets.map((account) => account.steamid);
    if (ids.length === 1) {
      remove(ids[0]);
    } else {
      removeMany(ids);
    }
    clearSelection();
  }, [ui.removeTargets, remove, removeMany, clearSelection]);

  const handleStartBulkCooldown = useCallback(
    (seconds: number) => {
      startMany(ui.bulkCooldownIds, seconds);
      closeBulkCooldown();
    },
    [startMany, ui.bulkCooldownIds, closeBulkCooldown]
  );

  const handleConfirmExport = useCallback(() => {
    confirmExport().catch(() => undefined);
  }, [confirmExport]);

  const cs2Menu = useMemo(
    () => ({
      onApplyLoadout: applyLoadout,
      onClearWorkshop: clearWorkshop,
      onCopySettings: copySettings,
      onSetUp: setUp,
      sources: cs2Sources(accountsLive),
      streamer: preferences.streamer_mode,
    }),
    [
      accountsLive,
      applyLoadout,
      clearWorkshop,
      copySettings,
      preferences.streamer_mode,
      setUp,
    ]
  );

  const frameRef = useRef<HTMLDivElement>(null);
  useEnterStagger(frameRef, {
    duration: 0.18,
    once: "shell",
    selector: "[data-enter='chrome']",
    stagger: 0,
    y: 0,
  });

  const focusedIndex = accountsLive.findIndex(
    (account) => account.steamid === focused?.steamid
  );

  const openTab = useCallback(
    (tab: AccountTab) => {
      if (focused) {
        openAccount(focused.steamid, tab);
      }
    },
    [focused, openAccount]
  );

  const page = (
    <ShellPage
      account={openAccountView(focused, route, pending, statuses, focusedIndex)}
      actions={rowActions}
      clock={clock}
      currentVersion={currentVersion}
      edits={edits}
      onChangePreference={setPreference}
      onCheckForUpdates={handleCheckForUpdates}
      onClearNotes={clearNotesMany}
      onClearSelection={clearSelection}
      onExportMetadata={exportBackup}
      onImportMetadata={importBackup}
      onPatchPreferences={patchPreferences}
      onTab={openTab}
      preferences={preferences}
      route={route}
      selected={selectedAccounts}
      updateBusy={busy}
    />
  );
  const onList = showsList(route, focused, selectedAccounts.length);

  return (
    <Cs2MenuProvider value={cs2Menu}>
      <div className={styles.app} ref={frameRef}>
        <Toolbar
          accountCount={accounts.length}
          activeView={route.view}
          clipboardImport={
            <ClipboardImportButton
              importWithoutSignIn={preferences.import_without_sign_in}
            />
          }
          countLabel={countLabel}
          filter={filter}
          groupByTag={groupByTag}
          onCloseSearch={dismissSearch}
          onFilter={setFilter}
          onInvertSelection={handleInvertSelection}
          onOpenBuy={openBuy}
          onOpenImport={openImport}
          onOpenSearch={openSearch}
          onOpenSettings={openSettings}
          onQueryChange={handleQuery}
          onSearchBlur={handleSearchBlur}
          onSelectAll={handleSelectAll}
          onSort={setSort}
          onToggleGroupByTag={toggleGroupByTag}
          query={ui.query}
          searchOpen={ui.searchOpen}
          searchRef={searchRef}
          sort={sort}
        />

        <BackProvider value={back}>
          {onList ? (
            <>
              <main className={styles.main}>
                <RosterList
                  accounts={filtered}
                  actions={rowActions}
                  emptyHint={
                    accounts.length > 0
                      ? "Try another filter or clear the search"
                      : "Import a refresh token or buy accounts"
                  }
                  emptyTitle={
                    accounts.length > 0 ? "No matches" : "No accounts yet"
                  }
                  groupByTag={groupByTag}
                  loading={loading}
                  now={clock}
                  onImport={accounts.length > 0 ? undefined : openImport}
                  pending={pending}
                  selectedIds={selectedIds}
                  statuses={statuses}
                  streamer={preferences.streamer_mode}
                  warnJwtDays={preferences.warn_jwt_expiry_days}
                />
              </main>
              {selectedAccounts.length > 0 ? (
                <SelectionBar
                  count={selectedAccounts.length}
                  onClear={clearSelection}
                  onOpen={openSelection}
                />
              ) : null}
            </>
          ) : (
            <Page key={route.view === "account" ? route.steamid : route.view}>
              {page}
            </Page>
          )}
        </BackProvider>

        <Footer
          activityOpen={route.view === "activity"}
          currentVersion={currentVersion}
          onToggleActivity={toggleActivity}
        />

        {error ? <ErrorStatusGate key={error} message={error} /> : null}
        {!loading &&
        accountsLive.length > 0 &&
        preferences.warn_jwt_expiry_days > 0 ? (
          <JwtWarningGate
            accounts={accountsLive}
            warnDays={preferences.warn_jwt_expiry_days}
          />
        ) : null}

        <CommandPalette
          accounts={accountsLive}
          onFilter={setFilter}
          onOpenBuy={openBuy}
          onOpenChange={setCommandOpen}
          onOpenImport={openImport}
          onOpenLoadout={openLoadout}
          onOpenSettings={openSettings}
          onSignIn={requestSignIn}
          open={ui.commandOpen}
          streamer={preferences.streamer_mode}
        />

        <ShellDialogs
          bulkCooldownIds={ui.bulkCooldownIds}
          cooldownTarget={ui.cooldownTarget}
          importOpen={ui.importOpen}
          importPrefill={ui.importPrefill}
          importSession={ui.importSession}
          onCancelExport={cancelExport}
          onCloseBulkCooldown={closeBulkCooldown}
          onCloseCooldown={closeCooldown}
          onCloseImport={closeImport}
          onCloseRemove={closeRemove}
          onConfirmCooldownSignIn={handleConfirmCooldownSignIn}
          onConfirmExport={handleConfirmExport}
          onConfirmRemove={handleConfirmRemove}
          onStartBulkCooldown={handleStartBulkCooldown}
          pendingExport={pendingExport}
          preferences={preferences}
          removeTargets={ui.removeTargets}
        />
      </div>
    </Cs2MenuProvider>
  );
}

/// The list shows unless the route names a page that has something to show.
function showsList(
  route: Route,
  focused: AccountView | null,
  selectedCount: number
): boolean {
  if (route.view === "account") {
    return focused === null;
  }
  if (route.view === "selection") {
    return selectedCount === 0;
  }
  return route.view === "list";
}

function openAccountView(
  focused: AccountView | null,
  route: Route,
  pending: string | null,
  statuses: StatusMap,
  index: number
) {
  if (!focused) {
    return null;
  }
  return {
    account: focused,
    busy: pending === focused.steamid,
    index: Math.max(index, 0),
    status: statuses[focused.steamid],
    tab: route.view === "account" ? route.tab : ("overview" as const),
  };
}
