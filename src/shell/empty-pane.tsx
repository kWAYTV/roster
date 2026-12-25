import { useCallback } from "react";

import { Button } from "@/ui/primitives/button";

/// The pane before any account exists.
export function EmptyPane({
  onImport,
  onBuy,
}: {
  onBuy: () => void;
  onImport: () => void;
}) {
  const handleImport = useCallback(() => onImport(), [onImport]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4">
      <h2 className="font-medium text-[15px]">No accounts yet</h2>
      <div className="flex gap-2">
        <Button onClick={handleImport} size="sm">
          Import accounts
        </Button>
        <Button onClick={onBuy} size="sm" variant="outline">
          Buy accounts
        </Button>
      </div>
    </div>
  );
}
