import {
  type ChangeEvent,
  type ReactNode,
  type RefObject,
  useCallback,
} from "react";

import { GearGlyph, PlusGlyph, SearchGlyph, XGlyph } from "@/ui/glyphs";
import { Button } from "@/ui/primitives/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/primitives/dropdown-menu";

interface HeaderProps {
  clipboardImport: ReactNode;
  onOpenBuy: () => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
  onQueryChange: (query: string) => void;
  query: string;
  searchRef: RefObject<HTMLInputElement | null>;
  showSearch: boolean;
}

export function Header({
  clipboardImport,
  onOpenBuy,
  onOpenImport,
  onOpenSettings,
  onQueryChange,
  query,
  searchRef,
  showSearch,
}: HeaderProps) {
  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => onQueryChange(event.target.value),
    [onQueryChange]
  );
  const clear = useCallback(() => {
    onQueryChange("");
    searchRef.current?.focus();
  }, [onQueryChange, searchRef]);

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 px-3">
      {showSearch ? (
        <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md bg-secondary px-2.5 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/60">
          <SearchGlyph className="shrink-0" size={15} />
          <input
            aria-label="Search accounts"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
            onChange={handleChange}
            placeholder="Search"
            ref={searchRef}
            spellCheck={false}
            value={query}
          />
          {query ? (
            <button
              aria-label="Clear search"
              className="flex size-5 items-center justify-center rounded hover:text-foreground"
              onClick={clear}
              type="button"
            >
              <XGlyph size={13} />
            </button>
          ) : null}
        </label>
      ) : (
        <span className="flex-1 font-semibold text-md">Roster</span>
      )}
      {clipboardImport}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button size="sm" variant="outline">
              <PlusGlyph size={14} />
              Add
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={onOpenImport}>
            Import accounts…
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onOpenBuy}>Buy accounts…</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        aria-label="Settings"
        onClick={onOpenSettings}
        size="icon-sm"
        title="Settings"
        variant="ghost"
      >
        <GearGlyph size={16} />
      </Button>
    </header>
  );
}
