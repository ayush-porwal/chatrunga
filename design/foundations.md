# Ashwamat foundations

Decided 2026-12-20. The non-colour tokens for the Ashwamat app (desktop and PWA), plus how loaders and density work. Built on Fable's proposal in [type-and-layout.md](type-and-layout.md); this file records what I kept, what I changed and why. Colour stays in [colour-system.md](colour-system.md) (Slate neutrals, indigo accent); its open questions are the user's to pick in the theme lab.

Mirrored on the Doop canvas "Ashwamat" (shared with the website), page Foundations.

## 1. Type

- **Geist** for all text, **Geist Mono** for machine values (clocks, evals, depth, move numbers, ECO, results, FEN, keys). Bundled, never from a CDN. Ligatures off in mono.
- **Scale (px):** 11, 12, 13, 14, 15, 20, 24, 32. UI body is 13. Nothing below 11 except board coordinates.
- **Weights:** 400, 500, 600. 600 is the app's top weight (the website uses 800 for headlines).
- **Tabular figures** at the root; proportional only in reading text.
- Sentence case everywhere. No uppercase labels, no letter-spaced eyebrows. Weight never changes on hover or selection.
- Job table (which step does what): unchanged from type-and-layout.md §2.6, with Geist in Inter's place.

| Step | Size / line | Tracking |
| ---- | ----------- | -------- |
| 2xs  | 11 / 16     | +0.01em  |
| xs   | 12 / 16     | 0        |
| sm   | 13 / 20     | 0        |
| base | 14 / 20     | -0.005em |
| lg   | 15 / 24     | -0.01em  |
| xl   | 20 / 28     | -0.015em |
| 2xl  | 24 / 32     | -0.02em  |
| 3xl  | 32 / 40     | -0.025em |

Tokens: `--text-<step>`, `--leading-<step>`, `--tracking-<step>` (xs and sm have no tracking token; they use 0). Every text element sets all three; nothing inherits `line-height: normal`.

Change from Fable: tracking at 20 px and up is slightly tighter, because Geist has no optical-size axis to tighten itself the way Inter does.

## 2. Density: one choice for the whole app

**Change from Fable:** Fable set density per panel. The user wants people to choose, so density is **one app-wide setting** (`data-density` on the root): **Comfortable** (default) or **Compact**. Density changes space and row heights only, never type sizes, so switching never reflows text.

| Token            | Compact | Comfortable | Used for                                           |
| ---------------- | ------- | ----------- | -------------------------------------------------- |
| `--row-data`     | 28      | 32          | Move list, engine lines, tables, trees, menus      |
| `--row-list`     | 40      | 48          | Game lists, settings rows, puzzle lists            |
| `--control-h`    | 28      | 32          | Buttons, inputs, selects, tabs                     |
| `--control-h-lg` | 36      | 40          | One primary action in onboarding or an empty state |
| `--panel-pad`    | 12      | 16          | Panel and card padding                             |
| `--cell-px`      | 8       | 12          | Horizontal padding in rows and cells               |
| `--stack-gap`    | 8       | 12          | Gap between items in a group                       |
| `--section-gap`  | 16      | 24          | Gap between sections                               |
| `--titlebar-h`   | 36      | 40          | Window title bar                                   |
| `--rail-w`       | 48      | 52          | Icon rail (sidebar collapsed)                      |

- **Touch (PWA on phones):** `pointer: coarse` raises every interactive target to at least 44 px whatever the density, and uses comfortable spacing. Compact is a desktop and tablet-with-pointer choice.
- Spacing steps (4 px base): 2, 4, 6, 8, 12, 16, 24, 32, 48, 64. No 10, 20 or 28 as spacing.
- Rules: smaller gaps inside a group than between groups; one bordered container level per panel (no card in a card); dividers are `line-subtle` hairlines; the board takes all leftover space and never gets a card border.

## 3. Radius by role

| Token           | px   | For                                                                             |
| --------------- | ---- | ------------------------------------------------------------------------------- |
| `--radius-xs`   | 2    | Eval bar, chart bars, swatches                                                  |
| `--radius-sm`   | 4    | Data values: moves, eval chips, ECO, results, keys, rows, menu items, the board |
| `--radius-md`   | 6    | Controls: buttons, inputs, selects, tabs, icon buttons, nav items, tooltips     |
| `--radius-lg`   | 8    | Cards, popovers, menus, notices, toasts                                         |
| `--radius-xl`   | 12   | Dialogs, sheets, command palette, the main panel                                |
| `--radius-full` | pill | Status badges, counts, filter chips, avatars, switches                          |

Shape means type: a pill is a status, count or filter; a 4 px rectangle is a data value. Nested radius = outer minus padding.

## 4. Depth

Borders and surface steps make depth; shadows only for things that float. Borders are always 1 px.

| Level      | What                                                  | Shadow                          |
| ---------- | ----------------------------------------------------- | ------------------------------- |
| 0 Chrome   | Title bar, icon rail                                  | none                            |
| 1 Canvas   | Main panel                                            | none                            |
| 2 Surface  | Cards, panels                                         | none in dark, `raised` in light |
| 3 Floating | Popovers, menus, tooltips, toasts                     | `popover`                       |
| 4 Modal    | Dialogs, command palette, coach overlay below 1280 px | `overlay` + scrim               |

Shadow values: type-and-layout.md §5, unchanged.

## 5. Motion

Durations 120 / 180 / 240 ms; easings standard, enter, exit, spring. Only transform and opacity animate. The board, numbers, move-list selection, dense-row hover and focus rings never animate. Reduced motion: an in-app setting (System, Reduced, Full) as well as the OS switch. Details: type-and-layout.md §6.

## 6. Icons

Lucide. Stroke stepped per size so the drawn line stays about 1.2 px: 12 px at 2.25, 14 at 2, 16 at 1.75, 20 and 24 at 1.5. Icons are `fg-muted` at rest and `fg` when hovered or active.

## 7. Loaders

Decided 2026-12-20: keep the dot bar, the sweep, coach dots and the halftone knight. The eval field is not shipped for now.

### 7.1 One dot grid

Every loader sits on the same **8 px grid**, the site's halftone pitch, so they read as one family.

|              | Value                                                                   |
| ------------ | ----------------------------------------------------------------------- |
| Pitch        | 8 px; dot centres at 4, 12, 20 … (whole pixels, crisp at 1x and 2x)     |
| Bar dot      | 4 px diameter (radius 2)                                                |
| Halftone dot | radius = 0.45 × pitch × √coverage, so up to 7.2 px wide with a gap left |
| Grid         | Square, not rotated, as on the site                                     |
| Off dot      | `line`                                                                  |
| Lit dot      | `accent`, drawn over the off dot at the level's opacity                 |

### 7.2 Sizes

| Loader          | Dots    | Canvas (px) | Placement                                                                                |
| --------------- | ------- | ----------- | ---------------------------------------------------------------------------------------- |
| Dot bar         | 18 × 3  | 144 × 24    | Centred in an empty panel; caption below at 8 px, `xs` 12/16                             |
| Dot bar, sweep  | 18 × 3  | 144 × 24    | Same                                                                                     |
| Dot bar, done   | 18 × 3  | 144 × 24    | Same; holds 400 ms, then the result replaces it                                          |
| Coach dots      | 6 × 1   | 48 × 8      | Inline in the coach reply, centred on the 20 px line of `sm` text, 8 px before the words |
| Halftone knight | 17 × 20 | 136 × 160   | Centred on the cold-start screen, caption 16 px below                                    |

### 7.3 Motion

| Loader          | Moving                                                                                                         | Reduced motion                |
| --------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Dot bar         | Lit columns = progress × 18; the next column pulses (0.2–0.7, 0.9 s)                                           | Same without the pulse        |
| Sweep           | A soft band crosses in 1.6 s, rows offset slightly                                                             | Every third column lit at 60% |
| Coach dots      | A wide band crosses in 1.4 s                                                                                   | All six at 50%                |
| Halftone knight | Dots appear in a fixed scattered order until the knight is whole (1.6 s), hold 0.8 s, fade out (0.4 s), repeat | The whole knight              |

Every loader appears only after 300 ms, then stays at least 400 ms so it never flickers, and stops drawing when the window is hidden.

## 8. Patterns

Decided 2026-12-20: keep all five print textures. Prototype: [prototypes/patterns/index.html](prototypes/patterns/index.html); in Doop as the "Patterns" frame on Foundations.

| Pattern          | Spec                                                                                                                                                                                                                                    | Where                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Ordered dither   | 4 × 4 Bayer, 2 px cells. Density 0.85 at the curve falling to 0.1 at zero. White's side `fg` at 85%, Black's `accent` at 90%. Curve 1.5 px `fg`, zero line 1 px `line`                                                                  | Eval graph in reviews and on the site                                                 |
| Engraving        | Horizontal lines, 4 px pitch, thickness `0.4 + 2.6 × shade²` px, shade rising to the right and down. `fg-secondary`                                                                                                                     | Knight plate, empty states; the piece set uses the same rule ([pieces.md](pieces.md)) |
| Game fingerprint | 8 × 8 board, 12 px squares (96 × 96), dark squares `surface-raised`. Each square's dot: radius `0.45 × square × √weight`, `accent`. Weight: +1 for every move landing there, +0.5 for every move leaving, divided by the busiest square | Game cards, profile                                                                   |
| Contour lines    | An eval series as terrain, 9-move smoothing, marching squares on a 2 px grid, one line per 0.5 pawn. White's ground `fg`, Black's `accent`, 1 px                                                                                        | Review summary                                                                        |
| Moving contours  | See 8.2                                                                                                                                                                                                                                 | Sign-in, welcome and empty-state backgrounds                                          |
| Fine grain       | Grey noise blended over the surface (overlay). Strength not chosen yet: 8, 14 or 20% opacity                                                                                                                                            | Large surfaces only: canvas background, site hero                                     |

### 8.1 Fingerprint loader

One more loader for §7, on the same 8 px dot grid.

|                | Value                                                                                                                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Size           | 64 × 64: 8 × 8 squares of 8 px, the loader pitch                                                                                                                                                                               |
| Off dot        | radius 1, `line`                                                                                                                                                                                                               |
| Lit dot        | radius `3.6 × √coverage` (up to 7.2 px wide), `accent`                                                                                                                                                                         |
| Motion         | Replays a real game at one move per 90 ms: the landing square gains 1, the leaving square 0.5. Coverage = weight ÷ busiest square. Each dot eases to its new size over 240 ms. At the end: hold 800 ms, fade 400 ms, next game |
| Reduced motion | The first game's finished fingerprint, still                                                                                                                                                                                   |
| Placement      | Centred, caption 16 px below in `xs` 12/16, as the knight. For reading and importing games                                                                                                                                     |

Same rules as every loader: appears after 300 ms, stays at least 400 ms, stops when the window is hidden.

### 8.2 Moving contours

|                | Value                                                                                                                                          |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Field          | Sum of four slow waves (wavelengths about 300–900 px, different directions), range about ±1.8                                                  |
| Lines          | Marching squares on a 4 px grid, one line per 0.25, from −1.5 to 1.5. 1 px `fg` at 7%; every fourth line (an index contour, as on maps) at 14% |
| Motion         | The waves drift so the map fully changes in about 30 s; drawn at most 20 times a second                                                        |
| Reduced motion | One still frame                                                                                                                                |
| Use            | Behind content on `canvas`; content sits on `surface` cards. Never behind text directly                                                        |
