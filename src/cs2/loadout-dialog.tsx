import { type MouseEvent, useCallback, useEffect, useState } from "react";

import { notify } from "@/feedback/status";
import { commands } from "@/platform/invoke";
import { Button } from "@/ui/primitives/button";
import { cn } from "@/ui/primitives/cn";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/primitives/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/ui/primitives/tabs";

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

interface LoadoutDialogProps {
  onApply: (steamids: string[]) => Promise<boolean>;
  onClose: () => void;
  open: boolean;
  /** Accounts to apply to after saving; empty only saves. */
  targets: string[];
}

interface Editor {
  draft: Draft;
  weapons: Weapon[];
}

export function LoadoutDialog({
  open,
  targets,
  onApply,
  onClose,
}: LoadoutDialogProps) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [side, setSide] = useState<Side>("t");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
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
      .catch((cause: unknown) => {
        notify(String(cause), "error");
      });
    return () => {
      live = false;
    };
  }, [open]);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        onClose();
      }
    },
    [onClose]
  );

  const handleSide = useCallback((value: unknown) => {
    if (value === "t" || value === "ct") {
      setSide(value);
    }
  }, []);

  const handlePick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const def = Number(event.currentTarget.dataset.def);
      const row = event.currentTarget.dataset.row as Row;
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

  const loadout = editor ? fromDraft(editor.draft) : null;
  const applying = targets.length > 0;

  const submit = useCallback(async () => {
    if (!loadout) {
      return;
    }
    setSaving(true);
    try {
      await commands.saveLoadout(loadout);
    } catch (cause) {
      notify(String(cause), "error");
      setSaving(false);
      return;
    }
    setSaving(false);
    onClose();
    if (applying) {
      await onApply(targets);
    } else {
      notify("Loadout saved");
    }
  }, [applying, loadout, onApply, onClose, targets]);

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Loadout</DialogTitle>
        </DialogHeader>
        <DialogBody className="gap-4">
          <Tabs onValueChange={handleSide} value={side}>
            <TabsList
              className="h-auto w-full justify-stretch gap-0 border-border border-b bg-transparent pb-0"
              variant="line"
            >
              <TabsTrigger className="flex-1 rounded-none text-xs" value="t">
                Terrorist
              </TabsTrigger>
              <TabsTrigger className="flex-1 rounded-none text-xs" value="ct">
                Counter-Terrorist
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {editor ? (
            ROWS.map((row) => (
              <LoadoutRow
                key={row.id}
                label={row.label}
                onPick={handlePick}
                picked={editor.draft[side][row.id]}
                row={row.id}
                weapons={weaponsFor(editor.weapons, side, row.id)}
              />
            ))
          ) : (
            <div className="h-64" />
          )}
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose} size="sm" variant="outline">
            Cancel
          </Button>
          <Button
            disabled={!loadout || saving}
            onClick={submit}
            size="sm"
            title={loadout ? undefined : "Fill every slot on both sides"}
          >
            {applyLabel(targets.length)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 flex w-full items-baseline justify-between text-xs">
        <span className="font-medium">{label}</span>
        {filled < picked.length ? (
          <span className="text-muted-foreground tabular-nums">
            {filled} of {picked.length}
          </span>
        ) : null}
      </legend>
      <div className="flex flex-wrap gap-1">
        {weapons.map((weapon) => {
          const slot = picked.indexOf(weapon.def);
          const chosen = slot !== -1;
          return (
            <Button
              aria-pressed={chosen}
              className={cn(
                "font-normal",
                chosen
                  ? "border-foreground/40 text-foreground"
                  : "border-transparent bg-transparent text-muted-foreground hover:border-border"
              )}
              data-def={weapon.def}
              data-row={row}
              key={weapon.def}
              onClick={onPick}
              size="xs"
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
    </fieldset>
  );
}

function applyLabel(count: number): string {
  if (count === 0) {
    return "Save loadout";
  }
  if (count === 1) {
    return "Save and apply";
  }
  return `Save and apply to ${count} accounts`;
}
