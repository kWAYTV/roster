import { type ChangeEvent, useCallback, useState } from "react";

import type { OverridePatch } from "@/platform/invoke";
import type { AccountView } from "@/roster/account";
import { Input } from "@/ui/primitives/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/primitives/select";

import type { AccountEdits } from "./account-pane";

type Choice = "inherit" | "on" | "off";
type ToggleKey = "always_invisible" | "launch_cs2" | "mute_notifications";

const CHOICE_LABELS: Record<Choice, string> = {
  inherit: "Like Settings",
  off: "Off",
  on: "On",
};
const CHOICES: Choice[] = ["inherit", "on", "off"];

const TOGGLES: { key: ToggleKey; label: string }[] = [
  { key: "always_invisible", label: "Sign in invisible" },
  { key: "mute_notifications", label: "Mute notifications" },
  { key: "launch_cs2", label: "Launch CS2" },
];

const OPTIONS_ID = "account-cs2-options";

function toChoice(value: boolean | null): Choice {
  if (value === null) {
    return "inherit";
  }
  return value ? "on" : "off";
}

function fromChoice(choice: Choice): boolean | null {
  if (choice === "inherit") {
    return null;
  }
  return choice === "on";
}

/// Per-account sign-in choices. Each change saves at once. Remount per account.
export function AccountSignIn({
  account,
  edits,
}: {
  account: AccountView;
  edits: AccountEdits;
}) {
  const [patch, setPatch] = useState<OverridePatch>(() => ({
    always_invisible: account.always_invisible,
    cs2_launch_options: account.cs2_launch_options,
    launch_cs2: account.launch_cs2,
    mute_notifications: account.mute_notifications,
  }));
  const [options, setOptions] = useState(account.cs2_launch_options ?? "");

  const save = useCallback(
    (next: OverridePatch) => {
      setPatch(next);
      edits.onSaveOverrides(account.steamid, next);
    },
    [account.steamid, edits]
  );

  const setToggle = useCallback(
    (field: ToggleKey, choice: Choice) => {
      save({ ...patch, [field]: fromChoice(choice) });
    },
    [patch, save]
  );

  const handleOptions = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setOptions(event.target.value);
  }, []);

  const saveOptions = useCallback(() => {
    const value = options.trim() ? options.trim() : null;
    if (value !== patch.cs2_launch_options) {
      save({ ...patch, cs2_launch_options: value });
    }
  }, [options, patch, save]);

  return (
    <div className="flex flex-col">
      {TOGGLES.map((toggle) => (
        <ChoiceRow
          field={toggle.key}
          key={toggle.key}
          label={toggle.label}
          onChange={setToggle}
          value={toChoice(patch[toggle.key])}
        />
      ))}
      <div className="flex items-center justify-between gap-4 py-2.5">
        <label
          className="font-medium text-sm"
          htmlFor={OPTIONS_ID}
          title="Leave empty to use the launch options from Settings"
        >
          CS2 launch options
        </label>
        <Input
          className="h-7 w-64 font-mono"
          id={OPTIONS_ID}
          onBlur={saveOptions}
          onChange={handleOptions}
          placeholder="Like Settings"
          spellCheck={false}
          value={options}
        />
      </div>
    </div>
  );
}

function ChoiceRow({
  field,
  label,
  value,
  onChange,
}: {
  field: ToggleKey;
  label: string;
  onChange: (field: ToggleKey, choice: Choice) => void;
  value: Choice;
}) {
  const handleChange = useCallback(
    (next: string | null) => {
      if (next === "inherit" || next === "on" || next === "off") {
        onChange(field, next);
      }
    },
    [field, onChange]
  );
  return (
    <div className="flex items-center justify-between gap-4 border-border/80 border-b py-2.5">
      <span className="font-medium text-sm">{label}</span>
      <Select items={CHOICE_LABELS} onValueChange={handleChange} value={value}>
        <SelectTrigger aria-label={label} className="w-32" size="sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          {CHOICES.map((choice) => (
            <SelectItem key={choice} value={choice}>
              {CHOICE_LABELS[choice]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
