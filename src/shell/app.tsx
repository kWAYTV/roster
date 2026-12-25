import { useCallback, useMemo, useRef, useState } from "react";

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
import { BuyPane } from "../shop/buy-pane";
import { useStatus } from "../status/use-status";
import { useTheme } from "../theme/use-theme";
import { useEnterStagger } from "../ui/widgets/use-enter-stagger";
import { useUpdater } from "../updater/use-updater";
import { AccountPane } from "../workspace/account-pane";
import { ActivityPane } from "../workspace/activity-pane";
import { SelectionPane } from "../workspace/selection-pane";
import { SettingsPane } from "../workspace/settings-pane";
import { type AccountTab, useWorkspace } from "../workspace/workspace";
import split from "../workspace/workspace.module.css";
import { CommandPalette } from "./command-palette";
import { ShellDialogs } from "./dialogs";
import { EmptyPane } from "./empty-pane";
import { ErrorStatusGate } from "./error-status-gate";
import { filterAccounts, sortAccounts } from "./filter-accounts";
import { Footer } from "./footer";
import { JwtWarningGate } from "./jwt-warning-gate";
import styles from "./shell.module.css";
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
  const workspace = useWorkspace();
  const { showAccount, toggleView } = workspace;
  const [focusId, setFocusId] = useState<string | null>(null);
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

  // The pane shows the last clicked account; with nothing clicked yet, the
  // one Steam last signed in to.
  const focused = useMemo(
    () =>
      accountsLive.find((account) => account.steamid === focusId) ??
      accountsLive.find((account) => account.most_recent) ??
      accountsLive[0] ??
      null,
    [accountsLive, focusId]
  );
  const multi = selectedAccounts.length > 1;

  // Rows highlight what the pane is about: the selection, or the focused account.
  const highlightIds = useMemo(() => {
    if (selectedAccounts.length > 0) {
      return new Set(selectedAccounts.map((account) => account.steamid));
    }
    return focused ? new Set([focused.steamid]) : new Set<string>();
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

  // A plain click focuses the account in the pane; Ctrl+click builds a selection.
  const handleSelect = useCallback(
    (account: AccountView, additive: boolean) => {
      if (additive) {
        // Start a multi-selection from the focused account, as a list view does.
        if (selectedIds.size === 0 && focused && focused !== account) {
          selectAccount(focused, false);
        }
        selectAccount(account, true);
        return;
      }
      selectAccount(account, false);
      setFocusId(account.steamid);
      showAccount();
    },
    [focused, selectAccount, selectedIds.size, showAccount]
  );

  const openAccountTab = useCallback(
    (account: AccountView, tab: AccountTab) => {
      selectAccount(account, false);
      setFocusId(account.steamid);
      showAccount(tab);
    },
    [selectAccount, showAccount]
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
    const targets = filtered.filter((account) =>
      highlightIds.has(account.steamid)
    );
    if (targets.length > 0) {
      askRemove(targets);
    }
  }, [askRemove, filtered, highlightIds]);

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
      onOpenProfile: openProfile,
      onPin: setPinnedMany,
      onReimport: handleReimport,
      onRemove: askRemove,
      onSelect: handleSelect,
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
      handleReimport,
      handleSelect,
      handleTogglePin,
      openNotes,
      openOverrides,
      openProfile,
      requestSignIn,
      setPinnedMany,
      startMany,
    ]
  );

  const openSettings = useCallback(() => toggleView("settings"), [toggleView]);
  const openBuy = useCallback(() => toggleView("buy"), [toggleView]);
  const toggleActivity = useCallback(
    () => toggleView("activity"),
    [toggleView]
  );
  const openLoadout = useCallback(() => showAccount("cs2"), [showAccount]);
  const backToAccount = useCallback(() => showAccount(), [showAccount]);

  useShellEvents({ openImport });
  useShellShortcuts({
    clearSelection,
    closeSearch: dismissSearch,
    commandOpen: ui.commandOpen,
    onInvertSelection: handleInvertSelection,
    onSelectAll: handleSelectAll,
    openSearch: focusSearch,
    requestRemoveSelection,
    requestSignIn,
    searchOpen: ui.searchOpen,
    selectedIds: highlightIds,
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

  const focusedIndex = focused
    ? accountsLive.findIndex((account) => account.steamid === focused.steamid)
    : 0;

  let pane: React.ReactNode = null;
  if (workspace.view === "settings") {
    pane = (
      <SettingsPane
        currentVersion={currentVersion}
        onChange={setPreference}
        onCheckForUpdates={handleCheckForUpdates}
        onClose={backToAccount}
        onExportMetadata={exportBackup}
        onImportMetadata={importBackup}
        onPatch={patchPreferences}
        preferences={preferences}
        updateBusy={busy}
      />
    );
  } else if (workspace.view === "activity") {
    pane = <ActivityPane onClose={backToAccount} />;
  } else if (workspace.view === "buy") {
    pane = <BuyPane onClose={backToAccount} />;
  } else if (multi) {
    pane = (
      <SelectionPane
        accounts={selectedAccounts}
        actions={rowActions}
        onClear={clearSelection}
        onClearNotes={clearNotesMany}
        streamer={preferences.streamer_mode}
      />
    );
  } else if (focused) {
    pane = (
      <AccountPane
        account={focused}
        actions={rowActions}
        busy={pending === focused.steamid}
        edits={edits}
        index={focusedIndex}
        now={clock}
        onTab={showAccount}
        status={statuses[focused.steamid]}
        streamer={preferences.streamer_mode}
        tab={workspace.tab}
        warnJwtDays={preferences.warn_jwt_expiry_days}
      />
    );
  } else if (!loading) {
    pane = <EmptyPane onBuy={openBuy} onImport={openImport} />;
  }

  return (
    <Cs2MenuProvider value={cs2Menu}>
      <div className={styles.app} ref={frameRef}>
        <Toolbar
          accountCount={accounts.length}
          activeView={workspace.view}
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
          onQueryChange={setQuery}
          onSearchBlur={handleSearchBlur}
          onSelectAll={handleSelectAll}
          onSort={setSort}
          onToggleGroupByTag={toggleGroupByTag}
          query={ui.query}
          searchOpen={ui.searchOpen}
          searchRef={searchRef}
          sort={sort}
        />

        <div className={split.split}>
          <nav aria-label="Accounts" className={split.sidebar}>
            {loading || accounts.length > 0 ? (
              <RosterList
                accounts={filtered}
                actions={rowActions}
                emptyHint="Try another filter or clear the search"
                emptyTitle="No matches"
                groupByTag={groupByTag}
                loading={loading}
                now={clock}
                pending={pending}
                selectedIds={highlightIds}
                statuses={statuses}
                streamer={preferences.streamer_mode}
                warnJwtDays={preferences.warn_jwt_expiry_days}
              />
            ) : null}
          </nav>
          <main className={split.pane}>{pane}</main>
        </div>

        <Footer
          activityOpen={workspace.view === "activity"}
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
