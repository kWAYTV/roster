# Design — Roster

Locked design system for this app. A small desktop utility, 460×500 and not
resizable. Every view fits that window; no Tailwind breakpoints.

## Theme
Slate with a faint blue cast and one Steam blue. Tokens live in `src/index.css`.

Dark (default):

- `--background` oklch(0.185 0.008 255), `--card` 0.215, `--popover` 0.235
- `--primary` oklch(0.64 0.16 250): the only accent, used for the main action,
  selection checks, switches and focus rings
- `--selected` oklch(0.29 0.05 252): selected rows and the selection bar
- `--good` (in game, signed in), `--warn` (cooldown, token expiring),
  `--destructive` (token missing or expired). Color only carries meaning.

Light is the same set with lighter surfaces.

## Typography
System stacks only (Tauri CSP, no remote fonts). Segoe UI Variable Text.
Fixed scale in `@theme`: xs 11, sm 12, base 13, md 14, lg 16. Body is 13px.
Monospace only for SteamIDs, launch options and the token format hint.

## Motion
- Pages slide in 150ms ease-out; dialogs fade and zoom from 95%.
- Buttons scale to 0.97 on press. Row actions crossfade in 100ms.
- No glows, gradients, pulsing dots or decorative icons.

## Layout
- Header 48px: search (or the title before any account exists), Import copied
  when the clipboard has tokens, Add menu (Import accounts, Buy accounts), Settings.
- Filter bar 36px: All, Ready, Cooldown, Needs a token (empty tabs hidden) and
  Sort. Filter and sort live in the URL hash. While accounts are selected, the
  selection bar takes the same 36px: count, Set up, Cooldown, More.
- List: flat, no groups. Rows 52px: 32px avatar with presence dot, name and pin,
  login with #tags and note, one fact on the right, chevron cue.
  The fact is the first that applies: no token, token expired, cooldown, token
  expiring, in game, signed in, last used.
  On hover the fact crossfades to a filled Sign in button in the same reserved
  slot. While selecting, the fact stays and clicks toggle selection.
- Row input: click opens the account page; double-click or Enter signs in;
  Ctrl/Shift-click or Space selects; right-click opens the menu.
- Footer 28px: status line, Steam open/closed, Activity.

## Pages, not stacked dialogs
The account page and Settings are full-window views over the list
(`src/ui/page-view.tsx`): back button, Escape returns, scrolling body of
`PageSection`s with `PageRow`s (label left, control right). No row borders.
Anything they open is the only popup on screen, so dialogs never nest. Set up's
loadout Edit closes Set up before opening the loadout editor.

Dialogs (Import, Buy, Set up, Loadout, Cooldown, Activity, Confirm): opaque
popover surface, 70% black backdrop, buttons bottom right with no footer rule.

## Menus
Text-only items, plain words. Single account: Sign in, Sign in invisible,
Set up…, Cooldown, Pin, Copy (login, SteamID, token), Save token to file…,
Open Steam profile, Remove. Several accounts get the bulk versions.

## CTA voice
- One filled primary per view: Sign in on hover or on the account page,
  the run button in dialogs.
- Secondary: outline. Icon buttons and inline actions: ghost.
- Destructive actions use the destructive variant and name what they remove.
