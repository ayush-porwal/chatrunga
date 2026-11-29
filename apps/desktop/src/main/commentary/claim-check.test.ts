import { describe, expect, it } from "vitest";
import type { MaiaMoveProb } from "@chaturanga/shared/types/engine";
import {
  createClaimChecker,
  describeFailedClaims,
  dropSentences,
  materialGiven,
  meets,
  parseClaim,
  splitSentences,
  missingVerdictClaim,
  unclaimedSentences,
  unexplainedVerdicts,
  type Claim
} from "./claim-check";
import { createToolbox } from "./commentary-tools";
import {
  AFTER,
  BEFORE,
  ITALIAN,
  THREAT,
  fakeOracle,
  type Script
} from "./__fixtures__/fake-oracle";

const key = (fen: string) => fen.split(" ").slice(0, 4).join(" ");
const SCHOLAR = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4";
/** After 1. e4 d6 2. Bb5+: Black is in check. */
const IN_CHECK = "rnbqkbnr/ppp1pppp/3p4/1B6/4P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2";

/**
 * A claim checker on the Two Knights; `reached`: positions the comment's tools reached already (as
 * an earlier result's fens), which claims may start from.
 */
function checker(
  script: Script = ITALIAN,
  maia?: Record<string, MaiaMoveProb[]>,
  reached: readonly string[] = [THREAT, SCHOLAR, IN_CHECK]
) {
  const oracle = fakeOracle(script, maia ? { maia } : {});
  const toolbox = createToolbox(oracle, {
    fenBefore: BEFORE,
    fenAfter: AFTER,
    defaultRating: 2600
  });
  for (const fen of reached) toolbox.note(fen, null);
  const claims = createClaimChecker(toolbox, 2600);
  return { check: (raw: unknown) => claims.check(raw), toolbox, oracle };
}

function claim(overrides: Partial<Claim> & Pick<Claim, "kind" | "line">): Claim {
  return { side: "black", fen: "after", ...overrides };
}

const withLines = (fen: string, lines: Script[string]): Script => ({
  ...ITALIAN,
  [key(fen)]: lines
});

describe("reading claims", () => {
  it("reads a well-formed claim and refuses a malformed one with the reason", () => {
    expect(
      parseClaim({
        kind: "only_move",
        side: "black",
        fen: " after ",
        line: ["d5", 3, ""],
        expected: "equal",
        rating: 1800,
        sentence: " Only d5 holds. "
      })
    ).toStrictEqual({
      kind: "only_move",
      side: "black",
      fen: "after",
      line: ["d5"],
      expected: "equal",
      rating: 1800,
      sentence: "Only d5 holds."
    });
    expect(parseClaim("d5 is the only move")).toStrictEqual({ error: "a claim must be an object" });
    expect(parseClaim({ kind: "brilliancy" })).toMatchObject({
      error: expect.stringContaining("unknown kind")
    });
    expect(parseClaim({ kind: "trap", side: "both" })).toMatchObject({
      error: expect.stringContaining("side")
    });
    expect(parseClaim({ kind: "trap", side: "white", line: ["d5"] })).toStrictEqual({
      error: "fen is missing"
    });
    expect(parseClaim({ kind: "trap", side: "white", fen: "after", line: [] })).toStrictEqual({
      error: "line needs at least one move"
    });
    // An unknown expectation is left out (the claim still checks its kind).
    expect(
      parseClaim({ kind: "trap", side: "white", fen: "after", line: ["h6"], expected: "crushing" })
    ).not.toHaveProperty("expected");
  });
});

describe("checking claims against the engines", () => {
  it("only_move: holds when every other move is clearly worse, not when another is nearly as good", async () => {
    const { check } = checker(
      withLines(AFTER, {
        lines: [
          [-25, "d7d5 e4d5"],
          [-300, "f8c5 g5f7"]
        ]
      })
    );
    expect(
      await check(
        claim({ kind: "only_move", line: ["d5"], expected: "equal", because: "pawn_falls" })
      )
    ).toMatchObject({ ok: true, reason: "" });
    expect(
      await check(
        claim({ kind: "only_move", line: ["d5"], expected: "win", because: "pawn_falls" })
      )
    ).toMatchObject({
      ok: false,
      reason: "After d5: equal, not a win for black."
    });
    const close = checker();
    expect(await close.check(claim({ kind: "only_move", line: ["d5"] }))).toMatchObject({
      ok: false,
      reason: expect.stringContaining("d5 is not the only move: Bc5 is nearly as good") as string
    });
    expect(await close.check(claim({ kind: "only_move", line: ["Bc5"] }))).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Bc5 is not the best move there: d5 exd5") as string
    });
  });

  it("blunder: needs a big drop against the best move", async () => {
    const { check } = checker();
    expect(
      await check(claim({ kind: "blunder", line: ["h6"], because: "material" }))
    ).toMatchObject({
      ok: true
    });
    expect(
      await check(
        claim({ kind: "blunder", line: ["h6"], expected: "big_disadvantage", because: "material" })
      )
    ).toMatchObject({ ok: true });
    // A blunder that loses is not "a disadvantage" (31... Qd2 "gives away the initiative").
    expect(
      await check(
        claim({ kind: "blunder", line: ["h6"], expected: "disadvantage", because: "material" })
      )
    ).toMatchObject({
      ok: false,
      reason: expect.stringContaining("It is worse than a disadvantage") as string
    });
    expect(await check(claim({ kind: "blunder", line: ["Bc5"] }))).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Bc5 is only a small slip, not a blunder") as string
    });
    expect(
      await check(claim({ kind: "blunder", side: "white", fen: "before", line: ["O-O"] }))
    ).toMatchObject({
      ok: false,
      reason: expect.stringContaining("O-O is a perfectly good move") as string
    });
  });

  it("natural_blunder and trap: the losing move must also be one players would choose", async () => {
    const natural = checker(ITALIAN, { [key(AFTER)]: [{ uci: "h7h6", prob: 0.45 }] });
    expect(
      await natural.check(
        claim({ kind: "natural_blunder", line: ["h6", "Nxf7"], because: "material" })
      )
    ).toMatchObject({ ok: true });
    const rare = checker(ITALIAN, { [key(AFTER)]: [{ uci: "h7h6", prob: 0.02 }] });
    expect(await rare.check(claim({ kind: "trap", line: ["h6"], rating: 1500 }))).toMatchObject({
      ok: false,
      reason: expect.stringContaining("not a natural move") as string
    });
    // Without Maia only the drop can be checked.
    expect(
      await checker().check(claim({ kind: "trap", line: ["h6"], because: "material" }))
    ).toMatchObject({
      ok: true
    });
  });

  it("hard_to_find: a best move few players would choose", async () => {
    const hard = checker(ITALIAN, { [key(AFTER)]: [{ uci: "d7d5", prob: 0.05 }] });
    expect(await hard.check(claim({ kind: "hard_to_find", line: ["d5"] }))).toMatchObject({
      ok: true
    });
    const easy = checker(ITALIAN, { [key(AFTER)]: [{ uci: "d7d5", prob: 0.4 }] });
    expect(await easy.check(claim({ kind: "hard_to_find", line: ["d5"] }))).toMatchObject({
      ok: false,
      reason: expect.stringContaining("natural move") as string
    });
    expect(await hard.check(claim({ kind: "hard_to_find", line: ["Bc5"] }))).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Bc5 is not the move to find") as string
    });
    expect(await checker().check(claim({ kind: "hard_to_find", line: ["d5"] }))).toMatchObject({
      ok: false,
      reason: expect.stringContaining("can't be checked") as string
    });
  });

  it("threat: the threatening side's best free move, and worth a real gain", async () => {
    const threat = claim({ kind: "threat", side: "white", line: ["Nxf7"] });
    expect(await checker().check(threat)).toMatchObject({ ok: true });
    const other = checker(
      withLines(THREAT, { lines: [[450, "g5f7 d8e7"]], extra: [[30, "g5h7 h8h7"]] })
    );
    expect(await other.check({ ...threat, line: ["Nxh7"] })).toMatchObject({
      ok: false,
      reason: "Nxh7 is not the threat: given a free move, white would play Nxf7."
    });
    const small = checker(withLines(THREAT, { lines: [[60, "g5f7 e8f7"]] }));
    expect(await small.check(threat)).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Nxf7 is no real threat") as string
    });
    expect(await checker().check({ ...threat, fen: IN_CHECK, line: ["Bxe8"] })).toMatchObject({
      ok: false
    });
    // The threatening side to move already: its move is measured where it stands.
    expect(await checker().check({ ...threat, fen: THREAT })).toMatchObject({ ok: true });
  });

  it("sacrifices: material given against the best defence, then whether it holds or fails", async () => {
    const { check } = checker();
    const bxf7 = claim({
      kind: "sacrifice_fails",
      side: "white",
      fen: "before",
      line: ["Bxf7+"],
      because: "material"
    });
    expect(await check(bxf7)).toMatchObject({ ok: true });
    expect(await check({ ...bxf7, kind: "sacrifice_works" })).toMatchObject({
      ok: false,
      reason: expect.stringContaining(
        "The sacrifice Bxf7+ doesn't work: after Bxf7+ Kxf7 Ng5+ Kg8"
      ) as string
    });
    expect(await check({ ...bxf7, kind: "sacrifice_works", line: ["Ng5"] })).toMatchObject({
      ok: false,
      reason: expect.stringContaining("gives up no material") as string
    });
    const sound = checker(
      withLines(BEFORE, {
        lines: [
          [35, "e1g1 f8c5"],
          [34, "c4f7 e8f7 f3g5 f7g8"]
        ]
      })
    );
    expect(await sound.check({ ...bxf7, kind: "sacrifice_works" })).toMatchObject({ ok: true });
    expect(await sound.check(bxf7)).toMatchObject({
      ok: false,
      reason: expect.stringContaining("does not fail") as string
    });
  });

  it("winning, drawing and losing lines: the end of the line and its first move with the best defence", async () => {
    const { check } = checker();
    const win = claim({
      kind: "winning_line",
      side: "white",
      line: ["h6", "Nxf7"],
      expected: "win"
    });
    expect(await check(win)).toMatchObject({ ok: true });
    expect(
      await check({ ...win, kind: "losing_line", side: "black", expected: undefined })
    ).toMatchObject({ ok: true });
    expect(await check({ ...win, kind: "drawing_line", expected: undefined })).toMatchObject({
      ok: false,
      reason: "After h6 Nxf7: White is winning, not a draw for white."
    });
    const unforced = checker({
      ...ITALIAN,
      "r1bqk2r/pppp1Npp/2n2n2/2b1p3/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq -": { lines: [[-400, "d8e7"]] }
    });
    expect(await unforced.check({ ...win, line: ["Bc5", "Nxf7"] })).toMatchObject({
      ok: false,
      reason: expect.stringContaining("The line isn't forced: after Bc5 Nxf7 Bxf2+") as string
    });
    expect(await check({ ...win, line: ["Nf6"] })).toMatchObject({ ok: false });
  });

  it("needs what decides a blunder, an only move or a sacrifice, and checks it against the line", async () => {
    const { check } = checker();
    expect(await check(claim({ kind: "blunder", line: ["h6"] }))).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Say what decides it: because must be one of mate") as string
    });
    const wrong = await check(claim({ kind: "blunder", line: ["h6"], because: "back_rank" }));
    expect(wrong).toMatchObject({ ok: false });
    expect(wrong.reason).toMatch(
      /^h6 isn't decided by back rank: what decides it is .*material ahead/
    );
    // An unknown reason reads as none.
    expect(
      await check({ ...claim({ kind: "blunder", line: ["h6"] }), because: "vibes" })
    ).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Say what decides it") as string
    });
  });

  it("mate: a line that ends in checkmate holds without a search", async () => {
    const { check, oracle } = checker();
    expect(
      await check(claim({ kind: "mate", side: "white", fen: SCHOLAR, line: ["Qxf7#"] }))
    ).toMatchObject({ ok: true });
    expect(oracle.searches).toHaveLength(0);
    expect(await check(claim({ kind: "mate", side: "white", line: ["h6", "Nxf7"] }))).toMatchObject(
      {
        ok: false,
        reason: "After h6 Nxf7: White is winning, not a forced mate for white."
      }
    );
  });

  it("fails a claim it can't read, on a position it can't find, or with an illegal line", async () => {
    const { check } = checker();
    expect(await check({ kind: "only_move" })).toMatchObject({ claim: null, ok: false });
    expect(
      await check(claim({ kind: "blunder", fen: "the middlegame", line: ["h6"] }))
    ).toMatchObject({
      ok: false,
      reason: expect.stringContaining('fen must be "before", "after"') as string
    });
    expect(await check(claim({ kind: "blunder", line: ["Qh4"] }))).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Qh4 is not a legal move at step 1") as string
    });
    // A legal position the tools never reached: no claim starts there.
    expect(
      await checker(ITALIAN, undefined, []).check(
        claim({ kind: "mate", side: "white", fen: SCHOLAR, line: ["Qxf7#"] })
      )
    ).toMatchObject({
      ok: false,
      reason: expect.stringContaining("the fen of an earlier result in this comment") as string
    });
    // Unknown to the engine: nothing to search.
    expect(await check(claim({ kind: "blunder", fen: SCHOLAR, line: ["Qxf7#"] }))).toMatchObject({
      ok: false,
      reason: "Qxf7# couldn't be searched."
    });
  });

  it("grounds what a check names, so the revision may write it", async () => {
    const { check, toolbox } = checker();
    await check(claim({ kind: "only_move", line: ["Bc5"] }));
    expect(toolbox.grounding().san).toStrictEqual(expect.arrayContaining(["Bc5", "d5", "exd5"]));
  });
});

describe("expectations", () => {
  const at = (cp: number, win: number | null = null, draw: number | null = null) => ({
    cp,
    win,
    draw,
    words: ""
  });

  it("reads each expectation for the claim's side", () => {
    expect(meets(at(100_000), "mate")).toBe(true);
    expect(meets(at(900), "mate")).toBe(false);
    expect(meets(at(260), "win")).toBe(true);
    expect(meets(at(120, 600, 300), "win")).toBe(true);
    expect(meets(at(120), "win")).toBe(false);
    expect(meets(at(160), "big_advantage")).toBe(true);
    expect(meets(at(70), "advantage")).toBe(true);
    expect(meets(at(40), "equal")).toBe(true);
    expect(meets(at(140, 200, 700), "draw")).toBe(true);
    expect(meets(at(140), "draw")).toBe(false);
    expect(meets(at(-70), "disadvantage")).toBe(true);
    expect(meets(at(-160), "big_disadvantage")).toBe(true);
    expect(meets(at(-100, 50, 400), "loss")).toBe(true);
    expect(meets(at(-100), "loss")).toBe(false);
  });

  it("measures the material a sacrifice gives up before it comes back", () => {
    expect(materialGiven(BEFORE, ["c4f7", "e8f7", "f3g5", "f7g8"], "white")).toBe(2);
    expect(materialGiven(BEFORE, ["e1g1", "f8c5"], "white")).toBe(0);
    expect(materialGiven("not a fen", ["e2e4"], "white")).toBe(0);
  });
});

describe("the prose's sentences", () => {
  const prose =
    "16... Qd7 changes everything. Black is pressing now! The only move is d5, and it is hard to find. After 17. Nf3 the trap is set.";

  it("splits sentences without breaking on move numbers", () => {
    expect(splitSentences(prose)).toStrictEqual([
      "16... Qd7 changes everything.",
      "Black is pressing now!",
      "The only move is d5, and it is hard to find.",
      "After 17. Nf3 the trap is set."
    ]);
  });

  it("finds checkable statements without a claim, unless the facts back them about the move played", () => {
    const payload = { game: { san: "Qd7" }, assessmentTags: [] } as never;
    expect(unclaimedSentences(prose, [], payload)).toStrictEqual([
      "The only move is d5, and it is hard to find.",
      "After 17. Nf3 the trap is set."
    ]);
    const covered: Claim = {
      kind: "only_move",
      side: "black",
      fen: "after",
      line: ["d5"],
      sentence: "The only move is d5, and it is hard to find."
    };
    expect(
      unclaimedSentences(
        prose,
        [
          covered,
          { ...covered, kind: "hard_to_find" },
          { ...covered, kind: "trap", line: ["Nf3"], sentence: undefined }
        ],
        payload
      )
    ).toStrictEqual([]);
    // Each statement needs a claim of its own kind: the only-move claim doesn't back "hard to find".
    expect(unclaimedSentences(prose, [covered], payload)).toStrictEqual([
      "The only move is d5, and it is hard to find.",
      "After 17. Nf3 the trap is set."
    ]);
    // A line's result doesn't back a forced reply (31... Qd2 in Sindarov–Gukesh: 34... Ke7 was legal).
    const forced = "Then 34. Ra8+ checks along the back rank and Rd8 is forced.";
    const winning: Claim = {
      kind: "winning_line",
      side: "white",
      fen: "before",
      line: ["Qd2", "Qxd2", "Rxd2", "axb5", "axb5", "Ra8+", "Rd8"],
      expected: "big_advantage",
      sentence: forced
    };
    expect(unclaimedSentences(forced, [winning], payload)).toStrictEqual([forced]);
    expect(unclaimedSentences("Mate is forced to follow.", [], payload)).toStrictEqual([
      "Mate is forced to follow."
    ]);
    // A forced mate needs a mate claim (not an only-move one).
    const mated = "It ends in a forced mate.";
    expect(unclaimedSentences(mated, [], payload)).toStrictEqual([mated]);
    expect(
      unclaimedSentences(
        mated,
        [{ kind: "mate", side: "white", fen: "after", line: ["Nxf7"], sentence: mated }],
        payload
      )
    ).toStrictEqual([]);
    const backed = { game: { san: "Qd7" }, assessmentTags: ["only_move"] } as never;
    expect(unclaimedSentences("Qd7 was the only move.", [], backed)).toStrictEqual([]);
    const tablebase = { game: { san: "Kg2" }, tablebase: { onlyMove: true } } as never;
    expect(unclaimedSentences("Kg2 is the only way to hold.", [], tablebase)).toStrictEqual([]);
  });

  it("needs a claim of the matching kind for a threat, a forced mate or a line's result", () => {
    const payload = { game: { san: "Ng5" } } as never;
    const flagged = (sentence: string, claims: Claim[] = [], facts: unknown = payload) =>
      unclaimedSentences(sentence, claims, facts as never).length > 0;
    const backing = (kind: Claim["kind"], sentence: string): Claim => ({
      kind,
      side: "white",
      fen: "after",
      line: ["h6", "Nxf7"],
      sentence
    });
    const cases: [string, Claim["kind"]][] = [
      ["Nxf7 threatens the rook on h8.", "threat"],
      ["White is threatening Nxf7 and the fork.", "threat"],
      ["After h6 Nxf7 there is mate in two.", "mate"],
      ["It all ends in a forced mate.", "mate"],
      ["After 5. Nxf7 White is winning.", "winning_line"],
      ["Then 5. Bxf7+ wins by force.", "winning_line"],
      ["After h6 Nxf7 Black is lost.", "losing_line"],
      ["Then 5. exd5 Nxd5 leads to a draw.", "drawing_line"],
      ["Black holds the draw with Qe7 and Qxe4.", "drawing_line"]
    ];
    for (const [sentence, kind] of cases) {
      expect(flagged(sentence), sentence).toBe(true);
      expect(flagged(sentence, [backing(kind, sentence)]), sentence).toBe(false);
    }
    // Another kind doesn't back it: a threat isn't a winning line.
    expect(
      flagged("Nxf7 threatens the rook on h8.", [
        backing("winning_line", "Nxf7 threatens the rook on h8.")
      ])
    ).toBe(true);
    // A natural blunder's line backs "is lost" for the side that walks into it.
    const lost = "After h6 Nxf7 Black is lost.";
    expect(flagged(lost, [backing("natural_blunder", lost)])).toBe(false);
    // Ordinary prose isn't flagged: material won, "draws" meaning pulls, the position now (no move
    // still to come), a square, or the move just played.
    for (const sentence of [
      "White wins a pawn with Nxf7.",
      "Nxf7 draws the king out into the open.",
      "White is winning now.",
      "The pawn on d5 is winning the centre.",
      "Ng5 is winning for White.",
      "It is a draw for now."
    ])
      expect(flagged(sentence), sentence).toBe(false);
    // The deep analysis's threat backs a threat of the move just played; "none" isn't one.
    const threat = (strength: string) => ({
      game: { san: "Ng5" },
      analysis: { threat: { san: "Nxf7", lineSan: [], strength, facts: [] } }
    });
    expect(flagged("Ng5 threatens Nxf7.", [], threat("decisive"))).toBe(false);
    expect(flagged("Ng5 threatens Nxf7.", [], threat("none"))).toBe(true);
    // The tablebase's perfect play backs a result or a mate.
    const tablebase = { game: { san: "Kg2" }, tablebase: { pieces: 4 } };
    expect(flagged("After Kg2 Kf4 Rf1+ it is mate in 11.", [], tablebase)).toBe(false);
  });

  it("explains an error verdict only with a blunder or natural-blunder claim and its because", () => {
    const sentence = "The natural h6 is a blunder: Nxf7 forks the queen and the rook.";
    const backed = (kind: Claim["kind"], because?: Claim["because"]): Claim => ({
      kind,
      side: "black",
      fen: "after",
      line: ["h6", "Nxf7"],
      because,
      sentence
    });
    expect(unexplainedVerdicts(sentence, [])).toStrictEqual([sentence]);
    expect(unexplainedVerdicts(sentence, [backed("natural_blunder", "material")])).toStrictEqual(
      []
    );
    expect(unexplainedVerdicts(sentence, [backed("blunder", "material")])).toStrictEqual([]);
    // A winning line's because isn't checked as an error's; a blunder claim needs its because.
    expect(unexplainedVerdicts(sentence, [backed("winning_line", "material")])).toStrictEqual([
      sentence
    ]);
    expect(unexplainedVerdicts(sentence, [backed("natural_blunder")])).toStrictEqual([sentence]);
  });

  it("drops a failed claim's sentence (by its text, or its move without one)", () => {
    const failed: Claim = {
      kind: "only_move",
      side: "black",
      fen: "after",
      line: ["d5"],
      sentence: "the only move is d5, and it is hard to find"
    };
    expect(dropSentences(prose, [failed])).toBe(
      "16... Qd7 changes everything. Black is pressing now! After 17. Nf3 the trap is set."
    );
    expect(
      dropSentences(
        prose,
        [{ ...failed, sentence: undefined, line: ["Nf3"] }],
        ["Black is pressing now!"]
      )
    ).toBe("16... Qd7 changes everything. The only move is d5, and it is hard to find.");
    expect(dropSentences(prose, [{ ...failed, sentence: "Paraphrased.", line: ["Qd7"] }])).toBe(
      "Black is pressing now! The only move is d5, and it is hard to find. After 17. Nf3 the trap is set."
    );
    expect(
      dropSentences(prose, [{ ...failed, sentence: "Nothing like this.", line: ["Rd1"] }])
    ).toBeNull();
  });

  it("asks for a verified blunder claim on an error move", () => {
    const game = { san: "Qd2", moveNumberSan: "31...", fenBefore: AFTER } as never;
    const payload = { game };
    const blunder: Claim = {
      kind: "blunder",
      side: "black",
      fen: "before",
      line: ["Qd2", "Qxd2"],
      because: "material"
    };
    expect(missingVerdictClaim([], payload)).toContain(
      "31... Qd2 is an error and no claim backs that"
    );
    expect(missingVerdictClaim([{ claim: blunder, ok: true, reason: "" }], payload)).toBeNull();
    // A failed claim, or one about another move, doesn't back it.
    expect(
      missingVerdictClaim([{ claim: blunder, ok: false, reason: "not a blunder" }], payload)
    ).not.toBeNull();
    expect(
      missingVerdictClaim(
        [{ claim: { ...blunder, kind: "winning_line", side: "white" }, ok: true, reason: "" }],
        payload
      )
    ).not.toBeNull();
  });

  it("describes the failures for the revision", () => {
    const text = describeFailedClaims(
      [
        {
          claim: {
            kind: "blunder",
            side: "black",
            fen: "after",
            line: ["Bc5"],
            sentence: "Bc5 loses."
          },
          ok: false,
          reason: "Bc5 is only a small slip."
        },
        { claim: null, ok: false, reason: "The claim couldn't be read: fen is missing." },
        {
          claim: { kind: "only_move", side: "black", fen: "after", line: ["d5"] },
          ok: true,
          reason: ""
        }
      ],
      ["The trap is set."]
    );
    expect(text).toBe(
      [
        '- blunder (Bc5): "Bc5 loses." — Bc5 is only a small slip.',
        "- a claim — The claim couldn't be read: fen is missing.",
        '- "The trap is set." states something checkable but has no claim behind it.'
      ].join("\n")
    );
  });
});
