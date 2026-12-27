import { useCallback } from "react";

import { notify } from "@/feedback/status";
import { commands, type SetupSteps } from "@/platform/invoke";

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
  const setUp = useCallback((steamids: string[], steps: SetupSteps) => {
    notify("Setting up…");
    return report(commands.setUpAccounts(steamids, steps));
  }, []);

  const applyLoadout = useCallback(
    (steamids: string[]) =>
      setUp(steamids, { friends: false, loadout: true, workshop: false }),
    [setUp]
  );

  const clearWorkshop = useCallback(
    (steamids: string[]) =>
      setUp(steamids, { friends: false, loadout: false, workshop: true }),
    [setUp]
  );

  const copySettings = useCallback((source: string, target: string) => {
    notify("Copying CS2 settings…");
    return report(commands.copyCs2Settings(source, target));
  }, []);

  const banFromCs2 = useCallback((steamids: string[]) => {
    notify("Sending CS2 ban…");
    return report(commands.banFromCs2(steamids));
  }, []);

  return { applyLoadout, banFromCs2, clearWorkshop, copySettings, setUp };
}
