import {
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useCallback,
  useMemo,
} from "react";
import {
  CheckGlyph,
  ChevronRightGlyph,
  PinGlyph,
  SpinnerGlyph,
} from "@/ui/glyphs";
import { Button } from "@/ui/primitives/button";
import { cn } from "@/ui/primitives/cn";
import { ContextMenu, ContextMenuTrigger } from "@/ui/primitives/context-menu";
import type { AccountStatus } from "../status/status";
import { StatusDot } from "../status/status-dot";
import { type AccountView, visibleAccountName } from "./account";
import { AccountAvatar } from "./account-avatar";
import { AccountContextMenu } from "./account-context-menu";
import type { AccountRowActions } from "./account-row-actions";
import { type RowTone, rowStatus } from "./row-status";

const STREAMER_MASK = "•••••";

const TONE: Record<RowTone, string> = {
  danger: "text-destructive",
  good: "text-good",
  muted: "text-muted-foreground",
  warn: "text-warn",
};

interface AccountRowProps {
  account: AccountView;
  actions: AccountRowActions;
  busy: boolean;
  index: number;
  /** Clock in Unix seconds, ticked by the shell. */
  now: number;
  selected: boolean;
  /** Some row is selected, so clicks toggle selection. */
  selecting: boolean;
  /** Current multi-selection; the context menu acts on it when this row is in it. */
  selection: AccountView[];
  status?: AccountStatus;
  streamer: boolean;
  warnJwtDays: number;
}

function AccountRowView({
  account,
  actions,
  busy,
  index,
  now,
  selected,
  selecting,
  selection,
  status,
  streamer,
  warnJwtDays,
}: AccountRowProps) {
  const { onOpen, onSelect, onSignIn } = actions;
  const name = streamer ? `Account ${index + 1}` : account.display_name;
  const login = streamer ? STREAMER_MASK : visibleAccountName(account);
  const note = streamer ? "" : account.note.trim();
  const tags = streamer ? [] : account.tags;
  const fact = rowStatus(account, status, now, warnJwtDays);

  const targets = useMemo(
    () => (selected && selection.length > 1 ? selection : [account]),
    [account, selected, selection]
  );

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || selecting) {
        onSelect(account, true);
        return;
      }
      onOpen(account);
    },
    [account, onOpen, onSelect, selecting]
  );

  const handleDoubleClick = useCallback(() => {
    if (!selecting) {
      onSignIn(account.steamid);
    }
  }, [account.steamid, onSignIn, selecting]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === "Enter") {
        event.preventDefault();
        onSignIn(account.steamid);
      } else if (event.key === " ") {
        event.preventDefault();
        onSelect(account, true);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onOpen(account);
      }
    },
    [account, onOpen, onSelect, onSignIn]
  );

  const handleSignIn = useCallback(() => {
    onSignIn(account.steamid);
  }, [account.steamid, onSignIn]);

  // Right-click keeps a selection the row is in; otherwise it acts on this row.
  const handleMenuOpenChange = useCallback(
    (open: boolean) => {
      if (open && selecting && !selected) {
        onSelect(account, true);
      }
    },
    [account, onSelect, selected, selecting]
  );

  return (
    <ContextMenu onOpenChange={handleMenuOpenChange}>
      <ContextMenuTrigger
        render={
          <div
            className={cn(
              "group relative flex h-[52px] items-center gap-3 rounded-lg pr-2 pl-2.5 transition-colors duration-100",
              selected ? "bg-selected" : "hover:bg-accent",
              "has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-ring/60"
            )}
            data-row={account.steamid}
          />
        }
      >
        <div className="relative shrink-0">
          {selected ? (
            <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <CheckGlyph size={16} strokeWidth={2.25} />
            </span>
          ) : (
            <AccountAvatar
              account={account}
              index={index}
              size={32}
              streamer={streamer}
            />
          )}
          <StatusDot status={status} />
        </div>

        {/* The whole row is this button; the Sign in button sits above it. */}
        <button
          aria-label={`${name}, open account`}
          className="absolute inset-0 rounded-lg outline-none"
          onClick={handleClick}
          onDoubleClick={handleDoubleClick}
          onKeyDown={handleKeyDown}
          type="button"
        />

        <div className="pointer-events-none min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-medium text-base text-foreground">
              {name}
            </span>
            {account.pinned ? (
              <PinGlyph
                aria-label="Pinned"
                className="shrink-0 text-muted-foreground"
                size={12}
              />
            ) : null}
          </div>
          <div className="flex min-w-0 items-center gap-2 text-muted-foreground text-sm">
            <span className="shrink-0">{login}</span>
            {tags.map((tag) => (
              <span className="shrink-0" key={tag}>
                #{tag}
              </span>
            ))}
            {note ? <span className="truncate">{note}</span> : null}
          </div>
        </div>

        <div className="relative flex h-8 w-[118px] shrink-0 items-center justify-end">
          {busy ? (
            <span className="flex items-center gap-1.5 text-muted-foreground text-sm">
              <SpinnerGlyph size={14} />
              Signing in
            </span>
          ) : (
            <>
              <span
                className={cn(
                  "pointer-events-none truncate text-right text-sm transition-opacity duration-100",
                  !selecting && "group-hover:opacity-0",
                  fact ? TONE[fact.tone] : ""
                )}
                title={fact?.tooltip}
              >
                {fact?.label}
              </span>
              {selecting ? null : (
                <Button
                  className="absolute right-0 opacity-0 transition-opacity duration-100 focus-visible:opacity-100 group-hover:opacity-100"
                  onClick={handleSignIn}
                  size="sm"
                  tabIndex={-1}
                >
                  Sign in
                </Button>
              )}
            </>
          )}
        </div>
        <ChevronRightGlyph
          className="pointer-events-none shrink-0 text-muted-foreground/60"
          size={14}
        />
      </ContextMenuTrigger>
      <AccountContextMenu
        account={account}
        actions={actions}
        index={index}
        streamer={streamer}
        targets={targets}
      />
    </ContextMenu>
  );
}

export const AccountRow = memo(AccountRowView);
