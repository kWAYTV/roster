import { useCallback, useMemo, useRef, useState } from "react";

import { isCooldownActive, nowSeconds } from "../cooldown/cooldown";
import { useCooldown } from "../cooldown/use-cooldown";
import { useNow } from "../cooldown/use-now";
import { Cs2SourcesProvider, cs2Sources } from "../cs2/cs2-sources";
import { LoadoutDialog } from "../cs2/loadout-dialog";
import { useCs2 } from "../cs2/use-cs2";
import { useExport } from "../export/use-export";
import { ActivityDialog } from "../feedback/activity-dialog";
import { notify } from "../feedback/status";
import { useForget } from "../forget/use-forget";
import { ClipboardImportButton } from "../intake/clipboard-import-button";
import { useSignIn } from "../login/use-login";
import { commands, type SetupSteps } from "../platform/invoke";
import { SettingsPage } from "../preferences/settings-page";
import { useMetadataBackup } from "../preferences/use-metadata-backup";
import { usePreferences } from "../preferences/use-preferences";
import type { AccountView } from "../roster/account";
import { AccountPage, type SettingsSource } from "../roster/account-page";
import type { AccountRowActions } from "../roster/account-row-actions";
import { liveJwtExpiresIn } from "../roster/jwt-label";
import { RosterList } from "../roster/roster-list";
import { useAccountMeta } from "../roster/use-account-meta";
import { useRoster } from "../roster/use-roster";
import { SetupDialog } from "../setup/setup-dialog";
import { BuyDialog } from "../shop/buy-dialog";
import { useStatus } from "../status/use-status";
import { useTheme } from "../theme/use-theme";
import { useUpdater } from "../updater/use-updater";
import { CommandPalette } from "./command-palette";
import { ShellDialogs } from "./dialogs";
import { ErrorStatusGate } from "./error-status-gate";
import { filterAccounts, filterCounts, sortAccounts } from "./filter-accounts";
import { Footer } from "./footer";
import { Header } from "./header";
import { JwtWarningGate } from "./jwt-warning-gate";
import { FilterBar, SelectionBar } from "./list-bar";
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
  const streamer = preferences.streamer_mode;
  const warnDays = preferences.warn_jwt_expiry_days;
  const { signIn, pending } = useSignIn();
  const { remove, removeMany } = useForget();
  const { startMany, clearMany } = useCooldown();
  const { setPinnedMany, setNote, setTags, setOverrides, clearNotesMany } =
    useAccountMeta();
  const { exportBackup, importBackup } = useMetadataBackup();
  const {
    copyExport,
    exportFile,
    copyUsername,
    copySteamId,
    pendingExport,
    confirmExport,
    cancelExport,
  } = useExport(!streamer);
  const { busy, currentVersion, checkForUpdate } = useUpdater();
  const { applyLoadout, banFromCs2, copySettings, setUp } = useCs2();
  const {
    selectedIds,
    selectAccount,
    clearSelection,
    selectAll,
    invertSelection,
  } = useSelection();
  const { filter, sort, setFilter, setSort } = useRosterView();
  const {
    ui,
    openSearch,
    closeSearch,
    setQuery,
    openImport,
    closeImport,
    openSettings,
    closeSettings,
    askRemove,
    closeRemove,
    askCooldownSignIn,
    closeCooldown,
    askBulkCooldown,
    closeBulkCooldown,
    setCommandOpen,
    toggleCommand,
  } = useShellUi();

  const [pageId, setPageId] = useState<string | null>(null);
  const [setupTargets, setSetupTargets] = useState<string[]>([]);
  const [banTargets, setBanTargets] = useState<AccountView[]>([]);
  const [loadoutOpen, setLoadoutOpen] = useState(false);
  const [buyOpen, setBuyOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);

  const now = useNow(30_000);
  const clock = now || nowSeconds();

  // Count JWT lifetimes down from the last list so labels flip on time.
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

  const filtered = useMemo(
    () =>
      sortAccounts(
        filterAccounts(accountsLive, ui.query, filter, clock, warnDays),
        sort
      ),
    [accountsLive, clock, filter, sort, ui.query, warnDays]
  );
  const counts = useMemo(
    () => filterCounts(accountsLive, clock, warnDays),
    [accountsLive, clock, warnDays]
  );

  const visibleSelectedIds = useMemo(() => {
    const visible = new Set(filtered.map((account) => account.steamid));
    return new Set([...selectedIds].filter((id) => visible.has(id)));
  }, [filtered, selectedIds]);
  const selectedAccounts = useMemo(
    () => filtered.filter((account) => visibleSelectedIds.has(account.steamid)),
    [filtered, visibleSelectedIds]
  );

  const pageAccount = useMemo(
    () => accountsLive.find((account) => account.steamid === pageId) ?? null,
    [accountsLive, pageId]
  );
  const pageIndex = useMemo(
    () => accountsLive.findIndex((account) => account.steamid === pageId),
    [accountsLive, pageId]
  );

  const settingsSources = useMemo<SettingsSource[]>(
    () =>
      accountsLive.flatMap((account, position) =>
        account.has_cs2_settings
          ? [
              {
                label: streamer
                  ? `Account ${position + 1}`
                  : account.display_name,
                steamid: account.steamid,
              },
            ]
          : []
      ),
    [accountsLive, streamer]
  );

  const searchRef = useRef<HTMLInputElement>(null);
  const focusSearch = useCallback(() => {
    openSearch();
    searchRef.current?.focus();
    searchRef.current?.select();
  }, [openSearch]);
  const dismissSearch = useCallback(() => {
    setQuery("");
    closeSearch();
    searchRef.current?.blur();
  }, [closeSearch, setQuery]);

  const requestSignIn = useCallback(
    (steamid: string, forceInvisible = false) => {
      const account = accountsLive.find((item) => item.steamid === steamid);
      const onCooldown =
        account && isCooldownActive(account.cooldown_until) && !forceInvisible;
      if (onCooldown) {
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

  const reimport = useCallback(
    (account: AccountView) =>
      openImport(`${account.account_name || account.steamid}----`),
    [openImport]
  );

  const pin = useCallback(
    (steamids: string[], pinned: boolean) => {
      for (const steamid of steamids) {
        patchAccount(steamid, { pinned });
      }
      setPinnedMany(steamids, pinned);
    },
    [patchAccount, setPinnedMany]
  );

  const openPage = useCallback(
    (account: AccountView) => setPageId(account.steamid),
    []
  );
  const closePage = useCallback(() => setPageId(null), []);

  const actions = useMemo<AccountRowActions>(
    () => ({
      onBanFromCs2: setBanTargets,
      onClearCooldown: clearMany,
      onCooldown: startMany,
      onCopyExport: copyExport,
      onCopySteamId: copySteamId,
      onCopyUsername: copyUsername,
      onCustomCooldown: askBulkCooldown,
      onExportFile: exportFile,
      onOpen: openPage,
      onOpenProfile: openProfile,
      onPin: pin,
      onReimport: reimport,
      onRemove: askRemove,
      onSelect: selectAccount,
      onSetUp: setSetupTargets,
      onSignIn: requestSignIn,
    }),
    [
      askBulkCooldown,
      askRemove,
      clearMany,
      copyExport,
      copySteamId,
      copyUsername,
      exportFile,
      openPage,
      openProfile,
      pin,
      reimport,
      requestSignIn,
      selectAccount,
      startMany,
    ]
  );

  const handleSelectAll = useCallback(
    () => selectAll(filtered),
    [filtered, selectAll]
  );
  const handleInvertSelection = useCallback(
    () => invertSelection(filtered),
    [filtered, invertSelection]
  );
  const requestRemoveSelection = useCallback(() => {
    if (selectedAccounts.length > 0) {
      askRemove(selectedAccounts);
    }
  }, [askRemove, selectedAccounts]);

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
    searchOpen: ui.searchOpen || ui.query.length > 0,
    selectedIds: visibleSelectedIds,
    toggleCommand,
  });

  const clearFilters = useCallback(() => {
    setQuery("");
    setFilter("all");
  }, [setFilter, setQuery]);

  const handleConfirmCooldownSignIn = useCallback(() => {
    if (ui.cooldownTarget) {
      signIn(ui.cooldownTarget.steamid);
    }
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

  const closeBan = useCallback(() => setBanTargets([]), []);
  const handleConfirmBan = useCallback(() => {
    banFromCs2(banTargets.map((account) => account.steamid));
    clearSelection();
  }, [banFromCs2, banTargets, clearSelection]);

  const handleStartBulkCooldown = useCallback(
    (seconds: number) => {
      startMany(ui.bulkCooldownIds, seconds);
      closeBulkCooldown();
    },
    [startMany, ui.bulkCooldownIds, closeBulkCooldown]
  );

  const runSetup = useCallback(
    async (steamids: string[], steps: SetupSteps, thenSignIn: boolean) => {
      const ok = await setUp(steamids, steps);
      if (ok && thenSignIn && steamids[0]) {
        requestSignIn(steamids[0]);
      }
    },
    [requestSignIn, setUp]
  );

  const saveNote = useCallback(
    (steamid: string, note: string) => setNote(steamid, note),
    [setNote]
  );
  const saveTags = useCallback(
    (steamid: string, tags: string[]) => setTags(steamid, tags),
    [setTags]
  );

  const handleCheckForUpdates = useCallback(() => {
    checkForUpdate(true).catch(() => undefined);
  }, [checkForUpdate]);
  const handleConfirmExport = useCallback(() => {
    confirmExport().catch(() => undefined);
  }, [confirmExport]);

  const openBuy = useCallback(() => setBuyOpen(true), []);
  const closeBuy = useCallback(() => setBuyOpen(false), []);
  const openLoadout = useCallback(() => setLoadoutOpen(true), []);
  const closeLoadout = useCallback(() => setLoadoutOpen(false), []);
  const openActivity = useCallback(() => setActivityOpen(true), []);
  const closeActivity = useCallback(() => setActivityOpen(false), []);
  const closeSetup = useCallback(() => setSetupTargets([]), []);
  const startImport = useCallback(() => openImport(), [openImport]);

  const cs2 = useMemo(
    () => ({ sources: cs2Sources(accountsLive), streamer }),
    [accountsLive, streamer]
  );

  const hasAccounts = accounts.length > 0;
  let listBar: React.ReactNode = null;
  if (hasAccounts && selectedAccounts.length > 0) {
    listBar = (
      <SelectionBar
        actions={actions}
        onClear={clearSelection}
        onClearNotes={clearNotesMany}
        onSelectAll={handleSelectAll}
        selected={selectedAccounts}
      />
    );
  } else if (hasAccounts) {
    listBar = (
      <FilterBar
        counts={counts}
        filter={filter}
        onFilter={setFilter}
        onSort={setSort}
        sort={sort}
      />
    );
  }

  return (
    <Cs2SourcesProvider value={cs2}>
      <div className="flex h-dvh flex-col bg-background text-foreground">
        <div className="relative flex min-h-0 flex-1 flex-col">
          <Header
            clipboardImport={
              <ClipboardImportButton
                importWithoutSignIn={preferences.import_without_sign_in}
              />
            }
            onOpenBuy={openBuy}
            onOpenImport={startImport}
            onOpenSettings={openSettings}
            onQueryChange={setQuery}
            query={ui.query}
            searchRef={searchRef}
            showSearch={hasAccounts}
          />
          {listBar}
          <main className="min-h-0 flex-1 overflow-y-auto">
            <RosterList
              accounts={filtered}
              actions={actions}
              filteredOut={hasAccounts}
              loading={loading}
              now={clock}
              onClearFilters={clearFilters}
              onImport={startImport}
              pending={pending}
              selectedIds={visibleSelectedIds}
              statuses={statuses}
              streamer={streamer}
              warnJwtDays={warnDays}
            />
          </main>
          <AccountPage
            account={pageAccount}
            actions={actions}
            busy={pending === pageId}
            index={pageIndex}
            now={clock}
            onClose={closePage}
            onCopySettings={copySettings}
            onSaveNote={saveNote}
            onSaveOverrides={setOverrides}
            onSaveTags={saveTags}
            settingsSources={settingsSources}
            status={pageId ? statuses[pageId] : undefined}
            streamer={streamer}
            warnJwtDays={warnDays}
          />
          <SettingsPage
            currentVersion={currentVersion}
            onChange={setPreference}
            onCheckForUpdates={handleCheckForUpdates}
            onClose={closeSettings}
            onExportMetadata={exportBackup}
            onImportMetadata={importBackup}
            onPatch={patchPreferences}
            open={ui.settingsOpen}
            preferences={preferences}
            updateBusy={busy}
          />
        </div>

        <Footer onOpenActivity={openActivity} />

        {error ? <ErrorStatusGate key={error} message={error} /> : null}
        {!loading && hasAccounts && warnDays > 0 ? (
          <JwtWarningGate accounts={accountsLive} warnDays={warnDays} />
        ) : null}

        <CommandPalette
          accounts={accountsLive}
          onFilter={setFilter}
          onOpenBuy={openBuy}
          onOpenChange={setCommandOpen}
          onOpenImport={startImport}
          onOpenLoadout={openLoadout}
          onOpenSettings={openSettings}
          onSignIn={requestSignIn}
          open={ui.commandOpen}
          streamer={streamer}
        />
        <ShellDialogs
          banTargets={banTargets}
          bulkCooldownIds={ui.bulkCooldownIds}
          cooldownTarget={ui.cooldownTarget}
          importOpen={ui.importOpen}
          importPrefill={ui.importPrefill}
          importSession={ui.importSession}
          onCancelExport={cancelExport}
          onCloseBan={closeBan}
          onCloseBulkCooldown={closeBulkCooldown}
          onCloseCooldown={closeCooldown}
          onCloseImport={closeImport}
          onCloseRemove={closeRemove}
          onConfirmBan={handleConfirmBan}
          onConfirmCooldownSignIn={handleConfirmCooldownSignIn}
          onConfirmExport={handleConfirmExport}
          onConfirmRemove={handleConfirmRemove}
          onSetUp={setSetupTargets}
          onStartBulkCooldown={handleStartBulkCooldown}
          pendingExport={pendingExport}
          preferences={preferences}
          removeTargets={ui.removeTargets}
        />
        <LoadoutDialog
          onApply={applyLoadout}
          onClose={closeLoadout}
          open={loadoutOpen}
          targets={[]}
        />
        <BuyDialog
          onClose={closeBuy}
          onSetUp={setSetupTargets}
          open={buyOpen}
        />
        <SetupDialog
          onClose={closeSetup}
          onEditLoadout={openLoadout}
          onRun={runSetup}
          steamids={setupTargets}
        />
        <ActivityDialog onClose={closeActivity} open={activityOpen} />
      </div>
    </Cs2SourcesProvider>
  );
}
