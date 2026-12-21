/*
 * Board themes and the square pattern, shared by the review mock (app.js) and the Decisions view
 * (decisions.js) so both draw the same boards.
 */

/** The app's board themes (packages/shared/src/types/settings.ts boardThemeSquareColors; labels from BoardSettings.tsx). */
export const BOARD_THEMES = [
  { id: "brown", label: "Brown", light: "#f0d9b5", dark: "#b58863" },
  { id: "green", label: "Green", light: "#eeeed2", dark: "#769656" },
  { id: "blue", label: "Blue", light: "#d7e8f7", dark: "#5f8fbf" },
  { id: "purple", label: "Purple", light: "#e8ddf5", dark: "#8364a2" },
  { id: "gray", label: "Gray", light: "#d9d9d9", dark: "#8f8f8f" },
  { id: "rose", label: "Rose", light: "#eaded0", dark: "#b17278" },
  { id: "newspaper", label: "Paper", light: "#f6f0df", dark: "#9b927d" },
  { id: "wood", label: "Wood", light: "#e4bf83", dark: "#9c6235" },
  { id: "walnut", label: "Walnut", light: "#d0a56f", dark: "#6f452c" },
  { id: "slate", label: "Slate", light: "#c9d1d9", dark: "#59636f" },
  { id: "sapphire", label: "Sapphire", light: "#5188ca", dark: "#2a63aa" }
];

export const boardTheme = (id) => BOARD_THEMES.find((b) => b.id === id) ?? BOARD_THEMES[0];

export function boardGradient({ light, dark }) {
  return `conic-gradient(${dark} 25%, ${light} 0 50%, ${dark} 0 75%, ${light} 0)`;
}

/** Paint a Chessground wrap with a board theme: square colours, coordinates and the pattern. */
export function paintBoard(wrap, theme) {
  wrap.style.setProperty("--cg-sq-light", theme.light);
  wrap.style.setProperty("--cg-sq-dark", theme.dark);
  const board = wrap.querySelector("cg-board");
  if (board) {
    board.style.backgroundImage = boardGradient(theme);
    board.style.backgroundSize = "25% 25%";
  }
}
