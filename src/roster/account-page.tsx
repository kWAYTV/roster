import {
  type ChangeEvent,
  type FocusEvent,
  useCallback,
  useMemo,
  useState,
} from "react";

import type { OverridePatch } from "@/platform/invoke";
import { ChevronDownGlyph, CopyGlyph, MoreGlyph } from "@/ui/glyphs";
import { PageRow, PageSection, PageView } from "@/ui/page-view";
import { Button } from "@/ui/primitives/button";
import { cn } from "@/ui/primitives/cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/primitives/dropdown-menu";
import { Input } from "@/ui/primitives/input";
import { Textarea } from "@/ui/primitives/textarea";
import {
  COOLDOWN_PRESETS,
  formatRemaining,
  isCooldownActive,
} from "../cooldown/cooldown";
import { isExportable } from "../export/use-export";
import type { AccountStatus } from "../status/status";
import { type AccountView, visibleAccountName } from "./account";
import { AccountAvatar } from "./account-avatar";
import type { AccountRowActions } from "./account-row-actions";
import { formatLastUsed } from "./last-used";
import { rowStatus } from "./row-status";
import { parseTags } from "./tags";

const DAY = 86_400;
const HOUR = 3600;

/// An account whose CS2 settings are saved on this PC.
export interface SettingsSource {
  label: string;
  steamid: string;
}

interface AccountPageProps {
  account: AccountView | null;
  actions: AccountRowActions;
  busy: boolean;
  index: number;
  now: number;
  onClose: () => void;
  onCopySettings: (source: string, target: string) => void;
  onSaveNote: (steamid: string, note: string) => void;
  onSaveOverrides: (steamid: string, patch: OverridePatch) => void;
  onSaveTags: (steamid: string, tags: string[]) => void;
  settingsSources: SettingsSource[];
  status?: AccountStatus;
  streamer: boolean;
  warnJwtDays: number;
}

/// Everything about one account, as a view over the list.
export function AccountPage(props: AccountPageProps) {
  const { account } = props;
  if (!account) {
    return null;
  }
  return <PageBody {...props} account={account} key={account.steamid} />;
}

function PageBody({
  account,
  actions,
  busy,
  index,
  now,
  onClose,
  onCopySettings,
  onSaveNote,
  onSaveOverrides,
  onSaveTags,
  settingsSources,
  status,
  streamer,
  warnJwtDays,
}: AccountPageProps & { account: AccountView }) {
  const name = streamer ? `Account ${index + 1}` : account.display_name;
  const login = streamer ? "" : visibleAccountName(account);
  const fact = rowStatus(account, status, now, warnJwtDays);
  const needsToken = !account.has_token || account.jwt_expires_in < 0;
  const steamids = useMemo(() => [account.steamid], [account.steamid]);

  const signIn = useCallback(
    () => actions.onSignIn(account.steamid),
    [actions, account.steamid]
  );
  const signInInvisible = useCallback(
    () => actions.onSignIn(account.steamid, true),
    [actions, account.steamid]
  );
  const reimport = useCallback(() => {
    onClose();
    actions.onReimport(account);
  }, [actions, account, onClose]);
  const setUp = useCallback(
    () => actions.onSetUp(steamids),
    [actions, steamids]
  );
  const copySteamId = useCallback(
    () => actions.onCopySteamId(account),
    [actions, account]
  );
  const saveNote = useCallback(
    (note: string) => onSaveNote(account.steamid, note),
    [account.steamid, onSaveNote]
  );
  const saveTags = useCallback(
    (tags: string[]) => onSaveTags(account.steamid, tags),
    [account.steamid, onSaveTags]
  );

  return (
    <PageView
      actions={
        <PageMenu
          account={account}
          actions={actions}
          onClose={onClose}
          streamer={streamer}
        />
      }
      label={`${name} account`}
      onBack={onClose}
    >
      <div className="flex items-center gap-3.5 pt-1">
        <AccountAvatar
          account={account}
          index={index}
          size={52}
          streamer={streamer}
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold text-lg">{name}</h2>
          <div className="flex items-center gap-2 text-muted-foreground text-sm">
            {login ? <span className="truncate">{login}</span> : null}
            {fact ? (
              <span
                className={cn(
                  "shrink-0",
                  fact.tone === "danger" && "text-destructive",
                  fact.tone === "warn" && "text-warn",
                  fact.tone === "good" && "text-good"
                )}
              >
                {fact.label}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        {needsToken ? (
          <Button className="flex-1" onClick={reimport} size="lg">
            Import a new token
          </Button>
        ) : (
          <>
            <Button
              className="flex-1"
              disabled={busy}
              onClick={signIn}
              size="lg"
            >
              {busy ? "Signing in…" : "Sign in"}
            </Button>
            <Button
              disabled={busy}
              onClick={signInInvisible}
              size="lg"
              variant="outline"
            >
              Sign in invisible
            </Button>
          </>
        )}
      </div>

      <PageSection title="Account">
        <PageRow label="Token">
          <span>{tokenLabel(account)}</span>
        </PageRow>
        <PageRow label="Last used">
          <span>
            {formatLastUsed(account.last_used, now) || "Never through Roster"}
          </span>
        </PageRow>
        <CooldownRow account={account} actions={actions} now={now} />
        {streamer ? null : (
          <PageRow label="SteamID">
            <span className="font-mono text-sm">{account.steamid}</span>
            <Button
              aria-label="Copy SteamID"
              onClick={copySteamId}
              size="icon-xs"
              title="Copy SteamID"
              variant="ghost"
            >
              <CopyGlyph size={13} />
            </Button>
          </PageRow>
        )}
      </PageSection>

      <PageSection title="Notes">
        <NoteField initial={account.note} onSave={saveNote} />
        <TagsField initial={account.tags} onSave={saveTags} />
      </PageSection>

      <PageSection title="CS2">
        <div className="flex flex-wrap gap-2 pt-0.5">
          <Button onClick={setUp} size="sm" variant="outline">
            Set up…
          </Button>
          <CopySettingsMenu
            account={account}
            onCopy={onCopySettings}
            sources={settingsSources}
          />
        </div>
      </PageSection>

      <PageSection title="When signing in">
        <OverrideFields account={account} onSave={onSaveOverrides} />
      </PageSection>
    </PageView>
  );
}

function tokenLabel(account: AccountView): string {
  if (!account.has_token) {
    return "None saved";
  }
  if (account.jwt_expires_in < 0) {
    return "Expired";
  }
  if (account.jwt_expires_in === 0) {
    return "Saved";
  }
  const days = Math.floor(account.jwt_expires_in / DAY);
  if (days >= 1) {
    return `Expires in ${days} ${days === 1 ? "day" : "days"}`;
  }
  return `Expires in ${Math.max(1, Math.floor(account.jwt_expires_in / HOUR))}h`;
}

function CooldownRow({
  account,
  actions,
  now,
}: {
  account: AccountView;
  actions: AccountRowActions;
  now: number;
}) {
  const active = isCooldownActive(account.cooldown_until, now);
  const steamids = useMemo(() => [account.steamid], [account.steamid]);
  const custom = useCallback(
    () => actions.onCustomCooldown(steamids),
    [actions, steamids]
  );
  const end = useCallback(
    () => actions.onClearCooldown(steamids),
    [actions, steamids]
  );
  return (
    <PageRow label="Cooldown">
      <span className={active ? "text-warn" : ""}>
        {active
          ? `${formatRemaining(account.cooldown_until, now)} left`
          : "None"}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button size="xs" variant="ghost">
              {active ? "Change" : "Start"}
              <ChevronDownGlyph size={12} />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-40">
          {COOLDOWN_PRESETS.map((preset) => (
            <PresetItem
              actions={actions}
              key={preset.seconds}
              label={preset.label}
              seconds={preset.seconds}
              steamids={steamids}
            />
          ))}
          <DropdownMenuItem onClick={custom}>Custom…</DropdownMenuItem>
          {active ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={end}>End cooldown</DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </PageRow>
  );
}

function PresetItem({
  actions,
  label,
  seconds,
  steamids,
}: {
  actions: AccountRowActions;
  label: string;
  seconds: number;
  steamids: string[];
}) {
  const start = useCallback(
    () => actions.onCooldown(steamids, seconds),
    [actions, seconds, steamids]
  );
  return <DropdownMenuItem onClick={start}>{label}</DropdownMenuItem>;
}

/// Saved when the field loses focus.
function NoteField({
  initial,
  onSave,
}: {
  initial: string;
  onSave: (note: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const change = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => setValue(event.target.value),
    []
  );
  const blur = useCallback(
    (event: FocusEvent<HTMLTextAreaElement>) => {
      if (event.target.value !== initial) {
        onSave(event.target.value);
      }
    },
    [initial, onSave]
  );
  return (
    <Textarea
      aria-label="Note"
      className="min-h-16 resize-none"
      onBlur={blur}
      onChange={change}
      placeholder="Add a note"
      value={value}
    />
  );
}

function TagsField({
  initial,
  onSave,
}: {
  initial: string[];
  onSave: (tags: string[]) => void;
}) {
  const [value, setValue] = useState(() => initial.join(", "));
  const change = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setValue(event.target.value),
    []
  );
  const blur = useCallback(() => {
    const tags = parseTags(value);
    if (tags.join(",") !== initial.join(",")) {
      onSave(tags);
    }
  }, [initial, onSave, value]);
  return (
    <PageRow
      htmlFor="account-tags"
      label="Tags"
      title="Separate tags with commas. Search for one with #tag."
    >
      <Input
        className="w-56"
        id="account-tags"
        onBlur={blur}
        onChange={change}
        placeholder="main, alt"
        value={value}
      />
    </PageRow>
  );
}

function CopySettingsMenu({
  account,
  sources,
  onCopy,
}: {
  account: AccountView;
  onCopy: (source: string, target: string) => void;
  sources: SettingsSource[];
}) {
  const others = sources.filter((source) => source.steamid !== account.steamid);
  // Steam Cloud only takes files for the account Steam is signed in to.
  const ready = account.is_autologin && others.length > 0;
  let hint: string | undefined;
  if (!account.is_autologin) {
    hint = "Sign in to this account first";
  } else if (others.length === 0) {
    hint = "No other account has CS2 settings on this PC";
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={!ready}
        render={
          <Button size="sm" title={hint} variant="outline">
            Copy settings from
            <ChevronDownGlyph size={12} />
          </Button>
        }
      />
      <DropdownMenuContent align="start" className="w-52">
        {others.map((source) => (
          <SourceItem
            key={source.steamid}
            label={source.label}
            onCopy={onCopy}
            source={source.steamid}
            target={account.steamid}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SourceItem({
  label,
  onCopy,
  source,
  target,
}: {
  label: string;
  onCopy: (source: string, target: string) => void;
  source: string;
  target: string;
}) {
  const copy = useCallback(
    () => onCopy(source, target),
    [onCopy, source, target]
  );
  return <DropdownMenuItem onClick={copy}>{label}</DropdownMenuItem>;
}

type Tri = "default" | "on" | "off";

function toTri(value: boolean | null): Tri {
  if (value === null) {
    return "default";
  }
  return value ? "on" : "off";
}

function fromTri(value: Tri): boolean | null {
  return value === "default" ? null : value === "on";
}

type TriKey = "always_invisible" | "mute_notifications" | "launch_cs2";

const TRI_ROWS: { key: TriKey; label: string }[] = [
  { key: "always_invisible", label: "Appear offline" },
  { key: "mute_notifications", label: "Mute notifications" },
  { key: "launch_cs2", label: "Launch CS2" },
];

function OverrideFields({
  account,
  onSave,
}: {
  account: AccountView;
  onSave: (steamid: string, patch: OverridePatch) => void;
}) {
  const [options, setOptions] = useState(account.cs2_launch_options ?? "");
  const save = useCallback(
    (patch: Partial<OverridePatch>) =>
      onSave(account.steamid, {
        always_invisible: account.always_invisible,
        cs2_launch_options: account.cs2_launch_options,
        launch_cs2: account.launch_cs2,
        mute_notifications: account.mute_notifications,
        ...patch,
      }),
    [account, onSave]
  );
  const changeOptions = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setOptions(event.target.value),
    []
  );
  const saveOptions = useCallback(() => {
    const next = options.trim() ? options : null;
    if (next !== account.cs2_launch_options) {
      save({ cs2_launch_options: next });
    }
  }, [account.cs2_launch_options, options, save]);

  return (
    <>
      {TRI_ROWS.map((row) => (
        <TriRow
          field={row.key}
          key={row.key}
          label={row.label}
          onSave={save}
          value={toTri(account[row.key])}
        />
      ))}
      <PageRow htmlFor="account-launch-options" label="CS2 launch options">
        <Input
          className="w-44 font-mono"
          id="account-launch-options"
          onBlur={saveOptions}
          onChange={changeOptions}
          placeholder="Same as Settings"
          value={options}
        />
      </PageRow>
    </>
  );
}

const TRI_OPTIONS: { id: Tri; label: string }[] = [
  { id: "default", label: "Default" },
  { id: "on", label: "On" },
  { id: "off", label: "Off" },
];

function TriRow({
  field,
  label,
  value,
  onSave,
}: {
  field: TriKey;
  label: string;
  onSave: (patch: Partial<OverridePatch>) => void;
  value: Tri;
}) {
  return (
    <PageRow label={label} title="Default follows Settings">
      <fieldset
        aria-label={label}
        className="flex rounded-md bg-secondary p-0.5"
      >
        {TRI_OPTIONS.map((option) => (
          <TriOption
            checked={value === option.id}
            field={field}
            key={option.id}
            label={option.label}
            onSave={onSave}
            value={option.id}
          />
        ))}
      </fieldset>
    </PageRow>
  );
}

function TriOption({
  checked,
  field,
  label,
  value,
  onSave,
}: {
  checked: boolean;
  field: TriKey;
  label: string;
  onSave: (patch: Partial<OverridePatch>) => void;
  value: Tri;
}) {
  const choose = useCallback(
    () => onSave({ [field]: fromTri(value) }),
    [field, onSave, value]
  );
  return (
    <button
      aria-pressed={checked}
      className={cn(
        "h-6 w-16 rounded-[5px] text-sm transition-colors duration-100",
        checked
          ? "bg-background text-foreground shadow-xs"
          : "text-muted-foreground hover:text-foreground"
      )}
      onClick={choose}
      type="button"
    >
      {label}
    </button>
  );
}

function PageMenu({
  account,
  actions,
  onClose,
  streamer,
}: {
  account: AccountView;
  actions: AccountRowActions;
  onClose: () => void;
  streamer: boolean;
}) {
  const exportable = isExportable(account);
  const steamids = useMemo(() => [account.steamid], [account.steamid]);
  const openProfile = useCallback(
    () => actions.onOpenProfile(account.steamid),
    [actions, account.steamid]
  );
  const copyLogin = useCallback(
    () => actions.onCopyUsername(account),
    [actions, account]
  );
  const copyToken = useCallback(
    () => actions.onCopyExport(steamids),
    [actions, steamids]
  );
  const saveToken = useCallback(
    () => actions.onExportFile(steamids),
    [actions, steamids]
  );
  const togglePin = useCallback(
    () => actions.onPin(steamids, !account.pinned),
    [actions, account.pinned, steamids]
  );
  const remove = useCallback(() => {
    onClose();
    actions.onRemove([account]);
  }, [actions, account, onClose]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label="More actions"
            size="icon-sm"
            title="More actions"
            variant="ghost"
          >
            <MoreGlyph size={16} />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={openProfile}>
          Open Steam profile
        </DropdownMenuItem>
        <DropdownMenuItem disabled={streamer} onClick={copyLogin}>
          Copy login
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!exportable} onClick={copyToken}>
          Copy token
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!exportable} onClick={saveToken}>
          Save token to file…
        </DropdownMenuItem>
        <DropdownMenuItem onClick={togglePin}>
          {account.pinned ? "Unpin" : "Pin to top"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={remove} variant="destructive">
          Remove account
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
