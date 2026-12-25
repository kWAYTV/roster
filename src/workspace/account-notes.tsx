import { type ChangeEvent, useCallback, useState } from "react";

import { notify } from "@/feedback/status";
import type { AccountView } from "@/roster/account";
import { parseTags } from "@/roster/tags";
import { Input } from "@/ui/primitives/input";
import { Label } from "@/ui/primitives/label";
import { Textarea } from "@/ui/primitives/textarea";

import type { AccountEdits } from "./account-pane";

const NOTE_ID = "account-note";
const TAGS_ID = "account-tags";

/// Note and tags save when the field loses focus. Remount per account.
export function AccountNotes({
  account,
  edits,
}: {
  account: AccountView;
  edits: AccountEdits;
}) {
  const [note, setNote] = useState(account.note);
  const [tags, setTags] = useState(() => account.tags.join(", "));

  const handleNote = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setNote(event.target.value);
  }, []);
  const handleTags = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setTags(event.target.value);
  }, []);

  const saveNote = useCallback(() => {
    if (note !== account.note) {
      edits.onSaveNote(account.steamid, note);
      notify("Note saved");
    }
  }, [account.note, account.steamid, edits, note]);

  const saveTags = useCallback(() => {
    const parsed = parseTags(tags);
    if (parsed.join(",") !== account.tags.join(",")) {
      edits.onSaveTags(account.steamid, parsed);
      notify("Tags saved");
    }
  }, [account.steamid, account.tags, edits, tags]);

  return (
    <>
      <div className="flex flex-col gap-2">
        <Label htmlFor={NOTE_ID}>Note</Label>
        <Textarea
          className="min-h-40 resize-y"
          id={NOTE_ID}
          onBlur={saveNote}
          onChange={handleNote}
          placeholder="Anything worth remembering about this account"
          value={note}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label
          htmlFor={TAGS_ID}
          title="Separate tags with commas. Search for one with #tag."
        >
          Tags
        </Label>
        <Input
          id={TAGS_ID}
          onBlur={saveTags}
          onChange={handleTags}
          placeholder="main, smurf, prime"
          value={tags}
        />
      </div>
    </>
  );
}
