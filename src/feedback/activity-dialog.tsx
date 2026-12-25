import { useCallback, useEffect, useRef } from "react";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/ui/primitives/dialog";

import { useLogLines } from "./use-log-lines";

/// What Roster did this session, newest at the bottom.
export function ActivityDialog({
  open,
  onClose,
}: {
  onClose: () => void;
  open: boolean;
}) {
  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        onClose();
      }
    },
    [onClose]
  );
  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Activity</DialogTitle>
        </DialogHeader>
        <DialogBody>{open ? <ActivityLog /> : null}</DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function ActivityLog() {
  const lines = useLogLines();
  const end = useRef<HTMLDivElement>(null);
  const tail = `${lines.length}:${lines.at(-1) ?? ""}`;

  // Follow new lines as they arrive, also once the log is at its cap.
  useEffect(() => {
    if (tail !== "0:") {
      end.current?.scrollIntoView({ block: "end" });
    }
  }, [tail]);

  if (lines.length === 0) {
    return <p className="text-muted-foreground text-sm">Nothing yet.</p>;
  }
  return (
    <div className="max-h-72 overflow-y-auto">
      <ol className="flex flex-col font-mono text-[11px] leading-[17px]">
        {lines.map((line, index) => (
          <li
            className={
              line.includes("Error")
                ? "whitespace-pre-wrap break-words text-destructive"
                : "whitespace-pre-wrap break-words text-muted-foreground"
            }
            // biome-ignore lint/suspicious/noArrayIndexKey: append-only log
            key={index}
          >
            {line}
          </li>
        ))}
      </ol>
      <div ref={end} />
    </div>
  );
}
