import { useCallback, useState } from "react";

import type { ProfileEdit, SetupSteps } from "@/platform/invoke";
import { Button } from "@/ui/primitives/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/primitives/dialog";
import { Switch } from "@/ui/primitives/switch";

import {
  EMPTY_PROFILE,
  hasProfileChange,
  ProfileFields,
} from "./profile-fields";

const STORAGE_KEY = "roster.setup-steps";
const PROFILE_KEY = "roster.setup-profile";

interface StepFlags {
  friends: boolean;
  loadout: boolean;
  profile: boolean;
  workshop: boolean;
}

const DEFAULT_STEPS: StepFlags = {
  friends: false,
  loadout: true,
  profile: false,
  workshop: true,
};

type StepKey = keyof StepFlags;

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
      "Removes every friend and pending friend request. Blocked players stay blocked. This can't be undone.",
  },
  {
    key: "profile",
    label: "Edit profile",
    tooltip: "Changes the Steam name, real name, summary or avatar",
  },
  {
    key: "loadout",
    label: "Apply loadout",
    tooltip: "Equips the saved CS2 loadout",
  },
];

function loadSaved<T extends object>(key: string, fallback: T): T {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    return { ...fallback, ...saved };
  } catch {
    return fallback;
  }
}

function loadSteps(): StepFlags {
  return loadSaved(STORAGE_KEY, DEFAULT_STEPS);
}

function loadProfile(): ProfileEdit {
  return loadSaved(PROFILE_KEY, EMPTY_PROFILE);
}

interface SetupDialogProps {
  onClose: () => void;
  onRun: (steamids: string[], steps: SetupSteps, signIn: boolean) => void;
  /** Accounts to set up; empty while closed. */
  steamids: string[];
}

/// The steps a fresh account usually needs, run over one sign-in per account.
export function SetupDialog({ steamids, onClose, onRun }: SetupDialogProps) {
  const [steps, setSteps] = useState<StepFlags>(loadSteps);
  const [profile, setProfile] = useState<ProfileEdit>(loadProfile);
  const [signIn, setSignIn] = useState(false);
  const count = steamids.length;
  const single = count === 1;

  const toggle = useCallback((key: StepKey, value: boolean) => {
    setSteps((current) => {
      const next = { ...current, [key]: value };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const patchProfile = useCallback((patch: Partial<ProfileEdit>) => {
    setProfile((current) => {
      const next = { ...current, ...patch };
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        onClose();
      }
    },
    [onClose]
  );

  const run = useCallback(() => {
    const request: SetupSteps = {
      friends: steps.friends,
      loadout: steps.loadout,
      profile: steps.profile ? profile : null,
      workshop: steps.workshop,
    };
    onRun(steamids, request, single && signIn);
    onClose();
  }, [onClose, onRun, profile, signIn, single, steamids, steps]);

  const profileReady = !steps.profile || hasProfileChange(profile);
  const chosen =
    (steps.friends || steps.workshop || steps.loadout || steps.profile) &&
    profileReady;
  let runLabel = single ? "Set up account" : `Set up ${count} accounts`;
  if (steps.friends) {
    runLabel = single
      ? "Set up and remove friends"
      : `Set up ${count} and remove friends`;
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={count > 0}>
      <DialogContent className="grid-rows-[auto_minmax(0,1fr)_auto]" size="sm">
        <DialogHeader>
          <DialogTitle>
            {single ? "Set up account" : "Set up accounts"}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="gap-0 overflow-y-auto">
          {STEPS.map((step) => (
            <div className="border-border/80 border-b" key={step.key}>
              <StepRow
                checked={steps[step.key]}
                label={step.label}
                onChange={toggle}
                step={step.key}
                tooltip={step.tooltip}
              />
              {step.key === "profile" && steps.profile ? (
                <ProfileFields edit={profile} onChange={patchProfile} />
              ) : null}
            </div>
          ))}
          {single ? (
            <ToggleRow
              checked={signIn}
              id="setup-sign-in"
              label="Sign in when done"
              onChange={setSignIn}
            />
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose} size="sm" variant="outline">
            Cancel
          </Button>
          <Button
            disabled={!chosen}
            onClick={run}
            size="sm"
            variant={steps.friends ? "destructive" : "default"}
          >
            {runLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
      className="flex cursor-pointer items-center justify-between gap-3 py-2.5"
      htmlFor={id}
      title={tooltip}
    >
      <span className="font-medium text-sm">{label}</span>
      <Switch checked={checked} id={id} onCheckedChange={onChange} />
    </label>
  );
}
