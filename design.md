# Design — Roster

Locked design system for this app. Dense desktop utility — not a landing page.

## Genre
modern-minimal (dark utility register)

## Macrostructure family
- App pages: Workbench — dense list, quiet chrome, no enrichment

## Theme
Cursor zinc — zero-chroma solids. No cool/blue paper, no tinted shadows.

Dark (default):

- `--color-paper`   oklch(0.21 0 0)    /* #181818 — Cursor editor bg */
- `--color-paper-2` oklch(0.24 0 0)
- `--color-ink`     oklch(0.93 0 0)
- `--color-ink-2`   oklch(0.64 0 0)
- `--color-rule`    oklch(0.31 0 0)    /* #2b2b2b */
- `--color-accent`  oklch(0.93 0 0)   /* near-ink fill for primary actions */
- `--color-focus`   oklch(0.78 0 0)   /* gray ring only */

Light is the inverted sibling (near-white paper, charcoal ink). Same radii, same type, same CTA voice. Same hue: 0. Same chroma: 0.

Surfaces are opaque tokens. No blue, indigo, or cool-slate mixes in chrome.

## Typography
System stacks only (Tauri CSP — no remote fonts).

- Display / body: Segoe UI Variable / Segoe UI / system-ui
- Mono: Cascadia Mono / Consolas (login names, version, codes only — never all-caps chrome)
- Display tracking: normal to `-0.01em` on titles
- No uppercase mono labels, no tracked wordmarks, no section kickers

## Spacing
4-point scale via existing `--spacing` / `--space-*`. Dense: row padding ~6–8px, toolbar ~40px.

## Motion
- `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`
- Hover/press only; at most one quiet opacity enter (no blur, no multi-direction fly-ins)
- Reduced-motion: opacity only ≤150ms

## Unslop polish (2026-10)
Light pass over locked Cursor zinc. Quiet chrome, presence dots as signature, no hue gradients/glows/emoji chrome. Spacing on 4px grid; weights 400–500; micro type ≥11px.

## Density pass (2026-11)
The window is 460×500, below every Tailwind `sm`/`md` breakpoint. Primitives use
fixed desktop sizes (dialog 340/400/440, sheet 340, alert 320/360), never
breakpoint-gated ones. Type scale is fixed px in `@theme`: 11 / 11.5 / 12 / 13 / 15. Body and menus are 12px.

- Toolbar 40px: wordmark · mono count · permanent filter field (Ctrl F keycap) · icon actions
- Rows 40px: 26px avatar (6px radius) · name + login lines · one trailing slot.
  The slot shows quiet mono meta (cooldown drain, token state, last used) and
  crossfades to actions (cooldown, sign in) on hover, focus or selection.
- No bordered chips in rows. Tone carries state: warn = cooldown / expiring, danger = expired / missing.
- Menus: 28px items, 12px, muted icons, 8px radius, hairline border.
- Footer 26px: status line · Steam dot · GitHub · mono version.

## Compact navigator (2026-12)
The window is 460×640 (min 380×480), resizable, one column. The account list
fills it; everything else is a page that replaces the list, with a back arrow.

- Plain click on a row opens the account page; Enter or the row arrow signs in; Ctrl+click selects.
- While accounts are selected, a 40px bar under the list shows the count, Clear and Actions (the bulk page).
- Account page tabs: Overview, Set up, CS2, Notes, Sign-in. Notes and sign-in choices save as you edit.
- Set up runs the chosen steps (Workshop, friends, loadout) over one sign-in per account. Removing friends always asks first.
- Settings, Activity (session log) and Buy are pages too. The route lives in the URL hash; Esc goes back to the list.
- Pages open with a 140ms ease-out fade and 8px slide; going back is instant. Reduced motion drops the slide.
- Footer: status line, Steam state, Activity toggle, GitHub, version.

## Microinteractions stance
- Silent chrome: feedback lives in the footer status line (errors linger; click to dismiss)
- Scale on press `0.97` for buttons
- No glow, no glass blur stacks, no background patterns

## CTA voice
- Primary: filled near-ink (dark) / filled charcoal (light), 6px radius
- Secondary: ghost / hairline outline
- Icon buttons: ghost, quiet

## App chrome rules
- Toolbar: plain title + count + icon actions. No mark glow, no segmented wells.
- Rows: avatar · two-line info · trailing meta/actions slot. No leading CTA column, no left accent stripe, no action wells, no filled button per row.
- Badges: small, sentence case or as-data, hairline border — not UPPERCASE mono chips.
- List: flat stack with hairline dividers OR 1px gap — no card-in-card.
- Selection: a bar under the list opens the bulk page. No overlay dock, no toolbar menu.
- No decorative grids, sheens, or multi-layer hard shadows.
- Presence: online is a gray/white solid; in-game stays green (semantic). No blue status.

## What pages MUST share
- Dark default appearance
- Zero-chroma zinc palette + gray focus
- System font stacks
- Compact row density

## What pages MAY differ on
- Dialog content structure only
