import { useEffect, useState } from "react";
import { boardThemeSquareColors, type BoardTheme } from "@chaturanga/shared/types/settings";

/**
 * Board highlight tints (design/colour-system.md §5): the last move in the "sun" family (hue
 * 100–110), the selection in the accent hue (277), lightness and alpha picked per board so the tint
 * stays visible on both squares, with normal vision and under protanopia and deuteranopia. The
 * presets use the spec's table; custom square colours run the same rule at runtime
 * (board-highlight-rule.ts, loaded only for them).
 *
 * They reach board.css as variables on the board's mount node (useCgBoardBackground):
 * `--cg-last-move`, `--cg-selected`, `--cg-premove` (the selection 0.15 lighter in alpha) and
 * `--cg-selected-soft` (the selection at 0.35: destination hover, the coach's square ring).
 */

/** An sRGB colour, 0–255 channels, with its alpha. */
export type Tint = readonly [r: number, g: number, b: number, alpha: number];

/** The selection's usual tint: the accent hue at the lightness most boards take. */
const INDIGO = [93, 97, 224] as const;

/** Per preset: the last-move tint, then the selection's. */
const PRESETS: Record<BoardTheme, readonly [lastMove: Tint, selected: Tint]> = {
  brown: [
    [214, 191, 32, 0.6],
    [...INDIGO, 0.5]
  ],
  green: [
    [204, 205, 34, 0.6],
    [...INDIGO, 0.5]
  ],
  blue: [
    [179, 159, 25, 0.45],
    [...INDIGO, 0.6]
  ],
  purple: [
    [179, 159, 25, 0.45],
    [150, 162, 252, 0.6]
  ],
  gray: [
    [250, 223, 40, 0.55],
    [...INDIGO, 0.6]
  ],
  rose: [
    [200, 178, 30, 0.6],
    [...INDIGO, 0.6]
  ],
  newspaper: [
    [214, 191, 32, 0.6],
    [...INDIGO, 0.5]
  ],
  wood: [
    [179, 159, 25, 0.6],
    [...INDIGO, 0.5]
  ],
  walnut: [
    [250, 223, 40, 0.6],
    [...INDIGO, 0.5]
  ],
  slate: [
    [179, 159, 25, 0.5],
    [122, 131, 251, 0.55]
  ],
  sapphire: [
    [179, 159, 25, 0.45],
    [189, 199, 253, 0.6]
  ]
};

export type BoardHighlightVariables = Record<
  "--cg-last-move" | "--cg-selected" | "--cg-premove" | "--cg-selected-soft",
  string
>;

const css = ([r, g, b, alpha]: Tint) => `rgb(${r} ${g} ${b} / ${+alpha.toFixed(2)})`;
const withAlpha = ([r, g, b]: Tint, alpha: number): Tint => [r, g, b, alpha];

type SquareColors = { light: string; dark: string };

/** The highlight variables for these tints. */
export function highlightVariables([lastMove, selected]: readonly [
  Tint,
  Tint
]): BoardHighlightVariables {
  return {
    "--cg-last-move": css(lastMove),
    "--cg-selected": css(selected),
    "--cg-premove": css(withAlpha(selected, selected[3] - 0.15)),
    "--cg-selected-soft": css(withAlpha(selected, 0.35))
  };
}

const isBoardTheme = (id: string): id is BoardTheme => Object.hasOwn(PRESETS, id);

/** The presets' tints by their square colours ("#light/#dark", lower case). */
const PRESET_BY_SQUARES = new Map(
  Object.keys(boardThemeSquareColors)
    .filter(isBoardTheme)
    .map((id) => {
      const { light, dark } = boardThemeSquareColors[id];
      return [`${light}/${dark}`.toLowerCase(), PRESETS[id]] as const;
    })
);

/** A preset board's highlight variables, matched by its square colours; null for custom squares. */
export function presetHighlights({ light, dark }: SquareColors): BoardHighlightVariables | null {
  const tints = PRESET_BY_SQUARES.get(`${light}/${dark}`.toLowerCase());
  return tints ? highlightVariables(tints) : null;
}

/** The runtime rule, loaded on the first custom board (most players never pick custom squares). */
let ruleModule: Promise<typeof import("./board-highlight-rule")> | null = null;
const loadRule = () => (ruleModule ??= import("./board-highlight-rule"));

/**
 * The highlight variables for a board with these square colours: a preset's at once; custom
 * squares' once the rule has loaded (until then, and if it can't load, null: board.css's defaults).
 */
export function useBoardHighlights(colors: SquareColors | null): BoardHighlightVariables | null {
  const light = colors?.light;
  const dark = colors?.dark;
  const preset = light && dark ? presetHighlights({ light, dark }) : null;
  const [custom, setCustom] = useState<{ key: string; variables: BoardHighlightVariables } | null>(
    null
  );
  const key = `${light}/${dark}`;
  useEffect(() => {
    if (preset || !light || !dark) return;
    let cancelled = false;
    loadRule()
      .then(({ ruleHighlights }) => {
        if (!cancelled) setCustom({ key, variables: ruleHighlights({ light, dark }) });
      })
      // The default tints stay: the board still works, only less tuned to these squares.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [preset, light, dark, key]);
  return preset ?? (custom?.key === key ? custom.variables : null);
}
