/*
 * Theme lab colours. A theme family is { name, description, dark: { <token>: "oklch(...)" }, light: { ... } | null };
 * the keys are the token names in packages/tokens/tokens.json without the --color- prefix (all 53 of them).
 * A null mode shows as unavailable in the lab's Dark / Light switch.
 * To add a family (e.g. the designer's colour spec), append one object to FAMILIES. An optional
 * group: "Community" files it under Community in the theme picker; without one it is a Chaturanga theme.
 * "Current" dark was generated from tokens.json (converted to OKLCH); the rest are drafts, edit freely.
 */

/** Every colour token the app has, with its role (from tokens.json). */
export const TOKENS = [
  {
    "key": "chrome",
    "group": "Surfaces",
    "description": "Window chrome: the titlebar and the sidebar share it."
  },
  {
    "key": "chrome-glass",
    "group": "Surfaces",
    "description": "Glass window chrome: the chrome colour as a smoke tint over the macOS sidebar material."
  },
  {
    "key": "canvas",
    "group": "Surfaces",
    "description": "The inset content panel every view sits in (page background)."
  },
  {
    "key": "surface-sunken",
    "group": "Surfaces",
    "description": "Inputs, wells, code blocks, scroll lists inside a card."
  },
  {
    "key": "surface",
    "group": "Surfaces",
    "description": "Cards, panels, list rows."
  },
  {
    "key": "surface-raised",
    "group": "Surfaces",
    "description": "Modals, popovers, menus, tooltips."
  },
  {
    "key": "control",
    "group": "Surfaces",
    "description": "Neutral filled control (default button, selected-neutral)."
  },
  {
    "key": "control-hover",
    "group": "Surfaces",
    "description": "Hover state of neutral filled controls."
  },
  {
    "key": "line-subtle",
    "group": "Lines",
    "description": "Dividers inside a card, table rows."
  },
  {
    "key": "line",
    "group": "Lines",
    "description": "Default border for cards, inputs, buttons."
  },
  {
    "key": "line-strong",
    "group": "Lines",
    "description": "Emphasised border, variation rails, dashed empties."
  },
  {
    "key": "fg",
    "group": "Text",
    "description": "Primary text, headings, values."
  },
  {
    "key": "fg-secondary",
    "group": "Text",
    "description": "Body text inside panels, list-row titles."
  },
  {
    "key": "fg-muted",
    "group": "Text",
    "description": "Descriptions, secondary metadata."
  },
  {
    "key": "fg-subtle",
    "group": "Text",
    "description": "Captions, eyebrows, placeholders, disabled."
  },
  {
    "key": "accent",
    "group": "Brand accent",
    "description": "Focus rings, selected borders, chart lines, accent icons/text."
  },
  {
    "key": "accent-strong",
    "group": "Brand accent",
    "description": "Solid accent fill (selected move)."
  },
  {
    "key": "accent-soft",
    "group": "Brand accent",
    "description": "Tinted accent background (primary button, selected tile)."
  },
  {
    "key": "accent-fg",
    "group": "Brand accent",
    "description": "Text/icons placed on accent-soft."
  },
  {
    "key": "info",
    "group": "Status",
    "description": "Informational status."
  },
  {
    "key": "info-soft",
    "group": "Status",
    "description": "Tinted background behind info status."
  },
  {
    "key": "warn",
    "group": "Status",
    "description": "Warning status."
  },
  {
    "key": "warn-soft",
    "group": "Status",
    "description": "Tinted background behind warning status."
  },
  {
    "key": "caution",
    "group": "Status",
    "description": "Caution: between warn and danger."
  },
  {
    "key": "danger",
    "group": "Status",
    "description": "Danger / error status."
  },
  {
    "key": "danger-soft",
    "group": "Status",
    "description": "Tinted background behind danger status."
  },
  {
    "key": "control-glass",
    "group": "Glass chrome regions",
    "description": "control in glass chrome: lit-glass neutral fill."
  },
  {
    "key": "control-hover-glass",
    "group": "Glass chrome regions",
    "description": "control-hover in glass chrome."
  },
  {
    "key": "line-subtle-glass",
    "group": "Glass chrome regions",
    "description": "line-subtle in glass chrome."
  },
  {
    "key": "line-glass",
    "group": "Glass chrome regions",
    "description": "line in glass chrome; also the border of frosted floating surfaces."
  },
  {
    "key": "line-strong-glass",
    "group": "Glass chrome regions",
    "description": "line-strong in glass chrome."
  },
  {
    "key": "danger-soft-glass",
    "group": "Glass chrome regions",
    "description": "danger-soft in glass chrome: the danger colour as a translucent tint."
  },
  {
    "key": "fg-muted-glass",
    "group": "Glass chrome regions",
    "description": "fg-muted in glass chrome: a brighter step that holds contrast over a blurred desktop."
  },
  {
    "key": "fg-subtle-glass",
    "group": "Glass chrome regions",
    "description": "fg-subtle in glass chrome: a brighter step that stays AA on every surface."
  },
  {
    "key": "mark-book",
    "group": "Review marks",
    "description": "Book (opening theory) mark fill."
  },
  {
    "key": "mark-book-text",
    "group": "Review marks",
    "description": "Book SAN text: lighter, as the book fill is too dark to read as text."
  },
  {
    "key": "mark-brilliant",
    "group": "Review marks",
    "description": "Brilliant move mark."
  },
  {
    "key": "mark-great",
    "group": "Review marks",
    "description": "Great move mark."
  },
  {
    "key": "mark-excellent",
    "group": "Review marks",
    "description": "Excellent move mark."
  },
  {
    "key": "mark-good",
    "group": "Review marks",
    "description": "Good move mark."
  },
  {
    "key": "mark-inaccuracy",
    "group": "Review marks",
    "description": "Inaccuracy mark."
  },
  {
    "key": "mark-mistake",
    "group": "Review marks",
    "description": "Mistake mark."
  },
  {
    "key": "mark-blunder",
    "group": "Review marks",
    "description": "Blunder mark."
  },
  {
    "key": "mark-miss",
    "group": "Review marks",
    "description": "Missed win mark."
  },
  {
    "key": "mark-fg",
    "group": "Review marks",
    "description": "The glyph or text drawn on a mark's fill."
  },
  {
    "key": "square-ref",
    "group": "Board and players",
    "description": "Squares the AI commentary names (\"the pawn on e6\"): warm sand; resting on one paints that board square in the same tone."
  },
  {
    "key": "piece-white",
    "group": "Board and players",
    "description": "White piece swatch (side-to-move dots, player badges)."
  },
  {
    "key": "piece-black",
    "group": "Board and players",
    "description": "Black piece swatch (side-to-move dots, player badges)."
  },
  {
    "key": "eval-white",
    "group": "Board and players",
    "description": "Eval bar and review charts: White's share."
  },
  {
    "key": "eval-black",
    "group": "Board and players",
    "description": "Eval bar and review charts: Black's share (warm dark grey)."
  },
  {
    "key": "side-white",
    "group": "Board and players",
    "description": "Side box (board clock) for White: a light box."
  },
  {
    "key": "side-white-fg",
    "group": "Board and players",
    "description": "Text on White's side box."
  },
  {
    "key": "side-black",
    "group": "Board and players",
    "description": "Side box (board clock) for Black: a dark box."
  }
];

/** Today's app colours (tokens.json). */
const CURRENT_DARK = {
  "chrome": "oklch(0.2266 0.006 271.15)",
  "chrome-glass": "oklch(0.2266 0.006 271.15 / 0.94)",
  "canvas": "oklch(0.1854 0.0052 248.11)",
  "surface-sunken": "oklch(0.1993 0.0068 258.37)",
  "surface": "oklch(0.2169 0.0066 258.37)",
  "surface-raised": "oklch(0.2463 0.0088 255.59)",
  "control": "oklch(0.2759 0.0102 260.7)",
  "control-hover": "oklch(0.3147 0.0128 253)",
  "line-subtle": "oklch(0.2672 0.0086 255.58)",
  "line": "oklch(0.3147 0.0128 253)",
  "line-strong": "oklch(0.3653 0.0123 252.96)",
  "fg": "oklch(0.9585 0.0098 87.47)",
  "fg-secondary": "oklch(0.8906 0.0076 260.73)",
  "fg-muted": "oklch(0.7466 0.011 261.78)",
  "fg-subtle": "oklch(0.6083 0.0167 260.72)",
  "accent": "oklch(0.7305 0.1059 131.97)",
  "accent-strong": "oklch(0.5483 0.0946 133.75)",
  "accent-soft": "oklch(0.3108 0.0318 146.47)",
  "accent-fg": "oklch(0.9091 0.05 128.54)",
  "info": "oklch(0.7137 0.1434 254.62)",
  "info-soft": "oklch(0.2695 0.0219 254.2)",
  "warn": "oklch(0.7699 0.1131 82.14)",
  "warn-soft": "oklch(0.2645 0.0234 80.82)",
  "caution": "oklch(0.7878 0.1172 61.46)",
  "danger": "oklch(0.7874 0.1234 28.02)",
  "danger-soft": "oklch(0.277 0.0411 27.11)",
  "control-glass": "oklch(1 0 0 / 0.09)",
  "control-hover-glass": "oklch(1 0 0 / 0.13)",
  "line-subtle-glass": "oklch(1 0 0 / 0.07)",
  "line-glass": "oklch(1 0 0 / 0.1)",
  "line-strong-glass": "oklch(1 0 0 / 0.16)",
  "danger-soft-glass": "oklch(0.7874 0.1234 28.02 / 0.14)",
  "fg-muted-glass": "oklch(0.8067 0.0108 261.79)",
  "fg-subtle-glass": "oklch(0.6678 0.015 258.36)",
  "mark-book": "oklch(0.648 0.0625 68.88)",
  "mark-book-text": "oklch(0.7389 0.0674 64.19)",
  "mark-brilliant": "oklch(0.5302 0.1587 144.66)",
  "mark-great": "oklch(0.6512 0.1925 144.92)",
  "mark-excellent": "oklch(0.6778 0.1561 139.64)",
  "mark-good": "oklch(0.6512 0.1925 144.92)",
  "mark-inaccuracy": "oklch(0.7345 0.1174 236.18)",
  "mark-mistake": "oklch(0.7527 0.1576 76.77)",
  "mark-blunder": "oklch(0.6292 0.1754 23.61)",
  "mark-miss": "oklch(0.6292 0.1754 23.61)",
  "mark-fg": "oklch(1 0 0)",
  "square-ref": "oklch(0.8238 0.0741 84.29)",
  "piece-white": "oklch(0.9287 0.0292 89.58)",
  "piece-black": "oklch(0.3068 0.0129 253.01)",
  "eval-white": "oklch(1 0 0)",
  "eval-black": "oklch(0.3616 0.0079 75.31)",
  "side-white": "oklch(0.9195 0.0169 88)",
  "side-white-fg": "oklch(0.2038 0.0067 258.37)",
  "side-black": "oklch(0.1588 0.0045 264.44)"
};

/** Warm dark: today's colours with the cool greys turned warm (hue 85). */
const WARM_DARK = {
  "chrome": "oklch(0.2266 0.0054 85)",
  "chrome-glass": "oklch(0.2266 0.0054 85 / 0.94)",
  "canvas": "oklch(0.1854 0.005 85)",
  "surface-sunken": "oklch(0.1993 0.0061 85)",
  "surface": "oklch(0.2169 0.006 85)",
  "surface-raised": "oklch(0.2463 0.0079 85)",
  "control": "oklch(0.2759 0.0092 85)",
  "control-hover": "oklch(0.3147 0.0115 85)",
  "line-subtle": "oklch(0.2672 0.0078 85)",
  "line": "oklch(0.3147 0.0115 85)",
  "line-strong": "oklch(0.3653 0.0111 85)",
  "fg": "oklch(0.9585 0.0098 87.47)",
  "fg-secondary": "oklch(0.8906 0.0068 85)",
  "fg-muted": "oklch(0.7466 0.0099 85)",
  "fg-subtle": "oklch(0.6083 0.012 85)",
  "accent": "oklch(0.7305 0.1059 131.97)",
  "accent-strong": "oklch(0.5483 0.0946 133.75)",
  "accent-soft": "oklch(0.3108 0.0318 146.47)",
  "accent-fg": "oklch(0.9091 0.05 128.54)",
  "info": "oklch(0.7137 0.1434 254.62)",
  "info-soft": "oklch(0.2695 0.0219 254.2)",
  "warn": "oklch(0.7699 0.1131 82.14)",
  "warn-soft": "oklch(0.2645 0.0234 80.82)",
  "caution": "oklch(0.7878 0.1172 61.46)",
  "danger": "oklch(0.7874 0.1234 28.02)",
  "danger-soft": "oklch(0.277 0.0411 27.11)",
  "control-glass": "oklch(1 0 0 / 0.09)",
  "control-hover-glass": "oklch(1 0 0 / 0.13)",
  "line-subtle-glass": "oklch(1 0 0 / 0.07)",
  "line-glass": "oklch(1 0 0 / 0.1)",
  "line-strong-glass": "oklch(1 0 0 / 0.16)",
  "danger-soft-glass": "oklch(0.7874 0.1234 28.02 / 0.14)",
  "fg-muted-glass": "oklch(0.8067 0.0097 85)",
  "fg-subtle-glass": "oklch(0.6678 0.012 85)",
  "mark-book": "oklch(0.648 0.0625 68.88)",
  "mark-book-text": "oklch(0.7389 0.0674 64.19)",
  "mark-brilliant": "oklch(0.5302 0.1587 144.66)",
  "mark-great": "oklch(0.6512 0.1925 144.92)",
  "mark-excellent": "oklch(0.6778 0.1561 139.64)",
  "mark-good": "oklch(0.6512 0.1925 144.92)",
  "mark-inaccuracy": "oklch(0.7345 0.1174 236.18)",
  "mark-mistake": "oklch(0.7527 0.1576 76.77)",
  "mark-blunder": "oklch(0.6292 0.1754 23.61)",
  "mark-miss": "oklch(0.6292 0.1754 23.61)",
  "mark-fg": "oklch(1 0 0)",
  "square-ref": "oklch(0.8238 0.0741 84.29)",
  "piece-white": "oklch(0.9287 0.0292 89.58)",
  "piece-black": "oklch(0.3068 0.0129 253.01)",
  "eval-white": "oklch(1 0 0)",
  "eval-black": "oklch(0.3616 0.0079 75.31)",
  "side-white": "oklch(0.9195 0.0169 88)",
  "side-white-fg": "oklch(0.2038 0.0067 258.37)",
  "side-black": "oklch(0.1588 0.0045 264.44)"
};

/** Warm light ("Paper"): cream surfaces, the sage brand darkened for contrast. */
const WARM_LIGHT = {
  "chrome": "oklch(0.945 0.008 85)",
  "chrome-glass": "oklch(0.945 0.008 85 / 0.9)",
  "canvas": "oklch(0.975 0.006 85)",
  "surface-sunken": "oklch(0.955 0.007 85)",
  "surface": "oklch(0.99 0.004 85)",
  "surface-raised": "oklch(1 0 0)",
  "control": "oklch(0.93 0.008 85)",
  "control-hover": "oklch(0.9 0.01 85)",
  "line-subtle": "oklch(0.92 0.008 85)",
  "line": "oklch(0.87 0.01 85)",
  "line-strong": "oklch(0.8 0.012 85)",
  "fg": "oklch(0.22 0.012 85)",
  "fg-secondary": "oklch(0.32 0.012 85)",
  "fg-muted": "oklch(0.43 0.012 85)",
  "fg-subtle": "oklch(0.5 0.012 85)",
  "accent": "oklch(0.5 0.12 135)",
  "accent-strong": "oklch(0.48 0.12 138)",
  "accent-soft": "oklch(0.94 0.04 135)",
  "accent-fg": "oklch(0.34 0.08 135)",
  "info": "oklch(0.52 0.15 255)",
  "info-soft": "oklch(0.955 0.025 255)",
  "warn": "oklch(0.56 0.12 75)",
  "warn-soft": "oklch(0.955 0.04 85)",
  "caution": "oklch(0.58 0.14 55)",
  "danger": "oklch(0.53 0.17 25)",
  "danger-soft": "oklch(0.95 0.03 25)",
  "control-glass": "oklch(0 0 0 / 0.05)",
  "control-hover-glass": "oklch(0 0 0 / 0.08)",
  "line-subtle-glass": "oklch(0 0 0 / 0.06)",
  "line-glass": "oklch(0 0 0 / 0.09)",
  "line-strong-glass": "oklch(0 0 0 / 0.14)",
  "danger-soft-glass": "oklch(0.53 0.17 25 / 0.12)",
  "fg-muted-glass": "oklch(0.4 0.012 85)",
  "fg-subtle-glass": "oklch(0.47 0.012 85)",
  "mark-book": "oklch(0.648 0.0625 68.88)",
  "mark-book-text": "oklch(0.5 0.07 65)",
  "mark-brilliant": "oklch(0.5302 0.1587 144.66)",
  "mark-great": "oklch(0.6512 0.1925 144.92)",
  "mark-excellent": "oklch(0.6778 0.1561 139.64)",
  "mark-good": "oklch(0.6512 0.1925 144.92)",
  "mark-inaccuracy": "oklch(0.7345 0.1174 236.18)",
  "mark-mistake": "oklch(0.7527 0.1576 76.77)",
  "mark-blunder": "oklch(0.6292 0.1754 23.61)",
  "mark-miss": "oklch(0.6292 0.1754 23.61)",
  "mark-fg": "oklch(1 0 0)",
  "square-ref": "oklch(0.55 0.1 70)",
  "piece-white": "oklch(0.9287 0.0292 89.58)",
  "piece-black": "oklch(0.3068 0.0129 253.01)",
  "eval-white": "oklch(1 0 0)",
  "eval-black": "oklch(0.36 0.008 75)",
  "side-white": "oklch(0.99 0.004 85)",
  "side-white-fg": "oklch(0.2038 0.0067 258.37)",
  "side-black": "oklch(0.24 0.01 85)"
};

/** Midnight dark: an example community theme, blue-violet surfaces and a violet brand. */
const MIDNIGHT_DARK = {
  "chrome": "oklch(0.2 0.03 270)",
  "chrome-glass": "oklch(0.2 0.03 270 / 0.92)",
  "canvas": "oklch(0.165 0.028 268)",
  "surface-sunken": "oklch(0.18 0.03 268)",
  "surface": "oklch(0.205 0.032 268)",
  "surface-raised": "oklch(0.24 0.035 268)",
  "control": "oklch(0.27 0.038 268)",
  "control-hover": "oklch(0.31 0.042 268)",
  "line-subtle": "oklch(0.26 0.034 268)",
  "line": "oklch(0.31 0.04 268)",
  "line-strong": "oklch(0.37 0.045 268)",
  "fg": "oklch(0.95 0.012 260)",
  "fg-secondary": "oklch(0.87 0.02 262)",
  "fg-muted": "oklch(0.73 0.03 264)",
  "fg-subtle": "oklch(0.61 0.035 266)",
  "accent": "oklch(0.74 0.13 300)",
  "accent-strong": "oklch(0.55 0.16 298)",
  "accent-soft": "oklch(0.3 0.07 298)",
  "accent-fg": "oklch(0.9 0.05 300)",
  "info": "oklch(0.74 0.12 230)",
  "info-soft": "oklch(0.27 0.045 235)",
  "warn": "oklch(0.8 0.12 85)",
  "warn-soft": "oklch(0.27 0.035 85)",
  "caution": "oklch(0.78 0.13 60)",
  "danger": "oklch(0.74 0.15 15)",
  "danger-soft": "oklch(0.28 0.06 15)",
  "control-glass": "oklch(1 0 0 / 0.09)",
  "control-hover-glass": "oklch(1 0 0 / 0.13)",
  "line-subtle-glass": "oklch(1 0 0 / 0.07)",
  "line-glass": "oklch(1 0 0 / 0.1)",
  "line-strong-glass": "oklch(1 0 0 / 0.16)",
  "danger-soft-glass": "oklch(0.74 0.15 15 / 0.14)",
  "fg-muted-glass": "oklch(0.8 0.025 264)",
  "fg-subtle-glass": "oklch(0.68 0.03 266)",
  "mark-book": "oklch(0.648 0.0625 68.88)",
  "mark-book-text": "oklch(0.7389 0.0674 64.19)",
  "mark-brilliant": "oklch(0.5302 0.1587 144.66)",
  "mark-great": "oklch(0.6512 0.1925 144.92)",
  "mark-excellent": "oklch(0.6778 0.1561 139.64)",
  "mark-good": "oklch(0.6512 0.1925 144.92)",
  "mark-inaccuracy": "oklch(0.7345 0.1174 236.18)",
  "mark-mistake": "oklch(0.7527 0.1576 76.77)",
  "mark-blunder": "oklch(0.6292 0.1754 23.61)",
  "mark-miss": "oklch(0.6292 0.1754 23.61)",
  "mark-fg": "oklch(1 0 0)",
  "square-ref": "oklch(0.82 0.09 200)",
  "piece-white": "oklch(0.9287 0.0292 89.58)",
  "piece-black": "oklch(0.3 0.04 268)",
  "eval-white": "oklch(1 0 0)",
  "eval-black": "oklch(0.33 0.035 268)",
  "side-white": "oklch(0.92 0.015 262)",
  "side-white-fg": "oklch(0.2 0.03 268)",
  "side-black": "oklch(0.13 0.025 268)"
};

/** Midnight light: the same violet brand on cool near-white surfaces. */
const MIDNIGHT_LIGHT = {
  "chrome": "oklch(0.94 0.012 270)",
  "chrome-glass": "oklch(0.94 0.012 270 / 0.9)",
  "canvas": "oklch(0.975 0.007 270)",
  "surface-sunken": "oklch(0.955 0.01 270)",
  "surface": "oklch(0.99 0.004 270)",
  "surface-raised": "oklch(1 0 0)",
  "control": "oklch(0.93 0.012 270)",
  "control-hover": "oklch(0.9 0.016 270)",
  "line-subtle": "oklch(0.92 0.012 270)",
  "line": "oklch(0.87 0.018 270)",
  "line-strong": "oklch(0.8 0.022 270)",
  "fg": "oklch(0.22 0.03 270)",
  "fg-secondary": "oklch(0.32 0.03 270)",
  "fg-muted": "oklch(0.43 0.03 268)",
  "fg-subtle": "oklch(0.5 0.03 266)",
  "accent": "oklch(0.52 0.17 300)",
  "accent-strong": "oklch(0.48 0.18 298)",
  "accent-soft": "oklch(0.94 0.04 300)",
  "accent-fg": "oklch(0.36 0.12 300)",
  "info": "oklch(0.52 0.13 235)",
  "info-soft": "oklch(0.955 0.025 235)",
  "warn": "oklch(0.56 0.12 75)",
  "warn-soft": "oklch(0.955 0.04 85)",
  "caution": "oklch(0.58 0.14 55)",
  "danger": "oklch(0.54 0.18 15)",
  "danger-soft": "oklch(0.95 0.03 15)",
  "control-glass": "oklch(0 0 0 / 0.05)",
  "control-hover-glass": "oklch(0 0 0 / 0.08)",
  "line-subtle-glass": "oklch(0 0 0 / 0.06)",
  "line-glass": "oklch(0 0 0 / 0.09)",
  "line-strong-glass": "oklch(0 0 0 / 0.14)",
  "danger-soft-glass": "oklch(0.54 0.18 15 / 0.12)",
  "fg-muted-glass": "oklch(0.4 0.03 268)",
  "fg-subtle-glass": "oklch(0.47 0.03 266)",
  "mark-book": "oklch(0.648 0.0625 68.88)",
  "mark-book-text": "oklch(0.5 0.07 65)",
  "mark-brilliant": "oklch(0.5302 0.1587 144.66)",
  "mark-great": "oklch(0.6512 0.1925 144.92)",
  "mark-excellent": "oklch(0.6778 0.1561 139.64)",
  "mark-good": "oklch(0.6512 0.1925 144.92)",
  "mark-inaccuracy": "oklch(0.7345 0.1174 236.18)",
  "mark-mistake": "oklch(0.7527 0.1576 76.77)",
  "mark-blunder": "oklch(0.6292 0.1754 23.61)",
  "mark-miss": "oklch(0.6292 0.1754 23.61)",
  "mark-fg": "oklch(1 0 0)",
  "square-ref": "oklch(0.52 0.09 210)",
  "piece-white": "oklch(0.9287 0.0292 89.58)",
  "piece-black": "oklch(0.3 0.04 268)",
  "eval-white": "oklch(1 0 0)",
  "eval-black": "oklch(0.33 0.035 268)",
  "side-white": "oklch(0.99 0.004 270)",
  "side-white-fg": "oklch(0.2 0.03 268)",
  "side-black": "oklch(0.24 0.03 268)"
};



/* ------------------------------------------------------------------ community themes */

/*
 * Popular editor themes, built from each project's published palette. The hex values below are copied
 * from the upstream files named above each palette and used unchanged; a token gets a derived colour
 * (a mix of the theme's own colours) only where the theme has none: soft tints, glass variants and the
 * odd hover step. themeTokens() turns one theme's role picks into the full token set.
 */

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** "#rrggbb" to OKLab [L, a, b]. */
function hexToOklab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}

function oklabToOklch([L, a, b], alpha = 1) {
  const C = Math.hypot(a, b);
  const H = C < 0.0005 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return `oklch(${+L.toFixed(4)} ${+C.toFixed(4)} ${+H.toFixed(2)}${alpha < 1 ? ` / ${alpha}` : ""})`;
}

/** A theme colour as an OKLCH string; with alpha < 1, translucent. A value that is already OKLCH passes through. */
const ok = (color, alpha = 1) => (color.startsWith("#") ? oklabToOklch(hexToOklab(color), alpha) : color);

/** Mix two theme colours in OKLab: t = 0 gives a, t = 1 gives b. Only for tokens the theme has no colour for. */
function mix(a, b, t) {
  const p = hexToOklab(a);
  const q = hexToOklab(b);
  return oklabToOklch(p.map((v, i) => v + (q[i] - v) * t));
}

/**
 * The full token set from one theme's role picks (hex from its palette, or a mix()).
 * Required: chrome canvas sunken surface raised control controlHover lineSubtle line lineStrong
 * fg fgSecondary fgMuted fgSubtle accent info warn caution danger success special book markFg.
 * Optional: accentSoft infoSoft warnSoft dangerSoft (the theme's own tinted backgrounds), squareRef.
 */
function themeTokens(mode, t) {
  const dark = mode === "dark";
  const soft = (color) => mix(t.canvas, color, dark ? 0.18 : 0.12);
  // Clock boxes, piece swatches and the eval bar: the theme's lightest and darkest neutrals.
  const light = dark ? t.fg : t.surface;
  const deep = dark ? t.controlHover : t.fg;
  return {
    chrome: ok(t.chrome),
    "chrome-glass": ok(t.chrome, 0.94),
    canvas: ok(t.canvas),
    "surface-sunken": ok(t.sunken),
    surface: ok(t.surface),
    "surface-raised": ok(t.raised),
    control: ok(t.control),
    "control-hover": ok(t.controlHover),
    "line-subtle": ok(t.lineSubtle),
    line: ok(t.line),
    "line-strong": ok(t.lineStrong),
    fg: ok(t.fg),
    "fg-secondary": ok(t.fgSecondary),
    "fg-muted": ok(t.fgMuted),
    "fg-subtle": ok(t.fgSubtle),
    accent: ok(t.accent),
    "accent-strong": ok(t.accent),
    "accent-soft": t.accentSoft ? ok(t.accentSoft) : soft(t.accent),
    "accent-fg": ok(t.accent),
    info: ok(t.info),
    "info-soft": t.infoSoft ? ok(t.infoSoft) : soft(t.info),
    warn: ok(t.warn),
    "warn-soft": t.warnSoft ? ok(t.warnSoft) : soft(t.warn),
    caution: ok(t.caution),
    danger: ok(t.danger),
    "danger-soft": t.dangerSoft ? ok(t.dangerSoft) : soft(t.danger),
    "control-glass": ok(t.fg, 0.09),
    "control-hover-glass": ok(t.fg, 0.13),
    "line-subtle-glass": ok(t.fg, 0.07),
    "line-glass": ok(t.fg, 0.1),
    "line-strong-glass": ok(t.fg, 0.16),
    "danger-soft-glass": ok(t.danger, 0.14),
    "fg-muted-glass": ok(t.fgMuted),
    "fg-subtle-glass": ok(t.fgSubtle),
    "mark-book": ok(t.book),
    "mark-book-text": ok(t.fgMuted),
    "mark-brilliant": ok(t.special),
    "mark-great": ok(t.special),
    "mark-excellent": ok(t.success),
    "mark-good": ok(t.success),
    "mark-inaccuracy": ok(t.warn),
    "mark-mistake": ok(t.caution),
    "mark-blunder": ok(t.danger),
    "mark-miss": ok(t.danger),
    "mark-fg": ok(t.markFg),
    "square-ref": ok(t.squareRef ?? t.accent),
    "piece-white": ok(light),
    "piece-black": ok(deep),
    "eval-white": ok(light),
    "eval-black": ok(deep),
    "side-white": ok(light),
    "side-white-fg": ok(dark ? t.canvas : t.fg),
    "side-black": ok(deep),
    "side-black-fg": ok(dark ? t.fg : t.surface)
  };
}

/*
 * Everforest, "medium" contrast. Colours from sainnhe/everforest, autoload/everforest.vim (MIT).
 * https://github.com/sainnhe/everforest
 * Brand: green, the colour Everforest's own UI uses for the selected menu item, tab and search match.
 */
const EVERFOREST_DARK = {
  bg_dim: "#232a2e",
  bg0: "#2d353b",
  bg1: "#343f44",
  bg2: "#3d484d",
  bg3: "#475258",
  bg4: "#4f585e",
  bg5: "#56635f",
  bg_red: "#514045",
  bg_yellow: "#4d4c43",
  bg_green: "#425047",
  bg_blue: "#3a515d",
  fg: "#d3c6aa",
  red: "#e67e80",
  orange: "#e69875",
  yellow: "#dbbc7f",
  green: "#a7c080",
  aqua: "#83c092",
  blue: "#7fbbb3",
  purple: "#d699b6",
  grey0: "#7a8478",
  grey1: "#859289",
  grey2: "#9da9a0"
};
const EVERFOREST_LIGHT = {
  bg_dim: "#efebd4",
  bg0: "#fdf6e3",
  bg1: "#f4f0d9",
  bg2: "#efebd4",
  bg3: "#e6e2cc",
  bg4: "#e0dcc7",
  bg5: "#bdc3af",
  bg_red: "#fde3da",
  bg_yellow: "#faedcd",
  bg_green: "#f0f1d2",
  bg_blue: "#e9f0e9",
  fg: "#5c6a72",
  red: "#f85552",
  orange: "#f57d26",
  yellow: "#dfa000",
  green: "#8da101",
  aqua: "#35a77c",
  blue: "#3a94c5",
  purple: "#df69ba",
  grey0: "#a6b0a0",
  grey1: "#939f91",
  grey2: "#829181"
};
const EVERFOREST_DARK_TOKENS = themeTokens("dark", {
  chrome: EVERFOREST_DARK.bg_dim,
  canvas: EVERFOREST_DARK.bg0,
  sunken: EVERFOREST_DARK.bg_dim,
  surface: EVERFOREST_DARK.bg1,
  raised: EVERFOREST_DARK.bg2,
  control: EVERFOREST_DARK.bg3,
  controlHover: EVERFOREST_DARK.bg4,
  lineSubtle: EVERFOREST_DARK.bg3,
  line: EVERFOREST_DARK.bg4,
  lineStrong: EVERFOREST_DARK.bg5,
  fg: EVERFOREST_DARK.fg,
  fgSecondary: EVERFOREST_DARK.grey2,
  fgMuted: EVERFOREST_DARK.grey1,
  fgSubtle: EVERFOREST_DARK.grey0,
  accent: EVERFOREST_DARK.green,
  accentSoft: EVERFOREST_DARK.bg_green,
  info: EVERFOREST_DARK.blue,
  infoSoft: EVERFOREST_DARK.bg_blue,
  warn: EVERFOREST_DARK.yellow,
  warnSoft: EVERFOREST_DARK.bg_yellow,
  caution: EVERFOREST_DARK.orange,
  danger: EVERFOREST_DARK.red,
  dangerSoft: EVERFOREST_DARK.bg_red,
  success: EVERFOREST_DARK.green,
  special: EVERFOREST_DARK.aqua,
  book: EVERFOREST_DARK.grey1,
  markFg: EVERFOREST_DARK.bg0,
  squareRef: EVERFOREST_DARK.blue
});

const EVERFOREST_LIGHT_TOKENS = themeTokens("light", {
  chrome: EVERFOREST_LIGHT.bg_dim,
  canvas: EVERFOREST_LIGHT.bg0,
  sunken: EVERFOREST_LIGHT.bg1,
  surface: EVERFOREST_LIGHT.bg0,
  raised: EVERFOREST_LIGHT.bg0,
  control: EVERFOREST_LIGHT.bg2,
  controlHover: EVERFOREST_LIGHT.bg3,
  lineSubtle: EVERFOREST_LIGHT.bg3,
  line: EVERFOREST_LIGHT.bg4,
  lineStrong: EVERFOREST_LIGHT.bg5,
  fg: EVERFOREST_LIGHT.fg,
  fgSecondary: EVERFOREST_LIGHT.grey2,
  fgMuted: EVERFOREST_LIGHT.grey1,
  fgSubtle: EVERFOREST_LIGHT.grey0,
  accent: EVERFOREST_LIGHT.green,
  accentSoft: EVERFOREST_LIGHT.bg_green,
  info: EVERFOREST_LIGHT.blue,
  infoSoft: EVERFOREST_LIGHT.bg_blue,
  warn: EVERFOREST_LIGHT.yellow,
  warnSoft: EVERFOREST_LIGHT.bg_yellow,
  caution: EVERFOREST_LIGHT.orange,
  danger: EVERFOREST_LIGHT.red,
  dangerSoft: EVERFOREST_LIGHT.bg_red,
  success: EVERFOREST_LIGHT.green,
  special: EVERFOREST_LIGHT.aqua,
  book: EVERFOREST_LIGHT.grey1,
  markFg: EVERFOREST_LIGHT.bg0,
  squareRef: EVERFOREST_LIGHT.blue
});

/*
 * Gruvbox. Colours from morhetz/gruvbox, colors/gruvbox.vim (MIT/X11).
 * https://github.com/morhetz/gruvbox
 * Dark uses the bright_* accents and light the faded_* ones, as gruvbox.vim does.
 * Brand: blue, the colour gruvbox.vim gives the selected menu item (PmenuSel) and WildMenu; aqua is
 * Gruvbox's cyan (brilliant marks) and orange is the mistake colour, so neither can be the brand here.
 */
const GRUVBOX = {
  dark0_hard: "#1d2021",
  dark0: "#282828",
  dark0_soft: "#32302f",
  dark1: "#3c3836",
  dark2: "#504945",
  dark3: "#665c54",
  dark4: "#7c6f64",
  gray_245: "#928374",
  light0_hard: "#f9f5d7",
  light0: "#fbf1c7",
  light0_soft: "#f2e5bc",
  light1: "#ebdbb2",
  light2: "#d5c4a1",
  light3: "#bdae93",
  light4: "#a89984",
  bright_red: "#fb4934",
  bright_green: "#b8bb26",
  bright_yellow: "#fabd2f",
  bright_blue: "#83a598",
  bright_purple: "#d3869b",
  bright_aqua: "#8ec07c",
  bright_orange: "#fe8019",
  faded_red: "#9d0006",
  faded_green: "#79740e",
  faded_yellow: "#b57614",
  faded_blue: "#076678",
  faded_purple: "#8f3f71",
  faded_aqua: "#427b58",
  faded_orange: "#af3a03"
};
const GRUVBOX_DARK_TOKENS = themeTokens("dark", {
  chrome: GRUVBOX.dark0_hard,
  canvas: GRUVBOX.dark0,
  sunken: GRUVBOX.dark0_hard,
  surface: GRUVBOX.dark0_soft,
  raised: GRUVBOX.dark1,
  control: GRUVBOX.dark1,
  controlHover: GRUVBOX.dark2,
  lineSubtle: GRUVBOX.dark1,
  line: GRUVBOX.dark2,
  lineStrong: GRUVBOX.dark3,
  fg: GRUVBOX.light1,
  fgSecondary: GRUVBOX.light2,
  fgMuted: GRUVBOX.light3,
  fgSubtle: GRUVBOX.light4,
  accent: GRUVBOX.bright_blue,
  info: GRUVBOX.bright_blue,
  warn: GRUVBOX.bright_yellow,
  caution: GRUVBOX.bright_orange,
  danger: GRUVBOX.bright_red,
  success: GRUVBOX.bright_green,
  special: GRUVBOX.bright_aqua,
  book: GRUVBOX.gray_245,
  markFg: GRUVBOX.dark0
});

const GRUVBOX_LIGHT_TOKENS = themeTokens("light", {
  chrome: GRUVBOX.light0_soft,
  canvas: GRUVBOX.light0,
  sunken: GRUVBOX.light0_soft,
  surface: GRUVBOX.light0_hard,
  raised: GRUVBOX.light0_hard,
  control: GRUVBOX.light1,
  controlHover: GRUVBOX.light2,
  lineSubtle: GRUVBOX.light1,
  line: GRUVBOX.light2,
  lineStrong: GRUVBOX.light3,
  fg: GRUVBOX.dark1,
  fgSecondary: GRUVBOX.dark2,
  fgMuted: GRUVBOX.dark3,
  fgSubtle: GRUVBOX.dark4,
  accent: GRUVBOX.faded_blue,
  info: GRUVBOX.faded_blue,
  warn: GRUVBOX.faded_yellow,
  caution: GRUVBOX.faded_orange,
  danger: GRUVBOX.faded_red,
  success: GRUVBOX.faded_green,
  special: GRUVBOX.faded_aqua,
  book: GRUVBOX.gray_245,
  markFg: GRUVBOX.light0
});

/*
 * Catppuccin: Mocha (dark) and Latte (light). Colours from catppuccin/palette, palette.json (MIT).
 * https://github.com/catppuccin/palette
 * Roles follow the Catppuccin style guide: base is the background pane, mantle and crust the secondary
 * panes, surface0-2 surface elements, subtext for labels, overlay1 for subtle text, base on accents.
 * Brand: mauve, the default accent of Catppuccin's own VS Code theme.
 */
const CATPPUCCIN_MOCHA = {
  rosewater: "#f5e0dc",
  flamingo: "#f2cdcd",
  pink: "#f5c2e7",
  mauve: "#cba6f7",
  red: "#f38ba8",
  maroon: "#eba0ac",
  peach: "#fab387",
  yellow: "#f9e2af",
  green: "#a6e3a1",
  teal: "#94e2d5",
  sky: "#89dceb",
  sapphire: "#74c7ec",
  blue: "#89b4fa",
  lavender: "#b4befe",
  text: "#cdd6f4",
  subtext1: "#bac2de",
  subtext0: "#a6adc8",
  overlay2: "#9399b2",
  overlay1: "#7f849c",
  overlay0: "#6c7086",
  surface2: "#585b70",
  surface1: "#45475a",
  surface0: "#313244",
  base: "#1e1e2e",
  mantle: "#181825",
  crust: "#11111b"
};
const CATPPUCCIN_LATTE = {
  rosewater: "#dc8a78",
  flamingo: "#dd7878",
  pink: "#ea76cb",
  mauve: "#8839ef",
  red: "#d20f39",
  maroon: "#e64553",
  peach: "#fe640b",
  yellow: "#df8e1d",
  green: "#40a02b",
  teal: "#179299",
  sky: "#04a5e5",
  sapphire: "#209fb5",
  blue: "#1e66f5",
  lavender: "#7287fd",
  text: "#4c4f69",
  subtext1: "#5c5f77",
  subtext0: "#6c6f85",
  overlay2: "#7c7f93",
  overlay1: "#8c8fa1",
  overlay0: "#9ca0b0",
  surface2: "#acb0be",
  surface1: "#bcc0cc",
  surface0: "#ccd0da",
  base: "#eff1f5",
  mantle: "#e6e9ef",
  crust: "#dce0e8"
};
const CATPPUCCIN_DARK_TOKENS = themeTokens("dark", {
  chrome: CATPPUCCIN_MOCHA.mantle,
  canvas: CATPPUCCIN_MOCHA.base,
  sunken: CATPPUCCIN_MOCHA.crust,
  surface: CATPPUCCIN_MOCHA.surface0,
  raised: CATPPUCCIN_MOCHA.surface1,
  control: CATPPUCCIN_MOCHA.surface1,
  controlHover: CATPPUCCIN_MOCHA.surface2,
  lineSubtle: CATPPUCCIN_MOCHA.surface1,
  line: CATPPUCCIN_MOCHA.surface2,
  lineStrong: CATPPUCCIN_MOCHA.overlay0,
  fg: CATPPUCCIN_MOCHA.text,
  fgSecondary: CATPPUCCIN_MOCHA.subtext1,
  fgMuted: CATPPUCCIN_MOCHA.subtext0,
  fgSubtle: CATPPUCCIN_MOCHA.overlay1,
  accent: CATPPUCCIN_MOCHA.mauve,
  info: CATPPUCCIN_MOCHA.blue,
  warn: CATPPUCCIN_MOCHA.yellow,
  caution: CATPPUCCIN_MOCHA.peach,
  danger: CATPPUCCIN_MOCHA.red,
  success: CATPPUCCIN_MOCHA.green,
  special: CATPPUCCIN_MOCHA.teal,
  book: CATPPUCCIN_MOCHA.overlay2,
  markFg: CATPPUCCIN_MOCHA.base
});

const CATPPUCCIN_LIGHT_TOKENS = themeTokens("light", {
  chrome: CATPPUCCIN_LATTE.mantle,
  canvas: CATPPUCCIN_LATTE.base,
  sunken: CATPPUCCIN_LATTE.mantle,
  surface: CATPPUCCIN_LATTE.base,
  raised: CATPPUCCIN_LATTE.base,
  control: CATPPUCCIN_LATTE.surface0,
  controlHover: CATPPUCCIN_LATTE.surface1,
  lineSubtle: CATPPUCCIN_LATTE.crust,
  line: CATPPUCCIN_LATTE.surface0,
  lineStrong: CATPPUCCIN_LATTE.surface2,
  fg: CATPPUCCIN_LATTE.text,
  fgSecondary: CATPPUCCIN_LATTE.subtext1,
  fgMuted: CATPPUCCIN_LATTE.subtext0,
  fgSubtle: CATPPUCCIN_LATTE.overlay1,
  accent: CATPPUCCIN_LATTE.mauve,
  info: CATPPUCCIN_LATTE.blue,
  warn: CATPPUCCIN_LATTE.yellow,
  caution: CATPPUCCIN_LATTE.peach,
  danger: CATPPUCCIN_LATTE.red,
  success: CATPPUCCIN_LATTE.green,
  special: CATPPUCCIN_LATTE.teal,
  book: CATPPUCCIN_LATTE.overlay2,
  markFg: CATPPUCCIN_LATTE.base
});

/*
 * Nord (dark only: Nord publishes no light theme). Colours from nordtheme/nord, src/nord.css (MIT);
 * the comment grey #616e88 from nordtheme/visual-studio-code (MIT).
 * https://github.com/nordtheme/nord
 * Roles follow Nord's docs: nord0 background, nord1 elevated panels and popups, nord2 selection,
 * nord3 guides; nord4-6 text. Brand: nord8, the frost colour Nord's own VS Code theme uses for focus,
 * selection and buttons.
 */
const NORD = {
  nord0: "#2e3440",
  nord1: "#3b4252",
  nord2: "#434c5e",
  nord3: "#4c566a",
  nord4: "#d8dee9",
  nord5: "#e5e9f0",
  nord6: "#eceff4",
  nord7: "#8fbcbb",
  nord8: "#88c0d0",
  nord9: "#81a1c1",
  nord10: "#5e81ac",
  nord11: "#bf616a",
  nord12: "#d08770",
  nord13: "#ebcb8b",
  nord14: "#a3be8c",
  nord15: "#b48ead",
  comment: "#616e88"
};
const NORD_DARK_TOKENS = themeTokens("dark", {
  chrome: NORD.nord0,
  canvas: NORD.nord0,
  sunken: NORD.nord0,
  surface: NORD.nord1,
  raised: NORD.nord1,
  control: NORD.nord2,
  controlHover: NORD.nord3,
  lineSubtle: NORD.nord2,
  line: NORD.nord3,
  lineStrong: NORD.comment,
  fg: NORD.nord6,
  fgSecondary: NORD.nord5,
  fgMuted: NORD.nord4,
  fgSubtle: NORD.comment,
  accent: NORD.nord8,
  info: NORD.nord9,
  warn: NORD.nord13,
  caution: NORD.nord12,
  danger: NORD.nord11,
  success: NORD.nord14,
  special: NORD.nord7,
  book: NORD.comment,
  markFg: NORD.nord0
});

/*
 * Tokyo Night: Night (dark) and Light. Colours from enkia/tokyo-night-vscode-theme, the themes/*.json
 * UI colours and the README palette (MIT). folke/tokyonight.nvim is Apache-2.0 and computes its "Day"
 * variant at runtime, so the original VS Code theme and its Light variant are used instead.
 * https://github.com/enkia/tokyo-night-vscode-theme
 * Brand: blue (#7aa2f7, light #2959aa), the theme's function/link blue; its active tab and badge borders
 * are the same hue.
 */
const TOKYO_NIGHT = {
  sidebar: "#16161e",
  editor: "#1a1b26",
  input: "#14141b",
  lineHighlight: "#1e202e",
  button2: "#3b3e52",
  bracketBorder: "#42465d",
  indentGuide: "#232433",
  indentGuideActive: "#363b54",
  variables: "#c0caf5",
  editorFg: "#a9b1d6",
  uiFg: "#787c99",
  comments: "#565f89",
  blue: "#7aa2f7",
  red: "#f7768e",
  orange: "#ff9e64",
  yellow: "#e0af68",
  green: "#9ece6a",
  teal: "#73daca",
  magenta: "#bb9af7",
  info: "#0da0ba"
};
const TOKYO_NIGHT_LIGHT = {
  sidebar: "#d6d8df",
  editor: "#e6e7ed",
  lineHighlight: "#dcdee3",
  windowBorder: "#cdced1",
  border: "#c1c2c7",
  indentGuide: "#d0d4e3",
  lineNumber: "#9da0ab",
  editorFg: "#343b59",
  markdownText: "#40434f",
  comments: "#6c6e75",
  blue: "#2959aa",
  red: "#8c4351",
  orange: "#965027",
  yellow: "#8f5e15",
  green: "#385f0d",
  teal: "#33635c",
  magenta: "#5a3e8e",
  info: "#0da0ba"
};
const TOKYO_NIGHT_DARK_TOKENS = themeTokens("dark", {
  chrome: TOKYO_NIGHT.sidebar,
  canvas: TOKYO_NIGHT.editor,
  sunken: TOKYO_NIGHT.input,
  surface: TOKYO_NIGHT.lineHighlight,
  raised: TOKYO_NIGHT.sidebar,
  control: TOKYO_NIGHT.button2,
  controlHover: TOKYO_NIGHT.bracketBorder,
  lineSubtle: TOKYO_NIGHT.indentGuide,
  line: TOKYO_NIGHT.indentGuideActive,
  lineStrong: TOKYO_NIGHT.bracketBorder,
  fg: TOKYO_NIGHT.variables,
  fgSecondary: TOKYO_NIGHT.editorFg,
  fgMuted: TOKYO_NIGHT.uiFg,
  fgSubtle: TOKYO_NIGHT.comments,
  accent: TOKYO_NIGHT.blue,
  info: TOKYO_NIGHT.info,
  warn: TOKYO_NIGHT.yellow,
  caution: TOKYO_NIGHT.orange,
  danger: TOKYO_NIGHT.red,
  success: TOKYO_NIGHT.green,
  special: TOKYO_NIGHT.teal,
  book: TOKYO_NIGHT.comments,
  markFg: TOKYO_NIGHT.editor
});

const TOKYO_NIGHT_LIGHT_TOKENS = themeTokens("light", {
  chrome: TOKYO_NIGHT_LIGHT.sidebar,
  canvas: TOKYO_NIGHT_LIGHT.editor,
  sunken: TOKYO_NIGHT_LIGHT.lineHighlight,
  surface: TOKYO_NIGHT_LIGHT.editor,
  raised: TOKYO_NIGHT_LIGHT.lineHighlight,
  control: TOKYO_NIGHT_LIGHT.sidebar,
  controlHover: TOKYO_NIGHT_LIGHT.windowBorder,
  lineSubtle: TOKYO_NIGHT_LIGHT.indentGuide,
  line: TOKYO_NIGHT_LIGHT.border,
  lineStrong: TOKYO_NIGHT_LIGHT.lineNumber,
  fg: TOKYO_NIGHT_LIGHT.editorFg,
  fgSecondary: TOKYO_NIGHT_LIGHT.markdownText,
  fgMuted: TOKYO_NIGHT_LIGHT.comments,
  fgSubtle: TOKYO_NIGHT_LIGHT.lineNumber,
  accent: TOKYO_NIGHT_LIGHT.blue,
  info: TOKYO_NIGHT_LIGHT.info,
  warn: TOKYO_NIGHT_LIGHT.yellow,
  caution: TOKYO_NIGHT_LIGHT.orange,
  danger: TOKYO_NIGHT_LIGHT.red,
  success: TOKYO_NIGHT_LIGHT.green,
  special: TOKYO_NIGHT_LIGHT.teal,
  book: TOKYO_NIGHT_LIGHT.lineNumber,
  markFg: TOKYO_NIGHT_LIGHT.editor
});

/*
 * Rosé Pine: main (dark) and Dawn (light). Colours from rose-pine/palette, palette.json, with the
 * highlight colours from source/index.ts (MIT).
 * https://github.com/rose-pine/palette
 * Roles follow the palette's role table. Rosé Pine has no green or orange: pine ("terminal green")
 * stands in for good moves and rose (its warmest colour) for mistakes. Brand: iris (links, hints).
 */
const ROSE_PINE = {
  base: "#191724",
  surface: "#1f1d2e",
  overlay: "#26233a",
  muted: "#6e6a86",
  subtle: "#908caa",
  text: "#e0def4",
  love: "#eb6f92",
  gold: "#f6c177",
  rose: "#ebbcba",
  pine: "#31748f",
  foam: "#9ccfd8",
  iris: "#c4a7e7",
  highlightLow: "#21202e",
  highlightMed: "#403d52",
  highlightHigh: "#524f67"
};
const ROSE_PINE_DAWN = {
  base: "#faf4ed",
  surface: "#fffaf3",
  overlay: "#f2e9e1",
  muted: "#9893a5",
  subtle: "#797593",
  text: "#464261",
  love: "#b4637a",
  gold: "#ea9d34",
  rose: "#d7827e",
  pine: "#286983",
  foam: "#56949f",
  iris: "#907aa9",
  highlightLow: "#f4ede8",
  highlightMed: "#dfdad9",
  highlightHigh: "#cecacd"
};
const ROSE_PINE_DARK_TOKENS = themeTokens("dark", {
  chrome: ROSE_PINE.base,
  canvas: ROSE_PINE.base,
  sunken: ROSE_PINE.base,
  surface: ROSE_PINE.surface,
  raised: ROSE_PINE.overlay,
  control: ROSE_PINE.overlay,
  controlHover: ROSE_PINE.highlightMed,
  lineSubtle: ROSE_PINE.overlay,
  line: ROSE_PINE.highlightMed,
  lineStrong: ROSE_PINE.highlightHigh,
  fg: ROSE_PINE.text,
  fgSecondary: ROSE_PINE.text,
  fgMuted: ROSE_PINE.subtle,
  fgSubtle: ROSE_PINE.muted,
  accent: ROSE_PINE.iris,
  info: ROSE_PINE.foam,
  warn: ROSE_PINE.gold,
  caution: ROSE_PINE.rose,
  danger: ROSE_PINE.love,
  success: ROSE_PINE.pine,
  special: ROSE_PINE.foam,
  book: ROSE_PINE.muted,
  markFg: ROSE_PINE.base
});

const ROSE_PINE_LIGHT_TOKENS = themeTokens("light", {
  chrome: ROSE_PINE_DAWN.base,
  canvas: ROSE_PINE_DAWN.base,
  sunken: ROSE_PINE_DAWN.overlay,
  surface: ROSE_PINE_DAWN.surface,
  raised: ROSE_PINE_DAWN.surface,
  control: ROSE_PINE_DAWN.overlay,
  controlHover: ROSE_PINE_DAWN.highlightMed,
  lineSubtle: ROSE_PINE_DAWN.highlightLow,
  line: ROSE_PINE_DAWN.highlightMed,
  lineStrong: ROSE_PINE_DAWN.highlightHigh,
  fg: ROSE_PINE_DAWN.text,
  fgSecondary: ROSE_PINE_DAWN.text,
  fgMuted: ROSE_PINE_DAWN.subtle,
  fgSubtle: ROSE_PINE_DAWN.muted,
  accent: ROSE_PINE_DAWN.iris,
  info: ROSE_PINE_DAWN.foam,
  warn: ROSE_PINE_DAWN.gold,
  caution: ROSE_PINE_DAWN.rose,
  danger: ROSE_PINE_DAWN.love,
  success: ROSE_PINE_DAWN.pine,
  special: ROSE_PINE_DAWN.foam,
  book: ROSE_PINE_DAWN.muted,
  markFg: ROSE_PINE_DAWN.base
});

/*
 * Dracula (dark only). Colours from the dracula/dracula-theme spec, README palette (MIT); the darker and
 * lighter UI backgrounds (bgDarker to bgLighter) from dracula/visual-studio-code, src/dracula.yml (MIT).
 * https://github.com/dracula/dracula-theme
 * Brand: purple. The spec gives only two foregrounds, so fg-muted is a mix of foreground and comment.
 */
const DRACULA = {
  background: "#282a36",
  currentLine: "#44475a",
  foreground: "#f8f8f2",
  comment: "#6272a4",
  cyan: "#8be9fd",
  green: "#50fa7b",
  orange: "#ffb86c",
  pink: "#ff79c6",
  purple: "#bd93f9",
  red: "#ff5555",
  yellow: "#f1fa8c",
  bgLighter: "#424450",
  bgLight: "#343746",
  bgDark: "#21222c",
  bgDarker: "#191a21"
};
const DRACULA_DARK_TOKENS = themeTokens("dark", {
  chrome: DRACULA.bgDark,
  canvas: DRACULA.background,
  sunken: DRACULA.bgDark,
  surface: DRACULA.bgLight,
  raised: DRACULA.bgLighter,
  control: DRACULA.currentLine,
  controlHover: mix(DRACULA.currentLine, DRACULA.comment, 0.3),
  lineSubtle: DRACULA.bgLighter,
  line: DRACULA.currentLine,
  lineStrong: DRACULA.comment,
  fg: DRACULA.foreground,
  fgSecondary: DRACULA.foreground,
  fgMuted: mix(DRACULA.foreground, DRACULA.comment, 0.5),
  fgSubtle: DRACULA.comment,
  accent: DRACULA.purple,
  info: DRACULA.cyan,
  warn: DRACULA.yellow,
  caution: DRACULA.orange,
  danger: DRACULA.red,
  success: DRACULA.green,
  special: DRACULA.cyan,
  book: DRACULA.comment,
  markFg: DRACULA.background
});

/*
 * Solarized: dark and light. Colours from altercation/solarized, README (MIT).
 * https://github.com/altercation/solarized
 * Roles follow the README: base03/base3 background, base02/base2 background highlights, base01/base1
 * comments, base0/base00 body text, base1/base01 emphasised text. Solarized has only two background
 * tones per mode, so controls and lines mix the highlight tone with the comment tone.
 * Brand: blue.
 */
const SOLARIZED = {
  base03: "#002b36",
  base02: "#073642",
  base01: "#586e75",
  base00: "#657b83",
  base0: "#839496",
  base1: "#93a1a1",
  base2: "#eee8d5",
  base3: "#fdf6e3",
  yellow: "#b58900",
  orange: "#cb4b16",
  red: "#dc322f",
  magenta: "#d33682",
  violet: "#6c71c4",
  blue: "#268bd2",
  cyan: "#2aa198",
  green: "#859900"
};
const SOLARIZED_DARK_TOKENS = themeTokens("dark", {
  chrome: SOLARIZED.base02,
  canvas: SOLARIZED.base03,
  sunken: SOLARIZED.base03,
  surface: SOLARIZED.base02,
  raised: SOLARIZED.base02,
  control: mix(SOLARIZED.base02, SOLARIZED.base01, 0.2),
  controlHover: mix(SOLARIZED.base02, SOLARIZED.base01, 0.35),
  lineSubtle: mix(SOLARIZED.base02, SOLARIZED.base01, 0.25),
  line: mix(SOLARIZED.base02, SOLARIZED.base01, 0.5),
  lineStrong: SOLARIZED.base01,
  fg: SOLARIZED.base1,
  fgSecondary: SOLARIZED.base0,
  fgMuted: SOLARIZED.base00,
  fgSubtle: SOLARIZED.base01,
  accent: SOLARIZED.blue,
  info: SOLARIZED.blue,
  warn: SOLARIZED.yellow,
  caution: SOLARIZED.orange,
  danger: SOLARIZED.red,
  success: SOLARIZED.green,
  special: SOLARIZED.cyan,
  book: SOLARIZED.base01,
  markFg: SOLARIZED.base03
});

const SOLARIZED_LIGHT_TOKENS = themeTokens("light", {
  chrome: SOLARIZED.base2,
  canvas: SOLARIZED.base3,
  sunken: SOLARIZED.base2,
  surface: SOLARIZED.base3,
  raised: SOLARIZED.base3,
  control: SOLARIZED.base2,
  controlHover: mix(SOLARIZED.base2, SOLARIZED.base1, 0.25),
  lineSubtle: SOLARIZED.base2,
  line: mix(SOLARIZED.base2, SOLARIZED.base1, 0.4),
  lineStrong: SOLARIZED.base1,
  fg: SOLARIZED.base01,
  fgSecondary: SOLARIZED.base00,
  fgMuted: SOLARIZED.base0,
  fgSubtle: SOLARIZED.base1,
  accent: SOLARIZED.blue,
  info: SOLARIZED.blue,
  warn: SOLARIZED.yellow,
  caution: SOLARIZED.orange,
  danger: SOLARIZED.red,
  success: SOLARIZED.green,
  special: SOLARIZED.cyan,
  book: SOLARIZED.base1,
  markFg: SOLARIZED.base3
});


/** Fable's revision (design/colour-system.md, Slate delta): greys tinted with the indigo hue, white text. */
const SLATE_DARK = {
  "chrome": "oklch(0.2 0.006 277)",
  "chrome-glass": "oklch(0.2 0.006 277 / 0.94)",
  "canvas": "oklch(0.17 0.005 277)",
  "surface-sunken": "oklch(0.17 0.005 277)",
  "surface": "oklch(0.2 0.006 277)",
  "surface-raised": "oklch(0.235 0.007 277)",
  "control": "oklch(0.27 0.008 277)",
  "control-hover": "oklch(0.3 0.008 277)",
  "line-subtle": "oklch(0.335 0.009 277)",
  "line": "oklch(0.395 0.01 277)",
  "line-strong": "oklch(0.54 0.011 277)",
  "fg": "oklch(0.965 0.004 277)",
  "fg-secondary": "oklch(0.89 0.006 277)",
  "fg-muted": "oklch(0.78 0.009 277)",
  "fg-subtle": "oklch(0.68 0.011 277)",
  "accent": "oklch(0.79 0.103 277)",
  "accent-strong": "oklch(0.68 0.164 277)",
  "accent-soft": "oklch(0.285 0.05 277)",
  "accent-fg": "oklch(0.92 0.037 277)",
  "info": "oklch(0.79 0.103 277)",
  "info-soft": "oklch(0.285 0.05 277)",
  "warn": "oklch(0.88 0.105 80)",
  "warn-soft": "oklch(0.285 0.05 80)",
  "caution": "oklch(0.67 0.135 52)",
  "danger": "oklch(0.72 0.105 25)",
  "danger-soft": "oklch(0.285 0.05 25)",
  "control-glass": "oklch(0.965 0.004 277 / 0.09)",
  "control-hover-glass": "oklch(0.965 0.004 277 / 0.13)",
  "line-subtle-glass": "oklch(0.965 0.004 277 / 0.07)",
  "line-glass": "oklch(0.965 0.004 277 / 0.1)",
  "line-strong-glass": "oklch(0.965 0.004 277 / 0.16)",
  "danger-soft-glass": "oklch(0.61 0.15 25 / 0.14)",
  "fg-muted-glass": "oklch(0.78 0.009 277)",
  "fg-subtle-glass": "oklch(0.68 0.011 277)",
  "mark-book": "oklch(0.395 0.01 277)",
  "mark-book-text": "oklch(0.78 0.009 277)",
  "mark-brilliant": "oklch(0.77 0.12 215)",
  "mark-great": "oklch(0.77 0.12 215)",
  "mark-excellent": "oklch(0.73 0.135 160)",
  "mark-good": "oklch(0.73 0.135 160)",
  "mark-inaccuracy": "oklch(0.8 0.135 80)",
  "mark-mistake": "oklch(0.67 0.135 52)",
  "mark-blunder": "oklch(0.61 0.15 25)",
  "mark-miss": "oklch(0.61 0.15 25)",
  "mark-fg": "oklch(0.17 0.005 277)",
  "square-ref": "oklch(0.79 0.103 277)",
  "piece-white": "oklch(0.965 0.004 277)",
  "piece-black": "oklch(0.3 0.008 277)",
  "eval-white": "oklch(0.965 0.004 277)",
  "eval-black": "oklch(0.3 0.008 277)",
  "side-white": "oklch(0.965 0.004 277)",
  "side-white-fg": "oklch(0.17 0.005 277)",
  "side-black": "oklch(0.3 0.008 277)",
  "side-black-fg": "oklch(0.965 0.004 277)"
};

const SLATE_LIGHT = {
  "chrome": "oklch(0.955 0.004 277)",
  "chrome-glass": "oklch(0.955 0.004 277 / 0.94)",
  "canvas": "oklch(0.975 0.003 277)",
  "surface-sunken": "oklch(0.955 0.004 277)",
  "surface": "oklch(0.99 0.002 277)",
  "surface-raised": "oklch(0.99 0.002 277)",
  "control": "oklch(0.93 0.005 277)",
  "control-hover": "oklch(0.9 0.006 277)",
  "line-subtle": "oklch(0.88 0.006 277)",
  "line": "oklch(0.825 0.008 277)",
  "line-strong": "oklch(0.62 0.011 277)",
  "fg": "oklch(0.2 0.008 277)",
  "fg-secondary": "oklch(0.32 0.01 277)",
  "fg-muted": "oklch(0.42 0.012 277)",
  "fg-subtle": "oklch(0.49 0.012 277)",
  "accent": "oklch(0.45 0.15 277)",
  "accent-strong": "oklch(0.52 0.19 277)",
  "accent-soft": "oklch(0.94 0.028 277)",
  "accent-fg": "oklch(0.27 0.07 277)",
  "info": "oklch(0.45 0.15 277)",
  "info-soft": "oklch(0.94 0.028 277)",
  "warn": "oklch(0.47 0.093 80)",
  "warn-soft": "oklch(0.94 0.035 80)",
  "caution": "oklch(0.465 0.115 52)",
  "danger": "oklch(0.34 0.132 25)",
  "danger-soft": "oklch(0.94 0.029 25)",
  "control-glass": "oklch(0.2 0.008 277 / 0.09)",
  "control-hover-glass": "oklch(0.2 0.008 277 / 0.13)",
  "line-subtle-glass": "oklch(0.2 0.008 277 / 0.07)",
  "line-glass": "oklch(0.2 0.008 277 / 0.1)",
  "line-strong-glass": "oklch(0.2 0.008 277 / 0.16)",
  "danger-soft-glass": "oklch(0.4 0.15 25 / 0.14)",
  "fg-muted-glass": "oklch(0.42 0.012 277)",
  "fg-subtle-glass": "oklch(0.49 0.012 277)",
  "mark-book": "oklch(0.825 0.008 277)",
  "mark-book-text": "oklch(0.42 0.012 277)",
  "mark-brilliant": "oklch(0.535 0.091 215)",
  "mark-great": "oklch(0.535 0.091 215)",
  "mark-excellent": "oklch(0.52 0.113 160)",
  "mark-good": "oklch(0.52 0.113 160)",
  "mark-inaccuracy": "oklch(0.535 0.106 80)",
  "mark-mistake": "oklch(0.465 0.115 52)",
  "mark-blunder": "oklch(0.4 0.15 25)",
  "mark-miss": "oklch(0.4 0.15 25)",
  "mark-fg": "oklch(0.99 0.002 277)",
  "square-ref": "oklch(0.45 0.15 277)",
  "piece-white": "oklch(0.965 0.004 277)",
  "piece-black": "oklch(0.3 0.008 277)",
  "eval-white": "oklch(0.965 0.004 277)",
  "eval-black": "oklch(0.3 0.008 277)",
  "side-white": "oklch(0.965 0.004 277)",
  "side-white-fg": "oklch(0.17 0.005 277)",
  "side-black": "oklch(0.3 0.008 277)",
  "side-black-fg": "oklch(0.965 0.004 277)"
};

export const FAMILIES = [
  {
    name: "Current",
    description: "Today's app colours: cool greys with the sage green brand.",
    dark: CURRENT_DARK,
    light: null
  },
  {
    name: "Ashwamat",
    description: "Fable's colour system: near-neutral greys tinted with the indigo brand, white text. Every text pair passes WCAG AA.",
    dark: SLATE_DARK,
    light: SLATE_LIGHT
  },
  {
    name: "Warm",
    description: "Warm, paper-toned greys. Light mode is a cream paper look.",
    dark: WARM_DARK,
    light: WARM_LIGHT
  },
  {
    name: "Midnight",
    description: "Deep blue-violet with a violet brand. An example community theme.",
    dark: MIDNIGHT_DARK,
    light: MIDNIGHT_LIGHT
  },
  {
    name: "Everforest",
    group: "Community",
    description: "Soft green-grey, easy on the eyes. Colours from Everforest (sainnhe/everforest), medium contrast.",
    dark: EVERFOREST_DARK_TOKENS,
    light: EVERFOREST_LIGHT_TOKENS
  },
  {
    name: "Gruvbox",
    group: "Community",
    description: "Warm retro browns with punchy accents. Colours from Gruvbox (morhetz/gruvbox).",
    dark: GRUVBOX_DARK_TOKENS,
    light: GRUVBOX_LIGHT_TOKENS
  },
  {
    name: "Catppuccin",
    group: "Community",
    description: "Soothing pastels: Mocha for dark, Latte for light. Colours from Catppuccin (catppuccin/palette).",
    dark: CATPPUCCIN_DARK_TOKENS,
    light: CATPPUCCIN_LIGHT_TOKENS
  },
  {
    name: "Nord",
    group: "Community",
    description: "Cool arctic blue-greys with frost accents. Dark only. Colours from Nord (nordtheme/nord).",
    dark: NORD_DARK_TOKENS,
    light: null
  },
  {
    name: "Tokyo Night",
    group: "Community",
    description: "Deep blue night with neon accents, and its Light variant. Colours from Tokyo Night (enkia/tokyo-night-vscode-theme).",
    dark: TOKYO_NIGHT_DARK_TOKENS,
    light: TOKYO_NIGHT_LIGHT_TOKENS
  },
  {
    name: "Rosé Pine",
    group: "Community",
    description: "Muted purple and pink: main for dark, Dawn for light. Colours from Rosé Pine (rose-pine/palette).",
    dark: ROSE_PINE_DARK_TOKENS,
    light: ROSE_PINE_LIGHT_TOKENS
  },
  {
    name: "Dracula",
    group: "Community",
    description: "Dark purple-grey with vivid accents. Dark only. Colours from Dracula (dracula/dracula-theme).",
    dark: DRACULA_DARK_TOKENS,
    light: null
  },
  {
    name: "Solarized",
    group: "Community",
    description: "Ethan Schoonover's precision palette, dark and light. Colours from Solarized (altercation/solarized).",
    dark: SOLARIZED_DARK_TOKENS,
    light: SOLARIZED_LIGHT_TOKENS
  }
];
