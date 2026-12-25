import { type ReactNode, useEffect } from "react";

import { ChevronLeftGlyph } from "@/ui/glyphs";
import { Button } from "@/ui/primitives/button";

const OPEN_POPUP =
  "[data-slot$='menu-content'],[data-slot='select-content'],[role='dialog']";

/// A full-window view over the account list: Back or Escape returns to it.
/// Unlike a dialog, anything it opens is the only popup on screen.
export function PageView({
  label,
  onBack,
  actions,
  children,
}: {
  actions?: ReactNode;
  children: ReactNode;
  /** Names the view for screen readers. */
  label: string;
  onBack: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }
      const { target } = event;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
      if (typing) {
        target.blur();
        return;
      }
      if (!document.querySelector(OPEN_POPUP)) {
        onBack();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);

  return (
    <section
      aria-label={label}
      className="slide-in-from-right-3 fade-in-0 absolute inset-0 z-10 flex animate-in flex-col bg-background duration-150 ease-out"
    >
      <div className="flex h-12 shrink-0 items-center gap-1 px-2">
        <Button onClick={onBack} size="sm" variant="ghost">
          <ChevronLeftGlyph size={15} />
          Accounts
        </Button>
        <span className="flex-1" />
        {actions}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">{children}</div>
    </section>
  );
}

export function PageSection({
  title,
  children,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    <section className="mt-6 flex flex-col gap-1 first:mt-1">
      <h3 className="pb-1 font-medium text-muted-foreground text-sm">
        {title}
      </h3>
      {children}
    </section>
  );
}

/// Label on the left, its control on the right.
export function PageRow({
  label,
  htmlFor,
  title,
  children,
}: {
  children: ReactNode;
  htmlFor?: string;
  label: ReactNode;
  title?: string;
}) {
  return (
    <div
      className="flex min-h-9 items-center justify-between gap-4 text-base"
      title={title}
    >
      {htmlFor ? (
        <label className="min-w-0 flex-1 cursor-pointer" htmlFor={htmlFor}>
          {label}
        </label>
      ) : (
        <span className="min-w-0 flex-1">{label}</span>
      )}
      <div className="flex min-w-0 shrink-0 items-center gap-1.5">
        {children}
      </div>
    </div>
  );
}
