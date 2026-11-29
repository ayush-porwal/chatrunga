import { describe, expect, it } from "vitest";
import { TOOL_DEFINITIONS, createToolbox, likelihoodWords } from "./commentary-tools";
import { CommentaryCancelledError } from "./engine-oracle";
import { AFTER, AFTER_NXF7, BEFORE, ITALIAN, THREAT, fakeOracle } from "./__fixtures__/fake-oracle";

const CONTEXT = { fenBefore: BEFORE, fenAfter: AFTER, defaultRating: 2600 };

async function run(toolbox: ReturnType<typeof createToolbox>, name: string, args: unknown) {
  return JSON.parse(await toolbox.run(name, JSON.stringify(args))) as Record<string, unknown>;
}

/** Scholar's mate to come: Qxf7# is on. */
const SCHOLAR = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4";

/** K+R v K: White to move, mate available. */
const ROOK_ENDING = "8/8/8/8/8/5k2/8/R3K3 w - - 0 1";

describe("the commentator's tools", () => {
  it("are offered as six functions taking a position and SAN moves", () => {
    expect(TOOL_DEFINITIONS.map((tool) => tool.function.name)).toStrictEqual([
      "analyse",
      "play_line",
      "threats",
      "likely_moves",
      "tablebase",
      "opening_stats"
    ]);
    expect(
      TOOL_DEFINITIONS.map((tool) => [tool.type, tool.function.parameters.required])
    ).toStrictEqual([
      ["function", ["fen"]],
      ["function", ["fen", "moves"]],
      ["function", ["fen"]],
      ["function", ["fen"]],
      ["function", ["fen"]],
      ["function", ["fen"]]
    ]);
  });

  it("analyse: the best three lines in words, with verdicts, chances and ideas", async () => {
    const toolbox = createToolbox(fakeOracle(ITALIAN), CONTEXT);
    const result = await run(toolbox, "analyse", { fen: "after" });
    expect(result).toMatchObject({ fen: AFTER, toMove: "black" });
    const lines = result.lines as Record<string, unknown>[];
    expect(lines[0]).toMatchObject({
      moves: ["d5", "exd5", "Na5", "Bb5+", "c6"],
      verdict: "best",
      result: "balanced",
      chances: { win: 15, draw: 60, loss: 25 }
    });
    expect(lines[1]).toMatchObject({ moves: ["Bc5", "Nxf7", "Bxf2+"], verdict: "good" });
    // Each line carries its mechanism: every move with what it does, and what decides it.
    expect(lines[1].story).toMatchObject({
      steps: [
        expect.stringMatching(/^4\.\.\. Bc5/),
        expect.stringMatching(/^5\. Nxf7: captures the pawn on f7.*forks the queen on d8/),
        expect.stringMatching(/^5\.\.\. Bxf2\+/)
      ],
      decides: [{ feature: "king_exposed", text: expect.stringContaining("Black's king") }]
    });
    // No raw scores reach the model.
    expect(JSON.stringify(result)).not.toMatch(/cp|-25|scoreWhite/);
  });

  it("analyse after moves, and a finished game says so without a search", async () => {
    const oracle = fakeOracle(ITALIAN);
    const toolbox = createToolbox(oracle, CONTEXT);
    expect(await run(toolbox, "analyse", { fen: "before", moves: ["Ng5"] })).toMatchObject({
      fen: AFTER,
      toMove: "black"
    });
    const scholar = createToolbox(oracle, { ...CONTEXT, fenAfter: SCHOLAR });
    const mate = await run(scholar, "analyse", { fen: "after", moves: ["Qxf7#"] });
    expect(mate).toMatchObject({ gameOver: "checkmate: White has won" });
    expect(oracle.searches).toHaveLength(1);
  });

  it("play_line: checks every move, and tells where the line leads and the best way on", async () => {
    const toolbox = createToolbox(fakeOracle(ITALIAN), CONTEXT);
    const result = await run(toolbox, "play_line", { fen: "after", moves: ["h6", "Nxf7"] });
    expect(result).toMatchObject({
      fen: AFTER_NXF7,
      played: ["h6", "Nxf7"],
      toMove: "black",
      check: false,
      material: "White is up 1 pawn's worth of material",
      result: "White is winning",
      bestWayOn: ["Qe7", "Nxh8", "d5"]
    });
    expect(await run(toolbox, "play_line", { fen: "after", moves: ["h6", "Qh8"] })).toStrictEqual({
      error: "Qh8 is not a legal move at step 2 of the line (after h6)."
    });
    expect(await run(toolbox, "play_line", { fen: "after" })).toStrictEqual({
      error: "play_line needs at least one move."
    });
  });

  it("threats: the side that just moved, given a free move, and how serious it is", async () => {
    const toolbox = createToolbox(fakeOracle(ITALIAN), CONTEXT);
    const result = await run(toolbox, "threats", { fen: "after" });
    expect(result).toMatchObject({
      fen: AFTER,
      side: "white",
      threat: ["Nxf7", "Qe7", "Nxh8", "d5"],
      strength: "decisive",
      ifIgnored: "White is winning"
    });
    // In check there is no free move to measure.
    const inCheck = createToolbox(fakeOracle(ITALIAN), {
      ...CONTEXT,
      fenAfter: "rnbqkbnr/ppp2ppp/3p4/1B2p3/4P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 3"
    });
    const check = await run(inCheck, "threats", { fen: "after" });
    expect(check).toMatchObject({ side: "white", threat: null });
  });

  it("likely_moves: the natural moves at a rating with where they lead, and how findable the best is", async () => {
    const oracle = fakeOracle(ITALIAN, {
      maia: {
        [AFTER.split(" ").slice(0, 4).join(" ")]: [
          { uci: "h7h6", prob: 0.45 },
          { uci: "d7d5", prob: 0.05 },
          { uci: "a7a6", prob: 0.01 }
        ]
      }
    });
    const toolbox = createToolbox(oracle, CONTEXT);
    const result = await run(toolbox, "likely_moves", { fen: "after", rating: 1777 });
    expect(result).toMatchObject({ fen: AFTER, toMove: "black", rating: 1800 });
    expect(result.moves).toMatchObject([
      {
        move: "h6",
        likelihood: "the obvious move",
        verdict: "blunder",
        result: "White is winning"
      },
      { move: "d5", likelihood: "unusual", verdict: "best" }
    ]);
    expect(result.bestMove).toStrictEqual({ move: "d5", likelihood: "unusual" });
    // The likely move outside the top lines was searched alone.
    expect(oracle.searches).toContainEqual({ fen: AFTER, searchMoves: ["h7h6"] });
    // The default rating, and no Maia.
    expect((await run(toolbox, "likely_moves", { fen: "after" })).rating).toBe(2600);
    const without = createToolbox(fakeOracle(ITALIAN), CONTEXT);
    expect(await run(without, "likely_moves", { fen: "after" })).toMatchObject({
      error: expect.stringContaining("not available")
    });
  });

  it("tablebase: covers seven pieces or fewer, online only", async () => {
    const offline = createToolbox(fakeOracle(ITALIAN), CONTEXT);
    expect(await run(offline, "tablebase", { fen: "after" })).toMatchObject({
      error: expect.stringContaining("Not covered: 32 pieces")
    });
    const ending = { ...CONTEXT, fenAfter: ROOK_ENDING };
    const offlineEnding = createToolbox(fakeOracle(ITALIAN), ending);
    expect(await run(offlineEnding, "tablebase", { fen: "after" })).toMatchObject({
      error: expect.stringContaining("online sources are off")
    });
    const online = createToolbox(
      fakeOracle(ITALIAN, {
        tablebase: async () => ({
          category: "win",
          dtm: 23,
          moves: [
            { uci: "a1a3", category: "loss", dtm: -22 },
            { uci: "e1d2", category: "draw", dtm: null }
          ]
        })
      }),
      ending
    );
    expect(await run(online, "tablebase", { fen: "after" })).toStrictEqual({
      fen: ROOK_ENDING,
      toMove: "white",
      result: "White wins with perfect play",
      moves: [
        { move: "Ra3+", result: "White wins with perfect play", mateIn: 11 },
        { move: "Kd2", result: "a draw with perfect play" }
      ]
    });
  });

  it("opening_stats: each source's games and most played moves", async () => {
    const toolbox = createToolbox(
      fakeOracle(ITALIAN, {
        openings: async () => [
          {
            kind: "masters",
            name: "Lichess masters database",
            attribution: "masters",
            position: {
              white: 40,
              draws: 40,
              black: 20,
              opening: "Italian Game: Two Knights Defense",
              topGames: [],
              moves: [
                { uci: "f3g5", white: 30, draws: 20, black: 10, averageRating: 2500 },
                { uci: "zz", white: 1, draws: 0, black: 0, averageRating: null }
              ]
            }
          }
        ]
      }),
      CONTEXT
    );
    expect(await run(toolbox, "opening_stats", { fen: "before" })).toStrictEqual({
      fen: BEFORE,
      name: "Italian Game: Two Knights Defense",
      sources: [
        {
          source: "masters",
          name: "Lichess masters database",
          games: 100,
          moves: [{ move: "Ng5", games: 60, sharePct: 60, whitePct: 50, drawPct: 33, blackPct: 17 }]
        }
      ]
    });
  });

  it("looks only at the move's positions and the fens its results gave", async () => {
    const toolbox = createToolbox(fakeOracle(ITALIAN), CONTEXT);
    // A legal position unrelated to the move is refused, saying which fens are allowed.
    expect(await run(toolbox, "analyse", { fen: SCHOLAR })).toStrictEqual({
      error:
        'fen must be "before", "after" or the fen of an earlier result in this comment (copied as given); other positions can\'t be looked at.'
    });
    // A position a result gave is (its move counters needn't match).
    const played = await run(toolbox, "play_line", { fen: "after", moves: ["h6", "Nxf7"] });
    expect(played.fen).toBe(AFTER_NXF7);
    const later = AFTER_NXF7.replace(/ \d+ \d+$/, " 0 9");
    expect(await run(toolbox, "analyse", { fen: later })).toMatchObject({ toMove: "black" });
  });

  it("answers bad calls with an error the model can act on", async () => {
    const toolbox = createToolbox(fakeOracle(ITALIAN), CONTEXT);
    expect(JSON.parse(await toolbox.run("evaluate", "{}"))).toStrictEqual({
      error: "There is no tool called evaluate."
    });
    expect(JSON.parse(await toolbox.run("analyse", "[1, 2"))).toStrictEqual({
      error: "The arguments must be a JSON object."
    });
    expect(await run(toolbox, "analyse", { fen: "the middle game" })).toMatchObject({
      error: expect.stringContaining('fen must be "before", "after"')
    });
    expect(JSON.parse(await toolbox.run("analyse", ""))).toMatchObject({
      error: expect.any(String)
    });
    const failing = createToolbox(
      fakeOracle(ITALIAN, { beforeSearch: () => Promise.reject(new Error("engine died")) }),
      CONTEXT
    );
    expect(await run(failing, "analyse", { fen: "after" })).toStrictEqual({
      error: "That look at the position failed; try another question."
    });
  });

  it("lets a cancel through: the whole comment stops", async () => {
    const toolbox = createToolbox(
      fakeOracle(ITALIAN, {
        beforeSearch: () => Promise.reject(new CommentaryCancelledError())
      }),
      CONTEXT
    );
    await expect(toolbox.run("analyse", '{"fen": "after"}')).rejects.toBeInstanceOf(
      CommentaryCancelledError
    );
  });

  it("grounds what the results named, and links the lines tied to the move", async () => {
    const toolbox = createToolbox(fakeOracle(ITALIAN), CONTEXT);
    await run(toolbox, "play_line", { fen: "after", moves: ["h6", "Nxf7"] });
    await run(toolbox, "analyse", { fen: "before" });
    await run(toolbox, "threats", { fen: "after" });
    const ground = toolbox.grounding();
    expect(ground.san).toStrictEqual(
      expect.arrayContaining(["h6", "Nxf7", "Qe7", "Nxh8", "O-O", "Bc5"])
    );
    expect(ground.fens).toStrictEqual(expect.arrayContaining([AFTER, AFTER_NXF7, BEFORE, THREAT]));
    expect([...ground.texts].length).toBeGreaterThan(0);
    const lines = toolbox.lines();
    // From before the move: its three lines; from after it: the played line with its way on.
    expect(lines.top.map((line) => line.pv[0])).toStrictEqual(["e1g1", "d2d3", "b1c3"]);
    expect(lines.reply).toStrictEqual([
      { multipv: 1, pv: ["h7h6", "g5f7", "d8e7", "f7h8", "d7d5"] }
    ]);
  });

  it("puts likelihoods in words, never numbers", () => {
    expect([0.5, 0.25, 0.1, 0.03, 0.001].map(likelihoodWords)).toStrictEqual([
      "the obvious move",
      "likely",
      "plausible",
      "unusual",
      "rarely found"
    ]);
  });
});
