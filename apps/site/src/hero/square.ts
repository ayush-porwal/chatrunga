/**
 * The board's square size: the one value the board, pieces, grid, halftone field, glow and the
 * hero's layout derive from (as the `--square` custom property). The hero shrinks it when the
 * window is too narrow for the board beside the copy.
 */
export const SQUARE = 96;

const MIN = 64;
const MAX = 120;

/** `?square=NN` from the address bar, clamped to 64–120, or the default when absent or invalid. */
export function squareFromQuery(search: string): number {
  const raw = new URLSearchParams(search).get("square");
  const value = raw === null ? Number.NaN : Number.parseInt(raw, 10);
  if (!Number.isFinite(value)) return SQUARE;
  return Math.min(MAX, Math.max(MIN, value));
}
