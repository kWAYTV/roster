import { CooldownDialog } from "@/cooldown/cooldown-dialog";
import { ExportConfirm } from "@/export/export-confirm";
import type { PendingExport } from "@/export/pending-export";
import { ConfirmDialog } from "@/feedback/confirm-dialog";
import { ImportDialog } from "@/intake/import-dialog";
import type { Preferences } from "@/preferences/preferences";
import type { AccountView } from "@/roster/account";
import { cooldownMessage, removeMessage } from "@/shell/confirm-messages";

interface ShellDialogsProps {
  bulkCooldownIds: string[];
  cooldownTarget: AccountView | null;
  importOpen: boolean;
  importPrefill: string;
  importSession: number;
  onCancelExport: () => void;
  onCloseBulkCooldown: () => void;
  onCloseCooldown: () => void;
  onCloseImport: () => void;
  onCloseRemove: () => void;
  onConfirmCooldownSignIn: () => void;
  onConfirmExport: () => void;
  onConfirmRemove: () => void;
  onSetUp: (steamids: string[]) => void;
  onStartBulkCooldown: (seconds: number) => void;
  pendingExport: PendingExport;
  preferences: Preferences;
  removeTargets: AccountView[];
}

export function ShellDialogs({
  importOpen,
  importPrefill,
  importSession,
  preferences,
  removeTargets,
  cooldownTarget,
  bulkCooldownIds,
  pendingExport,
  onCloseImport,
  onConfirmRemove,
  onSetUp,
  onCloseRemove,
  onConfirmCooldownSignIn,
  onCloseCooldown,
  onStartBulkCooldown,
  onCloseBulkCooldown,
  onConfirmExport,
  onCancelExport,
}: ShellDialogsProps) {
  return (
    <>
      {/*
        Eager + kept mounted while closing. Lazy Suspense(null) blanked the
        window; unmounting while open left a stuck Base UI backdrop.
      */}
      <ImportDialog
        importWithoutSignIn={preferences.import_without_sign_in}
        key={importSession || "import"}
        onClose={onCloseImport}
        onSetUp={onSetUp}
        open={importOpen}
        prefill={importPrefill}
      />
      <CooldownDialog
        key={bulkCooldownIds.join(",") || "cooldown"}
        onClose={onCloseBulkCooldown}
        onStart={onStartBulkCooldown}
        open={bulkCooldownIds.length > 0}
      />
      <ConfirmDialog
        confirmLabel="Remove"
        danger
        message={removeMessage(removeTargets, preferences.streamer_mode)}
        onClose={onCloseRemove}
        onConfirm={onConfirmRemove}
        open={removeTargets.length > 0}
        title={removeTargets.length > 1 ? "Remove accounts" : "Remove account"}
      />
      <ConfirmDialog
        confirmLabel="Sign in anyway"
        danger
        message={cooldownMessage(cooldownTarget, preferences.streamer_mode)}
        onClose={onCloseCooldown}
        onConfirm={onConfirmCooldownSignIn}
        open={cooldownTarget !== null}
        title="Account on cooldown"
      />
      <ExportConfirm
        onCancel={onCancelExport}
        onConfirm={onConfirmExport}
        pending={pendingExport}
      />
    </>
  );
}
