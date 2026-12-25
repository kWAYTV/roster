import {
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { notify } from "@/feedback/status";
import { commands } from "@/platform/invoke";
import { Button } from "@/ui/primitives/button";
import { cn } from "@/ui/primitives/cn";

import {
  type Draft,
  fromDraft,
  ROWS,
  type Row,
  type Side,
  toDraft,
  togglePick,
  type Weapon,
  weaponsFor,
} from "./loadout";

const SAVE_DELAY_MS = 500;
const SIDES: { id: Side; label: string }[] = [
  { id: "t", label: "Terrorist" },
  { id: "ct", label: "Counter-Terrorist" },
];

interface Editor {
  draft: Draft;
  weapons: Weapon[];
}

/// The buy menu every account gets. Saves by itself whenever each slot on
/// both sides is filled; `onComplete` reports whether it is.
export function LoadoutEditor({
  onComplete,
}: {
  onComplete: (complete: boolean) => void;
}) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [side, setSide] = useState<Side>("t");
  const touched = useRef(false);

  useEffect(() => {
    let live = true;
    commands
      .getLoadout()
      .then((loaded) => {
        if (live) {
          setEditor({
            draft: toDraft(loaded.loadout),
            weapons: loaded.weapons,
          });
        }
      })
      .catch((cause: unknown) => notify(String(cause), "error"));
    return () => {
      live = false;
    };
  }, []);

  const loadout = editor ? fromDraft(editor.draft) : null;

  useEffect(() => {
    onComplete(loadout !== null);
    if (!(loadout && touched.current)) {
      return;
    }
    const timer = window.setTimeout(() => {
      commands.saveLoadout(loadout).catch((cause: unknown) => {
        notify(String(cause), "error");
      });
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [loadout, onComplete]);

  const pickSide = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    setSide(event.currentTarget.dataset.side as Side);
  }, []);

  const pick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const def = Number(event.currentTarget.dataset.def);
      const row = event.currentTarget.dataset.row as Row;
      touched.current = true;
      setEditor((current) => {
        if (!current) {
          return current;
        }
        const sideDraft = current.draft[side];
        return {
          ...current,
          draft: {
            ...current.draft,
            [side]: { ...sideDraft, [row]: togglePick(sideDraft[row], def) },
          },
        };
      });
    },
    [side]
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex w-fit gap-0.5 rounded-md bg-secondary p-0.5">
        {SIDES.map((item) => (
          <Button
            aria-pressed={side === item.id}
            className={cn(
              "h-6 px-3 font-normal",
              side === item.id
                ? "bg-background text-foreground shadow-[inset_0_0_0_1px_var(--border)] hover:bg-background"
                : "text-muted-foreground"
            )}
            data-side={item.id}
            key={item.id}
            onClick={pickSide}
            size="xs"
            variant="ghost"
          >
            {item.label}
          </Button>
        ))}
      </div>
      {editor ? (
        <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-x-4 gap-y-3">
          {ROWS.map((row) => (
            <LoadoutRow
              key={row.id}
              label={row.label}
              onPick={pick}
              picked={editor.draft[side][row.id]}
              row={row.id}
              weapons={weaponsFor(editor.weapons, side, row.id)}
            />
          ))}
        </div>
      ) : (
        <div className="h-44" />
      )}
    </div>
  );
}

function LoadoutRow({
  label,
  row,
  weapons,
  picked,
  onPick,
}: {
  label: string;
  onPick: (event: MouseEvent<HTMLButtonElement>) => void;
  picked: (number | null)[];
  row: Row;
  weapons: Weapon[];
}) {
  const filled = picked.filter((def) => def !== null).length;
  return (
    <>
      <div className="flex flex-col pt-1 text-sm">
        <span>{label}</span>
        <span
          className={cn(
            "text-xs tabular-nums",
            filled < picked.length
              ? "text-[var(--warn)]"
              : "text-muted-foreground"
          )}
        >
          {filled} of {picked.length}
        </span>
      </div>
      <div className="flex flex-wrap gap-1">
        {weapons.map((weapon) => {
          const slot = picked.indexOf(weapon.def);
          const chosen = slot !== -1;
          return (
            <Button
              aria-pressed={chosen}
              className={cn(
                "gap-1.5 font-normal",
                chosen
                  ? "border-foreground/30 text-foreground"
                  : "border-transparent bg-transparent text-muted-foreground hover:border-border"
              )}
              data-def={weapon.def}
              data-row={row}
              key={weapon.def}
              onClick={onPick}
              size="sm"
              title={
                chosen && picked.length > 1 ? `Slot ${slot + 1}` : undefined
              }
              variant="outline"
            >
              {weapon.name}
            </Button>
          );
        })}
      </div>
    </>
  );
}
