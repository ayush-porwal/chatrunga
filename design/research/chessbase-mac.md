# ChessBase for Mac: layout patterns and features to adopt

Written 19 December 2026. A read-only UX consult; nothing in the app or the repo was changed apart from this file.

## Sources and confidence

- **Six screenshots** from the user (game view, imported game with clocks and evals, database games list with and without the sidebar, search results, Setup Position).
- **The installed app, version 1.0.7 (8)**, inspected read-only at `/Applications/ChessBase.app`: `Info.plist`, the bundled handbook (24 pages, English and German), the English strings tables and the asset catalogue. The app was not launched.
- **The web:** ChessBase's own posts ([announcement](https://en.chessbase.com/post/chessbase-for-mac), [preview](https://en.chessbase.com/post/chessbase-finally-on-mac), [Ask ChessBase](https://en.chessbase.com/post/ask-chessbase-on-the-mac), [reactions](https://en.chessbase.com/post/chessbase-for-mac-people-are-loving-it)).

What that means for confidence:

- Layout claims come from the screenshots, so they cover the dark appearance only and six screens. Preparation, Repertoire, Coach, Puzzles, Videos, Magazines, Shop and Settings are described from the handbook, not seen.
- Feature claims come from the handbook, which matches the screenshots wherever both cover the same thing.
- Two of the strings tables are carried over from the Windows program and name features the Mac app may not have. I did not count anything that appears only there.
- I found no independent review. Every web source is ChessBase's own marketing.

Facts worth knowing: released 13 November 2026; native app, macOS 15 or later; sold only as a subscription (€9.95 a month or €99.95 a year) and it needs a sign-in and a weekly licence check; ships Fritz 21; 24 interface languages; opens `.cbh`, `.2cbh`, `.cbv`, `.cbz`, `.ctg` and PGN.

---

## 1. Layout patterns

### 1.1 The shell

**Four columns, one window.** Left to right in the game view: sidebar (about 14% of the width), board column (about 42%), game column (about 22%), AI column (about 22%). The sidebar and the AI column can each be hidden, and the dividers between the rest can be dragged. It works because every column has one job and none of them floats or overlaps.

**Sidebar.**

- A wordmark row at the top with a magnifier that opens Quick Open.
- Three labelled groups: Analyze (Analysis, Preparation, Repertoire, Games), Train (Videos, Magazines, Coach, Puzzles) and Databases. Group titles collapse, and the state is remembered.
- The Databases group lists actual databases: a colour square, the name, a right-aligned game count ("1,1M", "7"), a "+" on the group row, and "Show less / Show more". A collapsed Cloud group shows only its count.
- Shop and account sit at the bottom as two card rows (icon, title, one-line status, chevron). The version number is the last line.
- **Two selection levels.** The current section gets a solid accent fill. The place you came from gets a neutral grey fill: with a game from the "Imported" database open, "Imported" is grey while nothing is red. This answers "where am I, and where did this come from" without a breadcrumb.
- Status messages (offline, update ready) appear as cards at the bottom of the sidebar, not as banners over content.

**Title bar.** One row: traffic lights, sidebar toggle, a round back button, then the title in bold. The title is the place you would go back to ("Search Games", "Imported", the database's name), so back button and title read as one unit. Actions sit at the right end in glass capsules, grouped by kind: view tools (Ask ChessBase, edit game data, tactical analysis), then share (with a menu), then add to repertoire. The set changes per section: a database shows Ask, search and download; the Analysis board adds new game and set up position.

**Document tabs.** A second row under the title bar, over the content only (never over the sidebar). Tabs are equal-width pills with a "+" at the right. A tab title is the players in normal weight followed by the event in dimmer text. Each tab keeps its own section, database, game and search, and tabs are restored on launch. The row hides itself while there is one tab.

**Right-hand AI column ("Ask ChessBase").**

- It is a column of the window, not an overlay, and it stays open across every section until closed.
- Header: title, then history, new chat and close.
- Empty state: two sentences on what it can do, then four suggested questions as full-width cards. The suggestions change with context: the game view offers plans and "how sharp is this opening"; a database offers "which lines of my repertoire score badly".
- Footer, bottom up: model picker and a usage readout ("31% used"), the input, and a one-line data-privacy disclosure.
- It always refers to a board. Where the section has none, it says which board it will use and offers a button to go there.
- It pauses itself in online play, puzzles and coaching sessions so it cannot answer for you.

Why the shell works: navigation, document and assistant never compete for the same space, and the two outer columns can go away when you want the board large.

### 1.2 Panel structure and collapsible sections

**The game column is a stack of collapsible sections.** Under a three-way switch (Overview, Reference, Notation) the Overview holds: a game header, then Notation, LiveBook, Top games and Let's Check. Each section header is one row: a chevron, a bold title, and that section's own controls at the right end.

- Notation header: fold all variations, a layout switch, an annotations switch, then the cog.
- Top games header: the active filter profile ("Default") and the source ("Reference").
- Let's Check header: an on/off switch, then the cog.
- The cog is last wherever there is one, which matches our rule.

Collapsed sections cost one row each, so the notation takes whatever is left. A drag handle at the bottom of the column sizes the evaluation graph; double-click resets it.

**The board column is three fixed strips.** Board with the eval bar on its left; a control bar; an engine block.

- Control bar, left to right: the name of the list the game came from with previous/next-game arrows; the five move buttons in the centre; then flip, "search games with this position" and save/edit.
- Engine header, left to right: collapse chevron, engine name (click to switch), lock position, show threat, add engine, a chip with cores and hash, the on/off switch, the cog.

**The source strip is the best small idea in the app.** Because the control bar names the list and offers previous/next (also on a shortcut), you can walk through a tournament, a search result or your own recent games without returning to the list.

### 1.3 Notation styling

- **Paragraph notation with figurines.** Moves run on as text; the main line is semibold white.
- **Inline engine evals and clocks** (the imported-game screenshot). After each main-line move: the eval in small grey monospace inside square brackets, then the clock in small amber monospace. Both are about two-thirds the size of the move. The move stays the loudest thing on the line, and the two annotations differ in colour so you can tell them apart without reading them.
- **Marks colour the move itself.** A mistake is red, a dubious move is amber, with the "?" or "?!" attached. No separate badge.
- **Variations are indented blocks** with their own fold chevron in the left gutter, in regular weight. The main line resumes at full weight after each block, so it reads as a spine with ribs.
- **A context line above the moves**: opening name, then the time control in italics.
- **An annotation bar pinned under the notation**: one-click `!`, `?`, `!!`, `??`, `!?`, `?!`, then comment, position symbols, promote and delete, with an overflow arrow. Which buttons it shows is configurable.
- The clock display has three modes (time left, time used, hidden), and the Notation header's menu can hide comments or variations.

Why it works: all the per-move data lives where the move is, so the eye never jumps to a second column. Why we should not copy it whole: see section 3.

### 1.4 Toolbars, tables, the board-preview pairing, dialogs

**Toolbars.** Three levels, each with a fixed place: window actions in the title bar; list tools in a row above the list (search field, "Databases 1 of 4", "Filters", and at the right "Saved searches" and history); section tools in the section header. Nothing is duplicated across levels except Save (see "avoid").

**Filter chips and a status line.** Active filters show as removable chips under the search row with "Clear all" at the right. Under that, one line states the result honestly ("showing first 5 000 of about 1 082 949") with the bulk actions and a result-limit menu. Results update as you type.

**Tables.**

- Columns: number, White, Elo, Black, Elo, score, moves, ECO, tournament. A flag precedes each name.
- About 40 rows are visible at once. Rows are single-line, with faint zebra striping and no row borders. Numbers are grey and tabular; names are white.
- The score column is coloured: green for a White win, red for a Black win, grey for a draw.
- Columns drop off the right edge as the table narrows (Tournament disappears when the sidebar is open) rather than squeezing.
- Sorting applies to all matches, not just the loaded rows. A footer gives the total count.
- A database has its own tab row: Overview, Games, Players, Tournaments, Openings and five more.

**Board-preview pairing.** Lists never navigate on a single click. Selecting a row fills a preview pane on the right: a board on top; then a compact header (ECO and opening, players with ratings, result, event and date); then the full notation; then a footer with result, move count and one accent "Open game" button. Up and down move through the list; left and right step through the previewed game. Double-click or Return opens it. This makes browsing a million-game database feel like flicking through cards.

**Dialogs (Setup Position).**

- A wide two-pane sheet over a dimmed window: the thing you edit on the left, its properties on the right.
- Left: a black piece palette above the board, a white one below, with pointer and eraser tools at the ends, and a one-line hint underneath.
- Right: three titled groups (Start from, Position, FEN) of label-left, control-right rows inside rounded group boxes. Two-option choices use segmented buttons; the FEN is monospace with copy and paste buttons.
- Footer: a live validation line at the left ("Legal position", green), Cancel and the accent OK at the right. OK is only enabled while the position is legal.

### 1.5 Density, type, colour, materials

**Density.** Tight where you scan (tables, notation, sidebar rows) and loose where you decide (dialog rows, suggested-question cards). Surfaces are separated by hairlines and background steps, not by cards with shadows.

**Type.** The system font throughout, in roughly four sizes: small grey group labels, body, semibold section titles, and a bold window title. Notation uses a figurine font. Evals, clocks and FEN are monospace. Text size is adjustable globally and per area (notation, game lists, engine lines, opening book, AI column).

**Colour.**

- Neutral near-black surfaces in three steps: window, panel, raised row.
- One accent, a warm red: `#E63946` in dark, `#C8102E` in light (from the asset catalogue).
- The accent marks the current section, the active segment, the selected table row, the primary button, switches and checkboxes.
- Apart from that, colour appears only as data: result colours, mark colours, the amber clock, the database colour squares.
- The weakness: red also means "Black won", "mistake" and "delete". Four meanings for one hue.

**Materials.**

- The sidebar is translucent and picks up the wallpaper (the warm cast at its top in the screenshots).
- Title-bar controls sit in glass capsules; the tab row is a recessed pill.
- Content panes are opaque, so text contrast never depends on the wallpaper.
- The board is a textured wooden board in a dark red frame with coordinates in the frame: the only skeuomorphic object, which makes it the focus.

---

## 2. Features inventory

"Us" is the state of `main` on 16 December (`docs/planning/feature-inventory.md`). **Have** / **Partly** / **Lack**.

### Analysis

| ChessBase for Mac                                                                       | Us     | Note                                                                                                              |
| --------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------- |
| Move entry by drag, click-click, or clicking a target square                            | Have   |                                                                                                                   |
| Typed coordinate moves                                                                  | Lack   | By decision. Keep it that way.                                                                                    |
| Variation handling on a diverging move: new variation, overwrite, new main line, insert | Partly | We add a variation and can promote or delete. No insert or overwrite choice.                                      |
| Variation chooser at a branch, pick by number key                                       | Partly | Up/down switches variations. No chooser, no number keys.                                                          |
| Move marks, position symbols, text comments, annotation bar                             | Lack   | Analyze has arrows and circles only. Notes exist in repertoire Study.                                             |
| Arrows and coloured squares saved with the game                                         | Have   | Four colours to their two.                                                                                        |
| Inline evals and clocks in the notation                                                 | Lack   | Clocks are parsed but not shown in the move list (review backlog item 12).                                        |
| Eval bar and eval graph, click to jump                                                  | Have   | Graph is in Game review, not Analyze.                                                                             |
| Up to four engines side by side                                                         | Have   | Engine tabs plus a Compare tab.                                                                                   |
| Up to six lines                                                                         | Have   | We stop at five.                                                                                                  |
| Lock the engine on a position                                                           | Lack   |                                                                                                                   |
| Show the threat (null-move analysis)                                                    | Partly | Commentary has a `threats` tool. No button.                                                                       |
| Click a line to play it, hover to preview                                               | Have   |                                                                                                                   |
| Rented cloud engines, paid per minute                                                   | Lack   | Not wanted.                                                                                                       |
| Syzygy tablebases from a local folder                                                   | Partly | Online Lichess tablebase, commentary only.                                                                        |
| Shared cloud evaluations (Let's Check)                                                  | Lack   |                                                                                                                   |
| Whole-game check (Tactical Analysis) with mistake counts, novelty, undo                 | Have   | Game review does more: accuracy, phases, Maia difficulty. No novelty finder, and it does not write into the game. |
| Auto-evaluate every loaded game in the background                                       | Lack   | Review is an explicit action.                                                                                     |
| Set up position, Chess960 by number                                                     | Lack   | Planned as a Q1 small win.                                                                                        |
| Copy position as FEN and image, copy and paste game                                     | Partly | PGN paste and export. No image.                                                                                   |
| Share a game as a web link or QR code, print                                            | Lack   | PDF report planned for Q2.                                                                                        |
| Training questions inside a game                                                        | Lack   |                                                                                                                   |
| Dictated comments, DGT boards                                                           | Lack   |                                                                                                                   |

### Databases and search

| ChessBase for Mac                                                              | Us     | Note                                               |
| ------------------------------------------------------------------------------ | ------ | -------------------------------------------------- |
| Library of databases with folders, tags, icons                                 | Partly | Cards on the Databases page.                       |
| Open PGN and legacy formats, drag in folders                                   | Partly | PGN only.                                          |
| Games table with sortable, hideable columns                                    | Lack   | The browser is a dialog with a 50-row list.        |
| Board and notation preview beside the list                                     | Lack   |                                                    |
| Players, Tournaments, Openings tabs per database                               | Lack   | An opening index exists but only feeds commentary. |
| Search by player                                                               | Have   |                                                    |
| Filters: opponent, colour, result, years, ECO, rating, time control, length    | Lack   | Planned for Q2.                                    |
| Position and material search; "search games with this position" from any board | Lack   | Planned for Q2.                                    |
| Search several databases at once                                               | Lack   |                                                    |
| Saved searches, recent games                                                   | Partly | Recent games yes, saved searches no.               |
| Save results as a database, copy, merge, export selected games                 | Lack   |                                                    |
| Statistics and crosstable from selected games                                  | Partly | Crosstables exist for broadcasts.                  |
| Duplicate finder, integrity check, soft delete with restore                    | Lack   |                                                    |
| Download any player's Lichess or Chess.com games                               | Partly | Own accounts only.                                 |
| Weekly master-game updates (paid)                                              | Partly | Lichess broadcasts by month, free.                 |
| Player dossier, tournament map                                                 | Lack   |                                                    |

### Preparation and repertoire

| ChessBase for Mac                                                                                                                    | Us     | Note                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------ | --------------------------------------------------------------------------------------- |
| Opening book for the current position with a switchable source (reference database, online book, Lichess, own repertoire, tablebase) | Partly | Study has an Explorer on your games plus Maia. Analyze has none. Screen planned for Q2. |
| Top games reaching the position, previewed in place                                                                                  | Lack   |                                                                                         |
| Filter profiles for the statistics                                                                                                   | Lack   |                                                                                         |
| Opponent profile: openings by colour, score bars, recent changes, form                                                               | Lack   |                                                                                         |
| Your repertoire against theirs: coverage bar, "not covered", "ends early", most likely line                                          | Lack   | Insights does this against your own past games, not a named opponent.                   |
| Style report and blunder report for a player                                                                                         | Lack   |                                                                                         |
| Preparation notes and lines saved per opponent, trainable                                                                            | Lack   |                                                                                         |
| Several repertoires, White and Black                                                                                                 | Have   |                                                                                         |
| Openings as tiles with a mini board and a mastery badge                                                                              | Partly | A table and chapter list, no boards.                                                    |
| Add the current line from any board                                                                                                  | Have   |                                                                                         |
| Import PGN or a folder as a repertoire                                                                                               | Have   | Plus PDF book import, which they lack.                                                  |
| Build a repertoire from a player's games                                                                                             | Partly | Add-from-games exists; no one-step build.                                               |
| Link your games: your score per line, where you left book                                                                            | Have   | Insights is stronger (forgot, unprepared, in book).                                     |
| Training with hint and reveal, weakest first, resume                                                                                 | Have   | Ours adds spaced repetition, which theirs lacks.                                        |
| Skip moves already played in this session                                                                                            | Lack   |                                                                                         |
| Repertoire moves as a book source on any board                                                                                       | Partly | A repertoire-arrows toggle in Study.                                                    |

### Training

| ChessBase for Mac                                                            | Us   | Note                                                                   |
| ---------------------------------------------------------------------------- | ---- | ---------------------------------------------------------------------- |
| Rated online puzzles with hints, auto next, analyse after                    | Have | Ours is offline, with themes, filters and puzzles from your own games. |
| Share a puzzle as an image                                                   | Lack |                                                                        |
| Video courses with a synced board and interactive questions                  | Lack | Not our business.                                                      |
| Magazine issues read in the app                                              | Lack | Not our business.                                                      |
| Coach: live classroom with shared board, move rights, votes, audio and video | Lack |                                                                        |
| Hide upcoming moves to guess them                                            | Lack | Guess-the-move planned for Q3.                                         |

### AI ("Ask ChessBase")

| ChessBase for Mac                                                        | Us     | Note                                                                                     |
| ------------------------------------------------------------------------ | ------ | ---------------------------------------------------------------------------------------- |
| Chat column available in every section                                   | Lack   | Coach dock planned for Q2.                                                               |
| Grounded in engine, opening book, online database, game search           | Partly | Our commentary has six tools and claim checks, but answers one move, not a conversation. |
| Shows what it is consulting while it works                               | Lack   |                                                                                          |
| Follow-up questions, saved conversations                                 | Lack   |                                                                                          |
| Lines in answers are playable; plans draw coloured squares and arrows    | Partly | Commentary has move links. No plan drawings.                                             |
| Makes changes on request: enter a line, annotate, save games, make a PDF | Lack   | Tool tiers are in `ai-coach.md`.                                                         |
| Model choice; pay by plan allowance, credits or your own key             | Partly | Own key through OpenRouter.                                                              |
| States when an answer rests on the engine alone                          | Have   | Our claim checks go further.                                                             |
| Pauses while you play or solve                                           | n/a    | Must-have for our dock.                                                                  |

### Sync and cloud

| ChessBase for Mac                       | Us     | Note                        |
| --------------------------------------- | ------ | --------------------------- |
| Cloud databases on every computer       | Lack   | Sync planned for Q4.        |
| Puzzle rating stored in the account     | Lack   | Local.                      |
| Windows and tabs restored on launch     | Partly | An unfinished game resumes. |
| Offline use with a weekly licence check | Have   | No licence check at all.    |
| Auto-update with in-app release notes   | Have   |                             |

### Shop

| ChessBase for Mac                                               | Us   | Note                                                                           |
| --------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------ |
| In-app catalogue, owned filter, downloads with pause and resume | Lack | We have managed downloads for engines and databases, which is the useful half. |
| Credits ("ducats") for paid services                            | Lack | Not wanted.                                                                    |

**Where we are already ahead:** Game review with Maia difficulty and rating curves, verified AI commentary, puzzles from your own games, spaced repetition, repertoire Insights, PDF book import, broadcasts, playing against engines and on Lichess (their Mac app has no Play section in what I could see), and all of it free, offline and without an account.

---

## 3. Adopt, adapt, avoid

### Ranked list

| #   | What                                                       | Maps to                                                                                    | Effort | Verdict |
| --- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------ | ------- |
| 1   | Games table with a preview pane                            | `features/database/GameDatabaseBrowser.tsx`, `DatabasePage.tsx`                            | L      | Adopt   |
| 2   | Source strip: list name with previous/next game            | `features/board/MoveNavigationBar.tsx`                                                     | S      | Adopt   |
| 3   | Setup Position dialog                                      | new dialog beside `features/game/PgnImportDialog.tsx`                                      | M      | Adopt   |
| 4   | Coach dock built on the Ask ChessBase column               | new `features/coach/`, frame grid in `app/App.tsx`                                         | L      | Adapt   |
| 5   | Inline evals and clocks, with a display menu               | `features/game/MoveList.tsx`, `LineRow.tsx`, `move-list-model.ts`                          | M      | Adapt   |
| 6   | Search with filter chips, scope and status line            | the new Databases page; `main/game-databases/`                                             | L      | Adopt   |
| 7   | "Search games with this position" everywhere               | `MoveNavigationBar.tsx`, `StudyMoveMenu.tsx`, review move rail                             | M      | Adopt   |
| 8   | Collapsible Book and Top games sections with a source menu | `app/GameWorkspace.tsx`, `components/ui/collapsible-section.tsx`, `StudyExplorerTab.tsx`   | L      | Adapt   |
| 9   | Annotation bar                                             | new bar under `MoveList` in `GameWorkspace.tsx`                                            | M      | Adopt   |
| 10  | Quick Open                                                 | new `app/QuickOpen.tsx`; magnifier in `AppSidebar.tsx`                                     | M      | Adopt   |
| 11  | Engine lock and threat                                     | `features/analysis/EngineStatusPanel.tsx`, `app/useEngineDriver.ts`                        | S      | Adopt   |
| 12  | Opponent preparation                                       | new `features/preparation/` on `main/repertoire-insights/` and `main/repertoire-explorer/` | L      | Adapt   |
| 13  | Two-level sidebar selection and a library group            | `app/AppSidebar.tsx`, `app/sidebar-active.ts`                                              | S      | Adapt   |
| 14  | Mistake counts that jump, per side                         | `features/game-review/ReviewSummary.tsx`, `useReviewStepper.ts`                            | S      | Adopt   |
| 15  | Text size per area                                         | Settings; tokens in `packages/tokens/`                                                     | S      | Adopt   |

**1. Games table with a preview pane.** Today a database opens in a dialog with a player search box and a 50-row list, and a click replaces the board. Make it a page: a dense single-line table (number, White, rating, Black, rating, result, moves, ECO, event, date) on the left and a preview on the right with a board, a compact header, the moves, and one "Open game" button. Arrow keys move through rows and through the previewed game. This is the biggest gap between the two apps and the pattern the user called beautiful. Use paragraph notation in the preview only, since it is read-only and compact. Row actions go in a visible kebab at the row's end, dimmed until the row is selected, never hover-only.

**2. Source strip.** Put the name of the list the game came from at the left of the move navigation bar, with previous and next arrows and a shortcut. It works for recent games, a database, a search result, a broadcast round and "games to review". It removes most trips back to a list, and it is a day's work once the opener passes the list along.

**3. Setup Position dialog.** Copy the layout closely: palettes above and below the board, grouped rows on the right, FEN with copy and paste buttons, a live "legal position" line beside the buttons. It is already a Q1 small win and a building block for the Q3 trainers. A FEN field is not typed-move entry.

**4. Coach dock.** Take the structure: a real column that persists across sections; contextual suggested questions as the empty state; visible "consulting the engine / the database" steps; playable lines; saved conversations; the model and the cost in the footer; a statement of which board a question refers to; automatic pause on Play, during a puzzle and during repertoire practice. Change three things:

- Plans must not depend on hover. Give each plan paragraph a visible "show on board" control, and treat hover as a shortcut for it.
- Keep the upsell out. Their panel spends its best space on membership terms. Ours shows cost in the footer and nothing else.
- Decide what happens to the review Commentary tab, so the same explanation never appears in both places.

**5. Inline evals and clocks.** Keep the move tree. Add two optional tokens after a move, an eval and a clock, in small monospace at about two-thirds size, the clock in a second muted colour. Put "Show: evals, clocks, comments, variations" in the panel's cog menu, as their Notation header does. This closes review backlog item 12 and makes imported Lichess and Chess.com games feel complete. Marks keep our fixed mark colours.

**6. Search with chips, scope and a status line.** A search field, a "Databases n of m" scope button, a Filters button, removable chips, "Clear all", and one honest status line with the result limit. Later: saved searches. This is the Q2 "database usability" item, and their layout is a ready design for it.

**7. Search games with this position.** One entry point on the navigation bar and in each move's menu, landing in the search page with a position chip. It turns the databases from a place you visit into something every board uses.

**8. Collapsible Book and Top games sections.** Under the move tree on Analyze, add sections that collapse to one row, each with its controls in its header and the cog last. The source (your games, an installed database, Lichess, masters, your repertoire, tablebase) is a menu in the header, not another row of tabs inside a tab. Do not add their separate Notation tab: one Moves tab with sections below shows everything once.

**9. Annotation bar.** A fixed row under the move tree with the six move marks, comment, and promote/delete. It is always visible, so it obeys "no hover-only actions" by construction, and it gives Analyze the annotation tools it lacks. `!` and `?` keys as shortcuts.

**10. Quick Open.** One palette for commands, databases, players, games, openings and a pasted FEN. Their parsing of "Carlsen 2022 0-1" into player, year and result filters is worth copying. Build it on the command registry that `ai-coach.md` already calls for, so menus, shortcuts, the palette and the coach share one list.

**11. Engine lock and threat.** Two icon buttons in the engine row, before the switch and the cog. Lock keeps analysing one position while you browse. Threat analyses as if the other side were to move. Their key for threat is X, which is our flip key, so it needs another.

**12. Opponent preparation.** Their strongest feature idea: pick an opponent and a colour, and see the most likely line, the likely line your repertoire does not cover, a coverage bar, and "prepare this line". Adapt it to our users: the opponent is a Lichess or Chess.com username whose games we download, not a master in a paid database. Most of the logic exists in Insights and the Explorer health check; this points it at someone else's games.

**13. Sidebar selection and library.** Adopt the neutral "you came from here" fill beside the accent "you are here" fill. Consider listing game sources (Lichess, Chess.com, imported, installed databases) with counts under a collapsible Library group. If we do, the Databases page becomes management only, so the list is not shown twice.

**14. Mistake counts that jump.** In the review summary, make each count (blunders, mistakes, inaccuracies, per side) a button that steps to the next such move. Small, and it matches the `i`/`m`/`b` idea already in `customisation-and-openings.md`.

**15. Text size per area.** One global size plus offsets for move list, game lists, engine lines and coach. Cheap now, while `packages/tokens` is being rebuilt, and expensive later.

**Smaller things to take as they come up:**

- Validation status at the left of a dialog footer.
- A status card at the bottom of the sidebar for "update ready" and "offline".
- A time estimate before any long job (we already do this for book import).
- "Remember for new opponents"-style explicit persistence on filters.
- Undo for a whole analysis pass.

### Avoid

**Clashes with the standing preferences**

- **Paragraph notation as the main move view.** We keep the move tree. Paragraphs are fine in read-only previews.
- **Showing things twice.** They do it often: the opening name in the header and again above the moves; the notation on both the Overview and Notation tabs; Save in the title bar and in the control bar; the database name in the title, the tab and the sidebar. Take the patterns, not the repetition.
- **A document-tab row in the window chrome.** It is a second header row, and the user has already rejected page tabs in the window header as clutter. The source strip, the preview pane and back/forward cover most of what tabs are for. See the open questions.
- **Segmented controls or pill rows for panel tabs.** Their Overview/Reference/Notation switch and the ten-tab database row become our panel title-bar tabs with count pills.
- **Hover as the only way in.** Plan drawings appear only while the pointer rests on a paragraph; the exact eval only when pointing at the bar; a top game's next move only on hover.
- **Context-menu-only commands.** Column chooser, merge games, promote variation, train this line, open in new tab and most database actions exist only behind Control-click. Each needs a visible control in our app.
- **Typed coordinate moves**, and "move assistance" where a hidden engine picks which piece goes to a clicked square.
- **Settings outside the toolbar pattern.** They keep Settings in the menu bar and a small icon in the sidebar's corner. Ours stays the last item.

**Clashes with our identity**

- **One red for four meanings.** Accent, "Black won", "mistake" and "delete" share a hue, and a selected row in solid accent sits beside red results. Our accent should mean selection and primary action only; results and marks keep their own fixed colours; selected rows use a neutral fill with an accent edge.
- **Account wall, weekly licence check, credits.** We are local-first and free. No Shop row, no account row and no membership copy in permanent chrome.
- **Uploading analysis by default.** Let's Check contributes your engine lines unless you turn it off. Anything of ours that sends data stays opt-in.
- **Content store, video player, magazines.** A different business.
- **Live classroom with audio and video.** A product in itself, and nowhere on the 2027 roadmap.
- **Ten database tabs** (Annotators, Sources, Teams, Game Titles, World). Games, Players, Tournaments and Openings are enough.

**Things they got wrong**

- **Dead space.** With the engine off, the whole area under the board is empty. With no row selected, the preview shows a start position over a blank pane. Collapse or use an empty state.
- **A bulk delete beside a bulk save.** "Delete all results" sits next to "Save all results" in the results header. Destructive bulk actions belong in an overflow menu with a confirmation.
- **Raw data in headers.** An imported Chess.com game shows its full URL as the event. Show "Chess.com · 10+5" with a link control.
- **Truncated names beside free space.** The header cuts "Yip, Carissa (2…" while the row has room. Give the rating its own slot.

---

## 4. Open questions

1. **Document tabs.** Do you want several games open at once at all? If yes, it means a second row under the title bar and per-tab state for every store, which is the largest item here. My lean: not in 2027; the source strip and preview pane first.
2. **Coach dock placement.** A fourth column that narrows the others (their way, and my lean), or an overlay? At what window width does it stop being allowed to open beside the board?
3. **Coach and Commentary.** Once the dock exists, does the review Commentary tab stay, move into the dock, or become the dock's first message?
4. **Databases in the sidebar.** List sources with counts under a Library group, or keep a single Databases item?
5. **Evals and clocks in the tree.** On by default for imported online games, or opt-in from the cog menu?
6. **Annotations in Analyze.** Are move marks and comments in scope for Q1 or Q2? Nothing in the roadmap covers them.
7. **Opponent preparation.** Lichess and Chess.com usernames first (my lean), master databases first, or both?
8. **The default book source on Analyze.** Your own games, an installed database, or Lichess online?
9. **Accent rule.** Agree that accent means selection and primary action only, with a neutral selected-row fill?
10. **Threat shortcut.** X is flip. Which key?
11. **Quick Open shortcut.** ⌘K for Quick Open and something else for the coach, or the reverse?
12. **Eval graph on Analyze.** Should opening a game start a cheap background pass that fills a graph strip, as they do, or does the graph stay in Game review?
13. **Sharing and hardware.** Any interest in game links with QR codes (needs a server, so Q4 at the earliest), printing, or DGT boards?

## 5. Decisions (19 December 2026)

1. **Document tabs: yes.** Several games open at once, with per-tab state. Still the largest item here.
2. **Coach dock: a fourth column** beside the board that narrows the others (an overlay below about 1280 px). The board always stays in view: pointing at a coach message shows the position it talks about on the board, and each message also has a visible "show on board" control, so hover is only a shortcut.
3. **Commentary becomes the coach's first message** for that move in Game review; the separate tab goes away.
4. **Sidebar: one Databases item.** Sources and counts live on the Databases page.
5. **Inline evals and clocks: on by default for imported online games**, switchable in the panel's cog menu.
6. **Annotations in Analyze: Q2.**
7. **Opponent preparation: Lichess and Chess.com usernames first.**
8. **Book source on Analyze: Lichess online by default**, switchable in the section header, remembered.
9. **Accent rule agreed:** accent means selection and the primary action only; results and marks keep their fixed colours; selected rows use a neutral fill with an accent edge.
10. **Threat key: T.**
11. **⌘K Quick Open, ⌘J coach.**
12. **Eval graph stays in Game review.** Analyze runs no background pass.
13. **Printing: yes** (game and PDF export). A printed or exported game carries coach commentary at the moments that matter; the coach decides which moves those are, using engine, game-search, opening-search and online-search tools. The coach also draws board diagrams for those moments, with lines, arrows and other marks. Only an idea for now: many decisions still to make in a long design discussion of its own. Game links with QR and DGT boards: later.

## Not verified

- The app was not run. Behaviour in sections I have no screenshot of comes from the handbook.
- Light appearance was not seen.
- Whether the Mac app has online play: strings mention live games on their server, but no Play section appears in the sidebar screenshots.
- Our "Have / Partly / Lack" marks come from `docs/planning/feature-inventory.md` plus a few greps (no annotation editing, no clocks in the move list, no command palette, no engine lock or threat button in the renderer).
