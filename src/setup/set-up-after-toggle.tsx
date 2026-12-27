import { useCallback, useState } from "react";

import { Switch } from "@/ui/primitives/switch";

const STORAGE_KEY = "roster.set-up-after-adding";

function loadSetUpAfter(): boolean {
  return localStorage.getItem(STORAGE_KEY) === "true";
}

/// Whether to open Set up for accounts right after they are imported or
/// bought. Shared by both dialogs and kept between runs.
export function useSetUpAfter() {
  const [setUpAfter, setState] = useState(loadSetUpAfter);
  const setSetUpAfter = useCallback((next: boolean) => {
    localStorage.setItem(STORAGE_KEY, String(next));
    setState(next);
  }, []);
  return { setSetUpAfter, setUpAfter };
}

export function SetUpAfterToggle({
  checked,
  disabled,
  id,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  id: string;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <label className="cursor-pointer font-medium text-xs" htmlFor={id}>
        {label}
      </label>
      <Switch
        checked={checked}
        disabled={disabled}
        id={id}
        onCheckedChange={onChange}
        size="sm"
      />
    </div>
  );
}
