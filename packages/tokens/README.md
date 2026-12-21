# @chaturanga/tokens

Chaturanga's colour tokens and themes, shared by the desktop app, the marketing site and the Doop
design canvas so the three never drift. The spec is `design/colour-system.md` (with its Slate delta).

| File          | Kind      | Used by                                                                    |
| ------------- | --------- | -------------------------------------------------------------------------- |
| `tokens.json` | source    | edit this: ramps, the semantic contract, fixed tokens, palettes and themes |
| `theme.css`   | generated | the desktop renderer (Tailwind v4 `@theme`: `bg-canvas`, …, plus themes)   |
| `tokens.css`  | generated | sites without Tailwind (`:root` custom properties, plus themes)            |
| `themes.json` | generated | the theme list, `{ id, name, mode, group, source, licence }`, for a picker |
| `doop.json`   | generated | the Doop canvas's design tokens (Ashwamat Dark values)                     |

## How it is built

- **Ramps**: Ashwamat's authored OKLCH ramps (neutral, accent, success, warn, danger, orange,
  cyan, magenta), 12 steps per mode.
- **Semantic tokens** are the theme contract (`canvas`, `fg-muted`, `accent-solid`,
  `danger-line`, …). Ashwamat maps each to a ramp step per mode. `info` is an alias of the accent.
- **Fixed tokens** are the same in every theme: the move marks (`mark-*`, one value per mode, so
  players learn one set of colours), the side boxes (`side-*`), the two board-mark tones and the
  check glow (`board-*`), and the arrow fills (`arrow-*`). The board does not follow the app theme.
- **Themes**: Ashwamat Dark (the default: `:root` and Tailwind's `@theme`) and Ashwamat Light come
  from the ramps. A community theme is a set of **seeds** taken from its upstream palette by colour
  name: the background layers, the four text tiers, the brand, and the status hues. The generator
  derives the rest: soft tints, `-line` borders and hover steps are OKLCH mixes towards the canvas
  or the text colour, and `solid-fg` is whichever theme colour reads best on every solid fill.
- **Glass chrome** is not part of the contract: the generator writes an override block for
  `html.glass [data-chrome]` (the app's translucent titlebar and sidebar) and `[data-glass]` (the
  site's glass panels), per theme.

Apply a theme with `data-theme="<id>"` on `<html>` (or on any element, to preview one inside the
page). No theme picker exists yet; the app always runs Ashwamat Dark.

## Contrast

`node --test scripts/*.test.mjs` fails if any text pair or solid label of Ashwamat Dark or Light
drops under 4.5:1. Community themes are checked by the same function, but their failures are
reported (as test diagnostics), not thrown: most upstream themes are low-contrast by design on
their faintest text.

## Changing a colour

1. Edit `tokens.json`.
2. Run `pnpm generate:tokens` and commit the generated files with it.
   `node --test scripts/*.test.mjs` fails while a generated file is stale, and also when any CSS
   under `apps/` gives a `--color-*` token a literal colour (re-pointing one with `var(...)` is
   fine).
3. Update the Doop canvas: Doop cannot read this repo, so an agent pushes `doop.json` into the
   canvas's design tokens (`create_tokens` for new names, `set_tokens` for changed values or
   descriptions). `doop.json` is a JSON array, so it carries no "generated" header.

## Community themes: credits and licences

Each preset uses its project's published colours unchanged wherever a token maps to one; only the
tokens a theme has no colour for are mixed from its own colours. Theme names belong to their
authors; the presets are adaptations, not official ports.

| Theme                   | Source                                            | Licence | Notes                                                                |
| ----------------------- | ------------------------------------------------- | ------- | -------------------------------------------------------------------- |
| Everforest Dark, Light  | https://github.com/sainnhe/everforest             | MIT     | `autoload/everforest.vim`, medium contrast. Brand: green             |
| Gruvbox Dark, Light     | https://github.com/morhetz/gruvbox                | MIT/X11 | `colors/gruvbox.vim`; bright accents dark, faded light. Brand: blue  |
| Catppuccin Mocha, Latte | https://github.com/catppuccin/palette             | MIT     | `palette.json`, roles per the style guide. Brand: mauve              |
| Nord                    | https://github.com/nordtheme/nord                 | MIT     | `src/nord.css`, comment grey from the VS Code theme. Dark only       |
| Tokyo Night, Light      | https://github.com/enkia/tokyo-night-vscode-theme | MIT     | the VS Code theme's UI colours and README palette. Brand: blue       |
| Rosé Pine, Dawn         | https://github.com/rose-pine/palette              | MIT     | `palette.json`; no green, so pine stands in for success. Brand: iris |
| Dracula                 | https://github.com/dracula/dracula-theme          | MIT     | README palette, UI backgrounds from the VS Code theme. Dark only     |
| Solarized Dark, Light   | https://github.com/altercation/solarized          | MIT     | README; controls and lines mix base02/base2 with base01/base1        |

Each MIT-licensed palette is © its authors; the licence asks that the copyright and permission
notice be kept with substantial portions, which this table and the links above point to.
