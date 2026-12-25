import { useEffect, useRef } from "react";

import { useLogLines } from "@/feedback/use-log-lines";
import { Button } from "@/ui/primitives/button";

import { PaneHead } from "./pane";

/// Everything Roster did this session, newest at the bottom.
export function ActivityPane({ onClose }: { onClose: () => void }) {
  const lines = useLogLines();
  const end = useRef<HTMLDivElement>(null);

  const tail = `${lines.length}:${lines.at(-1) ?? ""}`;
  // Follow new lines as they arrive, also once the log is at its cap.
  useEffect(() => {
    if (tail !== "0:") {
      end.current?.scrollIntoView({ block: "end" });
    }
  }, [tail]);

  return (
    <>
      <PaneHead
        actions={
          <Button onClick={onClose} size="sm" variant="ghost">
            Done
          </Button>
        }
        title="Activity"
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
        {lines.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nothing yet.</p>
        ) : (
          <ol className="flex flex-col font-mono text-[11.5px] leading-[18px]">
            {lines.map((line, index) => (
              <li
                className={
                  line.includes("Error")
                    ? "whitespace-pre-wrap break-words text-destructive"
                    : "whitespace-pre-wrap break-words text-muted-foreground"
                }
                // Log lines repeat; their position is their identity.
                // biome-ignore lint/suspicious/noArrayIndexKey: append-only log
                key={index}
              >
                {line}
              </li>
            ))}
          </ol>
        )}
        <div ref={end} />
      </div>
    </>
  );
}
