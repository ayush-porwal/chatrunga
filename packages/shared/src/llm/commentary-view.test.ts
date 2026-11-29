import { describe, expect, it } from "vitest";
import { reviewInsightPayloadSchema, type ReviewInsightPayload } from "../schemas/review-insight";
import {
  buildRetryMessage,
  buildUserMessage,
  validateProse,
  type CommentaryValidationFailure,
  type CommentaryValidationResult
} from "./commentary";
import { durationWords, promptPayload, withDeepVerdict } from "./commentary-view";

/** 4. Nxd4 in an open centre, with the grounding the checks below need. */
function payload(overrides: Partial<ReviewInsightPayload> = {}): ReviewInsightPayload {
  return reviewInsightPayloadSchema.parse({
    schemaVersion: 4,
    player: { rating: 1500, color: "white" },
    game: {
      ply: 7,
      moveNumberSan: "4.",
      san: "Nxd4",
      mover: "white",
      fenBefore: "r1bqkbnr/pppp1ppp/2n5/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4",
      fenAfter: "r1bqkbnr/pppp1ppp/2n5/8/3NP3/8/PPP2PPP/RNBQKB1R b KQkq - 0 4",
      phase: "opening"
    },
    engines: {
      stockfish: {
        evalBefore: "+0.3",
        evalAfter: "+0.3",
        evalLossCp: 0,
        bestMoveSan: "Nxd4",
        bestLineSan: ["Nxd4", "Nf6"]
      }
    },
    annotation: null,
    curatorReason: "move_review",
    tacticalFacts: [],
    engineSignals: [],
    ...overrides
  });
}

function failureOf(result: CommentaryValidationResult): CommentaryValidationFailure {
  if (result.ok) throw new Error(`expected a failure, got "${result.prose}"`);
  return result;
}

describe("the words of the facts and of the answer", () => {
  it("says durations in the largest natural unit", () => {
    expect(
      [0, 1, 45, 59.4, 60, 477, 1288, 3599, 3600, 4800, 7260].map(durationWords)
    ).toStrictEqual([
      "0 seconds",
      "1 second",
      "45 seconds",
      "59 seconds",
      "about 1 minute",
      "about 8 minutes",
      "about 21 minutes",
      "about 1 hour",
      "about 1 hour",
      "about 1 hour 20 minutes",
      "about 2 hours 1 minute"
    ]);
  });

  it("shows the model the clocks in words, and the verdict of the deep search", () => {
    const shown = promptPayload(
      payload({
        clock: { moverRemainingSec: 477, moverSpentSec: 12, opponentRemainingSec: 1288 }
      })
    );
    expect(shown.clock).toStrictEqual({
      moverRemaining: "about 8 minutes",
      moverSpent: "12 seconds",
      opponentRemaining: "about 21 minutes"
    });
    expect(JSON.stringify(shown)).not.toContain("477");
    expect(buildUserMessage(payload({ clock: { moverRemainingSec: 477 } }))).toContain(
      '"moverRemaining": "about 8 minutes"'
    );
  });

  it("takes the verdict words from the deep search when it disagrees with the review's mark", () => {
    const withVerdict = (verdict: string, annotation: ReviewInsightPayload["annotation"]) =>
      withDeepVerdict(
        payload({
          annotation,
          severity: "blunder",
          analysis: {
            moverOptions: [{ san: "Nxe5", lineSan: ["Nxe5"], verdict, played: true, facts: [] }],
            replyOptions: []
          } as unknown as ReviewInsightPayload["analysis"]
        })
      );
    expect(withVerdict("mistake", "blunder")).toMatchObject({
      annotation: "mistake",
      severity: "mistake"
    });
    expect(withVerdict("blunder", "good")).toMatchObject({
      annotation: "blunder",
      severity: "blunder"
    });
    expect(withVerdict("blunder", "miss")).toMatchObject({
      annotation: "miss",
      severity: "blunder"
    });
    const cleared = withVerdict("near_best", "blunder");
    expect(cleared.annotation).toBeNull();
    expect(cleared).not.toHaveProperty("severity");
    expect(withVerdict("best", "great").annotation).toBe("great");
    const plain = payload();
    expect(withDeepVerdict({ ...plain, analysis: undefined })).toStrictEqual({
      ...plain,
      analysis: undefined
    });
  });

  it("refuses durations not in the largest natural unit", () => {
    for (const text of [
      "Gukesh has 477 seconds left.",
      "Only 60 secs remain.",
      "He has 130 minutes on the clock."
    ])
      expect(validateProse(text, payload()), text).toMatchObject({
        ok: false,
        reason: "RAW_DURATION"
      });
    for (const text of [
      "Gukesh has about 8 minutes against 21.",
      "Only 45 seconds remain.",
      "He has 90 minutes."
    ])
      expect(validateProse(text, payload()).ok, text).toBe(true);
    const retry = buildRetryMessage(
      failureOf(validateProse("He has 477 seconds.", payload())),
      payload()
    );
    expect(retry).toContain("largest natural unit");
  });
  it("refuses chess jargon a casual viewer doesn't know", () => {
    for (const text of [
      "Rd8 is forced because there is no luft.",
      "Black is in zugzwang.",
      "It loses the initiative at once.",
      "White is a pawn in hand."
    ])
      expect(validateProse(text, payload()), text).toMatchObject({ ok: false, reason: "JARGON" });
    for (const text of [
      "The king has no square to escape to.",
      "White is a pawn up with a passed pawn on the back rank.",
      "Initially it looks fine."
    ])
      expect(validateProse(text, payload()).ok, text).toBe(true);
    const retry = buildRetryMessage(
      failureOf(validateProse("There is no luft.", payload())),
      payload()
    );
    expect(retry).toContain("simple everyday English");
  });

  it("refuses the technical words: plies, half-moves, evals, depth, MultiPV, WDL, the analysis", () => {
    for (const text of [
      "Over the next eight plies Nxd4 wins.",
      "One ply later Nxd4 lands.",
      "A half-move later Nxd4 lands.",
      "The eval swings after Nxd4.",
      "At depth 30 Nxd4 holds.",
      "The MultiPV shows Nxd4.",
      "The WDL says Nxd4.",
      "The analysis puts White close to winning after Nxd4.",
      "Centipawns aside, Nxd4 wins."
    ]) {
      expect(validateProse(text, payload()).ok, text).toBe(false);
    }
  });
});
