import { cn } from "@/ui/primitives/cn";
import { dismissStatus, useStatusEntry } from "./status";

/** The latest message, in the footer. Click to dismiss. */
export function StatusLine() {
  const entry = useStatusEntry();
  return (
    <div aria-live="polite" className="flex min-w-0 flex-1 items-center">
      {entry ? (
        <button
          className={cn(
            "fade-in-0 min-w-0 animate-in truncate text-left text-sm duration-150",
            entry.kind === "error" ? "text-destructive" : "text-foreground"
          )}
          key={entry.id}
          onClick={dismissStatus}
          title={entry.message}
          type="button"
        >
          {entry.message}
        </button>
      ) : null}
    </div>
  );
}
