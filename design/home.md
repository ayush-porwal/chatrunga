# Home and the app shell

Spec for the first Ashwamat screen, written 2026-12-20, reworked the same day for a ChessBase-style shell. Comfortable density, dark theme. Tokens: [foundations.md](foundations.md), colours from `packages/tokens`. Prototype: `design/prototypes/home/` (`index.html` sidebar open, `collapsed.html`, `search.html`).

The window has no fixed size. Everything below fills the window; the content area scrolls. Checked at 1024 × 700, 1280 × 800, 1440 × 900 and 1920 × 1080. Smallest window 960 × 600.

## Shell

| Part                   | Size                                                      | Content                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar, open          | 232 × full height, `chrome`, right hairline `line-subtle` | Window controls and the hide-sidebar button (row 40). Brand row 44: knight mark 20, "Ashwamat" 15/24 600, search icon button last (⌘K). Then the places in three groups, the last two with a label: Home, Play, Analysis, Games; "Train": Repertoire, Puzzles; "Explore": Openings (the opening explorer, compass icon), Databases, Broadcasts. Account row 56 at the bottom: picture 28, name, "Synced just now" 12/16 `fg-subtle`, settings last. |
| Sidebar, closed (rail) | 52 (`--rail-w`) wide, under a full-width title bar        | Search first, then the same places as icons, sync and settings at the bottom. Groups are 12 apart; no lines between them.                                                                                                                                                                                                                                                                                                                           |
| Title bar              | 40 (`--titlebar-h`), `chrome`, bottom hairline            | Right of the open sidebar, or full width when it is closed (then it starts with the window controls and the show-sidebar button). Back, forward, the place you're in; then background work and coach at the right.                                                                                                                                                                                                                                  |
| Tab strip              | 36, below the title bar                                   | Only in document views (Analysis and the like), not on Home. Open documents and "+".                                                                                                                                                                                                                                                                                                                                                                |
| Content                | the rest, `canvas`, padding 24, scrolls                   | The screen. Content is capped at 1400 wide and centred; the scrollbar stays at the window edge.                                                                                                                                                                                                                                                                                                                                                     |

**Sidebar items:** 32 high, padding 0 8, icon 16 then name 13/20 12 apart, `radius-md`, 2 apart. Rest `fg-secondary` with `fg-muted` icons; hover and active `control` fill and `fg`. Group labels 12/16 `fg-subtle`, sentence case, 12 above each group.

**Rail items:** 36 × 36 buttons centred, `radius-md`, 16 px icons (stroke 1.75), 4 apart, groups 12 apart. Active: `control` fill, `fg`. Rest `fg-muted`. Tooltip: name and shortcut.

**Title bar items** are 28 high (icon buttons 28 × 28, `radius-md`, 16 px icons):

- **Place:** 14/20, weight 600, `fg`. On Home it reads "Home". In a document it is a path you can click ("Games › Rao – Mehta").
- **Background work:** text 12/16 `fg-muted` after the coach dots (48 × 8, foundations §7). Shows the job that is running ("Reviewing 2 of 5 games"); clicking it opens what it's working on. Hidden when nothing runs.
- **Coach:** icon button, graduation cap, tooltip "Coach ⌘J". Contextual actions for the current view sit before it, view settings last.

**Search** has no field in the title bar. It opens from the search icon (sidebar brand row, or first in the rail) or ⌘K.

## Home content

Two columns: main (fills) and side (between 300 and 400, 26% of the window), gap 24. Below 1180 window width the side panels move under the main column, side by side (each at least 280 wide). Every panel: `surface`, 1 px `line-subtle`, `radius-lg`. Panel header 44 high: title `base` 14/20 weight 600, padding 0 16, actions at the right edge (16 in).

### Main column

1. **Play** (its height follows the board):
   - Board at left, start position from your side, `radius-sm`. It grows with the window: between 232 and 320, 20% of the width or 34% of the height, whichever is smaller.
   - 24 gap, then a column at most 440 wide. Each field has its label (12/16 `fg-subtle`) above it, 6 apart; fields 12 apart:
     - the header row (title "Play", settings icon last);
     - opponent: a 36-high select with the opponent's picture (24), name 13/20 500, chevron;
     - colour: three-way switch (White, Random, Black), 32 high;
     - time: chips, 28 high, pill, Geist Mono 12/16, padding 0 12, gap 6, wrapping if needed: ∞, 2+1, 3+0, 5+0, 5+3, 15+10, a custom clock icon. Selected: `accent-soft` fill, `accent-fg`, 1 px `accent-line`. Others: 1 px `line-subtle`, `fg-secondary`;
     - Start game: 40 high (`--control-h-lg`), full width, `accent-solid`, `solid-fg`, 500.
   - When a game is in progress the column shows that game instead: players, clocks, Rejoin.
   - Incoming Lichess challenges show here only when there are some.
2. **Recent games** (all rows; the page scrolls):
   - Header: title, count pill (Geist Mono 11/16, `control` fill, padding 0 6), search and filter icon buttons.
   - Rows 56 high (two lines of 20 need more than `--row-list`), padding 0 12 0 16, hairline between rows, columns 16 apart. Columns:
     - position 40 × 40 (`radius-sm`);
     - players (120 to 180 wide): two lines (White above Black), each a 6 px side dot, name 13/20; you in `fg`, the opponent in `fg-secondary`;
     - score: two lines, Geist Mono 13/20, the winner `fg`, the loser `fg-subtle`, ½ for draws;
     - opening and details: two lines 12/20, opening `fg-secondary`, then "time control · date · source" `fg-subtle`;
     - review sign, a 32 × 32 button, `radius-md`. Not reviewed: a dashed board outline (15 × 15 with its centre lines, `fg-subtle`, 1 px `line-subtle` border) and a 14 px "+" badge at the bottom right; clicking it reviews the game. Reviewed: the game's fingerprint (foundations §8: 8 × 8 dots, radius by how busy each square was) in `accent` on `accent-soft`; clicking it opens the review;
     - ⋯ menu at `fg-subtle`, always shown.

### Side column

3. **Today** (fixed): two rows, each a 96 board, then 12 gap and a text column:
   - repertoire due: label with book icon 12/16 `fg-subtle`, name 13/20 500, "4 positions due" 12/16 `fg-muted`, Review button 28 high;
   - puzzle of the day: same pattern, "White to move", "Rating 1487", Solve.
4. **From your games** (fixed): up to three findings the coach made from recent games. Each is one sentence 13/20 `fg-secondary` and one link 12/16 `accent` to the games or practice behind it. Padding 12 16, hairline between.
5. **Live**: rows 52 high, event tile 32 (initials on `surface-raised`, `radius-sm`), event name 13/20 500 (truncated), "Round 9 · Classical" 12/16 `fg-muted` with a 6 px `danger` live dot. Header action "See all".

## Search (⌘K)

Opens from the search icon or ⌘K anywhere. 640 wide (64 less than the window at most), top 80 (10% of the height at most), `surface-raised`, 1 px `line`, `radius-xl`, shadow `overlay` with a scrim.

- Input row 48: search icon 16, text 15/24, Esc key hint.
- Results grouped (Actions, Games, Players, Openings and repertoire, Broadcasts), group label 12/16 `fg-subtle` padding 8 12 4. Rows 40: icon 16 in a 28 tile, title 13/20, detail 12/16 `fg-subtle`, `radius-sm`, the focused row `control` fill.
- The first row is always "Search games for …".
- From a board it also offers "Games with this position" and "This position in my repertoire".
- Footer 32: key hints (↑↓ to move, ↵ to open, Tab to narrow to a group), 11/16 `fg-subtle`.
- Each source adds its results as they come; typing is never blocked.
