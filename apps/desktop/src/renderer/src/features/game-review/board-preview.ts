import { useCallback, useEffect, useMemo, useRef } from "react";
import { create } from "zustand";
import type { DrawShape } from "@lichess-org/chessground/draw";
import { uciSquares } from "@chaturanga/shared/chess/square";
import type { Square } from "@chaturanga/shared/types/chess";
import { useGameStore } from "../../stores/game-store";

/*
 * What the analysis board (Game review's, a followed broadcast's) shows for a moment while the
 * pointer rests on (or the keyboard focuses) a move, square or file named in the commentary: the
 * position the text is about, with the move's arrow, a circle on the square or an arrow along the
 * file. Leaving puts the board back. A move clicked stays played on the board (pinned) until it is
 * clicked again, Back to the game, a press on the board, Escape, or the board moves. Nothing about
 * the game changes, and nothing is searched: the board only draws it.
 */

export type BoardFile = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h";

export type BoardPreview =
  /** A move: the position before it, with its arrow. */
  | { kind: "move"; fen: string; uci: string }
  /**
   * A move played (clicked): the position after it (`fen`), the move its last move and arrow;
   * `label` is the move as the text wrote it ("35. Ra5").
   */
  | { kind: "played"; fen: string; uci: string; fenBefore: string; label: string }
  /** A square: the position the text is about, with a ring on the square. */
  | { kind: "square"; fen: string; square: Square }
  /** Files ("the open d-file", "the a- and b-files"): the position, with an arrow along each. */
  | { kind: "file"; fen: string; files: readonly BoardFile[] };

/** A preview and the position the board showed when it began (see shownPreview). */
type ActivePreview = { preview: BoardPreview; over: string };

/** The move a preview highlights as the last one played (a played move only). */
export function previewLastMove(preview: BoardPreview | null): [Square, Square] | null {
  if (preview?.kind !== "played") return null;
  const move = uciSquares(preview.uci);
  return move ? [move[0], move[1]] : null;
}

/** The square a preview rings (a square preview only; BoardView's `cg-square-ref` highlight). */
export function previewSquare(preview: BoardPreview | null): Square | null {
  return preview?.kind === "square" ? preview.square : null;
}

/**
 * The previewed move (`data-preview-move`, its UCI), move played (`data-preview-played`), square
 * (`data-preview-square`) or files (`data-preview-file`, "a b").
 */
export function previewAttributes(preview: BoardPreview | null) {
  switch (preview?.kind) {
    case "move":
      return { "data-preview-move": preview.uci };
    case "played":
      return { "data-preview-played": preview.uci };
    case "square":
      return { "data-preview-square": preview.square };
    case "file":
      return { "data-preview-file": preview.files.join(" ") };
    default:
      return {};
  }
}

/** What a preview shows, as one string: two previews showing the same thing have the same one. */
function previewIdentity(preview: BoardPreview): string {
  switch (preview.kind) {
    case "move":
    case "played":
      return `${preview.kind} ${preview.fen} ${preview.uci}`;
    case "square":
      return `square ${preview.fen} ${preview.square}`;
    case "file":
      return `file ${preview.fen} ${preview.files.join("")}`;
  }
}

/** Whether two previews show the same thing. */
function samePreview(a: BoardPreview, b: BoardPreview): boolean {
  return previewIdentity(a) === previewIdentity(b);
}

/** Whether hovering `hovered` is pointing at the move `pinned` plays (its own link). */
function pointsAtPin(hovered: BoardPreview, pinned: BoardPreview): boolean {
  return (
    hovered.kind === "move" &&
    pinned.kind === "played" &&
    hovered.uci === pinned.uci &&
    hovered.fen === pinned.fenBefore
  );
}

/**
 * What the board draws on the previewed position: the move's arrow (none for a move that isn't
 * one), or an arrow along each file, from rank 1 to rank 8. A square is no shape: the board rings
 * it (BoardView's `cg-square-ref` highlight, board.css).
 */
export function previewShapes(preview: BoardPreview): DrawShape[] {
  if (preview.kind === "square") return [];
  if (preview.kind === "file")
    return preview.files.map((file) => ({ orig: `${file}1`, dest: `${file}8`, brush: "green" }));
  const move = uciSquares(preview.uci);
  return move ? [{ orig: move[0], dest: move[1], brush: "green" }] : [];
}

/** The move pinned on a board showing `boardFen` (none: no pin, or the board moved since). */
export function shownPin(
  { pinned }: Pick<BoardPreviewStore, "pinned">,
  boardFen: string
): Extract<BoardPreview, { kind: "played" }> | null {
  return pinned?.over === boardFen && pinned.preview.kind === "played" ? pinned.preview : null;
}

/** Ends the pinned move (Back to the game, a press on the board): the board goes back. */
export function unpinBoardPreview(): void {
  useBoardPreviewStore.getState().unpin();
}

/**
 * The preview to draw on a board showing `boardFen`: the hovered one, else the pinned one (hovering
 * the pinned move's own link keeps showing it played). None once the board has moved since it began
 * (a step, a new move), so a preview never hides where the board went.
 */
export function shownPreview(
  { active, pinned }: Pick<BoardPreviewStore, "active" | "pinned">,
  boardFen: string
): BoardPreview | null {
  const pin = pinned?.over === boardFen ? pinned.preview : null;
  const hovered = active?.over === boardFen ? active.preview : null;
  if (hovered && !(pin && pointsAtPin(hovered, pin))) return hovered;
  return pin;
}

type BoardPreviewStore = {
  /** Shown while hovered or focused. */
  active: ActivePreview | null;
  /** A move clicked: shown until it is clicked again, Escape, or the board moves. */
  pinned: ActivePreview | null;
  /** Shows `preview` over the board's position `over`. */
  show: (preview: BoardPreview, over: string) => void;
  /** Ends `preview` (another one shown since stays). */
  clear: (preview: BoardPreview) => void;
  /** Pins `preview` over `over`; the same one pinned again unpins it. */
  togglePin: (preview: BoardPreview, over: string) => void;
  unpin: () => void;
};

export const useBoardPreviewStore = create<BoardPreviewStore>((set) => ({
  active: null,
  pinned: null,
  show: (preview, over) => set({ active: { preview, over } }),
  clear: (preview) => set((state) => (state.active?.preview === preview ? { active: null } : {})),
  togglePin: (preview, over) =>
    set((state) => ({
      pinned:
        state.pinned?.over === over && samePreview(state.pinned.preview, preview)
          ? null
          : { preview, over }
    })),
  unpin: () => set((state) => (state.pinned ? { pinned: null } : {}))
}));

/** Whether `preview` is the move pinned on the board. */
export function useIsPinned(preview: BoardPreview | null): boolean {
  return useBoardPreviewStore((state) =>
    Boolean(preview && state.pinned && samePreview(state.pinned.preview, preview))
  );
}

/** The move pinned on the game's board, while it shows (for its Back to the game row). */
export function useShownPin(): Extract<BoardPreview, { kind: "played" }> | null {
  const boardFen = useGameStore((state) => state.currentFen);
  return useBoardPreviewStore((state) => shownPin(state, boardFen));
}

/**
 * Whether an Escape press is the pin's to end: not one a dialog, menu or field handles, nor one
 * handled already.
 */
function escapeEndsPin(event: KeyboardEvent): boolean {
  if (event.key !== "Escape" || event.defaultPrevented) return false;
  const target = event.target instanceof Element ? event.target : null;
  return !target?.closest('[role="dialog"], [role="menu"], [role="listbox"], input, textarea');
}

/**
 * The preview a board showing `boardFen` draws (none with `enabled` off: play, puzzles). A pinned
 * move ends for good once the board moves on, and with Escape (which then does nothing else, such
 * as leaving Focus board).
 */
export function useShownBoardPreview(boardFen: string, enabled = true): BoardPreview | null {
  const preview = useBoardPreviewStore((state) => (enabled ? shownPreview(state, boardFen) : null));
  const pinnedOver = useBoardPreviewStore((state) => state.pinned?.over ?? null);
  useEffect(() => {
    if (pinnedOver !== null && pinnedOver !== boardFen) unpinBoardPreview();
  }, [boardFen, pinnedOver]);
  const pinShown = enabled && pinnedOver === boardFen;
  useEffect(() => {
    if (!pinShown) return;
    // Captured on the window, before the board shortcuts' own listener, and consumed.
    const onKeyDown = (event: KeyboardEvent) => {
      if (!escapeEndsPin(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      unpinBoardPreview();
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [pinShown]);
  return preview;
}

/**
 * The pointer and focus handlers that show `preview` on the board while an element is hovered or
 * focused (none for no preview), `end`, which ends it now (an activated link), and `pin`, which
 * pins (or unpins) `played` on the board's position. A preview still shown when the element goes
 * away ends with it.
 */
export function useBoardPreview(preview: BoardPreview | null) {
  const shown = useRef<BoardPreview | null>(null);
  const end = useCallback(() => {
    if (shown.current) useBoardPreviewStore.getState().clear(shown.current);
    shown.current = null;
  }, []);
  useEffect(() => end, [end]);
  const begin = useCallback(() => {
    if (!preview) return;
    shown.current = preview;
    useBoardPreviewStore.getState().show(preview, useGameStore.getState().currentFen);
  }, [preview]);
  const handlers = useMemo(
    () =>
      preview ? { onPointerEnter: begin, onPointerLeave: end, onFocus: begin, onBlur: end } : {},
    [begin, end, preview]
  );
  const pin = useCallback((played: BoardPreview) => {
    useBoardPreviewStore.getState().togglePin(played, useGameStore.getState().currentFen);
  }, []);
  return { handlers, end, pin };
}
