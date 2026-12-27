import { useCallback, useState } from "react";

import { notify } from "@/feedback/status";
import { commands } from "@/platform/invoke";

/// Import accounts from pasted text and read the clipboard on demand.
/// `importText` resolves to the stored SteamIDs, or `null` when it failed.
export function useImport() {
  const [busy, setBusy] = useState(false);

  const importText = useCallback(
    async (
      payload: string,
      withoutSignIn: boolean
    ): Promise<string[] | null> => {
      setBusy(true);
      try {
        const imported = await commands.importAccounts(payload, withoutSignIn);
        notify(imported.message);
        return imported.steamids;
      } catch (cause) {
        notify(String(cause), "error");
        return null;
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const paste = useCallback(async (): Promise<string> => {
    try {
      return await commands.readClipboard();
    } catch (cause) {
      notify(String(cause), "error");
      return "";
    }
  }, []);

  return { busy, importText, paste };
}
