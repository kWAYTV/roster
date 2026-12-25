import { type MouseEvent, useCallback, useMemo } from "react";

import {
  COOLDOWN_PRESETS,
  formatRemaining,
  isCooldownActive,
} from "@/cooldown/cooldown";
import { isExportable } from "@/export/use-export";
import { type AccountView, visibleAccountName } from "@/roster/account";
import type { AccountRowActions } from "@/roster/account-row-actions";
import { jwtExpiryTooltip } from "@/roster/jwt-label";
import { formatLastUsed } from "@/roster/last-used";
import { CopyIcon } from "@/ui/icons/copy";
import { Button } from "@/ui/primitives/button";
import { IconAction } from "@/ui/widgets/icon-action";

import { Fact, Facts, Section } from "./pane";
import styles from "./workspace.module.css";

const DAY = 86_400;
const EXPIRY_FORMAT: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  year: "numeric",
};

interface AccountOverviewProps {
  account: AccountView;
  actions: AccountRowActions;
  now: number;
  streamer: boolean;
  warnJwtDays: number;
}

export function AccountOverview({
  account,
  actions,
  now,
  streamer,
  warnJwtDays,
}: AccountOverviewProps) {
  const steamids = useMemo(() => [account.steamid], [account.steamid]);
  const cooling = isCooldownActive(account.cooldown_until, now);
  const exportable = isExportable(account);
  const lastUsed = formatLastUsed(account.last_used, now) || "Never";

  const copyLogin = useCallback(() => {
    actions.onCopyUsername(account);
  }, [account, actions]);
  const copySteamId = useCallback(() => {
    actions.onCopySteamId(account);
  }, [account, actions]);
  const copyToken = useCallback(() => {
    actions.onCopyExport(steamids);
  }, [actions, steamids]);
  const saveToken = useCallback(() => {
    actions.onExportFile(steamids);
  }, [actions, steamids]);
  const reimport = useCallback(() => {
    actions.onReimport(account);
  }, [account, actions]);
  const remove = useCallback(() => {
    actions.onRemove([account]);
  }, [account, actions]);
  const startCooldown = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const seconds = Number(event.currentTarget.dataset.seconds);
      if (Number.isFinite(seconds)) {
        actions.onCooldown(steamids, seconds);
      }
    },
    [actions, steamids]
  );
  const customCooldown = useCallback(() => {
    actions.onCustomCooldown(steamids);
  }, [actions, steamids]);
  const clearCooldown = useCallback(() => {
    actions.onClearCooldown(steamids);
  }, [actions, steamids]);

  return (
    <>
      <Facts>
        {streamer ? null : (
          <Fact label="Login">
            <span className={`${styles.mono} truncate`}>
              {visibleAccountName(account)}
            </span>
            <CopyButton label="Copy login" onClick={copyLogin} />
          </Fact>
        )}
        {streamer ? null : (
          <Fact label="SteamID">
            <span className={`${styles.mono} truncate`}>{account.steamid}</span>
            <CopyButton label="Copy SteamID" onClick={copySteamId} />
          </Fact>
        )}
        <Fact
          label="Token"
          title={jwtExpiryTooltip(account.jwt_expires_in) || undefined}
        >
          <TokenState account={account} warnJwtDays={warnJwtDays} />
        </Fact>
        <Fact label="Last used">{lastUsed}</Fact>
        <Fact label="Cooldown">
          {cooling ? (
            <span className={`${styles.warn} tabular-nums`}>
              {formatRemaining(account.cooldown_until, now)} left
            </span>
          ) : (
            "None"
          )}
        </Fact>
      </Facts>

      <Section
        aside={
          cooling ? (
            <Button onClick={clearCooldown} size="xs" variant="ghost">
              Clear cooldown
            </Button>
          ) : null
        }
        title="Start a cooldown"
      >
        <div className="flex flex-wrap gap-1.5">
          {COOLDOWN_PRESETS.map((preset) => (
            <Button
              data-seconds={preset.seconds}
              key={preset.seconds}
              onClick={startCooldown}
              size="sm"
              variant="outline"
            >
              {preset.label}
            </Button>
          ))}
          <Button onClick={customCooldown} size="sm" variant="ghost">
            Custom…
          </Button>
        </div>
      </Section>

      <Section title="Token">
        <div className="flex flex-wrap gap-1.5">
          {exportable ? (
            <>
              <Button onClick={copyToken} size="sm" variant="outline">
                Copy token line
              </Button>
              <Button onClick={saveToken} size="sm" variant="outline">
                Save to file…
              </Button>
            </>
          ) : null}
          <Button onClick={reimport} size="sm" variant="outline">
            Re-import token…
          </Button>
        </div>
      </Section>

      <div className="mt-auto pt-2">
        <Button onClick={remove} size="sm" variant="destructive">
          Remove account
        </Button>
      </div>
    </>
  );
}

function TokenState({
  account,
  warnJwtDays,
}: {
  account: AccountView;
  warnJwtDays: number;
}) {
  if (!account.has_token) {
    return <span className={styles.danger}>Missing</span>;
  }
  const expiresIn = account.jwt_expires_in;
  if (expiresIn < 0) {
    return <span className={styles.danger}>Expired</span>;
  }
  if (expiresIn === 0) {
    return <span>Saved</span>;
  }
  const window = (warnJwtDays > 0 ? warnJwtDays : 7) * DAY;
  const at = new Date(Date.now() + expiresIn * 1000).toLocaleDateString(
    undefined,
    EXPIRY_FORMAT
  );
  return (
    <span className={expiresIn <= window ? styles.warn : undefined}>
      Expires {at}
    </span>
  );
}

function CopyButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <IconAction
      className="size-6 text-muted-foreground"
      icon={<CopyIcon />}
      iconSize={13}
      label={label}
      onClick={onClick}
      size="icon-xs"
      variant="ghost"
    />
  );
}
