import { cn } from "@/ui/primitives/cn";
import type { AccountView } from "./account";

/// Steam avatar, or initials when there is none. Streamer mode shows a number.
export function AccountAvatar({
  account,
  index,
  size,
  streamer,
  className,
}: {
  account: AccountView;
  className?: string;
  index: number;
  size: number;
  streamer: boolean;
}) {
  const style = { height: size, width: size };
  const shape = cn(
    "flex shrink-0 select-none items-center justify-center overflow-hidden rounded-md bg-secondary font-medium text-muted-foreground",
    size >= 40 ? "text-md" : "text-xs",
    className
  );
  if (streamer) {
    return (
      <span className={shape} style={style}>
        {index + 1}
      </span>
    );
  }
  if (account.avatar) {
    return (
      <img
        alt=""
        className={shape}
        decoding="async"
        height={size}
        src={account.avatar}
        style={style}
        width={size}
      />
    );
  }
  return (
    <span className={shape} style={style}>
      {account.initials}
    </span>
  );
}
