import { describe, expect, it } from "vitest";
import { importPgnText } from "@chaturanga/shared/chess/pgn";
import { applySan } from "@chaturanga/shared/chess/position";
import type { MoveNode } from "@chaturanga/shared/types/chess";
import type { AnalysisLine, MoveReview } from "@chaturanga/shared/types/engine";
import { nullMoveFen } from "@chaturanga/shared/chess/null-move";
import {
  bareSquareOf,
  referencePositions,
  resolveCommentaryMoves,
  reviewAnchorFor,
  tokenizeCommentary,
  withCommentaryLines,
  type CommentaryMoveContext,
  type CommentaryMoveToken,
  type CommentarySegment,
  type CommentarySquareToken
} from "./commentary-moves";

// Blackburne Shilling trap; the commented move is 4.Nxe5 (ply 7).
const PGN = "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1";

function line(multipv: number, pv: string[]): AnalysisLine {
  const score = { type: "cp" as const, value: 0 };
  return { multipv, depth: 18, score, scoreWhite: score, pv };
}

function mainlineNodes(tree: MoveNode[]): MoveNode[] {
  const byId = new Map(tree.map((node) => [node.id, node]));
  const nodes: MoveNode[] = [];
  for (
    let cursor = byId.get(byId.get("root")?.children[0] ?? "");
    cursor;
    cursor = byId.get(cursor.children[0] ?? "")
  )
    nodes.push(cursor);
  return nodes;
}

function setup(overrides: Partial<MoveReview> = {}) {
  const tree = importPgnText(PGN).game.moveTree;
  const nodes = mainlineNodes(tree);
  const moves: MoveReview[] = nodes.map((node) => ({
    nodeId: node.id,
    ply: node.ply,
    san: node.san ?? "",
    playedMove: node.uci ?? "",
    fenBefore: node.fenBefore,
    fenAfter: node.fenAfter,
    evalBefore: { type: "cp", value: 0 },
    evalAfter: { type: "cp", value: 0 },
    evalLoss: 0,
    bestMove: node.uci,
    bestLine: node.uci ? [node.uci] : [],
    topLines: [],
    motifs: []
  }));
  const index = 6;
  const base = moves.at(index);
  if (!base) throw new Error("missing ply 7");
  const move: MoveReview = {
    ...base,
    bestMove: "f3d4",
    bestLine: ["f3d4", "e5d4", "e1g1"],
    topLines: [line(1, ["f3d4", "e5d4", "e1g1"]), line(2, ["c2c3", "d4f3", "d1f3"])],
    replyLines: [line(1, ["d8e7", "e5f7", "e7e4"])],
    ...overrides
  };
  moves[index] = move;
  const ctx: CommentaryMoveContext = { move, moves, moveTree: tree };
  return { tree, nodes, moves, move, ctx };
}

/** The fixture's item at `index` (it throws when the fixture has none there). */
function at<T>(items: readonly T[], index: number): T {
  const item = items.at(index);
  if (item === undefined) throw new Error(`missing item ${index}`);
  return item;
}

/** The tree with `child` added as a variation under `parentId`. */
function withVariation(tree: readonly MoveNode[], parentId: string, child: MoveNode): MoveNode[] {
  return tree
    .map((node) =>
      node.id === parentId ? { ...node, children: [...node.children, child.id] } : node
    )
    .concat(child);
}

function resolveProse(prose: string, ctx: CommentaryMoveContext) {
  const segments = tokenizeCommentary(prose);
  const tokens = segments.filter(
    (segment): segment is CommentaryMoveToken => segment.kind === "move"
  );
  const resolved = resolveCommentaryMoves(segments, ctx);
  return tokens.map((token) => ({ text: token.text, target: resolved.get(token.index) ?? null }));
}

function fenAfter(startFen: string, sans: string[]): string {
  let fen = startFen;
  for (const san of sans) {
    const applied = applySan(fen, san);
    if (!applied) throw new Error(`illegal ${san}`);
    fen = applied.fen;
  }
  return fen;
}

describe("tokenizeCommentary", () => {
  it("splits SAN tokens with move numbers, castling, promotions and check/mate suffixes", () => {
    const segments = tokenizeCommentary(
      "After 4. Nxe5 Qg5, 14...Nf6 and 6… Bc5 follow O-O-O, e8=Q+ and Bxf7#."
    );
    const moves = segments.filter(
      (segment): segment is CommentaryMoveToken => segment.kind === "move"
    );
    expect(moves.map((token) => [token.text, token.san, token.plyHint])).toStrictEqual([
      ["4. Nxe5", "Nxe5", 7],
      ["Qg5", "Qg5", null],
      ["14...Nf6", "Nf6", 28],
      ["6… Bc5", "Bc5", 12],
      ["O-O-O", "O-O-O", null],
      ["e8=Q+", "e8=Q+", null],
      ["Bxf7#", "Bxf7#", null]
    ]);
    expect(segments.map((segment) => segment.text).join("")).toBe(
      "After 4. Nxe5 Qg5, 14...Nf6 and 6… Bc5 follow O-O-O, e8=Q+ and Bxf7#."
    );
  });

  it("does not match inside words, and reads bare squares used as squares as squares", () => {
    const segments = tokenizeCommentary(
      "The knight on d5 eyes the e4 pawn; abc4 and Qa1s stay text, but c3 is a move."
    );
    const of = (kind: string) =>
      segments.filter((segment) => segment.kind === kind).map((segment) => segment.text);
    expect(of("move")).toStrictEqual(["c3"]);
    expect(of("square")).toStrictEqual(["d5", "e4"]);
  });

  it("tells the squares a coach names from the moves it names", () => {
    const prose =
      "Rab1 gets the rook off a1, but it ignores Bg5, which pins the bishop on f6 against the king on d8 and threatens to win material. After Rab1, Bf5 hits your queen on d3";
    const segments = tokenizeCommentary(prose);
    expect(
      segments.filter((segment) => segment.kind === "move").map((segment) => segment.san)
    ).toStrictEqual(["Rab1", "Bg5", "Rab1", "Bf5"]);
    expect(
      segments
        .filter((segment): segment is CommentarySquareToken => segment.kind === "square")
        .map((segment) => segment.square)
    ).toStrictEqual(["a1", "f6", "d8", "d3"]);
    // Nothing is lost: the segments put back together are the prose.
    expect(segments.map((segment) => segment.text).join("")).toBe(prose);
  });

  it("marks the squares a sentence names (shown in the square tone) apart from its moves", () => {
    const prose =
      "47. e7 leaves the pawn on e6 behind, out of reach of the rook on e2, and Re7 hits the e8 square.";
    const segments = tokenizeCommentary(prose);
    expect(
      segments
        .filter((segment) => segment.kind !== "text")
        .map((segment) => [segment.kind, segment.text])
    ).toStrictEqual([
      ["move", "47. e7"],
      ["square", "e6"],
      ["square", "e2"],
      ["move", "Re7"],
      ["square", "e8"]
    ]);
    expect(segments.map((segment) => segment.text).join("")).toBe(prose);
  });

  it("keeps a bare square after other words a move token (a pawn move when it resolves)", () => {
    const segments = tokenizeCommentary("Instead of h3, play d4 to free the e-file.");
    const moves = segments.filter(
      (segment): segment is CommentaryMoveToken => segment.kind === "move"
    );
    expect(moves.map((token) => token.san)).toStrictEqual(["h3", "d4"]);
    expect(moves.map((token) => bareSquareOf(token))).toStrictEqual(["h3", "d4"]);
    expect(bareSquareOf({ san: "Nf3", plyHint: null })).toBeNull();
    expect(bareSquareOf({ san: "e4", plyHint: 1 })).toBeNull();
  });
});

/** The file references among `segments`: their text and files. */
function fileRefs(segments: readonly CommentarySegment[]) {
  return segments.flatMap((segment) =>
    segment.kind === "file" ? [{ text: segment.text, files: segment.files }] : []
  );
}

describe("file references", () => {
  it("reads files named as files, alone or listed, never a letter inside a word", () => {
    const segments = tokenizeCommentary(
      "Rooks on the open d-file and the a- and b-files; the a-, b- and c-files; h-files, not a data-file or a-pawn. Then Rd1 doubles."
    );
    expect(fileRefs(segments)).toStrictEqual([
      { text: "d-file", files: ["d"] },
      { text: "a- and b-files", files: ["a", "b"] },
      { text: "a-, b- and c-files", files: ["a", "b", "c"] },
      { text: "h-files", files: ["h"] }
    ]);
    // The text around them, and the moves after them, still read as before.
    expect(segments.map((segment) => segment.text).join("")).toBe(
      "Rooks on the open d-file and the a- and b-files; the a-, b- and c-files; h-files, not a data-file or a-pawn. Then Rd1 doubles."
    );
    expect(segments.filter((segment) => segment.kind === "move")).toMatchObject([
      { san: "Rd1", index: 0 }
    ]);
  });
});

/** The position each square or file reference of `prose` shows, by its text. */
function referenceFens(prose: string, ctx: CommentaryMoveContext) {
  const segments = tokenizeCommentary(prose);
  const positions = referencePositions(
    segments,
    resolveCommentaryMoves(segments, ctx),
    ctx.move.fenAfter
  );
  return [...positions].map(([position, fen]) => [at(segments, position).text, fen]);
}

describe("referencePositions", () => {
  it("shows a square after the move named before it in its sentence, along that move's line", () => {
    const { ctx, move } = setup();
    expect(referenceFens("After Nxd4 exd4 the pawn on d4 is strong.", ctx)).toStrictEqual([
      ["d4", fenAfter(move.fenBefore, ["Nxd4", "exd4"])]
    ]);
  });

  it("shows a square in a sentence without a move after the commented move", () => {
    const { ctx, move } = setup();
    expect(
      referenceFens("Nxd4 exd4 was better. The knight on e5 is loose on the d-file.", ctx)
    ).toStrictEqual([
      ["e5", move.fenAfter],
      ["d-file", move.fenAfter]
    ]);
  });

  it("follows the line the move before it resolved to: an alternative, the game", () => {
    const { ctx, move, nodes } = setup();
    expect(
      referenceFens("c3 would have kept the knight off d4, with the pawn on c3.", ctx)
    ).toStrictEqual([
      ["d4", fenAfter(move.fenBefore, ["c3"])],
      ["c3", fenAfter(move.fenBefore, ["c3"])]
    ]);
    // A move number's period doesn't end the sentence.
    expect(referenceFens("After 4. Nxe5 the knight on e5 hangs.", ctx)).toStrictEqual([
      ["e5", nodes[6]?.fenAfter]
    ]);
  });
});

describe("resolveCommentaryMoves", () => {
  it("never resolves a square reference, and a square splits a run of moves", () => {
    const { ctx } = setup();
    const segments = tokenizeCommentary("Qg5 hits g2 and the knight on e5.");
    expect(segments.filter((segment) => segment.kind === "square")).toHaveLength(2);
    const resolved = resolveCommentaryMoves(segments, ctx);
    expect([...resolved.values()].map((target) => target.san)).toStrictEqual(["Qg5"]);
  });

  it("resolves the played move to its own node through the main line", () => {
    const { ctx, nodes } = setup();
    const [played] = resolveProse("Nxe5 grabs a pawn.", ctx);
    expect(played.target?.kind).toBe("played");
    expect(played.target?.startNodeId).toBe("root");
    expect(played.target?.moves).toHaveLength(7);
    expect(played.target?.fenAfter).toBe(nodes[6]?.fenAfter);
  });

  it("keeps a consecutive best-line run together from the move's parent", () => {
    const { ctx, move, nodes } = setup();
    const result = resolveProse("The engine preferred Nxd4 exd4 O-O instead.", ctx);
    expect(result.map((item) => item.target?.kind)).toStrictEqual(["best", "best", "best"]);
    for (const item of result) expect(item.target?.startNodeId).toBe(nodes[5]?.id);
    expect(result[2]?.target?.moves).toStrictEqual(["Nxd4", "exd4", "O-O"]);
    expect(result[2]?.target?.fenAfter).toBe(fenAfter(move.fenBefore, ["Nxd4", "exd4", "O-O"]));
  });

  it("resolves history nearest to the commented move and the actual reply", () => {
    const { ctx } = setup();
    const [nc6, qg5] = resolveProse("Earlier Nc6 developed; after it Qg5 hit two pieces.", ctx);
    expect(nc6.target).toMatchObject({ kind: "history", startNodeId: "root" });
    expect(nc6.target?.moves).toHaveLength(4);
    expect(qg5.target?.kind).toBe("history");
    expect(qg5.target?.moves).toHaveLength(8);
  });

  it("resolves the stored reply line from the move's own node", () => {
    const { ctx, move } = setup();
    const result = resolveProse("It allowed Qe7 Nxf7 Qxe4+ with a winning attack.", ctx);
    expect(result.map((item) => item.target?.kind)).toStrictEqual(["reply", "reply", "reply"]);
    expect(result[2]?.target?.startNodeId).toBe(move.nodeId);
    expect(result[2]?.target?.moves).toStrictEqual(["Qe7", "Nxf7", "Qxe4+"]);
  });

  it("falls back to the next ply's best line when replyLines are missing", () => {
    const { ctx, moves, move } = setup({ replyLines: undefined });
    moves[7] = { ...at(moves, 7), bestLine: ["d8e7", "e5f7"] };
    const [qe7] = resolveProse("It allowed Qe7.", { ...ctx, moves });
    expect(qe7.target).toMatchObject({ kind: "reply", startNodeId: move.nodeId, moves: ["Qe7"] });
  });

  it("resolves alternatives", () => {
    const { ctx } = setup();
    const [c3] = resolveProse("The engine also liked c3.", ctx);
    expect(c3.target).toMatchObject({ kind: "alternative", moves: ["c3"] });
  });

  it("resolves Maia's moves at the mover's rating and along its curve", () => {
    const { ctx } = setup({
      moverPrediction: { rating: 1500, topMoves: [{ uci: "b2b4", prob: 0.4 }] },
      humanPredictions: [{ rating: 600, topMoves: [{ uci: "d1e2", prob: 0.3 }] }]
    });
    const [b4, qe2] = resolveProse("Players often try b4 here, or even Qe2.", ctx);
    expect(b4.target).toMatchObject({ kind: "human", moves: ["b4"] });
    expect(qe2.target).toMatchObject({ kind: "human", moves: ["Qe2"] });
  });

  it("uses move-number prefixes to pick the right occurrence", () => {
    const { ctx } = setup();
    const [plain, numbered] = resolveProse("Nf3 early, and 7...Nf3# at the end.", ctx);
    expect(plain.target?.moves).toHaveLength(3);
    expect(numbered.target?.kind).toBe("game");
    expect(numbered.target?.moves).toHaveLength(14);
  });

  it("accepts over-disambiguated SAN and leaves unknown or illegal moves as text", () => {
    const { ctx } = setup();
    const [nfxe5, qh5, bxf7] = resolveProse(
      "Nfxe5 was played; Qh5 never happened and Bb5 was impossible.",
      ctx
    );
    expect(nfxe5.target?.kind).toBe("played");
    expect(qh5.target).toBeNull();
    expect(bxf7.target).toBeNull();
  });

  it("resolves the options of the move's own analysis, ahead of the review's lines", () => {
    const { ctx, move } = setup();
    const analysed = {
      ...ctx,
      move: withCommentaryLines(move, {
        top: [{ multipv: 1, pv: ["a2a4", "g8f6"] }],
        reply: [{ multipv: 1, pv: ["g8f6", "e5f7"] }]
      })
    };
    const [a4, nf6] = resolveProse("Another option was a4 Nf6.", analysed);
    expect(a4.target).toMatchObject({ kind: "alternative", moves: ["a4"] });
    expect(nf6.target).toMatchObject({ kind: "alternative", moves: ["a4", "Nf6"] });
    const [reply] = resolveProse("Black could answer Nf6.", analysed);
    expect(reply.target).toMatchObject({
      kind: "reply",
      startNodeId: move.nodeId,
      moves: ["Nf6"]
    });
    // The review's own lines still link.
    const [c3] = resolveProse("Or c3.", analysed);
    expect(c3.target).toMatchObject({ kind: "alternative", moves: ["c3"] });
  });

  it("resolves the threat after a pass from the move's own node", () => {
    const { ctx, move } = setup();
    const analysed = {
      ...ctx,
      move: withCommentaryLines(move, {
        top: [],
        reply: [],
        threat: ["e5f7", "d8h4", "f7h8"]
      })
    };
    const result = resolveProse("It threatens Nxf7 Qh4 Nxh8, winning the rook.", analysed);
    expect(result.map((item) => item.target?.kind)).toStrictEqual(["threat", "threat", "threat"]);
    expect(result[0]?.target).toMatchObject({
      startNodeId: move.nodeId,
      moves: ["--", "Nxf7"],
      fenBefore: nullMoveFen(move.fenAfter)
    });
    expect(result[2]?.target?.moves).toStrictEqual(["--", "Nxf7", "Qh4", "Nxh8"]);
    // Numbered as the mover's moves after the pass (6. Nxh8; the game's 6. was Rf1).
    const [numbered] = resolveProse("6. Nxh8 would follow.", analysed);
    expect(numbered.target?.kind).toBe("threat");
    // Without the threat line, the same moves are text.
    expect(resolveProse("It threatens Nxh8.", ctx)[0]?.target).toBeNull();
  });

  it("resolves a single token without run context", () => {
    const { ctx } = setup();
    const token: CommentaryMoveToken = {
      kind: "move",
      text: "O-O",
      san: "O-O",
      plyHint: null,
      index: 0
    };
    expect(resolveCommentaryMoves([token], ctx).get(0)).toMatchObject({
      kind: "best",
      moves: ["Nxd4", "exd4", "O-O"]
    });
  });
});

describe("reviewAnchorFor", () => {
  it("anchors variations to the nearest reviewed ancestor", () => {
    const { tree, moves, nodes } = setup();
    const reviews = new Map(moves.map((move) => [move.nodeId, move]));
    const parentId = at(nodes, 5).id;
    const variation: MoveNode = { ...at(nodes, 6), id: "var1", parentId, children: [] };
    const tree1 = withVariation(tree, parentId, variation);
    expect(reviewAnchorFor(tree1, "var1", reviews)).toMatchObject({
      move: { ply: 6 },
      variation: true
    });
    expect(reviewAnchorFor(tree1, at(nodes, 6).id, reviews)).toMatchObject({
      move: { ply: 7 },
      variation: false
    });
    expect(reviewAnchorFor(tree1, at(nodes, 6).id, new Map())).toBeNull();
    expect(reviewAnchorFor(tree1, "root", reviews)).toBeNull();
  });
});
