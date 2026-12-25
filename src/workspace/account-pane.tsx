import { type ReactNode, useCallback } from "react";

import { AccountCs2 } from "@/cs2/account-cs2";
import type { OverridePatch } from "@/platform/invoke";
import type { AccountView } from "@/roster/account";
import type { AccountRowActions } from "@/roster/account-row-actions";
import type { AccountStatus } from "@/status/status";
import { ArrowRightIcon } from "@/ui/icons/arrow-right";
import { BanIcon } from "@/ui/icons/ban";
import { PinIcon } from "@/ui/icons/pin";
import { UserIcon } from "@/ui/icons/user";
import { Tabs, TabsList, TabsTrigger } from "@/ui/primitives/tabs";
import { IconAction } from "@/ui/widgets/icon-action";
import { SpinningLoader } from "@/ui/widgets/spinning-loader";

import { AccountNotes } from "./account-notes";
import { AccountOverview } from "./account-overview";
import { AccountSignIn } from "./account-sign-in";
import { PaneHead } from "./pane";
import { SetupSteps } from "./setup-steps";
import type { AccountTab } from "./workspace";
import styles from "./workspace.module.css";

const AVATAR_SIZE = 44;
const TAB_LABELS: Record<AccountTab, string> = {
  cs2: "CS2",
  notes: "Notes",
  overview: "Overview",
  setup: "Set up",
  "sign-in": "Sign-in",
};
const TAB_ORDER: AccountTab[] = [
  "overview",
  "setup",
  "cs2",
  "notes",
  "sign-in",
];

export interface AccountEdits {
  onSaveNote: (steamid: string, note: string) => void;
  onSaveOverrides: (steamid: string, patch: OverridePatch) => void;
  onSaveTags: (steamid: string, tags: string[]) => void;
}

interface AccountPaneProps {
  account: AccountView;
  actions: AccountRowActions;
  busy: boolean;
  edits: AccountEdits;
  index: number;
  now: number;
  onTab: (tab: AccountTab) => void;
  status?: AccountStatus;
  streamer: boolean;
  tab: AccountTab;
  warnJwtDays: number;
}

export function AccountPane({
  account,
  actions,
  busy,
  edits,
  index,
  now,
  onTab,
  status,
  streamer,
  tab,
  warnJwtDays,
}: AccountPaneProps) {
  const { onSignIn, onTogglePin, onOpenProfile } = actions;
  const name = streamer ? `Account ${index + 1}` : account.display_name;

  const signIn = useCallback(() => {
    onSignIn(account.steamid);
  }, [account.steamid, onSignIn]);
  const signInInvisible = useCallback(() => {
    onSignIn(account.steamid, true);
  }, [account.steamid, onSignIn]);
  const togglePin = useCallback(() => {
    onTogglePin(account);
  }, [account, onTogglePin]);
  const openProfile = useCallback(() => {
    onOpenProfile(account.steamid);
  }, [account.steamid, onOpenProfile]);

  const handleTab = useCallback(
    (value: unknown) => {
      if (TAB_ORDER.includes(value as AccountTab)) {
        onTab(value as AccountTab);
      }
    },
    [onTab]
  );

  return (
    <Tabs
      className="min-h-0 flex-1 gap-0"
      onValueChange={handleTab}
      value={tab}
    >
      <PaneHead
        actions={
          <>
            <IconAction
              icon={<PinIcon />}
              label={account.pinned ? "Unpin" : "Pin to top"}
              onClick={togglePin}
              size="icon-sm"
              variant={account.pinned ? "secondary" : "ghost"}
            />
            <IconAction
              icon={<UserIcon />}
              label="Open Steam profile"
              onClick={openProfile}
              size="icon-sm"
              variant="ghost"
            />
            <IconAction
              disabled={busy}
              icon={<BanIcon />}
              label="Sign in invisible"
              onClick={signInInvisible}
              size="icon-sm"
              variant="ghost"
            />
            <IconAction
              className="ml-1 min-w-24"
              disabled={busy}
              icon={busy ? <SpinningLoader size={14} /> : <ArrowRightIcon />}
              iconSize={14}
              label="Sign in"
              onClick={signIn}
              size="sm"
            >
              Sign in
            </IconAction>
          </>
        }
        leading={<Avatar account={account} index={index} streamer={streamer} />}
        subtitle={<Presence signedIn={account.is_autologin} status={status} />}
        title={name}
      />
      <TabsList
        className={`${styles.tabs} h-9 w-full justify-start`}
        variant="line"
      >
        {TAB_ORDER.map((id) => (
          <TabsTrigger className="flex-none px-2 text-sm" key={id} value={id}>
            {TAB_LABELS[id]}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabBody active={tab === "overview"}>
        <AccountOverview
          account={account}
          actions={actions}
          now={now}
          streamer={streamer}
          warnJwtDays={warnJwtDays}
        />
      </TabBody>
      <TabBody active={tab === "setup"}>
        <SetupSteps
          key={account.steamid}
          label="Set up account"
          onSignIn={signIn}
          steamids={[account.steamid]}
        />
      </TabBody>
      <TabBody active={tab === "cs2"}>
        <AccountCs2 account={account} />
      </TabBody>
      <TabBody active={tab === "notes"}>
        <AccountNotes account={account} edits={edits} key={account.steamid} />
      </TabBody>
      <TabBody active={tab === "sign-in"}>
        <AccountSignIn account={account} edits={edits} key={account.steamid} />
      </TabBody>
    </Tabs>
  );
}

/// Only the open tab renders: the others would fetch and hold state for nothing.
function TabBody({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  return active ? <div className={styles.body}>{children}</div> : null;
}

function Presence({
  status,
  signedIn,
}: {
  signedIn: boolean;
  status?: AccountStatus;
}) {
  const inGame = status?.state === "in-game";
  let label = "Offline";
  if (inGame) {
    label = status?.game ? `Playing ${status.game}` : "In game";
  } else if (status?.state === "online") {
    label = "Online";
  }
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <span
        aria-hidden="true"
        className="size-1.5 rounded-full"
        style={{ background: presenceColor(status) }}
      />
      {label}
      {signedIn ? (
        <span
          className="ml-2.5"
          title="Steam signs in to this account on this PC"
        >
          Signed in here
        </span>
      ) : null}
    </span>
  );
}

function Avatar({
  account,
  index,
  streamer,
}: {
  account: AccountView;
  index: number;
  streamer: boolean;
}) {
  let content: ReactNode = account.initials;
  if (streamer) {
    content = index + 1;
  } else if (account.avatar) {
    content = (
      <img
        alt=""
        className="size-full object-cover"
        height={AVATAR_SIZE}
        src={account.avatar}
        width={AVATAR_SIZE}
      />
    );
  }
  return (
    <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-muted font-medium text-muted-foreground text-sm shadow-[inset_0_0_0_1px_var(--border)]">
      {content}
    </div>
  );
}

function presenceColor(status?: AccountStatus): string {
  if (status?.state === "in-game") {
    return "var(--presence-ingame)";
  }
  if (status?.state === "online") {
    return "var(--foreground)";
  }
  return "var(--presence-offline)";
}
