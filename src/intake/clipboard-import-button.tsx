import { useCallback, useState } from "react";

import { ImportSignInAsk } from "@/intake/import-sign-in-ask";
import { useImport } from "@/intake/use-intake";
import type { ImportWithoutSignIn } from "@/preferences/preferences";
import { Button } from "@/ui/primitives/button";

import {
  dismissClipboardToken,
  useClipboardToken,
} from "./use-clipboard-token";

interface ClipboardImportButtonProps {
  importWithoutSignIn: ImportWithoutSignIn;
}

/// Top-bar action shown only while the clipboard holds an importable token.
export function ClipboardImportButton({
  importWithoutSignIn,
}: ClipboardImportButtonProps) {
  const token = useClipboardToken();
  const { busy, importText } = useImport();
  const [pendingAsk, setPendingAsk] = useState<string | null>(null);

  const run = useCallback(
    (payload: string, withoutSignIn: boolean) => {
      importText(payload, withoutSignIn)
        .then((steamids) => {
          if (steamids) {
            dismissClipboardToken(payload);
          }
        })
        .catch(() => undefined);
    },
    [importText]
  );

  const handleClick = useCallback(() => {
    if (!token) {
      return;
    }
    if (importWithoutSignIn === "ask") {
      setPendingAsk(token);
      return;
    }
    run(token, importWithoutSignIn === "on");
  }, [importWithoutSignIn, run, token]);

  const cancelAsk = useCallback(() => {
    setPendingAsk(null);
  }, []);

  const signIn = useCallback(() => {
    const payload = pendingAsk;
    setPendingAsk(null);
    if (payload) {
      run(payload, false);
    }
  }, [pendingAsk, run]);

  const storeOnly = useCallback(() => {
    const payload = pendingAsk;
    setPendingAsk(null);
    if (payload) {
      run(payload, true);
    }
  }, [pendingAsk, run]);

  return (
    <>
      {token ? (
        <Button
          disabled={busy}
          onClick={handleClick}
          size="sm"
          title="Import the token you copied"
          variant="secondary"
        >
          Import copied
        </Button>
      ) : null}
      <ImportSignInAsk
        onCancel={cancelAsk}
        onSignIn={signIn}
        onStoreOnly={storeOnly}
        open={pendingAsk !== null}
      />
    </>
  );
}
