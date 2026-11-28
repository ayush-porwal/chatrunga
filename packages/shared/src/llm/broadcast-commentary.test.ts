import { describe, expect, it } from "vitest";
import {
  broadcastCommentaryPayloadSchema,
  type BroadcastCommentaryPayload
} from "../schemas/broadcast-commentary";
import {
  BROADCAST_COMMENTARY_SYSTEM_PROMPT,
  broadcastGroundedSanTokens,
  buildBroadcastRetryMessage,
  buildBroadcastUserMessage,
  validateBroadcastProse
} from "./broadcast-commentary";

const BEFORE = "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3";
const AFTER = "r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4";

/** 3...a6 in a Ruy Lopez, Gukesh (Black) against Carlsen. */
function payload(overrides: Partial<BroadcastCommentaryPayload> = {}): BroadcastCommentaryPayload {
  return broadcastCommentaryPayloadSchema.parse({
    schemaVersion: 1,
    event: { tournament: "Norway Chess", round: "Round 3" },
    players: {
      white: { name: "Carlsen, Magnus", title: "GM", rating: 2830 },
      black: { name: "Gukesh D", title: "GM", rating: 2790 }
    },
    move: {
      moveNumberSan: "3...",
      san: "a6",
      uci: "a7a6",
      mover: "black",
      fenBefore: BEFORE,
      fenAfter: AFTER,
      moverClock: "1:58:12",
      opponentClock: "1:59:30"
    },
    recentMoves: [
      { moveNumberSan: "1.", san: "e4" },
      { moveNumberSan: "1...", san: "e5" },
      { moveNumberSan: "2.", san: "Nf3" },
      { moveNumberSan: "2...", san: "Nc6" },
      { moveNumberSan: "3.", san: "Bb5" }
    ],
    engine: {
      before: "equal",
      after: "equal",
      bestMoveSan: "a6",
      bestLineSan: ["a6", "Ba4", "Nf6"],
      replyLineSan: ["Ba4", "Nf6", "O-O"],
      playedIsBest: true
    },
    ...overrides
  });
}

describe("broadcast commentary payload", () => {
  it("accepts a move's facts and rejects malformed ones", () => {
    expect(payload().move.san).toBe("a6");
    const base = payload();
    const invalid = [
      { ...base, move: { ...base.move, uci: "a7-a6" } },
      { ...base, move: { ...base.move, san: "Zz9" } },
      { ...base, move: { ...base.move, moverClock: "soon" } },
      { ...base, players: { ...base.players, white: { name: "" } } },
      {
        ...base,
        recentMoves: Array.from({ length: 11 }, () => ({ moveNumberSan: "1.", san: "e4" }))
      },
      { ...base, engine: { before: "white_crushing" } }
    ];
    for (const value of invalid)
      expect(broadcastCommentaryPayloadSchema.safeParse(value).success).toBe(false);
  });
});

describe("broadcast commentary prompt", () => {
  it("asks a third-person commentator for a short body grounded in the facts", () => {
    expect(BROADCAST_COMMENTARY_SYSTEM_PROMPT).toContain("Third person");
    expect(BROADCAST_COMMENTARY_SYSTEM_PROMPT).toContain("No numeric evaluations");
    expect(BROADCAST_COMMENTARY_SYSTEM_PROMPT).toContain('{"body": "..."}');
    const message = buildBroadcastUserMessage(payload());
    expect(message).toContain('"replyLineSan"');
    expect(message).toContain("Commentate 3... a6 by Gukesh D now: 1-3 sentences");
  });

  it("grounds the played move, the line so far and the engine's lines", () => {
    expect([...broadcastGroundedSanTokens(payload())].sort()).toStrictEqual(
      ["Ba4", "Bb5", "Nc6", "Nf3", "Nf6", "O-O", "a6", "e4", "e5"].sort()
    );
    expect([...broadcastGroundedSanTokens(payload({ engine: undefined }))]).not.toContain("Ba4");
  });
});

describe("validateBroadcastProse", () => {
  it("accepts grounded commentary and drops a headline the model added", () => {
    const body =
      "Gukesh puts the question to the bishop on b5 straight away with a6. Carlsen usually keeps it with Ba4, and the position stays balanced.";
    expect(
      validateBroadcastProse(JSON.stringify({ headline: "Asking", body }), payload())
    ).toStrictEqual({
      ok: true,
      prose: body
    });
  });

  it("rejects moves the facts don't give, numbers, engine talk and long answers", () => {
    const cases: [string, string][] = [
      ["Carlsen can now take with Bxc6 and win a pawn.", "BAD_SAN"],
      ["Black keeps the balance at +0.2.", "RAW_EVAL"],
      ["The engine recommends a6 here.", "BANNED_PHRASE"],
      ["Gukesh plays a6. ".repeat(40), "TOO_LONG"]
    ];
    for (const [body, reason] of cases)
      expect(validateBroadcastProse(JSON.stringify({ body }), payload())).toMatchObject({
        ok: false,
        reason
      });
    expect(validateBroadcastProse("  ", payload())).toMatchObject({ ok: false, reason: "EMPTY" });
    // Without the engine's facts, its lines can't be mentioned either.
    expect(
      validateBroadcastProse(
        '{"body": "Carlsen will likely answer Ba4."}',
        payload({ engine: undefined })
      )
    ).toMatchObject({ ok: false, reason: "BAD_SAN", details: "Ba4" });
  });

  it("asks the retry for the body-only answer", () => {
    const retry = buildBroadcastRetryMessage({ ok: false, reason: "BAD_SAN", details: "Bxc6" });
    expect(retry).toContain("You wrote the move Bxc6");
    expect(retry).toContain('return only the JSON object {"body": "..."}');
  });
});
