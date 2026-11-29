import { describe, expect, it } from "vitest";
import { reviewInsightPayloadSchema, type ReviewInsightPayload } from "../schemas/review-insight";
import { COMMENTARY_LIMITS } from "./commentary-limits";
import {
  answerShapeFor,
  buildRetryMessage,
  buildUserMessage,
  groundedSanTokens,
  parseCoachResponse,
  systemPromptFor,
  validateCommentary,
  validateProse,
  type CommentaryValidationFailure,
  type CommentaryValidationResult
} from "./commentary";

const COACH_SYSTEM_PROMPT = systemPromptFor({ voice: "coach" });
const COMMENTATOR_SYSTEM_PROMPT = systemPromptFor({ voice: "commentator" });

/** Mid-game mistake (4.Nxe5? in the Blackburne Shilling trap) with full context. */
function payload(overrides: Partial<ReviewInsightPayload> = {}): ReviewInsightPayload {
  return reviewInsightPayloadSchema.parse({
    schemaVersion: 4,
    player: { rating: 1500, color: "white" },
    game: {
      ply: 7,
      moveNumberSan: "4.",
      san: "Nxe5",
      mover: "white",
      fenBefore: "r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
      fenAfter: "r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4",
      phase: "opening"
    },
    engines: {
      stockfish: {
        evalBefore: "+0.90",
        evalAfter: "-1.80",
        evalLossCp: 270,
        bestMoveSan: "Nxd4",
        bestLineSan: ["Nxd4", "exd4", "c3"],
        evalPerspective: "white",
        bestEvalAfter: "+0.90",
        assessment: {
          before: "white_slightly_better",
          after: "black_clearly_better",
          afterBest: "white_slightly_better"
        },
        alternatives: [
          { rank: 1, san: "Nxd4", eval: "+0.90", lineSan: ["Nxd4", "exd4", "c3", "dxc3"] },
          { rank: 2, san: "O-O", eval: "+0.60", lineSan: ["O-O", "Nf6", "Nxd4"] }
        ],
        replyLineSan: ["Qg5", "Nxf7", "Qxg2", "Rf1", "Qxe4+", "Be2", "Nf3#"]
      },
      maia: {
        model: "maia3",
        rating: 1500,
        playedProb: 0.3,
        playedRank: 1,
        playedLikelihood: "most_likely",
        bestProb: 0.22,
        bestRank: 2,
        bestLikelihood: "common",
        topMoves: [
          { san: "Nxe5", prob: 0.3 },
          { san: "Nc3", prob: 0.2 }
        ],
        whiteWinPct: 56
      },
      maiaCurve: {
        ratings: [1100, 1300, 1500, 1700, 1900],
        playedProb: [0.4, 0.35, 0.3, 0.2, 0.1],
        bestProb: [0.2, 0.25, 0.3, 0.35, 0.4],
        interpretation: { label: "neutral" },
        userRatingBucket: 1500,
        bestLikelyFrom: 1500
      }
    },
    annotation: "blunder",
    severity: "blunder",
    curatorReason: "mistake",
    tacticalFacts: [],
    engineSignals: [],
    bestMoveMotifs: ["capture"],
    clock: { moverRemainingSec: 284, moverSpentSec: 8 },
    context: {
      players: { white: "Alice", black: "Bob" },
      opening: "C50 Italian Game",
      totalPlies: 40,
      recentMoves: [
        {
          moveNumberSan: "3.",
          san: "Bc4",
          mover: "white",
          evalAfter: "+0.25"
        },
        {
          moveNumberSan: "3...",
          san: "Nd4",
          mover: "black",
          annotation: "inaccuracy",
          evalAfter: "+0.90"
        }
      ],
      trend: "stable",
      mistakesSoFar: {
        white: { inaccuracies: 0, mistakes: 0, blunders: 0 },
        black: { inaccuracies: 1, mistakes: 0, blunders: 0 }
      },
      actualReply: {
        moveNumberSan: "4...",
        san: "Qg5",
        annotation: "great",
        matchesEngine: true
      }
    },
    commentaryDetail: "balanced",
    ...overrides
  });
}

/** The failure a validation must be (throws when it passed). */
function failureOf(result: CommentaryValidationResult): CommentaryValidationFailure {
  if (result.ok) throw new Error(`expected a failure, got "${result.prose}"`);
  return result;
}

function withDetail(detail: ReviewInsightPayload["commentaryDetail"]): ReviewInsightPayload {
  return { ...payload(), commentaryDetail: detail };
}

describe("review insight payload schema", () => {
  it("accepts the full context payload and strips nothing it knows", () => {
    const parsed = payload();
    expect(parsed.context?.recentMoves).toHaveLength(2);
    expect(parsed.engines.stockfish.replyLineSan).toHaveLength(7);
    expect(parsed.engines.maia?.topMoves?.[0]?.san).toBe("Nxe5");
    expect(parsed.engines.maiaCurve?.bestLikelyFrom).toBe(1500);
  });

  it("still accepts a legacy payload without any of the new fields", () => {
    const legacy = payload();
    delete legacy.context;
    delete legacy.clock;
    delete legacy.bestMoveMotifs;
    delete legacy.engines.maia;
    delete legacy.engines.maiaCurve;
    const stockfish = legacy.engines.stockfish;
    delete stockfish.alternatives;
    delete stockfish.replyLineSan;
    delete stockfish.assessment;
    delete stockfish.evalPerspective;
    delete stockfish.bestEvalAfter;
    expect(() => reviewInsightPayloadSchema.parse(legacy)).not.toThrow();
  });

  it("bounds the size of context arrays", () => {
    const base = payload();
    const tooManyAlternatives = Array.from({ length: 4 }, (_, index) => ({
      rank: index + 1,
      san: "Nc3",
      eval: "+0.10",
      lineSan: []
    }));
    expect(() =>
      reviewInsightPayloadSchema.parse({
        ...base,
        engines: {
          ...base.engines,
          stockfish: { ...base.engines.stockfish, alternatives: tooManyAlternatives }
        }
      })
    ).toThrow(/at most 3/);
    const recent = Array.from({ length: 9 }, () => ({
      moveNumberSan: "3.",
      san: "Bc4",
      mover: "white"
    }));
    expect(() =>
      reviewInsightPayloadSchema.parse({
        ...base,
        context: { ...base.context, recentMoves: recent }
      })
    ).toThrow(/at most 8/);
    expect(() =>
      reviewInsightPayloadSchema.parse({
        ...base,
        context: { ...base.context, event: "x".repeat(81) }
      })
    ).toThrow(/at most 80/);
  });

  it("accepts terminal checkmate payloads with an M0 evaluation", () => {
    const base = payload();
    const mate = reviewInsightPayloadSchema.parse({
      ...base,
      game: { ...base.game, san: "Rd8#", terminal: "checkmate", givesCheck: true },
      engines: {
        ...base.engines,
        stockfish: { ...base.engines.stockfish, evalAfter: "M0", evalLossCp: 0 }
      }
    });
    expect(mate.game.terminal).toBe("checkmate");
  });

  it("takes a Maia 3 curve over 21 ratings and refuses a curve that doesn't line up", () => {
    const base = payload();
    const ratings = Array.from({ length: 21 }, (_, index) => 600 + index * 100);
    const curve = {
      ratings,
      playedProb: ratings.map(() => 0.1),
      bestProb: ratings.map(() => 0.4),
      interpretation: { label: "neutral" },
      userRatingBucket: 1500
    };
    const withCurve = (maiaCurve: Record<string, unknown>) =>
      reviewInsightPayloadSchema.safeParse({ ...base, engines: { ...base.engines, maiaCurve } });
    expect(withCurve(curve).success).toBe(true);
    expect(withCurve({ ...curve, playedProb: [0.1, 0.2] }).success).toBe(false);
    expect(withCurve({ ...curve, ratings: [...ratings].reverse() }).success).toBe(false);
    expect(withCurve({ ...curve, userRatingBucket: 1550 }).success).toBe(false);
    expect(
      withCurve({ ...curve, ratings: [...ratings, 2700], playedProb: [], bestProb: [] }).success
    ).toBe(false);
  });

  it("rejects payloads of an earlier version", () => {
    expect(reviewInsightPayloadSchema.safeParse({ ...payload(), schemaVersion: 2 }).success).toBe(
      false
    );
  });
});

describe("coach prompt", () => {
  it("asks for what happens next, a live voice and structured output while keeping the grounding contract", () => {
    for (const field of [
      "replyLineSan",
      "alternatives",
      "recentMoves",
      "actualReply",
      "terminal",
      "assessment",
      "clock",
      "ideas.played",
      "ideas.position",
      "engines.maia",
      "winChance",
      "previousComments"
    ]) {
      expect(COACH_SYSTEM_PROMPT).toContain(field);
    }
    expect(COACH_SYSTEM_PROMPT).toContain("The story is what happens next");
    expect(COACH_SYSTEM_PROMPT).toContain(
      "The facts and the tool results are the only source of truth"
    );
    expect(COACH_SYSTEM_PROMPT).toContain("Never invent a tactic");
    expect(COACH_SYSTEM_PROMPT).toContain("Never name where the knowledge comes from");
    expect(COACH_SYSTEM_PROMPT).toContain('{"headline": "...", "prose": "...", "claims": [...]}');
    expect(COACH_SYSTEM_PROMPT).not.toContain("takeaway");
    expect(COACH_SYSTEM_PROMPT).toContain(
      `detailed = ${COMMENTARY_LIMITS.detailed.targetSentences} sentences`
    );
    // Two few-shot examples, each a valid JSON answer whose claims quote its own prose.
    const examples = COACH_SYSTEM_PROMPT.split("\n")
      .filter((line) => line.startsWith('{"headline"'))
      .filter((line) => !line.includes('"..."'));
    expect(examples).toHaveLength(2);
    for (const example of examples) {
      const parts = parseCoachResponse(example);
      expect(parts.headline).toBeTruthy();
      expect(Object.keys(parts).sort()).toStrictEqual(["body", "claims", "headline"]);
      for (const claim of [parts.claims].flat())
        expect(parts.body).toContain((claim as { sentence: string }).sentence);
    }
  });

  it("keeps Maia a difficulty signal for moves ahead, never a verdict on the move just played", () => {
    expect(COACH_SYSTEM_PROMPT).toContain("only say how hard a move AHEAD is to find");
    expect(COACH_SYSTEM_PROMPT).toContain('no "a strong player would play/find this"');
    expect(COACH_SYSTEM_PROMPT).toContain("hard_to_find and natural_move say how likely");
    expect(COACH_SYSTEM_PROMPT).not.toMatch(/humanTopMoves|playedAtPlayerLevel/);
  });

  it("explains the tools only to a model that can call them", () => {
    const withTools = systemPromptFor({ voice: "coach" }, true);
    expect(withTools).toContain("LOOKING DEEPER (tools)");
    for (const tool of [
      "analyse(",
      "play_line(",
      "threats(",
      "likely_moves(",
      "tablebase(",
      "opening_stats("
    ])
      expect(withTools).toContain(tool);
    expect(COACH_SYSTEM_PROMPT).not.toContain("LOOKING DEEPER");
    expect(buildUserMessage(payload(), true)).toContain("Look ahead with the tools first");
    expect(buildUserMessage(payload())).not.toContain("tools");
  });

  it("sends the facts, the move and the requested length in the user message", () => {
    const message = buildUserMessage(withDetail("detailed"));
    expect(message).toContain('"replyLineSan"');
    expect(message).toContain("4. Nxe5");
    expect(message).toContain(`detailed, ${COMMENTARY_LIMITS.detailed.targetSentences} sentences`);
    expect(message).toContain('{"headline": "...", "prose": "...", "claims": [...]}');
    expect(message).not.toContain("takeaway");
  });

  it("gives a mistake or a blunder the next length up to walk its refutation", () => {
    const concise = withDetail("concise");
    expect(buildUserMessage(concise)).toContain(
      `balanced, ${COMMENTARY_LIMITS.balanced.targetSentences} sentences`
    );
    const ordinary: ReviewInsightPayload = { ...concise, annotation: null, severity: undefined };
    expect(buildUserMessage(ordinary)).toContain(
      `concise, ${COMMENTARY_LIMITS.concise.targetSentences} sentences`
    );
    const long = "Nxe5 grabs a pawn. ".repeat(6).trim();
    expect(validateProse(long, concise).ok).toBe(true);
    expect(validateProse(long, ordinary)).toMatchObject({ ok: false });
  });

  it("builds a retry turn that names the exact problem", () => {
    const failure = failureOf(validateProse("Nxe5 lost to Bxf7+.", payload()));
    const retry = buildRetryMessage(failure, payload());
    expect(retry).toContain("You wrote the move Bxf7+");
    expect(retry).not.toContain("STRICTER");
    expect(retry).not.toContain("takeaway");
  });
});

describe("parseCoachResponse", () => {
  const json = '{"headline": "Knight grab walks into Qg5", "body": "Nxe5 looks like a free pawn."}';

  it("parses the JSON object, fenced or surrounded by stray text", () => {
    expect(parseCoachResponse(json)).toStrictEqual({
      headline: "Knight grab walks into Qg5",
      body: "Nxe5 looks like a free pawn."
    });
    expect(parseCoachResponse("```json\n" + json + "\n```").headline).toBe(
      "Knight grab walks into Qg5"
    );
    expect(parseCoachResponse("Here you go:\n" + json + "\nHope it helps").body).toBe(
      "Nxe5 looks like a free pawn."
    );
  });

  it("ignores a takeaway from models that still send one", () => {
    const withTakeaway = JSON.stringify({
      headline: "A free pawn",
      body: "Nxe5 wins it.",
      takeaway: "Look first."
    });
    expect(parseCoachResponse(withTakeaway)).toStrictEqual({
      headline: "A free pawn",
      body: "Nxe5 wins it."
    });
  });

  it("falls back to plain text as the body", () => {
    expect(parseCoachResponse("Nxe5 walks into Qg5.")).toStrictEqual({
      body: "Nxe5 walks into Qg5."
    });
    expect(parseCoachResponse('{"oops": 1}').body).toBe('{"oops": 1}');
  });
});

describe("validateProse with context", () => {
  it("grounds SAN from alternatives, the reply line, history, the actual reply and Maia", () => {
    expect([...groundedSanTokens(payload())]).toStrictEqual(
      expect.arrayContaining(["Nxd4", "O-O", "dxc3", "Qg5", "Qxe4+", "Nf3#", "Bc4", "Nd4", "Nc3"])
    );
    const prose =
      "After 3...Nd4, 4. Nxe5 walks into Qg5, which hits g2; Nxf7 then runs into Qxg2 and Qxe4+. Nxd4 or O-O kept White slightly better.";
    expect(validateProse(prose, payload())).toStrictEqual({ ok: true, prose });
  });

  it("returns the headline from a JSON answer", () => {
    const answer = JSON.stringify({
      headline: "The e5 pawn was poisoned",
      body: "Nxe5 grabs a pawn, but Qg5 hits your knight and g2 at the same time. Nxd4 first kept White slightly better."
    });
    expect(validateProse(answer, payload())).toStrictEqual({
      ok: true,
      headline: "The e5 pawn was poisoned",
      prose:
        "Nxe5 grabs a pawn, but Qg5 hits your knight and g2 at the same time. Nxd4 first kept White slightly better."
    });
  });

  it("treats check and mate suffixes as the same grounded move", () => {
    expect(validateProse("The reply line ends with Nf3 and mate.", payload()).ok).toBe(true);
    expect(
      validateProse("Nxd4+ was never on the board, but Nxd4 was the best move.", payload()).ok
    ).toBe(true);
    const mate = payload({
      game: { ...payload().game, san: "Rd8#", terminal: "checkmate" }
    });
    expect(validateProse("Rd8# ends the game.", mate).ok).toBe(true);
    expect(validateProse("Rd8 ends the game.", mate).ok).toBe(true);
  });

  it("allows squares of pieces on the board and piece references, but still rejects ungrounded SAN and empty squares", () => {
    // c4 bishop, d4 knight and f3 knight stand on the board before the move.
    expect(
      validateProse("The bishop on c4 and your knight on f3 were both active.", payload()).ok
    ).toBe(true);
    expect(validateProse("Your Bc4 was aiming at f7.", payload()).ok).toBe(true);
    const badSan = validateProse("Nxe5 lost to Bxf7+.", payload());
    expect(badSan).toMatchObject({ ok: false, reason: "BAD_SAN", details: "Bxf7+" });
    const badMove = validateProse("Nd5 was better.", payload());
    expect(badMove).toMatchObject({ ok: false, reason: "BAD_SAN", details: "Nd5" });
    const badSquare = validateProse("Nxe5 left the h6 square weak.", payload());
    expect(badSquare).toMatchObject({ ok: false, reason: "BAD_SQUARE", details: "h6" });
  });

  it("allows squares and SAN that only appear in the idea facts", () => {
    const withIdeas = payload({
      ideas: {
        board: {
          white: "K e1; Q d1; R a1 h1; B c1 c4; N b1 f3; P a2 b2 c2 d2 e4 f2 g2 h2",
          black: "K e8; Q d8"
        },
        played: { san: "Nxe5", facts: ["attacks the pawn on f7 (defended once)"] },
        reply: {
          san: "Qg5",
          facts: [
            "forks the knight on e5 and the pawn on g2",
            "sets up Qxg2 after Nxf7, capturing the pawn on g2"
          ]
        }
      }
    });
    expect(
      validateProse("Qg5 forks the knight and g2; Qxg2 follows. The h6 square is empty.", withIdeas)
    ).toMatchObject({
      ok: false,
      details: "h6"
    });
    expect(
      validateProse("Qg5 forks the knight and the pawn on g2, and Qxg2 follows.", withIdeas).ok
    ).toBe(true);
  });

  it("rejects engine-authority narration, hype and raw evaluations", () => {
    expect(validateProse("The engine recommends Nxd4.", payload())).toMatchObject({
      ok: false,
      reason: "BANNED_PHRASE"
    });
    expect(validateProse("Instead, the engine suggested Nxd4.", payload())).toMatchObject({
      ok: false,
      reason: "BANNED_PHRASE"
    });
    expect(validateProse("This was a crucial error.", payload())).toMatchObject({
      ok: false,
      reason: "BANNED_PHRASE"
    });
    expect(validateProse("Nxe5 drops it to -1.80.", payload())).toMatchObject({
      ok: false,
      reason: "RAW_EVAL"
    });
    expect(validateProse("Nxe5 was a good try but Nxd4 was stronger.", payload()).ok).toBe(true);
  });

  it("never lets the live voice name its sources: engines, Maia, tools, rankings, evaluations", () => {
    for (const text of [
      "Nxd4 is what the engines want here.",
      "Maia puts Nxd4 near nine in ten.",
      "The computer sees Nxd4.",
      "Nxd4 was the top choice.",
      "Nxd4 is rated far behind.",
      "Nothing rates Nxd4 highly.",
      "The evaluation swings after Nxd4.",
      "Stockfish and Lc0 agree on Nxd4.",
      "A quick play_line shows Nxd4 wins."
    ]) {
      expect(validateProse(text, payload()), text).toMatchObject({
        ok: false,
        reason: "BANNED_PHRASE"
      });
    }
    expect(
      validateProse(
        "Nxd4 would let Black's knight breathe again, and the pressure is on.",
        payload()
      ).ok
    ).toBe(true);
  });

  it("grounds moves, squares and positions the tools returned, and passes claims through", () => {
    const tools = {
      san: ["Qh5"],
      texts: ["the pawn on h7 is pinned"],
      fens: ["r1bqkbnr/pppp1ppp/8/8/2BnP3/8/PPPP1PPP/RNBQK2R w KQkq - 0 5"]
    };
    const answer = JSON.stringify({
      headline: "A quiet shot",
      prose: "Qh5 is coming, aimed at the pawn on h7.",
      claims: [{ kind: "threat" }]
    });
    expect(validateProse(answer, payload())).toMatchObject({ ok: false, reason: "BAD_SAN" });
    expect(validateProse(answer, payload(), tools)).toStrictEqual({
      ok: true,
      headline: "A quiet shot",
      prose: "Qh5 is coming, aimed at the pawn on h7.",
      claims: [{ kind: "threat" }]
    });
  });

  it("validates the headline shape", () => {
    const base = { body: "Nxe5 walks into Qg5." };
    expect(
      validateCommentary(
        { ...base, headline: "one two three four five six seven eight nine" },
        payload()
      )
    ).toMatchObject({
      ok: false,
      reason: "BAD_HEADLINE"
    });
    expect(validateCommentary({ ...base, headline: "Qxh7 was the idea" }, payload())).toMatchObject(
      {
        ok: false,
        reason: "BAD_SAN",
        part: "headline"
      }
    );
  });

  it("applies per-detail sentence and length limits to the body", () => {
    const sentences = (count: number) =>
      Array.from({ length: count }, () => "Nxe5 lost material.").join(" ");
    const { concise, balanced, detailed } = COMMENTARY_LIMITS;
    // An ordinary move: an error gets the next length up.
    const ordinary = (detail: ReviewInsightPayload["commentaryDetail"]) => ({
      ...withDetail(detail),
      annotation: null,
      severity: undefined
    });
    expect(validateProse(sentences(concise.maxSentences), ordinary("concise")).ok).toBe(true);
    expect(validateProse(sentences(concise.maxSentences + 1), ordinary("concise"))).toMatchObject({
      ok: false,
      reason: "TOO_MANY_SENTENCES"
    });
    expect(validateProse(sentences(balanced.maxSentences), ordinary("balanced")).ok).toBe(true);
    expect(validateProse(sentences(balanced.maxSentences + 1), ordinary("balanced"))).toMatchObject(
      { ok: false, reason: "TOO_MANY_SENTENCES" }
    );
    expect(validateProse(sentences(detailed.maxSentences), ordinary("detailed")).ok).toBe(true);
    expect(validateProse(sentences(detailed.maxSentences + 1), ordinary("detailed"))).toMatchObject(
      { ok: false, reason: "TOO_MANY_SENTENCES" }
    );
    const long = `Nxe5 lost material ${"because the knight was loose ".repeat(34)}.`;
    expect(validateProse(long, ordinary("balanced"))).toMatchObject({
      ok: false,
      reason: "TOO_LONG"
    });
    expect(validateProse(long, ordinary("detailed")).ok).toBe(true);
  });

  it("does not count move numbers as sentence breaks", () => {
    const prose = "After 3... Nd4, 4. Nxe5 allowed Qg5. Nxd4 was stronger. It kept the balance.";
    expect(validateProse(prose, withDetail("concise")).ok).toBe(true);
  });
});

/** 4. Nxe5's deep analysis: options, the threat, plans and a second opinion. */
const ANALYSIS: NonNullable<ReviewInsightPayload["analysis"]> = {
  engineName: "Stockfish 17.1",
  depth: 30,
  maiaRating: 2600,
  outlook: { before: "white_pressing", after: "black_close_to_winning" },
  moverOptions: [
    {
      san: "Nxd4",
      lineSan: ["Nxd4", "exd4", "c3"],
      verdict: "best",
      assessment: "white_slightly_better",
      engineRank: 1,
      humanProb: 0.4,
      facts: ["captures the knight on d4 (it was defended once)"]
    },
    {
      san: "c3",
      lineSan: ["c3", "Nxf3+", "Qxf3"],
      verdict: "near_best",
      engineRank: 2,
      forcing: [],
      facts: ["attacks the knight on d4 (defended once)"]
    },
    {
      san: "Nxe5",
      lineSan: ["Nxe5", "Qg5"],
      verdict: "blunder",
      played: true,
      humanProb: 0.3,
      facts: ["captures the pawn on e5 (it was undefended)"]
    }
  ],
  replyOptions: [
    {
      san: "Qg5",
      lineSan: ["Qg5", "Nxf7", "Qxg2"],
      verdict: "best",
      humanProb: 0.6,
      facts: ["forks the knight on e5 and the pawn on g2"]
    }
  ],
  threat: {
    san: "Bxf7+",
    lineSan: ["Bxf7+", "Ke7", "Bb3"],
    strength: "minor",
    facts: ["captures the pawn on f7 (it was defended once)", "gives check"]
  },
  plans: { black: ["knight g8–f6–h5"], white: ["castling kingside"] },
  secondOpinion: {
    engineName: "Lc0 v0.31",
    bestMoveSan: "O-O",
    lineSan: ["O-O", "Nf6", "Re1"],
    agreesWithBest: false,
    playedIsItsBest: false
  }
};

describe("the deep analysis in the facts", () => {
  const withAnalysis = () => payload({ analysis: ANALYSIS });

  it("is part of the payload the main process accepts", () => {
    expect(withAnalysis().analysis).toStrictEqual(ANALYSIS);
    expect(() =>
      reviewInsightPayloadSchema.parse({
        ...withAnalysis(),
        analysis: { ...ANALYSIS, threat: { ...ANALYSIS.threat, strength: "huge" } }
      })
    ).toThrow(/strength/);
  });

  it("grounds the moves of options, the threat, the second opinion and the plans", () => {
    expect([...groundedSanTokens(withAnalysis())]).toStrictEqual(
      expect.arrayContaining(["c3", "Nxf3+", "Bxf7+", "Ke7", "Bb3", "Re1", "Qxg2"])
    );
    const prose =
      "Bxf7+ was the idea behind it, but Qg5 hits the knight and g2. c3 or Nxd4 kept control, and another strong option was O-O followed by Re1. Black's knight wants to go g8–f6–h5.";
    expect(validateProse(prose, withAnalysis())).toStrictEqual({ ok: true, prose });
    // Without the analysis, the same moves and squares are invented.
    expect(validateProse("Bxf7+ was the idea.", payload())).toMatchObject({
      ok: false,
      reason: "BAD_SAN"
    });
    expect(validateProse("The knight heads for h5.", payload())).toMatchObject({
      ok: false,
      reason: "BAD_SQUARE",
      details: "h5"
    });
  });

  it("still rejects invented moves, raw evaluations and the engines' names", () => {
    expect(validateProse("Bb5 was stronger.", withAnalysis())).toMatchObject({
      ok: false,
      reason: "BAD_SAN",
      details: "Bb5"
    });
    expect(validateProse("After Qg5 Black is -2.5.", withAnalysis())).toMatchObject({
      ok: false,
      reason: "RAW_EVAL"
    });
    expect(validateProse("Lc0 thought O-O was better.", withAnalysis())).toMatchObject({
      ok: false,
      reason: "BANNED_PHRASE",
      details: "Lc0"
    });
    expect(validateProse("Stockfish plays Nxd4 here.", withAnalysis())).toMatchObject({
      ok: false,
      reason: "BANNED_PHRASE"
    });
  });

  it("is explained to the model: threats, intentions, plans, sidelines, second opinion", () => {
    for (const prompt of [COACH_SYSTEM_PROMPT, COMMENTATOR_SYSTEM_PROMPT]) {
      for (const field of [
        "analysis.moverOptions",
        "analysis.replyOptions",
        "analysis.threat",
        "analysis.plans",
        "analysis.secondOpinion",
        "analysis.outlook",
        "near_best option with forcing",
        "Never evaluate a position yourself",
        "dead_draw"
      ]) {
        expect(prompt).toContain(field);
      }
    }
  });
});

describe("the commentator's voice", () => {
  const commentator = () => {
    const { player, ...rest } = payload({ analysis: ANALYSIS });
    void player;
    return reviewInsightPayloadSchema.parse({ ...rest, voice: "commentator" });
  };

  it("has its own prompt and answer: the players by name, a body alone", () => {
    expect(systemPromptFor(commentator())).toBe(COMMENTATOR_SYSTEM_PROMPT);
    expect(systemPromptFor(payload())).toBe(COACH_SYSTEM_PROMPT);
    expect(COMMENTATOR_SYSTEM_PROMPT).toContain("Third person");
    expect(COMMENTATOR_SYSTEM_PROMPT).toContain('{"prose": "...", "claims": [...]}');
    expect(COMMENTATOR_SYSTEM_PROMPT).not.toContain('"headline"');
    expect(answerShapeFor(commentator())).toBe('{"prose": "...", "claims": [...]}');
    const message = buildUserMessage(commentator());
    expect(message).toContain("Commentate 4. Nxe5 by Alice now.");
    expect(message).toContain('Return only the JSON object {"prose": "...", "claims": [...]}');
  });

  it("is checked as the coach is, and a headline it adds is dropped", () => {
    const answer = JSON.stringify({
      headline: "Alice grabs a pawn",
      body: "Alice takes on e5, but Qg5 hits the knight and g2 at once."
    });
    expect(validateProse(answer, commentator())).toStrictEqual({
      ok: true,
      prose: "Alice takes on e5, but Qg5 hits the knight and g2 at once."
    });
    expect(validateProse('{"body": "Nd5 was better."}', commentator())).toMatchObject({
      ok: false,
      reason: "BAD_SAN"
    });
    const retry = buildRetryMessage(
      failureOf(validateProse('{"body": "Nd5 was better."}', commentator())),
      commentator(),
      answerShapeFor(commentator())
    );
    expect(retry).toContain('{"prose": "...", "claims": [...]}');
  });
});

describe("the reference facts (tablebase and opening statistics)", () => {
  const opening: NonNullable<ReviewInsightPayload["opening"]> = {
    name: "Italian Game: Blackburne Shilling Gambit",
    theory: "rare",
    sources: [
      {
        source: "masters",
        games: 50,
        played: { games: 2, sharePct: 4, whitePct: 0, drawPct: 50, blackPct: 50 },
        topMoves: [
          { san: "Nxd4", games: 30, sharePct: 60, whitePct: 50, drawPct: 30, blackPct: 20 },
          { san: "Qe2", games: 18, sharePct: 36, whitePct: 40, drawPct: 40, blackPct: 20 }
        ]
      }
    ],
    topGame: { white: "Carlsen", black: "Anand", year: 2014, result: "1-0" }
  };
  const tablebase: NonNullable<ReviewInsightPayload["tablebase"]> = {
    pieces: 5,
    before: "win",
    after: "draw",
    verdict: "throws_away_result",
    onlyMove: true,
    bestMoves: [{ san: "Kf1", result: "win", mateIn: 12 }]
  };

  it("are part of the payload the main process accepts", () => {
    const parsed = payload({ opening, tablebase });
    expect(parsed.opening).toStrictEqual(opening);
    expect(parsed.tablebase).toStrictEqual(tablebase);
    expect(() =>
      reviewInsightPayloadSchema.parse({ ...parsed, opening: { ...opening, theory: "famous" } })
    ).toThrow(/theory/);
  });

  it("ground the tablebase's best moves, the openings' top moves and the top game's year", () => {
    const facts = payload({ opening, tablebase });
    expect([...groundedSanTokens(facts)]).toStrictEqual(expect.arrayContaining(["Qe2", "Kf1"]));
    const prose =
      "A rare move here: masters chose Qe2 in 36% of games, and Carlsen won with this move in 2014. The tablebase says Kf1 was the only way to keep the win.";
    expect(validateProse(prose, facts)).toStrictEqual({ ok: true, prose });
    expect(validateProse("Masters chose Qe2 here.", payload())).toMatchObject({
      ok: false,
      reason: "BAD_SAN",
      details: "Qe2"
    });
  });

  it("refuse a year the facts don't give once opening statistics are present", () => {
    expect(validateProse("Kasparov played this in 1985.", payload({ opening }))).toMatchObject({
      ok: false,
      reason: "BAD_YEAR",
      details: "1985"
    });
    // A year in the event's name may be written; without opening facts years aren't checked.
    const withEvent = payload({
      opening,
      context: { ...payload().context, event: "Tata Steel 2024" }
    });
    expect(validateProse("A quiet game at Tata Steel 2024.", withEvent).ok).toBe(true);
    expect(validateProse("Kasparov played this in 1985.", payload()).ok).toBe(true);
    expect(
      buildRetryMessage({ ok: false, reason: "BAD_YEAR", details: "1985" }, payload())
    ).toContain("1985");
  });

  it("are explained to the model in both voices, under the same grounding", () => {
    for (const prompt of [COACH_SYSTEM_PROMPT, COMMENTATOR_SYSTEM_PROMPT]) {
      for (const text of [
        "tablebase.bestMoves[].san",
        "opening.sources[].topMoves[].san",
        "throws_away_result",
        "novelty",
        "opening.topGame"
      ]) {
        expect(prompt).toContain(text);
      }
    }
  });
});
