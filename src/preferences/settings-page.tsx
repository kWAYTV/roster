import { type ChangeEvent, useCallback, useState } from "react";

import { Cs2SettingsSource } from "@/cs2/settings-source";
import { ConfirmDialog } from "@/feedback/confirm-dialog";
import { notify } from "@/feedback/status";
import { pickDirectory } from "@/platform/files";
import { commands } from "@/platform/invoke";
import { useReset } from "@/reset/use-reset";
import {
  normalizeTheme,
  THEME_MODES,
  type ThemeMode,
} from "@/theme/theme-mode";
import { PageRow, PageSection, PageView } from "@/ui/page-view";
import { Button } from "@/ui/primitives/button";
import { Input } from "@/ui/primitives/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/primitives/select";
import {
  IMPORT_WITHOUT_SIGN_IN_MODES,
  type ImportWithoutSignIn,
  normalizeImportWithoutSignIn,
  type Preferences,
} from "./preferences";
import { SettingList } from "./setting-list";
import {
  APP_SETTINGS,
  PRIVACY_SETTINGS,
  SIGN_IN_SETTINGS,
} from "./settings-fields";

const GITHUB_REPO = "https://github.com/kWAYTV/roster";

const IMPORT_LABELS: Record<ImportWithoutSignIn, string> = {
  ask: "Ask each time",
  off: "Sign in",
  on: "Only save",
};

const THEME_LABELS: Record<ThemeMode, string> = {
  dark: "Dark",
  light: "Light",
  system: "Windows",
};

interface SettingsPageProps {
  currentVersion: string | null;
  onChange: (key: keyof Preferences, value: boolean) => void;
  onCheckForUpdates: () => void;
  onClose: () => void;
  onExportMetadata: () => void;
  onImportMetadata: () => void;
  onPatch: (patch: Partial<Preferences>) => void;
  open: boolean;
  preferences: Preferences;
  updateBusy: boolean;
}

export function SettingsPage({
  currentVersion,
  onChange,
  onCheckForUpdates,
  onClose,
  onExportMetadata,
  onImportMetadata,
  onPatch,
  open,
  preferences,
  updateBusy,
}: SettingsPageProps) {
  const [resetOpen, setResetOpen] = useState(false);
  const { reset } = useReset();
  const openReset = useCallback(() => setResetOpen(true), []);
  const closeReset = useCallback(() => setResetOpen(false), []);

  return (
    <>
      {open ? (
        <PageView label="Settings" onBack={onClose}>
          <h2 className="pt-1 font-semibold text-lg">Settings</h2>
          <SignInSection
            onChange={onChange}
            onPatch={onPatch}
            preferences={preferences}
          />
          <PageSection title="Privacy">
            <SettingList
              items={PRIVACY_SETTINGS}
              onChange={onChange}
              preferences={preferences}
            />
          </PageSection>
          <AppSection
            onChange={onChange}
            onExportMetadata={onExportMetadata}
            onImportMetadata={onImportMetadata}
            onPatch={onPatch}
            preferences={preferences}
          />
          <AboutSection
            currentVersion={currentVersion}
            onCheckForUpdates={onCheckForUpdates}
            onReset={openReset}
            updateBusy={updateBusy}
          />
        </PageView>
      ) : null}
      <ConfirmDialog
        confirmLabel="Reset login data"
        danger
        message="This clears every saved Steam login on this PC, plus Roster pins, notes, cooldowns and tags. Steam closes and stays closed. This can't be undone."
        onClose={closeReset}
        onConfirm={reset}
        open={resetOpen}
        title="Reset login data?"
      />
    </>
  );
}

function SignInSection({
  preferences,
  onChange,
  onPatch,
}: {
  onChange: (key: keyof Preferences, value: boolean) => void;
  onPatch: (patch: Partial<Preferences>) => void;
  preferences: Preferences;
}) {
  const chooseSteamFolder = useCallback(() => {
    pickDirectory("Steam folder")
      .then((path) => {
        if (path) {
          onPatch({ steam_install_path: path });
        }
      })
      .catch((cause: unknown) => notify(String(cause), "error"));
  }, [onPatch]);
  const autoSteamFolder = useCallback(
    () => onPatch({ steam_install_path: "" }),
    [onPatch]
  );
  const setImportMode = useCallback(
    (value: string | null) => {
      if (value !== null) {
        onPatch({
          import_without_sign_in: normalizeImportWithoutSignIn(value),
        });
      }
    },
    [onPatch]
  );
  const setLaunchOptions = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onPatch({ cs2_launch_options: event.target.value }),
    [onPatch]
  );

  const folder = preferences.steam_install_path;
  return (
    <PageSection title="Signing in">
      <PageRow label="Steam folder" title={folder || undefined}>
        <span className="max-w-36 truncate text-muted-foreground text-sm">
          {folder || "Found automatically"}
        </span>
        {folder ? (
          <Button onClick={autoSteamFolder} size="xs" variant="ghost">
            Find automatically
          </Button>
        ) : null}
        <Button onClick={chooseSteamFolder} size="xs" variant="outline">
          Change
        </Button>
      </PageRow>
      <SettingList
        items={SIGN_IN_SETTINGS}
        onChange={onChange}
        preferences={preferences}
      />
      {preferences.launch_cs2_on_login ? (
        <PageRow htmlFor="cs2-launch-options" label="CS2 launch options">
          <Input
            className="w-40 font-mono"
            id="cs2-launch-options"
            onChange={setLaunchOptions}
            placeholder="-novid -high"
            value={preferences.cs2_launch_options}
          />
        </PageRow>
      ) : null}
      <Cs2SettingsSource
        onPatch={onPatch}
        value={preferences.cs2_settings_from}
      />
      <PageRow
        htmlFor="import-mode"
        label="After importing"
        title="What happens when you import a token"
      >
        <Select
          items={IMPORT_LABELS}
          onValueChange={setImportMode}
          value={normalizeImportWithoutSignIn(
            preferences.import_without_sign_in
          )}
        >
          <SelectTrigger className="w-36" id="import-mode" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {IMPORT_WITHOUT_SIGN_IN_MODES.map((mode) => (
              <SelectItem key={mode} value={mode}>
                {IMPORT_LABELS[mode]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </PageRow>
    </PageSection>
  );
}

function AppSection({
  preferences,
  onChange,
  onPatch,
  onExportMetadata,
  onImportMetadata,
}: {
  onChange: (key: keyof Preferences, value: boolean) => void;
  onExportMetadata: () => void;
  onImportMetadata: () => void;
  onPatch: (patch: Partial<Preferences>) => void;
  preferences: Preferences;
}) {
  const setTheme = useCallback(
    (value: string | null) => {
      if (value !== null) {
        onPatch({ theme: normalizeTheme(value) });
      }
    },
    [onPatch]
  );
  const setWarnDays = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const next = Number(event.target.value);
      onPatch({
        warn_jwt_expiry_days: Number.isFinite(next)
          ? Math.max(0, Math.floor(next))
          : 0,
      });
    },
    [onPatch]
  );

  return (
    <PageSection title="App">
      <PageRow htmlFor="theme" label="Theme">
        <Select
          items={THEME_LABELS}
          onValueChange={setTheme}
          value={normalizeTheme(preferences.theme)}
        >
          <SelectTrigger className="w-36" id="theme" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {THEME_MODES.map((mode) => (
              <SelectItem key={mode} value={mode}>
                {THEME_LABELS[mode]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </PageRow>
      <SettingList
        items={APP_SETTINGS}
        onChange={onChange}
        preferences={preferences}
      />
      <PageRow
        htmlFor="warn-days"
        label="Warn days before a token expires"
        title="0 turns the warning off"
      >
        <Input
          className="w-16 text-right tabular-nums"
          id="warn-days"
          max={90}
          min={0}
          onChange={setWarnDays}
          type="number"
          value={preferences.warn_jwt_expiry_days}
        />
      </PageRow>
      <PageRow
        label="Pins, notes and cooldowns"
        title="A backup of what Roster adds to accounts. Steam tokens are not included."
      >
        <Button onClick={onExportMetadata} size="xs" variant="outline">
          Back up…
        </Button>
        <Button onClick={onImportMetadata} size="xs" variant="outline">
          Restore…
        </Button>
      </PageRow>
    </PageSection>
  );
}

function AboutSection({
  currentVersion,
  onCheckForUpdates,
  onReset,
  updateBusy,
}: {
  currentVersion: string | null;
  onCheckForUpdates: () => void;
  onReset: () => void;
  updateBusy: boolean;
}) {
  const [tokenBusy, setTokenBusy] = useState(false);
  const checkTokens = useCallback(() => {
    setTokenBusy(true);
    commands
      .checkTokens()
      .then((rows) => {
        const count = (status: string) =>
          rows.filter((row) => row.status === status).length;
        const parts = [`${count("ok")} work`];
        const broken = count("expired") + count("missing") + count("invalid");
        if (broken) {
          parts.push(`${broken} need a new token`);
        }
        notify(parts.join(", "), broken ? "error" : "ok");
      })
      .catch((cause) => notify(String(cause), "error"))
      .finally(() => setTokenBusy(false));
  }, []);
  const openGitHub = useCallback(() => {
    commands.openExternalUrl(GITHUB_REPO).catch(() => undefined);
  }, []);

  return (
    <PageSection title="Roster">
      <PageRow label={`Version ${currentVersion ?? ""}`.trim()}>
        <Button
          disabled={updateBusy}
          onClick={onCheckForUpdates}
          size="xs"
          variant="outline"
        >
          {updateBusy ? "Updating…" : "Check for updates"}
        </Button>
      </PageRow>
      <PageRow
        label="Saved tokens"
        title="Checks every token without signing in"
      >
        <Button
          disabled={tokenBusy}
          onClick={checkTokens}
          size="xs"
          variant="outline"
        >
          {tokenBusy ? "Checking…" : "Check tokens"}
        </Button>
      </PageRow>
      <PageRow label="Source code">
        <Button onClick={openGitHub} size="xs" variant="outline">
          Open GitHub
        </Button>
      </PageRow>
      <PageRow
        label="Login data on this PC"
        title="Clears every saved Steam login, plus Roster pins, notes, cooldowns and tags"
      >
        <Button onClick={onReset} size="xs" variant="destructive">
          Reset…
        </Button>
      </PageRow>
    </PageSection>
  );
}
