import { useCallback, useState } from "react";

import { useCs2Menu } from "@/cs2/cs2-menu";
import { ConfirmDialog } from "@/feedback/confirm-dialog";
import type { SetupSteps as Steps } from "@/platform/invoke";
import { Button } from "@/ui/primitives/button";
import { Switch } from "@/ui/primitives/switch";

const STORAGE_KEY = "roster.setup-steps";
const DEFAULT_STEPS: Steps = { friends: false, loadout: true, workshop: true };

type StepKey = keyof Steps;

const STEPS: { key: StepKey; label: string; tooltip: string }[] = [
  {
    key: "workshop",
    label: "Clear Workshop subscriptions",
    tooltip: "Stops Steam from downloading CS2 maps the account never chose",
  },
  {
    key: "friends",
    label: "Remove friends",
    tooltip:
      "Removes every friend and pending friend request. Blocked players stay blocked.",
  },
  {
    key: "loadout",
    label: "Apply loadout",
    tooltip: "Equips the loadout from the CS2 tab",
  },
];

function loadSteps(): Steps {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    return { ...DEFAULT_STEPS, ...saved };
  } catch {
    return DEFAULT_STEPS;
  }
}

interface SetupStepsProps {
  label: string;
  /** Sign in to the account once setup succeeds. Single accounts only. */
  onSignIn?: () => void;
  steamids: string[];
}

/// The steps a fresh account usually needs, run together over one sign-in.
export function SetupSteps({ steamids, label, onSignIn }: SetupStepsProps) {
  const cs2 = useCs2Menu();
  const [steps, setSteps] = useState<Steps>(loadSteps);
  const [signIn, setSignIn] = useState(false);
  const [running, setRunning] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const toggle = useCallback((key: StepKey, value: boolean) => {
    setSteps((current) => {
      const next = { ...current, [key]: value };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const run = useCallback(async () => {
    setConfirming(false);
    if (!cs2) {
      return;
    }
    setRunning(true);
    const ok = await cs2.onSetUp(steamids, steps);
    setRunning(false);
    if (ok && signIn) {
      onSignIn?.();
    }
  }, [cs2, onSignIn, signIn, steamids, steps]);

  const start = useCallback(() => {
    if (steps.friends) {
      setConfirming(true);
      return;
    }
    run().catch(() => undefined);
  }, [run, steps.friends]);

  const confirm = useCallback(() => {
    run().catch(() => undefined);
  }, [run]);
  const cancel = useCallback(() => setConfirming(false), []);

  const chosen = steps.friends || steps.workshop || steps.loadout;
  const count = steamids.length;

  return (
    <div className="flex flex-col">
      {STEPS.map((step) => (
        <StepRow
          checked={steps[step.key]}
          key={step.key}
          label={step.label}
          onChange={toggle}
          step={step.key}
          tooltip={step.tooltip}
        />
      ))}
      {onSignIn ? (
        <ToggleRow
          checked={signIn}
          id="setup-sign-in"
          label="Sign in when done"
          onChange={setSignIn}
        />
      ) : null}
      <div className="pt-3">
        <Button
          disabled={!chosen || running}
          onClick={start}
          size="sm"
          variant="outline"
        >
          {label}
        </Button>
      </div>
      <ConfirmDialog
        confirmLabel="Remove friends"
        danger
        message={
          count === 1
            ? "This removes every friend and pending request from this account. It can't be undone."
            : `This removes every friend and pending request from ${count} accounts. It can't be undone.`
        }
        onClose={cancel}
        onConfirm={confirm}
        open={confirming}
        title="Remove friends"
      />
    </div>
  );
}

function StepRow({
  step,
  label,
  tooltip,
  checked,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (key: StepKey, value: boolean) => void;
  step: StepKey;
  tooltip: string;
}) {
  const handleChange = useCallback(
    (value: boolean) => onChange(step, value),
    [onChange, step]
  );
  return (
    <ToggleRow
      checked={checked}
      id={`setup-${step}`}
      label={label}
      onChange={handleChange}
      tooltip={tooltip}
    />
  );
}

function ToggleRow({
  id,
  label,
  tooltip,
  checked,
  onChange,
}: {
  checked: boolean;
  id: string;
  label: string;
  onChange: (value: boolean) => void;
  tooltip?: string;
}) {
  return (
    <label
      className="flex max-w-md cursor-pointer items-center justify-between gap-3 border-border/80 border-b py-2.5"
      htmlFor={id}
      title={tooltip}
    >
      <span className="font-medium text-sm">{label}</span>
      <Switch checked={checked} id={id} onCheckedChange={onChange} />
    </label>
  );
}
