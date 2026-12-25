import { useCallback, useMemo, useRef, useState } from "react";

import { isCooldownActive, nowSeconds } from "../cooldown/cooldown";
import { useCooldown } from "../cooldown/use-cooldown";
import { useNow } from "../cooldown/use-now";
import { Cs2MenuProvider, cs2Sources } from "../cs2/cs2-menu";
import { LoadoutDialog } from "../cs2/loadout-dialog";
import { useCs2 } from "../cs2/use-cs2";
import { useExport } from "../export/use-export";
import { ActivityDialog } from "../feedback/activity-dialog";
import { notify } from "../feedback/status";
import { useForget } from "../forget/use-forget";
import { ClipboardImportButton } from "../intake/clipboard-import-button";
import { useSignIn } from "../login/use-login";
import { commands, type SetupSteps } from "../platform/invoke";
import { useMetadataBackup } from "../preferences/use-metadata-backup";
import { usePreferences } from "../preferences/use-preferences";
import type { AccountView } from "../roster/account";
import type { AccountRowActions } from "../roster/account-row-actions";
import { liveJwtExpiresIn } from "../roster/jwt-label";
import { RosterList } from "../roster/roster-list";
import { SelectionMenu } from "../roster/selection-menu";
import { useAccountEditors } from "../roster/use-account-editors";
import { useAccountMeta } from "../roster/use-account-meta";
import { useRoster } from "../roster/use-roster";
import { SetupDialog } from "../setup/setup-dialog";
import { BuyDialog } from "../shop/buy-dialog";
import { useStatus } from "../status/use-status";
import { useTheme } from "../theme/use-theme";
import { useEnterStagger } from "../ui/widgets/use-enter-stagger";
import { useUpdater } from "../updater/use-updater";
import { CommandPalette } from "./command-palette";
import { ShellDialogs } from "./dialogs";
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
    exportCountFor,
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
  const [setupTargets, setSetupTargets] = useState<string[]>([]);
  const [activityOpen, setActivityOpen] = useState(false);
  const openActivity = useCallback(() => setActivityOpen(true), []);
  const closeActivity = useCallback(() => setActivityOpen(false), []);
  const closeSetup = useCallback(() => setSetupTargets([]), []);
  const [loadoutTargets, setLoadoutTargets] = useState<string[] | null>(null);
  const [buyOpen, setBuyOpen] = useState(false);
  const openLoadout = useCallback(() => {
    setLoadoutTargets([]);
  }, []);
  const closeLoadout = useCallback(() => {
    setLoadoutTargets(null);
  }, []);
  const openBuy = useCallback(() => {
    setBuyOpen(true);
  }, []);
  const closeBuy = useCallback(() => {
    setBuyOpen(false);
  }, []);
  const {
    selectedIds,
    selectAccount,
    clearSelection,
    selectAll,
    invertSelection,
  } = useSelection();
  const { filter, sort, groupByTag, setFilter, setSort, toggleGroupByTag } =
    useRosterView();
  // Coarse shell clock: JWT/last-used labels and filters. Cooldown badges tick themselves.
  const now = useNow(30_000);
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
  const {
    target: detailTarget,
    openNote,
    openOverrides,
    close: closeDetail,
    setTab: setDetailTab,
  } = useAccountEditors();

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

  // Tick JWT remaining time down from the last list snapshot so expiry badges
  // flip without waiting for another accounts-changed refresh.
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

  const detailAccount = useMemo(
    () =>
      accountsLive.find(
        (account) => account.steamid === detailTarget?.steamid
      ) ?? null,
    [accountsLive, detailTarget]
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

  const visibleSelectedIds = useMemo(() => {
    const visible = new Set(filtered.map((account) => account.steamid));
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (visible.has(id)) {
        next.add(id);
      }
    }
    return next;
  }, [filtered, selectedIds]);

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

  const handleSaveNote = useCallback(
    (note: string) => {
      if (!detailTarget) {
        return;
      }
      setNote(detailTarget.steamid, note);
    },
    [detailTarget, setNote]
  );

  const handleSaveTags = useCallback(
    (tags: string[]) => {
      if (!detailTarget) {
        return;
      }
      setTags(detailTarget.steamid, tags);
    },
    [detailTarget, setTags]
  );

  const handleSelectAll = useCallback(() => {
    selectAll(filtered);
  }, [filtered, selectAll]);

  const handleInvertSelection = useCallback(() => {
    invertSelection(filtered);
  }, [filtered, invertSelection]);

  const requestRemoveSelection = useCallback(() => {
    const selected = filtered.filter((account) =>
      visibleSelectedIds.has(account.steamid)
    );
    if (selected.length === 0) {
      return;
    }
    askRemove(selected);
  }, [askRemove, filtered, visibleSelectedIds]);

  const rowActions = useMemo<AccountRowActions>(
    () => ({
      onClearCooldown: clearMany,
      onCooldown: startMany,
      onCopyExport: copyExport,
      onCopySteamId: copySteamId,
      onCopyUsername: copyUsername,
      onCustomCooldown: askBulkCooldown,
      onEditDetails: openNote,
      onEditOverrides: openOverrides,
      onExportFile: exportFile,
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
      handleReimport,
      handleTogglePin,
      openNote,
      openOverrides,
      openProfile,
      requestSignIn,
      selectAccount,
      setPinnedMany,
      startMany,
    ]
  );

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
    selectedIds: visibleSelectedIds,
    toggleCommand,
  });

  const selectedAccounts = useMemo(
    () => filtered.filter((account) => visibleSelectedIds.has(account.steamid)),
    [filtered, visibleSelectedIds]
  );

  const selectedSteamids = useMemo(
    () => selectedAccounts.map((account) => account.steamid),
    [selectedAccounts]
  );

  const countLabel =
    filtered.length === accounts.length
      ? `${accounts.length}`
      : `${filtered.length}/${accounts.length}`;

  const exportCountForFiltered = useCallback(
    (steamids: string[]) => exportCountFor(accountsLive, steamids),
    [accountsLive, exportCountFor]
  );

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
      onApplyLoadout: setLoadoutTargets,
      onClearWorkshop: clearWorkshop,
      onCopySettings: copySettings,
      onSetUp: setSetupTargets,
      sources: cs2Sources(accountsLive),
      streamer: preferences.streamer_mode,
    }),
    [accountsLive, clearWorkshop, copySettings, preferences.streamer_mode]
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

  const frameRef = useRef<HTMLDivElement>(null);
  useEnterStagger(frameRef, {
    duration: 0.18,
    once: "shell",
    selector: "[data-enter='chrome']",
    stagger: 0,
    y: 0,
  });

  return (
    <Cs2MenuProvider value={cs2Menu}>
      <div className={styles.app} ref={frameRef}>
        <Toolbar
          accountCount={accounts.length}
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
          selectionMenu={
            <SelectionMenu
              exportCount={exportCountForFiltered(selectedSteamids)}
              onClear={clearSelection}
              onClearCooldown={clearMany}
              onClearNotes={clearNotesMany}
              onCooldown={startMany}
              onCopyExport={copyExport}
              onCustomCooldown={askBulkCooldown}
              onExportFile={exportFile}
              onPin={setPinnedMany}
              onRemove={askRemove}
              selected={selectedAccounts}
            />
          }
          sort={sort}
        />

        <main className={styles.main}>
          <RosterList
            accounts={filtered}
            actions={rowActions}
            emptyHint={
              accounts.length > 0
                ? "Try another filter or clear the search"
                : "Import a refresh token to get started"
            }
            emptyTitle={accounts.length > 0 ? "No matches" : "No accounts yet"}
            groupByTag={groupByTag}
            loading={loading}
            now={clock}
            onImport={accounts.length === 0 ? openImport : undefined}
            pending={pending}
            selectedIds={visibleSelectedIds}
            statuses={statuses}
            streamer={preferences.streamer_mode}
            warnJwtDays={preferences.warn_jwt_expiry_days}
          />
        </main>

        <Footer currentVersion={currentVersion} onOpenActivity={openActivity} />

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
          currentVersion={currentVersion}
          detailAccount={detailAccount}
          detailTab={detailTarget?.tab ?? "account"}
          importOpen={ui.importOpen}
          importPrefill={ui.importPrefill}
          importSession={ui.importSession}
          onCancelExport={cancelExport}
          onChangePreference={setPreference}
          onCheckForUpdates={handleCheckForUpdates}
          onCloseBulkCooldown={closeBulkCooldown}
          onCloseCooldown={closeCooldown}
          onCloseDetail={closeDetail}
          onCloseImport={closeImport}
          onCloseRemove={closeRemove}
          onCloseSettings={closeSettings}
          onConfirmCooldownSignIn={handleConfirmCooldownSignIn}
          onConfirmExport={handleConfirmExport}
          onConfirmRemove={handleConfirmRemove}
          onDetailTabChange={setDetailTab}
          onExportMetadata={exportBackup}
          onImportMetadata={importBackup}
          onPatchPreferences={patchPreferences}
          onSaveNote={handleSaveNote}
          onSaveOverrides={setOverrides}
          onSaveTags={handleSaveTags}
          onStartBulkCooldown={handleStartBulkCooldown}
          pendingExport={pendingExport}
          preferences={preferences}
          removeTargets={ui.removeTargets}
          settingsOpen={ui.settingsOpen}
          updateBusy={busy}
        />
        <LoadoutDialog
          onApply={applyLoadout}
          onClose={closeLoadout}
          open={loadoutTargets !== null}
          targets={loadoutTargets ?? []}
        />
        <BuyDialog onClose={closeBuy} open={buyOpen} />
        <SetupDialog
          onClose={closeSetup}
          onRun={runSetup}
          steamids={setupTargets}
        />
        <ActivityDialog onClose={closeActivity} open={activityOpen} />
      </div>
    </Cs2MenuProvider>
  );
}
