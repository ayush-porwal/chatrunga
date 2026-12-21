# Type and layout: the non-colour half of the Ashwamat design system

Status: proposal from a read-only Fable consult (2026-12-19). Nothing was rendered; sizes, tracking and shadows need one pass by eye in the theme lab, in both modes. Font feature tags, file sizes and licences are from memory of the upstream projects and must be confirmed when the files are downloaded (see section 11).

Scope: typography, spacing and density, radius, elevation, motion, iconography, and the tokens for `packages/tokens/tokens.json`. These tokens belong to the app, not to a theme: Ashwamat Dark/Light and every community theme change colour only. The one exception is shadows, which have a dark and a light value.

## Decided: Geist and Geist Mono everywhere (19 December 2026)

The owner chose **Geist** for all text and **Geist Mono** for machine values, in every Ashwamat product: the desktop app, the future mobile app and the website. One family from headline to clock, no separate display face. This replaces Inter in decision 1 below; everything else in this spec (no serif, mono for machine values, the scale and weights) stands, with Geist in Inter's place.

- Why: one family across app, mobile and website; Geist has more character than Inter and stays clean at 11 to 13 px; Geist Mono is drawn as its pair, so a clock and a name on one line match.
- Licence: SIL OFL 1.1 (`vercel/geist-font`); bundle the files, never load them from a CDN in the app.
- Headings use Geist at weight 800 on the website (tracking -0.045em at hero sizes); the app keeps 600 as its top weight.
- Inter's `ss02` identifier set has no Geist equivalent; drop `--ident-features` when the app switches.
- The website ships Geist now (`apps/site`, `SITE_FONT` in `rspress.config.ts`); Satoshi + Albert Sans stay behind `?font=satoshi` until the switch is removed.
- Done in Doop: `--font-display` and `--font-body` are Geist. Not done yet: the desktop app and `packages/tokens`.

## 0. Decisions in one screen

1. **UI sans: Inter (variable), bundled.** Runner-up: Geist Sans. _Superseded: Geist, see above._
2. **Mono: Geist Mono (variable), bundled.** Runner-up: JetBrains Mono.
3. **No serif and no separate display face.** Commentary moves to the sans at a reading step. Large headings use the same Inter file, which carries its own display design on the optical-size axis.
4. **Mono is for machine values; sans is for language, and moves are language.** Clocks, evals, depth, move numbers, ECO codes, results, FEN/PGN/UCI and keys are mono. SAN moves, engine lines and tables are sans with tabular figures.
5. **Eight type steps: 11, 12, 13, 14, 15, 20, 24, 32 px.** UI body is 13 px. Three weights only: 400, 500, 600. No uppercase labels.
6. **Spacing stays on Tailwind's 4 px base, cut to ten sanctioned steps.** Two densities, `compact` and `comfortable`, set per panel with `data-density`.
7. **Radius: Tailwind's defaults, used strictly by role.** 4 px rows and data chips, 6 px controls, 8 px popovers and cards, 12 px dialogs and the main panel, pill for status and counts.
8. **Elevation: borders and surface steps do the work; shadows exist only on things that float.** Three shadow tokens, each with a dark and a light value.
9. **Motion: keep the three durations and four easings the app already has.** Add written rules for what never animates.
10. **Icons: Lucide at 14/16/20/24 px with stroke stepped per size** so the rendered stroke stays near 1.2 px.

## 1. What exists today

Counts are utility-class occurrences in `apps/desktop/src/renderer/src`.

| Area            | Today                                                                                                                                                      | Problem                                                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fonts           | System stacks everywhere; no bundled font. Serif (`ui-serif, "New York", Georgia`) in 6 places: review commentary, moment commentary, puzzle explanation   | The app looks different on macOS, Windows and Linux; widths tuned on SF shift under Segoe UI. The serif is the main source of the "classic" feel |
| Sizes           | `text-xs` 233, `text-sm` 94, `text-2xs` 86, then about 20 arbitrary sizes: 13 px (59), 13.5 px (17), 12.5 px (22), 15 px (16), 11.5 px (6), 14.5 px, 10 px | The real scale is 11/12/13/14 but 13 px has no token, so it is written by hand in 59 places                                                      |
| Weights         | semibold 113, medium 105, normal 30, bold 10                                                                                                               | Fine; bold is redundant                                                                                                                          |
| Radius          | bare `rounded` 142, `rounded-lg` 73, `rounded-full` 72, `rounded-md` 64, `rounded-xl` 25, plus arbitrary 4 px and 5 px                                     | Role rule exists in `lib/ui.ts` but 4 px and 6 px are used interchangeably                                                                       |
| Spacing         | `gap-2` 195, `gap-1.5` 133, `gap-3` 107, `gap-1` 84, `gap-0.5` 69, `gap-4` 62, `gap-2.5` 35                                                                | Healthy; 10 px is the only off-grid habit                                                                                                        |
| Control heights | `h-8` 47, `h-9` 24, `h-10` 19, `h-7` 18                                                                                                                    | Four heights for three jobs                                                                                                                      |
| Shadows         | `shadow-popover` 11, `shadow-overlay` 4, `shadow-panel-glass` 2, 12 one-off arbitrary shadows; scrims `bg-black/60` and `bg-black/45`                      | Dark-only values; inset 1 px "shadows" used as borders                                                                                           |
| Motion          | `duration-micro` 74, `duration-standard` 37, `duration-emphasis` 15; `ease-standard` 61, `ease-enter` 25; one `duration-300`, one `duration-500`           | Already a system. Keep it                                                                                                                        |
| Icons           | Lucide; sizes 16 px (54), 14 px (48), 12 px (29), 20 px (13); stroke widths 2, 1.8, 1.75, 1 mixed                                                          | Stroke weight changes with size                                                                                                                  |

The theme lab (`design/prototypes/theme-lab/styles.css`) repeats the same picture: system stacks, 12 px as the commonest size, half-pixel sizes (11.5, 12.5, 10.5), serif commentary at 18/28 and 16/28, radii of 3, 4, 6, 7 and 8 px.

## 2. Typography

### 2.1 Families

| Role    | Pick                                                              | Runner-up                                  | Licence     |
| ------- | ----------------------------------------------------------------- | ------------------------------------------ | ----------- |
| UI sans | **Inter**, variable, roman and italic (`rsms/inter`, v4 or later) | Geist Sans (`vercel/geist-font`)           | SIL OFL 1.1 |
| Mono    | **Geist Mono**, variable (`vercel/geist-font`)                    | JetBrains Mono (`JetBrains/JetBrainsMono`) | SIL OFL 1.1 |
| Display | None. Inter's optical-size axis                                   | n/a                                        | n/a         |
| Serif   | None                                                              | Source Serif 4, only if missed (see 2.3)   | SIL OFL 1.1 |

**Why Inter.** The most legible free sans at 11 to 13 px, which is where this app lives. Tabular figures, a slashed zero, a disambiguation set for `l`/`I`/`1`, and Latin, Cyrillic, Greek and Vietnamese coverage, which matters for player names from databases. Its optical-size axis (14 to 32) switches to a tighter display design at heading sizes without a second family. Geist Sans is slightly more geometric and distinctive, but has fewer features and narrower script coverage.

**Why Geist Mono.** A neutral grotesque mono whose proportions sit close to Inter's, so mono and sans can share one size step on the same line. Weights 400 to 600, so a semibold clock matches a semibold player name. JetBrains Mono's taller x-height makes it look one step larger than Inter at the same size and reads as "code editor".

**Why bundle at all.** Electron renders with Chromium on every platform. One bundled font gives identical metrics on macOS, Windows and Linux, so truncation, column widths and row heights stop varying by OS.

### 2.2 How to bundle

- Vendor the upstream `.woff2` files into `packages/tokens/fonts/` with each project's `OFL.txt`, so the desktop app and the marketing site share them. The `@fontsource-variable/*` packages are an acceptable alternative.
- Files: Inter variable roman, Inter variable italic, Geist Mono variable. Use the Inter build with the `opsz` axis. Roughly 1 MB total (approximate); does not touch the JS bundle budget.
- `@font-face` with `font-weight: 100 900`, `font-display: block`. The files load from disk, so there is no swap flash worth designing for; preload the two roman files.
- Ship the fonts unmodified and list the licences on the About screen. If subsetting, check each licence's reserved-font-name clause first.
- No CDN, no network request, no system-font dependency. The system stack stays as the fallback for scripts the fonts lack (CJK, Devanagari, emoji).

### 2.3 Display and serif verdict

- **No serif in the app.** The commentary headline and body, the moment commentary and the puzzle explanation move to Inter. The coach's voice is set apart by size, line height and measure, not by a second typeface.
- **No display family.** Headings at 20 px and up get Inter's display design through `font-optical-sizing: auto` (the browser default).
- **Marketing site:** same rule. Replace its three `font-serif` uses with Inter at weight 600 and tracking -0.03em at hero sizes.
- If the sans commentary is missed in the lab, the only acceptable reintroduction is Source Serif 4 in commentary body text, never in headings or UI.

### 2.4 Font settings

| Setting           | Value                                                        | Where                                                        |
| ----------------- | ------------------------------------------------------------ | ------------------------------------------------------------ |
| Numerals          | `font-variant-numeric: tabular-nums`                         | App root; replaces most of the 134 `tabular-nums` call sites |
| Numerals in prose | `proportional-nums`                                          | Commentary and other reading text only                       |
| Identifiers       | `font-feature-settings: "ss02"` (Inter's disambiguation set) | Usernames, engine names, file paths                          |
| Mono ligatures    | `font-variant-ligatures: none`                               | All mono. `+-`, `-+`, `=` and `->` must never ligate         |
| Mono zero         | Marked zero; turn on `"zero"` if the default is plain        | All mono                                                     |
| Smoothing         | `-webkit-font-smoothing: antialiased`                        | App root, both modes (macOS only)                            |
| Weights           | 400, 500, 600                                                | 700 is retired (10 uses)                                     |

Rules:

- Never change weight on hover or selection. It shifts widths and reflows inline variations. The move list currently adds `font-semibold` on the selected move; selection should be the `control-hover` fill plus `fg` text only.
- No uppercase labels and no letter-spaced eyebrows. Sentence case everywhere.
- Italic only for emphasis inside commentary.

### 2.5 Type scale

Names keep Tailwind's ladder so existing classes keep working, but three values change on purpose: `sm` 14 to 13, `base` 16 to 14, `lg` 18 to 15. Sizes are in rem, so the existing root scaling (100% / 106.25% / 112.5% on larger windows) still applies. Tracking assumes Inter with optical sizing on; tune by eye in the lab.

| Step        | Size              | Line height  | Tracking | Weights used  |
| ----------- | ----------------- | ------------ | -------- | ------------- |
| `text-2xs`  | 0.6875rem (11 px) | 1rem (16)    | +0.01em  | 500           |
| `text-xs`   | 0.75rem (12 px)   | 1rem (16)    | 0        | 400, 500      |
| `text-sm`   | 0.8125rem (13 px) | 1.25rem (20) | 0        | 400, 500, 600 |
| `text-base` | 0.875rem (14 px)  | 1.25rem (20) | -0.005em | 400, 500      |
| `text-lg`   | 0.9375rem (15 px) | 1.5rem (24)  | -0.01em  | 400, 600      |
| `text-xl`   | 1.25rem (20 px)   | 1.75rem (28) | -0.01em  | 600           |
| `text-2xl`  | 1.5rem (24 px)    | 2rem (32)    | -0.015em | 600           |
| `text-3xl`  | 2rem (32 px)      | 2.5rem (40)  | -0.02em  | 600           |

Nothing is set below 11 px. Board coordinates are the one exemption: they stay sized to the board (`clamp(9px, 1.75cqi, 13px)`, weight 600).

### 2.6 Which step does which job

| Job                                                   | Step                     | Family, weight                                                     | Colour                      |
| ----------------------------------------------------- | ------------------------ | ------------------------------------------------------------------ | --------------------------- |
| UI body: list rows, menus, settings rows, table cells | `sm`                     | sans 400                                                           | `fg`                        |
| Buttons, tabs, sidebar nav items, segmented controls  | `sm`                     | sans 500                                                           | `fg` / `fg-secondary`       |
| Inputs and selects                                    | `sm`                     | sans 400                                                           | `fg`                        |
| Field labels, table headers, supporting row text      | `xs`                     | sans 500                                                           | `fg-secondary` / `fg-muted` |
| Captions, hints, eyebrows, badges, axis ticks         | `2xs`                    | sans 500                                                           | `fg-muted`                  |
| Section title inside a panel                          | `sm`                     | sans 600                                                           | `fg`                        |
| Card and dialog title                                 | `lg`                     | sans 600                                                           | `fg`                        |
| Page title (Settings, Databases)                      | `xl`                     | sans 600                                                           | `fg`                        |
| Stat numerals (Accuracy 87), onboarding titles        | `2xl`                    | sans 600                                                           | `fg`                        |
| Home, empty-state and onboarding hero                 | `3xl`                    | sans 600                                                           | `fg`                        |
| Commentary body                                       | `lg` (15/24)             | sans 400, proportional figures, max 68ch, 12 px between paragraphs | `fg-secondary`              |
| Commentary headline                                   | `lg`                     | sans 600                                                           | `fg`                        |
| Compact notes (moment commentary, puzzle explanation) | `base`                   | sans 400                                                           | `fg-secondary`              |
| Move list, main line                                  | `base`                   | sans 500, figurines as today                                       | `fg`                        |
| Variations and sub-lines                              | `sm` on a 24 px line     | sans 400                                                           | `fg-secondary`              |
| Annotation glyphs (!!, ?, ??)                         | same as the move         | sans 600                                                           | mark colour                 |
| Move numbers                                          | `xs`                     | mono 400                                                           | `fg-subtle`                 |
| Engine lines (PV)                                     | `sm` on a 24 px line     | sans; first move 500 `fg`, rest 400                                | `fg-secondary`              |
| Eval chip                                             | `xs`                     | mono 600                                                           | per side                    |
| Eval bar label                                        | `2xs`                    | mono 600                                                           | per side                    |
| Headline eval in the engine header                    | `base`                   | mono 600                                                           | `fg`                        |
| Engine stats (depth, nodes, nps)                      | `2xs`                    | mono 400                                                           | `fg-muted`                  |
| Clock in the player strip                             | `lg`, line height 1      | mono 600                                                           | `fg`                        |
| Focal clock while playing                             | `2xl`, line height 1     | mono 600                                                           | `fg`                        |
| ECO codes, results (1-0), kbd keys                    | `2xs` or `xs`            | mono 500                                                           | `fg-secondary`              |
| FEN, PGN, UCI, API keys, paths                        | `xs`                     | mono 400                                                           | `fg-secondary`              |
| Database tables                                       | `sm` cells, `xs` headers | sans, right-aligned numbers                                        | `fg` / `fg-muted`           |

The class constants in `apps/desktop/src/renderer/src/lib/ui.ts` (`sectionTitle`, `fieldLabel`, `fieldHint`, `eyebrow`) are the place to hold these jobs. Add `move`, `clock`, `evalChip`, `reading` and `stat` there instead of minting one CSS token per job.

### 2.7 Small text and contrast (computed on Slate)

WCAG passes everywhere, but APCA shows the faintest dark-mode text is weak at small sizes (Lc 60 is APCA's floor for content text, Lc 45 for large or incidental text).

| Text token           | Dark: WCAG / APCA on canvas, surface, raised, control-hover | Light: WCAG / APCA on canvas, surface, n3, control-hover |
| -------------------- | ----------------------------------------------------------- | -------------------------------------------------------- |
| `fg-subtle` (n9)     | 6.6 / 46, 6.3 / 46, 5.8 / 45, 4.8 / 42                      | 5.9 / 77, 6.1 / 79, 5.5 / 72, 4.7 / 62                   |
| `fg-muted` (n10)     | 9.6 / 63, 9.0 / 63, 8.3 / 62, 6.9 / 59                      | 7.9 / 84, 8.2 / 87, 7.4 / 80, 6.3 / 70                   |
| `fg-secondary` (n11) | 13.7 / 84, 13.0 / 83, 11.9 / 82, 9.8 / 80                   | 11.9 / 94, 12.4 / 97, 11.2 / 90, 9.5 / 80                |
| `fg` (n12)           | 17.3 / 100, 16.3 / 99, 15.1 / 98, 12.4 / 96                 | 16.9 / 100, 17.6 / 103, 15.9 / 96, 13.5 / 86             |

Pairing rule:

- **11 and 12 px text that carries information uses `fg-muted` or stronger.**
- **`fg-subtle` at 11 or 12 px is only for text that repeats or decorates:** move numbers, units, placeholders, disabled labels.
- `fieldHint` is `text-2xs text-fg-subtle` today; it becomes `text-xs text-fg-muted`.
- From 13 px up, any text token may be used.

## 3. Spacing and density

### 3.1 Scale

Keep Tailwind's 4 px base (`--spacing: 0.25rem`) and the numeric utilities. Ten sanctioned steps for gaps, padding and margins:

| Utility step | px  | Use                                                     |
| ------------ | --- | ------------------------------------------------------- |
| `0.5`        | 2   | Stacked label and value; optical nudges                 |
| `1`          | 4   | Inside a chip; icon to text in dense rows; menu padding |
| `1.5`        | 6   | Icon to label in buttons and nav items                  |
| `2`          | 8   | Default gap in rows and toolbars; dense cell padding    |
| `3`          | 12  | Compact panel padding; gap between groups               |
| `4`          | 16  | Comfortable panel and card padding; gap between cards   |
| `6`          | 24  | Dialog padding; gap between sections                    |
| `8`          | 32  | Gap between page sections                               |
| `12`         | 48  | Page and empty-state breathing room                     |
| `16`         | 64  | Hero and onboarding only                                |

Retired for spacing: `2.5` (10 px; 35 gaps and 26 `px-2.5`), `5`, `7`, `10`; they round to the nearest sanctioned step. Sizing utilities (`h-7`, `size-5`) are unaffected.

Do not add named keys such as `--spacing-lg` to the Tailwind theme (believed to collide with `max-w-lg`-style container names in v4); the density variables below are plain CSS variables for that reason.

### 3.2 Density

Two densities, set with `data-density` on a panel root. Default is `comfortable`; data panels opt in to `compact`.

| Variable                                 | `compact`    | `comfortable` |
| ---------------------------------------- | ------------ | ------------- |
| `--row-h` (list, table and tree rows)    | 1.75rem (28) | 2.25rem (36)  |
| `--control-h` (buttons, inputs, selects) | 1.75rem (28) | 2rem (32)     |
| `--panel-pad`                            | 0.75rem (12) | 1rem (16)     |
| `--cell-px`                              | 0.5rem (8)   | 0.75rem (12)  |
| `--stack-gap`                            | 0.5rem (8)   | 0.75rem (12)  |
| `--section-gap`                          | 1rem (16)    | 1.5rem (24)   |

- **Compact:** move list and tree, engine lines, opening explorer, database tables, game lists, the review side panel, toolbars, sidebar navigation.
- **Comfortable:** Settings, dialogs, onboarding, Home, import flows, empty states, commentary.
- Move rows drop from 32 to 28 px and engine rows from 32/34 to 28 px: about 14% more moves in the same height.
- Two-line settings rows keep the existing 44 px minimum (`listRow`).

### 3.3 Control heights

| Size | Height      | Padding x | Text       | Icon | Use                                                |
| ---- | ----------- | --------- | ---------- | ---- | -------------------------------------------------- |
| `sm` | 28 (`h-7`)  | 8         | `sm` 500   | 14   | Compact panels, toolbars, title bar                |
| `md` | 32 (`h-8`)  | 12        | `sm` 500   | 16   | Default: forms, dialogs, settings                  |
| `lg` | 40 (`h-10`) | 16        | `base` 500 | 16   | One primary action in onboarding or an empty state |

`h-9` (24 uses, mostly inputs) folds into `h-8`. Every clickable target is at least 24 by 24 px (WCAG 2.2, 2.5.8).

### 3.4 Layout rules

1. Space inside a group is smaller than space between groups: 4 to 8 inside, 12 to 16 between groups, 24 to 32 between sections.
2. Divide panels with a `line-subtle` hairline, not with gaps between bordered cards.
3. One bordered container level inside a panel. No card inside a card.
4. The board takes all leftover height. Nothing around it gets a card border. 8 px between the eval bar and the board; 12 px (compact) between the board column and the side panel.
5. Reading text is capped at 68ch. Settings columns at 720 px. Dialog widths: 400, 520, 720 px.

## 4. Radius

Tailwind v4's default values unchanged; the work is using them by role and deleting arbitrary radii.

| Token           | Value        | Components                                                                                                            |
| --------------- | ------------ | --------------------------------------------------------------------------------------------------------------------- |
| `--radius-xs`   | 0.125rem (2) | Eval bar, chart bars, legend swatches, checkbox tick box                                                              |
| `--radius-sm`   | 0.25rem (4)  | Move cells, table and tree rows, menu items, inline move chips, eval chips, ECO and result chips, kbd keys, the board |
| `--radius-md`   | 0.375rem (6) | Buttons, inputs, selects, segmented controls, tabs, icon buttons, sidebar nav items, tooltips                         |
| `--radius-lg`   | 0.5rem (8)   | Popovers, menus, cards, wells, notices, toasts                                                                        |
| `--radius-xl`   | 0.75rem (12) | Dialogs, sheets, command palette, the inset main panel, onboarding cards                                              |
| `--radius-full` | 9999px       | Status badges, count pills, filter chips, avatars, switches, slider thumbs, dots                                      |

Rules:

- **Shape encodes type.** A pill is a status, count or filter. A 4 px rectangle is a data value (eval, ECO, result, move, key). Never swap them.
- **Controls move from 8 px to 6 px.** 8 px on a 28 to 32 px control reads soft and consumer.
- **Nested radius = outer radius minus padding.** An 8 px menu with 4 px padding holds 4 px items.
- Bare `rounded` (142 uses) already equals `--radius-sm`; write it as `rounded-sm` so the step is explicit.
- Optional lab experiment: `corner-shape: squircle` on `xl` surfaces; check Electron 42 support first.

## 5. Elevation

Borders and surface steps create depth. Shadows only mark things that float. Borders are 1 px everywhere (0.5 px hairlines look uneven at Windows scaling factors).

| Level      | What                                         | Fill (dark / light)        | Border                               | Shadow                                 |
| ---------- | -------------------------------------------- | -------------------------- | ------------------------------------ | -------------------------------------- |
| 0 Chrome   | Title bar, sidebar                           | `chrome` (n2 / n3)         | None between them                    | None                                   |
| 1 Canvas   | Inset main panel                             | `canvas` (n1 / n2)         | `line-subtle`, radius `xl`           | None                                   |
| 2 Surface  | Cards, in-page panels                        | `surface` (n2 / n1)        | `line-subtle`                        | None in dark; `shadow-raised` in light |
| 2b Sunken  | Wells, code blocks                           | `surface-sunken`           | `line-subtle`                        | None                                   |
| 2c Inputs  | Inputs, selects                              | `surface-sunken`           | `line-strong` (the 3:1 control edge) | None                                   |
| 3 Floating | Popovers, menus, tooltips, toasts, dropdowns | `surface-raised` (n3 / n1) | `line`                               | `shadow-popover`                       |
| 4 Modal    | Dialogs, sheets, command palette             | `surface-raised`           | `line`                               | `shadow-overlay` plus the scrim        |

Edge contrast on Slate: `line-subtle` 1.4 to 1.6 (dark) and 1.3 to 1.4 (light); `line` 1.8 to 2.0 and 1.5 to 1.7; `line-strong` 3.3 to 3.8 and 3.2 to 3.5. Dividers are decorative; control edges use `line-strong`.

| Token              | Dark                                                                                                                                    | Light                                                                                                                          |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `--shadow-raised`  | `none`                                                                                                                                  | `0 1px 2px oklch(0.2 0.012 277 / 0.06), 0 1px 1px oklch(0.2 0.012 277 / 0.04)`                                                 |
| `--shadow-popover` | `inset 0 1px 0 oklch(1 0 0 / 0.05), 0 0 0 1px oklch(0 0 0 / 0.5), 0 2px 6px oklch(0 0 0 / 0.3), 0 12px 32px -8px oklch(0 0 0 / 0.55)`   | `0 0 0 1px oklch(0.2 0.012 277 / 0.05), 0 2px 6px oklch(0.2 0.012 277 / 0.06), 0 12px 32px -8px oklch(0.2 0.012 277 / 0.16)`   |
| `--shadow-overlay` | `inset 0 1px 0 oklch(1 0 0 / 0.05), 0 0 0 1px oklch(0 0 0 / 0.5), 0 8px 24px oklch(0 0 0 / 0.35), 0 32px 80px -16px oklch(0 0 0 / 0.6)` | `0 0 0 1px oklch(0.2 0.012 277 / 0.05), 0 8px 24px oklch(0.2 0.012 277 / 0.08), 0 32px 80px -16px oklch(0.2 0.012 277 / 0.24)` |
| `--shadow-thumb`   | `0 1px 2px oklch(0 0 0 / 0.4)`                                                                                                          | `0 1px 2px oklch(0.2 0.012 277 / 0.2)`                                                                                         |
| `--scrim`          | `oklch(0 0 0 / 0.55)`                                                                                                                   | `oklch(0.25 0.012 277 / 0.32)`                                                                                                 |

Notes:

- In dark mode a shadow on the near-black canvas is almost invisible; the lighter `surface-raised` fill and the `line` border carry the separation. The black 1 px outer ring matters when a menu sits over the board's light squares.
- The dark `inset 0 1px 0` top highlight gives floating surfaces a lit top edge.
- `--shadow-panel-glass` stays as it is for the macOS glass chrome.
- No shadow on the board, on in-page cards in dark mode, or on buttons.
- No blur on scrims. Translucency belongs to the OS-level glass on the chrome only.
- The six `shadow-[inset_0_0_0_1px_...]` uses are borders: replace with `ring-1 ring-inset` and a line token.
- One scrim token replaces `bg-black/60` and `bg-black/45`.
- Tooltips are not inverted; they follow the floating level.

Layer order (matches the values already in the code):

| Token         | Value | Use                            |
| ------------- | ----- | ------------------------------ |
| `--z-sticky`  | 10    | Sticky headers, resize handles |
| `--z-float`   | 20    | In-panel floating controls     |
| `--z-popover` | 50    | Popovers, menus, dropdowns     |
| `--z-modal`   | 80    | Scrim and dialogs              |
| `--z-toast`   | 90    | Toasts                         |
| `--z-tooltip` | 100   | Tooltips                       |

## 6. Motion

The existing tokens are sound and widely adopted. Keep names and values; the two off-token durations (`duration-300`, `duration-500`) move to `emphasis`.

| Token                            | Value                            | Use                                                                  |
| -------------------------------- | -------------------------------- | -------------------------------------------------------------------- |
| `--transition-duration-micro`    | 120ms                            | Colour changes on controls; popover, menu and tooltip enter and exit |
| `--transition-duration-standard` | 180ms                            | Switch thumb, tab indicator, disclosure, toast enter, dialog exit    |
| `--transition-duration-emphasis` | 240ms                            | Dialog enter, sidebar collapse, view change, eval bar                |
| `--ease-standard`                | `cubic-bezier(0.2, 0, 0, 1)`     | Anything that stays on screen and changes                            |
| `--ease-enter`                   | `cubic-bezier(0.22, 1, 0.36, 1)` | Things arriving                                                      |
| `--ease-exit`                    | `cubic-bezier(0.55, 0, 1, 0.45)` | Things leaving                                                       |
| `--ease-spring`                  | `cubic-bezier(0.3, 1.3, 0.5, 1)` | Switch thumb and checkbox tick only                                  |

### 6.1 What animates

| Element                           | Motion                                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------------------- |
| Button, input, tab and nav colour | `micro`, `ease-standard`                                                                 |
| Button press                      | Scale to 0.98, `micro`. Buttons only, never rows or cells                                |
| Tooltip                           | Fade, `micro`; 400 ms delay before the first, none between neighbours                    |
| Popover, menu                     | Enter: fade and scale from 0.96, `micro`, `ease-enter`. Exit: fade, `micro`, `ease-exit` |
| Dialog, sheet, scrim              | Enter: fade and scale from 0.97, `emphasis`, `ease-enter`. Exit: `standard`, `ease-exit` |
| Toast                             | Enter: 4 px rise and fade, `standard`. Exit: fade, `micro`                               |
| Tab or segmented indicator        | Slide, `standard`, `ease-standard`                                                       |
| Switch thumb                      | `standard`, `ease-spring`                                                                |
| Disclosure                        | Height, `standard`, `ease-standard` (the only height animation allowed)                  |
| Sidebar collapse, view change     | `emphasis`, `ease-standard`                                                              |
| Eval bar                          | `emphasis`, `ease-standard`, on a transform, not on `height`                             |
| Loading indicators                | Appear only after 300 ms                                                                 |

Standing rules, already in `lib/ui.ts`: animate only `transform` and `opacity`; exits are shorter than enters.

### 6.2 What never animates

- **The board.** Piece movement is chessground's (`PIECE_MOVE_MS` and the board-animation setting). No CSS transitions on chessground elements. Last-move squares, selection, check, dots and arrows appear instantly with the move.
- **Numbers.** Evals, clocks, depth and node counts swap instantly. No count-up.
- **Move-list selection and scrolling.** Scroll-into-view is not smooth.
- **Row hover in dense lists** (moves, tables, menus, trees). Instant on and off.
- **Engine lines reordering.**
- **Focus rings.**
- **Drag-resizing panels.** One to one with the pointer.
- **List entrances.** No staggered reveals.
- **Theme switches.**

### 6.3 Reduced motion

Under `prefers-reduced-motion: reduce`, transitions go to 0 s and keyframes become plain fades:

| Thing                                 | Reduced-motion behaviour                                          |
| ------------------------------------- | ----------------------------------------------------------------- |
| Scale, rise and slide                 | Removed. Overlays keep a `micro` opacity fade                     |
| Board pieces                          | Chessground animation off (already wired through `reducedMotion`) |
| View transitions, sidebar collapse    | Instant                                                           |
| Live ping, confetti, decorative loops | Off; the ping becomes a static dot                                |
| Spinner                               | Stays; it is status                                               |
| Smooth scrolling                      | Off                                                               |

Two additions:

- An in-app Motion setting (System / Reduced / Full) that sets `data-motion` on the root, because many Windows users never find the OS switch.
- Decorative loops pause when the window is hidden or loses focus.

## 7. Iconography

Stay on Lucide. Its stroke width is defined on a 24-unit grid, so the rendered stroke shrinks with the icon; step the stroke per size to hold it near 1.2 px.

| Size token  | Size  | `strokeWidth` | Rendered stroke | Pairs with        | Use                                     |
| ----------- | ----- | ------------- | --------------- | ----------------- | --------------------------------------- |
| `--icon-xs` | 12 px | 2.25          | 1.13 px         | `2xs` text        | Chevrons, carets, close-in-chip only    |
| `--icon-sm` | 14 px | 2             | 1.17 px         | `2xs`, `xs` text  | Compact rows, `sm` controls             |
| `--icon-md` | 16 px | 1.75          | 1.17 px         | `sm`, `base` text | Default: buttons, nav, menus, title bar |
| `--icon-lg` | 20 px | 1.5           | 1.25 px         | `lg`, `xl` text   | Page headers, notices                   |
| `--icon-xl` | 24 px | 1.5           | 1.5 px          | `2xl` and up      | Empty states only                       |

- One `Icon` wrapper (or one CSS rule keyed on size) holds the pairs, so nobody passes `strokeWidth` by hand.
- The title-bar icon moves from 18 px to 16 px in its 28 px button.
- Icons are `fg-muted` at rest and `fg` on hover or when active. Gap to a label is 6 px, or 4 px in dense chips.
- Figurines in the move list are not icons; they size from the text.

## 8. Tokens for `packages/tokens/tokens.json`

Same shape as the colour contract: groups of `name`, `value`, `description`. Shadows and the scrim carry a second `light` value; adapt that key to whatever the rebuilt colour tokens use for modes. Names stay in Tailwind's theme namespaces so `scripts/generate-tokens.mjs` can emit them into `@theme` unchanged.

```json
{
  "description": "Ashwamat non-colour tokens: type, density, radius, elevation, motion, icons. App-level, not themable. Only the Elevation group differs between dark and light.",
  "groups": [
    {
      "title": "Font families — bundled, no CDN.",
      "tokens": [
        {
          "name": "--font-sans",
          "value": "\"Inter Variable\", \"Inter\", ui-sans-serif, system-ui, -apple-system, \"Segoe UI\", \"Noto Sans\", sans-serif, \"Apple Color Emoji\", \"Segoe UI Emoji\", \"Noto Color Emoji\"",
          "description": "All UI text, moves, engine lines, commentary and headings."
        },
        {
          "name": "--font-mono",
          "value": "\"Geist Mono Variable\", \"Geist Mono\", ui-monospace, \"SF Mono\", SFMono-Regular, Menlo, Consolas, monospace",
          "description": "Machine values: clocks, evals, depth, move numbers, ECO, results, FEN/PGN/UCI, keys. Ligatures off."
        }
      ]
    },
    {
      "title": "Type scale — size, line height, tracking per step.",
      "tokens": [
        {
          "name": "--text-2xs",
          "value": "0.6875rem",
          "description": "11 px. Captions, hints, eyebrows, badges, axis ticks, engine stats."
        },
        { "name": "--text-2xs--line-height", "value": "1rem", "description": "16 px." },
        { "name": "--text-2xs--letter-spacing", "value": "0.01em", "description": "" },
        {
          "name": "--text-xs",
          "value": "0.75rem",
          "description": "12 px. Field labels, table headers, supporting row text, eval chips, move numbers."
        },
        { "name": "--text-xs--line-height", "value": "1rem", "description": "16 px." },
        { "name": "--text-xs--letter-spacing", "value": "0em", "description": "" },
        {
          "name": "--text-sm",
          "value": "0.8125rem",
          "description": "13 px. UI body: rows, buttons, inputs, menus, tabs, engine lines, section titles."
        },
        { "name": "--text-sm--line-height", "value": "1.25rem", "description": "20 px." },
        { "name": "--text-sm--letter-spacing", "value": "0em", "description": "" },
        {
          "name": "--text-base",
          "value": "0.875rem",
          "description": "14 px. Move list main line, compact notes, large buttons."
        },
        { "name": "--text-base--line-height", "value": "1.25rem", "description": "20 px." },
        { "name": "--text-base--letter-spacing", "value": "-0.005em", "description": "" },
        {
          "name": "--text-lg",
          "value": "0.9375rem",
          "description": "15 px. Commentary body, card and dialog titles, player-strip clocks."
        },
        { "name": "--text-lg--line-height", "value": "1.5rem", "description": "24 px." },
        { "name": "--text-lg--letter-spacing", "value": "-0.01em", "description": "" },
        { "name": "--text-xl", "value": "1.25rem", "description": "20 px. Page titles." },
        { "name": "--text-xl--line-height", "value": "1.75rem", "description": "28 px." },
        { "name": "--text-xl--letter-spacing", "value": "-0.01em", "description": "" },
        {
          "name": "--text-2xl",
          "value": "1.5rem",
          "description": "24 px. Stat numerals, onboarding titles, focal clock."
        },
        { "name": "--text-2xl--line-height", "value": "2rem", "description": "32 px." },
        { "name": "--text-2xl--letter-spacing", "value": "-0.015em", "description": "" },
        {
          "name": "--text-3xl",
          "value": "2rem",
          "description": "32 px. Home, empty-state and onboarding hero."
        },
        { "name": "--text-3xl--line-height", "value": "2.5rem", "description": "40 px." },
        { "name": "--text-3xl--letter-spacing", "value": "-0.02em", "description": "" }
      ]
    },
    {
      "title": "Font weights — three only.",
      "tokens": [
        {
          "name": "--font-weight-normal",
          "value": "400",
          "description": "Body, reading text, inputs."
        },
        {
          "name": "--font-weight-medium",
          "value": "500",
          "description": "Buttons, tabs, nav, labels, moves, captions."
        },
        {
          "name": "--font-weight-semibold",
          "value": "600",
          "description": "Titles, headings, clocks, evals, annotation glyphs."
        }
      ]
    },
    {
      "title": "Density — plain CSS variables set by [data-density]; values are compact / comfortable.",
      "tokens": [
        {
          "name": "--row-h",
          "value": "1.75rem",
          "comfortable": "2.25rem",
          "description": "List, table and tree row height."
        },
        {
          "name": "--control-h",
          "value": "1.75rem",
          "comfortable": "2rem",
          "description": "Buttons, inputs, selects."
        },
        {
          "name": "--panel-pad",
          "value": "0.75rem",
          "comfortable": "1rem",
          "description": "Padding inside a panel or card."
        },
        {
          "name": "--cell-px",
          "value": "0.5rem",
          "comfortable": "0.75rem",
          "description": "Horizontal padding of a row or cell."
        },
        {
          "name": "--stack-gap",
          "value": "0.5rem",
          "comfortable": "0.75rem",
          "description": "Gap between sibling items."
        },
        {
          "name": "--section-gap",
          "value": "1rem",
          "comfortable": "1.5rem",
          "description": "Gap between sections of a panel."
        }
      ]
    },
    {
      "title": "Radius — one step per role.",
      "tokens": [
        {
          "name": "--radius-xs",
          "value": "0.125rem",
          "description": "Eval bar, chart bars, legend swatches."
        },
        {
          "name": "--radius-sm",
          "value": "0.25rem",
          "description": "Rows, cells, menu items, data chips, kbd, the board."
        },
        {
          "name": "--radius-md",
          "value": "0.375rem",
          "description": "Controls: buttons, inputs, selects, tabs, nav items, tooltips."
        },
        {
          "name": "--radius-lg",
          "value": "0.5rem",
          "description": "Popovers, menus, cards, wells, notices, toasts."
        },
        {
          "name": "--radius-xl",
          "value": "0.75rem",
          "description": "Dialogs, sheets, command palette, the inset main panel."
        },
        {
          "name": "--radius-full",
          "value": "9999px",
          "description": "Status badges, count pills, filter chips, avatars, switches."
        }
      ]
    },
    {
      "title": "Elevation — the only mode-dependent group; value is dark.",
      "tokens": [
        {
          "name": "--shadow-raised",
          "value": "none",
          "light": "0 1px 2px oklch(0.2 0.012 277 / 0.06), 0 1px 1px oklch(0.2 0.012 277 / 0.04)",
          "description": "In-page cards. Dark mode uses the border only."
        },
        {
          "name": "--shadow-popover",
          "value": "inset 0 1px 0 oklch(1 0 0 / 0.05), 0 0 0 1px oklch(0 0 0 / 0.5), 0 2px 6px oklch(0 0 0 / 0.3), 0 12px 32px -8px oklch(0 0 0 / 0.55)",
          "light": "0 0 0 1px oklch(0.2 0.012 277 / 0.05), 0 2px 6px oklch(0.2 0.012 277 / 0.06), 0 12px 32px -8px oklch(0.2 0.012 277 / 0.16)",
          "description": "Popovers, menus, tooltips, toasts."
        },
        {
          "name": "--shadow-overlay",
          "value": "inset 0 1px 0 oklch(1 0 0 / 0.05), 0 0 0 1px oklch(0 0 0 / 0.5), 0 8px 24px oklch(0 0 0 / 0.35), 0 32px 80px -16px oklch(0 0 0 / 0.6)",
          "light": "0 0 0 1px oklch(0.2 0.012 277 / 0.05), 0 8px 24px oklch(0.2 0.012 277 / 0.08), 0 32px 80px -16px oklch(0.2 0.012 277 / 0.24)",
          "description": "Dialogs, sheets, command palette."
        },
        {
          "name": "--shadow-thumb",
          "value": "0 1px 2px oklch(0 0 0 / 0.4)",
          "light": "0 1px 2px oklch(0.2 0.012 277 / 0.2)",
          "description": "Switch and slider thumbs."
        },
        {
          "name": "--scrim",
          "value": "oklch(0 0 0 / 0.55)",
          "light": "oklch(0.25 0.012 277 / 0.32)",
          "description": "Behind dialogs. No blur."
        }
      ]
    },
    {
      "title": "Layer order.",
      "tokens": [
        { "name": "--z-sticky", "value": "10", "description": "Sticky headers, resize handles." },
        { "name": "--z-float", "value": "20", "description": "In-panel floating controls." },
        { "name": "--z-popover", "value": "50", "description": "Popovers, menus, dropdowns." },
        { "name": "--z-modal", "value": "80", "description": "Scrim and dialogs." },
        { "name": "--z-toast", "value": "90", "description": "Toasts." },
        { "name": "--z-tooltip", "value": "100", "description": "Tooltips." }
      ]
    },
    {
      "title": "Motion — unchanged names and values.",
      "tokens": [
        {
          "name": "--transition-duration-micro",
          "value": "120ms",
          "description": "Colour changes; popover, menu and tooltip enter and exit."
        },
        {
          "name": "--transition-duration-standard",
          "value": "180ms",
          "description": "Switch, tab indicator, disclosure, toast enter, dialog exit."
        },
        {
          "name": "--transition-duration-emphasis",
          "value": "240ms",
          "description": "Dialog enter, sidebar collapse, view change, eval bar."
        },
        {
          "name": "--ease-standard",
          "value": "cubic-bezier(0.2, 0, 0, 1)",
          "description": "Things that stay and change."
        },
        {
          "name": "--ease-enter",
          "value": "cubic-bezier(0.22, 1, 0.36, 1)",
          "description": "Things arriving."
        },
        {
          "name": "--ease-exit",
          "value": "cubic-bezier(0.55, 0, 1, 0.45)",
          "description": "Things leaving."
        },
        {
          "name": "--ease-spring",
          "value": "cubic-bezier(0.3, 1.3, 0.5, 1)",
          "description": "Switch thumb and checkbox tick only."
        },
        {
          "name": "--motion-rise",
          "value": "4px",
          "description": "Rise distance for toasts and rise-in. 0 under reduced motion."
        }
      ]
    },
    {
      "title": "Icons — Lucide; stroke stepped so the rendered line stays near 1.2 px.",
      "tokens": [
        {
          "name": "--icon-xs",
          "value": "0.75rem",
          "stroke": "2.25",
          "description": "12 px. Chevrons, carets, close-in-chip only."
        },
        {
          "name": "--icon-sm",
          "value": "0.875rem",
          "stroke": "2",
          "description": "14 px. Compact rows and small controls."
        },
        {
          "name": "--icon-md",
          "value": "1rem",
          "stroke": "1.75",
          "description": "16 px. Default."
        },
        {
          "name": "--icon-lg",
          "value": "1.25rem",
          "stroke": "1.5",
          "description": "20 px. Page headers, notices."
        },
        {
          "name": "--icon-xl",
          "value": "1.5rem",
          "stroke": "1.5",
          "description": "24 px. Empty states only."
        }
      ]
    }
  ]
}
```

Tokens to delete: `--font-serif` (lab and marketing site) and the old dark-only `--shadow-*` values in `apps/desktop/src/renderer/src/styles/app.css`. `--shadow-panel-glass` stays.

## 9. Migration map

| Today                                                         | Becomes                                                                 |
| ------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `text-[0.8125rem]` (59), `text-[0.84375rem]` (17)             | `text-sm`                                                               |
| `text-[0.78125rem]`, `text-[12.5px]` (22)                     | `text-xs` for chips and labels; `text-sm` where it is a row's main text |
| `text-[0.9375rem]`, `text-[15px]` (16)                        | `text-lg`                                                               |
| `text-[0.90625rem]` (move list)                               | `text-base`                                                             |
| `text-[0.71875rem]`, `text-[0.6875rem]`, `text-[10px]`        | `text-2xs`                                                              |
| Existing `text-sm` (94)                                       | Unchanged class, now 13 px (intended consolidation)                     |
| Existing `text-base` (4), `text-lg` (1)                       | Check each by hand; their values changed                                |
| `font-serif` (6)                                              | Removed; commentary uses `text-lg`, compact notes `text-base`           |
| `font-bold` (10)                                              | `font-semibold`                                                         |
| `uppercase` (3)                                               | Sentence case                                                           |
| Bare `rounded` (142), `rounded-[4px]`, `rounded-[0.3125rem]`  | `rounded-sm`                                                            |
| `rounded-lg` on buttons, inputs, selects                      | `rounded-md`                                                            |
| `h-9` controls (24)                                           | `h-8`                                                                   |
| `gap-2.5`, `px-2.5` (61)                                      | `gap-2` or `gap-3`; `px-2` or `px-3`                                    |
| Arbitrary drop shadows (6)                                    | `shadow-popover` or removed                                             |
| `shadow-[inset_0_0_0_1px_...]` (6)                            | `ring-1 ring-inset ring-line-*`                                         |
| `bg-black/60`, `bg-black/45`                                  | `--scrim`                                                               |
| `duration-300`, `duration-500`                                | `duration-emphasis`                                                     |
| Hand-set `strokeWidth` on Lucide icons                        | The `Icon` wrapper's size pairs                                         |
| `selected && "font-semibold"` in `features/game/TreeView.tsx` | Removed                                                                 |

For the 233 `text-xs` uses (a judgement call, not mechanical): the main text of a row is `sm`; supporting text is `xs`. A row should not have both at 12 px.

## 10. Theme lab changes

For `design/prototypes/theme-lab/`:

1. Load Inter and Geist Mono; remove `--font-serif`.
2. Commentary: headline 15/24 weight 600, body 15/24 weight 400, both sans.
3. Replace the half-pixel sizes (10.5, 11.5, 12.5) and 10 px with scale steps.
4. Controls to 6 px radius; menus and cards 8 px; the main panel 12 px; move cells and data chips 4 px.
5. Move rows to 28 px; no weight change on the selected move.
6. Swap the two shadows for `--shadow-popover` and `--shadow-thumb`, with light values in light mode.
7. Add a "Type and density" section to the lab controls: sans (Inter / Geist), mono (Geist Mono / JetBrains Mono), density (compact / comfortable), control radius (6 / 8).

## 11. Not verified, and open points

- **Nothing was rendered.** Needs one pass by eye in the lab, in both modes.
- **Font details are from memory.** Confirm on download: the OFL 1.1 text in each release; that the Inter build has the `opsz` axis; Inter's `ss02` tag; that Geist Mono's zero is marked by default. Test string for both monos: `0O 1lI B8 5S 2Z +- -+ ->`.
- **Geist Mono's script coverage** is narrower than Inter's; mono carries ASCII-like data only, so non-Latin text falls back to the system mono.
- **Windows rendering at 11 px** should be checked on a 100%-scale display. If thin, move captions to 12 px.
- **Mono and sans on one line.** If Geist Mono looks larger than Inter in the lab, set mono 0.5 px smaller in chips instead of changing the scale.
- **Tailwind v4 named spacing keys** colliding with container names is from memory; the spec avoids the question.
- **`corner-shape: squircle`** support in Electron 42 is unconfirmed and optional.
- **Density as a user setting.** The variables allow a later "Comfortable lists" option; not proposed for now.
- **Brand wordmark typeface** is out of scope and should be decided with the logo.
