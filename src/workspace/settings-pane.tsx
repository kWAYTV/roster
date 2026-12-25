import { useCallback, useState } from "react";

import { ConfirmDialog } from "@/feedback/confirm-dialog";
import type { Preferences } from "@/preferences/preferences";
import { SettingsApp } from "@/preferences/settings-app";
import { SettingsDanger } from "@/preferences/settings-danger";
import { SettingsPrivacy } from "@/preferences/settings-privacy";
import { SettingsSignIn } from "@/preferences/settings-sign-in";
import { SettingsUpdates } from "@/preferences/settings-updates";
import { useReset } from "@/reset/use-reset";
import { Button } from "@/ui/primitives/button";
import { Tabs, TabsList, TabsTrigger } from "@/ui/primitives/tabs";

import { PaneHead } from "./pane";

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
  onClose: () => void;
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
  onClose,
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
      <PaneHead
        actions={
          <Button onClick={onClose} size="sm" variant="ghost">
            Done
          </Button>
        }
        title="Settings"
      />
      <Tabs
        className="min-h-0 flex-1 gap-8 overflow-y-auto px-6 pt-2 pb-8"
        onValueChange={handleSection}
        orientation="vertical"
        value={section}
      >
        <TabsList className="sticky top-0 w-36 shrink-0 items-stretch gap-0.5 self-start bg-transparent p-0">
          {SECTIONS.map((item) => (
            <TabsTrigger
              className="h-8 justify-start px-2.5 font-normal data-active:border-transparent data-active:bg-secondary dark:data-active:border-transparent dark:data-active:bg-secondary"
              key={item.id}
              value={item.id}
            >
              {item.label}
            </TabsTrigger>
          ))}
          <TabsTrigger
            className="mt-3 h-8 justify-start px-2.5 font-normal text-destructive/80 hover:text-destructive data-active:border-transparent data-active:bg-destructive/10 data-active:text-destructive dark:data-active:border-transparent dark:data-active:bg-destructive/10 dark:data-active:text-destructive"
            value="danger"
          >
            Reset
          </TabsTrigger>
        </TabsList>
        <div className="min-w-0 max-w-xl flex-1">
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
