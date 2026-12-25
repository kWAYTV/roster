import { cn } from "@/ui/primitives/cn";
import { StatusLine } from "../feedback/status-line";
import { useSteamRunning } from "../status/use-steam-running";

export function Footer({ onOpenActivity }: { onOpenActivity: () => void }) {
  const steamRunning = useSteamRunning();
  return (
    <footer className="flex h-8 shrink-0 items-center gap-3 border-t px-3 text-muted-foreground text-sm">
      <StatusLine />
      <span className="flex shrink-0 items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 rounded-full",
            steamRunning ? "bg-good" : "bg-muted-foreground/50"
          )}
        />
        {steamRunning ? "Steam open" : "Steam closed"}
      </span>
      <button
        className="shrink-0 hover:text-foreground"
        onClick={onOpenActivity}
        type="button"
      >
        Activity
      </button>
    </footer>
  );
}
