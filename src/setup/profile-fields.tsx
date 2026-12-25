import { type ChangeEvent, useCallback } from "react";

import { pickImage } from "@/platform/files";
import type { ProfileEdit } from "@/platform/invoke";
import { XIcon } from "@/ui/icons/x";
import { Button } from "@/ui/primitives/button";
import { Input } from "@/ui/primitives/input";
import { Label } from "@/ui/primitives/label";
import { Switch } from "@/ui/primitives/switch";
import { Textarea } from "@/ui/primitives/textarea";

const MAX_NAME = 32;
const MAX_REAL_NAME = 64;
const KEEP = "Keep current";
const PATH_SEPARATOR = /[\\/]/;

export const EMPTY_PROFILE: ProfileEdit = {
  avatar: "",
  clear_name_history: false,
  persona_name: "",
  real_name: "",
  summary: "",
};

export function hasProfileChange(edit: ProfileEdit): boolean {
  return (
    [edit.persona_name, edit.real_name, edit.summary, edit.avatar].some(
      (field) => field.trim().length > 0
    ) || edit.clear_name_history
  );
}

function fileName(path: string): string {
  return path.split(PATH_SEPARATOR).at(-1) ?? path;
}

/// Profile changes for the Set up dialog. Blank fields keep what Steam has.
export function ProfileFields({
  edit,
  onChange,
}: {
  edit: ProfileEdit;
  onChange: (patch: Partial<ProfileEdit>) => void;
}) {
  const setName = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ persona_name: event.target.value }),
    [onChange]
  );
  const setRealName = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ real_name: event.target.value }),
    [onChange]
  );
  const setSummary = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) =>
      onChange({ summary: event.target.value }),
    [onChange]
  );
  const setClearHistory = useCallback(
    (value: boolean) => onChange({ clear_name_history: value }),
    [onChange]
  );
  const chooseAvatar = useCallback(async () => {
    const path = await pickImage("Choose avatar");
    if (path) {
      onChange({ avatar: path });
    }
  }, [onChange]);
  const removeAvatar = useCallback(() => onChange({ avatar: "" }), [onChange]);

  return (
    <div className="flex flex-col gap-3 pt-1 pb-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="setup-persona-name">Steam name</Label>
          <Input
            id="setup-persona-name"
            maxLength={MAX_NAME}
            onChange={setName}
            placeholder={KEEP}
            value={edit.persona_name}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="setup-real-name">Real name</Label>
          <Input
            id="setup-real-name"
            maxLength={MAX_REAL_NAME}
            onChange={setRealName}
            placeholder={KEEP}
            value={edit.real_name}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="setup-summary">Summary</Label>
        <Textarea
          className="min-h-14"
          id="setup-summary"
          onChange={setSummary}
          placeholder={KEEP}
          rows={2}
          value={edit.summary}
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-sm">Avatar</span>
        {edit.avatar ? (
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate text-sm" title={edit.avatar}>
              {fileName(edit.avatar)}
            </span>
            <Button
              aria-label="Remove avatar"
              onClick={removeAvatar}
              size="icon-sm"
              variant="ghost"
            >
              <XIcon size={14} />
            </Button>
          </span>
        ) : (
          <Button
            onClick={chooseAvatar}
            size="sm"
            title="Cropped to a square from the middle"
            variant="outline"
          >
            Choose picture
          </Button>
        )}
      </div>
      <label
        className="flex cursor-pointer items-center justify-between gap-3"
        htmlFor="setup-clear-history"
        title="Removes the list of past Steam names from the profile"
      >
        <span className="font-medium text-sm">Clear name history</span>
        <Switch
          checked={edit.clear_name_history}
          id="setup-clear-history"
          onCheckedChange={setClearHistory}
        />
      </label>
    </div>
  );
}
