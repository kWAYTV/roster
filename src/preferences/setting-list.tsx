import { useCallback } from "react";

import { Switch } from "@/ui/primitives/switch";

import type { Preferences } from "./preferences";
import type { BoolSetting } from "./settings-fields";

interface SettingListProps {
  items: BoolSetting[];
  onChange: (key: keyof Preferences, value: boolean) => void;
  preferences: Preferences;
}

export function SettingList({
  items,
  preferences,
  onChange,
}: SettingListProps) {
  return (
    <>
      {items.map((setting) => (
        <SettingRow
          checked={preferences[setting.key] as boolean}
          key={setting.key}
          onChange={onChange}
          setting={setting}
        />
      ))}
    </>
  );
}

interface SettingRowProps {
  checked: boolean;
  onChange: (key: keyof Preferences, value: boolean) => void;
  setting: BoolSetting;
}

function SettingRow({ setting, checked, onChange }: SettingRowProps) {
  const id = `setting-${setting.key}`;

  const handleChange = useCallback(
    (value: boolean) => {
      onChange(setting.key, value);
    },
    [onChange, setting.key]
  );

  return (
    <label
      className="flex min-h-9 cursor-pointer items-center justify-between gap-4 text-base"
      htmlFor={id}
      title={setting.description}
    >
      <span className="min-w-0 flex-1">{setting.label}</span>
      <Switch checked={checked} id={id} onCheckedChange={handleChange} />
    </label>
  );
}
