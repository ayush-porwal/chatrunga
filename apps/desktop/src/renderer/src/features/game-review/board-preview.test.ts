import { beforeEach, describe, expect, it } from "vitest";
import {
  previewAttributes,
  previewLastMove,
  previewShapes,
  previewSquare,
  shownPin,
  shownPreview,
  unpinBoardPreview,
  useBoardPreviewStore,
  type BoardPreview
} from "./board-preview";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
const AFTER_D4 = "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1";

const move: BoardPreview = { kind: "move", fen: START, uci: "e2e4" };
const square: BoardPreview = { kind: "square", fen: AFTER_E4, square: "f6" };
const files: BoardPreview = { kind: "file", fen: AFTER_E4, files: ["a", "b"] };
const playedE4: BoardPreview = {
  kind: "played",
  fen: AFTER_E4,
  uci: "e2e4",
  fenBefore: START,
  label: "1. e4"
};
const playedD4: BoardPreview = {
  kind: "played",
  fen: AFTER_D4,
  uci: "d2d4",
  fenBefore: START,
  label: "d4"
};
const hoverD4: BoardPreview = { kind: "move", fen: START, uci: "d2d4" };

const shown = (boardFen: string) => shownPreview(useBoardPreviewStore.getState(), boardFen);

describe("board previews", () => {
  beforeEach(() => useBoardPreviewStore.setState({ active: null, pinned: null }));

  it("draws a move as its arrow and a file as an arrow along it, and rings a square instead", () => {
    expect(previewShapes(move)).toStrictEqual([{ orig: "e2", dest: "e4", brush: "green" }]);
    expect(previewShapes({ kind: "move", fen: START, uci: "zz" })).toStrictEqual([]);
    expect(previewShapes(square)).toStrictEqual([]);
    expect(previewSquare(square)).toBe("f6");
    expect(previewSquare(move)).toBeNull();
    expect(previewShapes(files)).toStrictEqual([
      { orig: "a1", dest: "a8", brush: "green" },
      { orig: "b1", dest: "b8", brush: "green" }
    ]);
    expect(previewAttributes(files)).toStrictEqual({ "data-preview-file": "a b" });
  });

  it("shows only over the position the board had when it began", () => {
    useBoardPreviewStore.getState().show(move, AFTER_E4);
    expect(shown(AFTER_E4)).toBe(move);
    // The board moved since (a step, a new move): the preview no longer shows.
    expect(shown(START)).toBeNull();
    expect(shownPreview({ active: null, pinned: null }, AFTER_E4)).toBeNull();
  });

  it("plays a clicked move on the board: the position after it, the move its last move and arrow", () => {
    expect(previewShapes(playedE4)).toStrictEqual([{ orig: "e2", dest: "e4", brush: "green" }]);
    expect(previewLastMove(playedE4)).toStrictEqual(["e2", "e4"]);
    expect(previewLastMove(move)).toBeNull();
    expect(previewLastMove(null)).toBeNull();
    expect(previewAttributes(playedE4)).toStrictEqual({ "data-preview-played": "e2e4" });
  });

  it("keeps a clicked move pinned until it is clicked again, and pins another one clicked", () => {
    const store = useBoardPreviewStore.getState();
    store.togglePin(playedE4, START);
    expect(shown(START)).toBe(playedE4);
    expect(shownPin(useBoardPreviewStore.getState(), START)).toBe(playedE4);
    // The same move clicked again (a fresh but equal preview) unpins it.
    store.togglePin({ ...playedE4 }, START);
    expect(shown(START)).toBeNull();
    store.togglePin(playedE4, START);
    store.togglePin(playedD4, START);
    expect(shown(START)).toBe(playedD4);
  });

  it("puts the board back with Back to the game or a press on the board", () => {
    useBoardPreviewStore.getState().togglePin(playedE4, START);
    unpinBoardPreview();
    expect(shown(START)).toBeNull();
    expect(shownPin(useBoardPreviewStore.getState(), START)).toBeNull();
    // Nothing pinned: nothing to end.
    unpinBoardPreview();
    expect(useBoardPreviewStore.getState().pinned).toBeNull();
  });

  it("previews another move hovered while one is pinned, and returns to the pin after", () => {
    const store = useBoardPreviewStore.getState();
    store.togglePin(playedE4, START);
    store.show(hoverD4, START);
    expect(shown(START)).toBe(hoverD4);
    // The pin's row stays: the hover is only a glance.
    expect(shownPin(useBoardPreviewStore.getState(), START)).toBe(playedE4);
    store.clear(hoverD4);
    expect(shown(START)).toBe(playedE4);
    // Hovering the pinned move's own link keeps showing it played.
    store.show(move, START);
    expect(shown(START)).toBe(playedE4);
    // Once the board has moved, the pin no longer shows.
    expect(shown(AFTER_E4)).toBeNull();
    expect(shownPin(useBoardPreviewStore.getState(), AFTER_E4)).toBeNull();
  });

  it("ends only the preview it is asked to end", () => {
    const store = useBoardPreviewStore.getState();
    store.show(move, START);
    // The pointer went from the move to the square: leaving the move later keeps the square's.
    store.show(square, START);
    store.clear(move);
    expect(useBoardPreviewStore.getState().active?.preview).toBe(square);
    store.clear(square);
    expect(useBoardPreviewStore.getState().active).toBeNull();
  });
});
