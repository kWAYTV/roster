import { useCallback, useState } from "react";

import { ConfirmDialog } from "@/feedback/confirm-dialog";
import type { Preferences } from "@/preferences/preferences";
import { SettingsApp } from "@/preferences/settings-app";
import { SettingsDanger } from "@/preferences/settings-danger";
import { SettingsPrivacy } from "@/preferences/settings-privacy";
import { SettingsSignIn } from "@/preferences/settings-sign-in";
import { SettingsUpdates } from "@/preferences/settings-updates";
import { useReset } from "@/reset/use-reset";
import { Tabs, TabsList, TabsTrigger } from "@/ui/primitives/tabs";

import { PaneHead } from "./pane";
import styles from "./workspace.module.css";

const SECTIONS = [
  { id: "sign-in", label: "Sign-in" },
  { id: "privacy", label: "Privacy" },
  { id: "app", label: "App" },
  { id: "updates", label: "Updates" },
] as const;

interface SettingsPaneProps {
  currentVersion: string | null;
  onChange: (key: keyof Preferences, value: boolean) => void;
  onCheckForUpdates: () => void;
  onExportMetadata: () => void;
  onImportMetadata: () => void;
  onPatch: (patch: Partial<Preferences>) => void;
  preferences: Preferences;
  updateBusy: boolean;
}

export function SettingsPane({
  preferences,
  currentVersion,
  updateBusy,
  onChange,
  onPatch,
  onCheckForUpdates,
  onExportMetadata,
  onImportMetadata,
}: SettingsPaneProps) {
  const [section, setSection] = useState<string>("sign-in");
  const [resetOpen, setResetOpen] = useState(false);
  const { reset } = useReset();

  const handleSection = useCallback((value: unknown) => {
    if (typeof value === "string") {
      setSection(value);
    }
  }, []);
  const requestReset = useCallback(() => {
    setResetOpen(true);
  }, []);
  const closeReset = useCallback(() => {
    setResetOpen(false);
  }, []);

  return (
    <>
      <PaneHead title="Settings" />
      <Tabs
        className="min-h-0 flex-1 gap-0"
        onValueChange={handleSection}
        value={section}
      >
        <TabsList
          className={`${styles.tabs} h-8 w-full justify-start`}
          variant="line"
        >
          {SECTIONS.map((item) => (
            <TabsTrigger
              className="flex-none px-1.5 text-sm"
              key={item.id}
              value={item.id}
            >
              {item.label}
            </TabsTrigger>
          ))}
          <TabsTrigger
            className="ml-auto flex-none px-1.5 text-destructive/80 text-sm hover:text-destructive data-active:text-destructive"
            value="danger"
          >
            Reset
          </TabsTrigger>
        </TabsList>
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pt-2 pb-4">
          <SettingsSignIn
            onChange={onChange}
            onPatch={onPatch}
            preferences={preferences}
          />
          <SettingsPrivacy onChange={onChange} preferences={preferences} />
          <SettingsApp
            onChange={onChange}
            onExportMetadata={onExportMetadata}
            onImportMetadata={onImportMetadata}
            onPatch={onPatch}
            preferences={preferences}
          />
          <SettingsUpdates
            currentVersion={currentVersion}
            onCheckForUpdates={onCheckForUpdates}
            updateBusy={updateBusy}
          />
          <SettingsDanger onRequestReset={requestReset} />
        </div>
      </Tabs>

      <ConfirmDialog
        confirmLabel="Reset"
        danger
        message="This clears every saved Steam login on this PC, plus Roster pins, notes, cooldowns, and tags. Steam will close and stay closed. Continue?"
        onClose={closeReset}
        onConfirm={reset}
        open={resetOpen}
        title="Reset login data"
      />
    </>
  );
}
