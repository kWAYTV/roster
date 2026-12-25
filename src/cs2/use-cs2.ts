import { useCallback } from "react";

import { notify } from "@/feedback/status";
import { commands } from "@/platform/invoke";

async function report(task: Promise<string>): Promise<boolean> {
  try {
    notify(await task);
    return true;
  } catch (cause) {
    notify(String(cause), "error");
    return false;
  }
}

/// CS2 account actions. Each one talks to Steam and takes a few seconds per
/// account; progress and results land in the footer.
export function useCs2() {
  const applyLoadout = useCallback((steamids: string[]) => {
    notify("Applying loadout…");
    return report(commands.applyLoadout(steamids));
  }, []);

  const clearWorkshop = useCallback((steamids: string[]) => {
    notify("Clearing Workshop subscriptions…");
    return report(commands.clearWorkshop(steamids));
  }, []);

  const copySettings = useCallback((source: string, target: string) => {
    notify("Copying CS2 settings…");
    return report(commands.copyCs2Settings(source, target));
  }, []);

  return { applyLoadout, clearWorkshop, copySettings };
}
