import { describe, expect, it, vi } from "vitest";
import { DEFAULT_COMMENTARY_MODEL } from "@chaturanga/shared/llm/models";
import { reviewInsightPayloadSchema, type ReviewInsightPayload } from "@chaturanga/shared/schemas";
import {
  analyticsRedactor,
  generateOpenRouterCommentary
} from "../commentary/openrouter-commentary";
import { parseUsage } from "../commentary/openrouter-http";
import { commentaryReporter } from "./commentary";
import { makeService, telemetryDatabase } from "./__fixtures__/telemetry-fixtures";

type Recorded = { event: string; [property: string]: unknown };

const REVIEW = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const GOOD_ANSWER = JSON.stringify({
  headline: "Claiming the center at once",
  body: "e4 grabs central space right away and opens lines for your queen and bishop."
});
const INVALID_ANSWER = "The move loses time after Qh5.";

function payload(ply: number, extra: Record<string, unknown> = {}): ReviewInsightPayload {
  return reviewInsightPayloadSchema.parse({
    ...extra,
    schemaVersion: 4,
    player: { rating: 1500, color: "white" },
    game: {
      ply,
      moveNumberSan: "1.",
      san: "e4",
      mover: "white",
      fenBefore: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      fenAfter: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      phase: "opening"
    },
    engines: {
      stockfish: {
        evalBefore: "+0.2",
        evalAfter: "+0.1",
        evalLossCp: 10,
        bestMoveSan: "e4",
        bestLineSan: ["e4", "e5"]
      },
      maiaCurve: {
        ratings: [1100, 1300, 1500, 1700, 1900],
        playedProb: [0.2, 0.25, 0.3, 0.35, 0.4],
        bestProb: [0.2, 0.25, 0.3, 0.35, 0.4],
        interpretation: { label: "neutral" },
        userRatingBucket: 1500
      }
    },
    annotation: null,
    curatorReason: "move_review",
    tacticalFacts: [],
    engineSignals: []
  });
}

/** A request's body as text (empty without one). */
function bodyText(init?: RequestInit): string {
  return typeof init?.body === "string" ? init.body : "";
}

function completion(text: string, usage?: Record<string, number>): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { content: text } }], ...(usage ? { usage } : {}) }),
    { status: 200 }
  );
}

async function run(
  fetchImpl: (input: string | URL, init?: RequestInit) => Promise<Response>,
  payloads: ReviewInsightPayload[],
  trigger: "auto" | "user_retry" = "auto"
) {
  const db = telemetryDatabase();
  const service = makeService({ db });
  service.start();
  let clock = 0;
  const result = await generateOpenRouterCommentary(payloads, {
    apiKey: "unit-test-key",
    model: DEFAULT_COMMENTARY_MODEL,
    fetchImpl,
    monotonic: () => (clock += 100),
    report: commentaryReporter(
      service,
      { reviewId: REVIEW, gameId: "g1", trigger },
      { model: DEFAULT_COMMENTARY_MODEL, detail: "balanced" }
    )
  });
  const events = (
    db.prepare("SELECT event, payload_json FROM telemetry_outbox ORDER BY rowid").all() as {
      event: string;
      payload_json: string;
    }[]
  ).map(
    (row): Recorded => ({
      event: row.event,
      ...(JSON.parse(row.payload_json) as Record<string, unknown>)
    })
  );
  return { result, events, of: (name: string) => events.filter((event) => event.event === name) };
}

describe("commentary analytics", () => {
  it("a corrective validation retry is one logical request with two provider attempts", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        completion(INVALID_ANSWER, { prompt_tokens: 900, completion_tokens: 80, cost: 0.004 })
      )
      .mockResolvedValueOnce(
        completion(GOOD_ANSWER, { prompt_tokens: 1000, completion_tokens: 90, cost: 0.005 })
      );
    const { result, of } = await run(fetchImpl, [payload(1)]);
    expect(result.commentary).toHaveLength(1);

    const [requested] = of("commentary_requested");
    expect(of("commentary_requested")).toHaveLength(1);
    expect(requested).toMatchObject({
      trigger: "auto",
      ply: 1,
      review_id: REVIEW,
      model_vendor: "anthropic",
      model_is_default: true
    });
    expect(
      of("$ai_generation").map((generation) => [
        generation.attempt,
        generation.reason,
        generation.result,
        generation.$ai_trace_id,
        generation.$ai_is_error
      ])
    ).toStrictEqual([
      [1, "initial", "validation_failed", requested.request_id, false],
      [2, "validation_retry", "accepted", requested.request_id, false]
    ]);
    const [first, retry] = of("$ai_generation");
    expect(first).toMatchObject({
      $ai_model: DEFAULT_COMMENTARY_MODEL,
      $ai_provider: "openrouter",
      $ai_input_tokens: 900,
      $ai_output_tokens: 80,
      $ai_total_cost_usd: 0.004,
      $ai_latency: 0.1,
      $ai_http_status: 200,
      $ai_output_choices: [{ role: "assistant", content: INVALID_ANSWER }]
    });
    // The retry's prompt carries the rejected answer and the correction.
    expect((retry.$ai_input as { role: string }[]).map((message) => message.role)).toStrictEqual([
      "system",
      "user",
      "assistant",
      "user"
    ]);
    expect(of("$ai_trace")).toStrictEqual([
      expect.objectContaining({
        $ai_trace_id: requested.request_id,
        $ai_is_error: false,
        $ai_input_state: first.$ai_input,
        $ai_output_state: expect.stringContaining("grabs central space")
      })
    ]);
    expect(of("commentary_completed")).toStrictEqual([
      expect.objectContaining({
        request_id: requested.request_id,
        attempts: 2,
        validation_retried: true,
        first_attempt_valid: false,
        // Usage summed over both attempts, the rejected one included.
        prompt_tokens_total: 1900,
        completion_tokens_total: 170,
        cost_usd_total: 0.009,
        tokens_complete: true,
        cost_complete: true
      })
    ]);
    expect(of("commentary_failed")).toStrictEqual([]);
  });

  it("names the tool rounds and the claim revision, counting a tool turn's usage", () => {
    const db = telemetryDatabase();
    const service = makeService({ db });
    service.start();
    const report = commentaryReporter(service, null, {
      model: DEFAULT_COMMENTARY_MODEL,
      detail: null
    });
    const attempt = (
      n: number,
      reason: "initial" | "tool_round" | "claim_revision",
      result: "tool_calls" | "accepted"
    ) =>
      report({
        type: "attempt",
        ply: 3,
        attempt: n,
        reason,
        result,
        httpStatus: 200,
        latencyMs: 100,
        usage: { promptTokens: 10, completionTokens: 5, costUsd: 0.001 },
        request: { messages: [{ role: "user", content: "facts" }] },
        output: null
      });
    report({ type: "request", ply: 3 });
    attempt(1, "initial", "tool_calls");
    attempt(2, "tool_round", "accepted");
    attempt(3, "claim_revision", "accepted");
    report({
      type: "outcome",
      ply: 3,
      ok: true,
      code: null,
      attempts: 3,
      firstAttemptValid: false,
      latencyMs: 300,
      prose: "x"
    });
    const rows = (
      db.prepare("SELECT event, payload_json FROM telemetry_outbox ORDER BY rowid").all() as {
        event: string;
        payload_json: string;
      }[]
    ).map(
      (row): Recorded => ({
        event: row.event,
        ...(JSON.parse(row.payload_json) as Record<string, unknown>)
      })
    );
    expect(
      rows
        .filter((row) => row.event === "$ai_generation")
        .map((row) => [row.$ai_span_name, row.$ai_is_error])
    ).toStrictEqual([
      ["commentary", false],
      ["commentary tool round", false],
      ["commentary claim revision", false]
    ]);
    expect(rows.find((row) => row.event === "commentary_completed")).toMatchObject({
      prompt_tokens_total: 30,
      completion_tokens_total: 15
    });
  });

  it("an attempt that ran out of room before answering fails the move, its billed usage counted", async () => {
    const ranOut = new Response(
      JSON.stringify({
        choices: [{ finish_reason: "length", message: { content: null } }],
        usage: { prompt_tokens: 900, completion_tokens: 2598, cost: 0.013 }
      }),
      { status: 200 }
    );
    const fetchImpl = vi.fn().mockResolvedValueOnce(ranOut);
    const { of } = await run(fetchImpl, [payload(1)]);

    expect(
      of("$ai_generation").map((generation) => [
        generation.reason,
        generation.result,
        generation.$ai_span_name,
        generation.$ai_error
      ])
    ).toStrictEqual([["initial", "length_exhausted", "commentary", "length_exhausted"]]);
    expect(of("commentary_failed")).toStrictEqual([
      expect.objectContaining({
        error_code: "length_exhausted",
        attempts: 1,
        validation_retried: false,
        first_attempt_valid: false,
        prompt_tokens_total: 900,
        completion_tokens_total: 2598,
        cost_usd_total: 0.013
      })
    ]);
  });

  it("a batch with one success and one failure counts each move once", async () => {
    const payloads = [payload(1), payload(2)];
    // The first move's request succeeds; the second is refused (out of credits).
    const alternating = vi
      .fn(async () => new Response("", { status: 402 }))
      .mockResolvedValueOnce(completion(GOOD_ANSWER));
    const { result, of } = await run(alternating, payloads);
    expect(result.commentary).toHaveLength(1);
    expect(of("commentary_requested")).toHaveLength(2);
    expect(of("commentary_completed")).toHaveLength(1);
    expect(of("commentary_failed")).toStrictEqual([
      expect.objectContaining({ error_code: "insufficient_credits", attempts: 1 })
    ]);
    // Each terminal event belongs to its own request.
    const ids = new Set(
      [...of("commentary_completed"), ...of("commentary_failed")].map((event) => event.request_id)
    );
    expect(ids.size).toBe(2);
  });

  it("missing usage stays unknown, never zero", async () => {
    const { of } = await run(
      vi.fn(async () => completion(GOOD_ANSWER)),
      [payload(1)]
    );
    const [completed] = of("commentary_completed");
    expect(completed).not.toHaveProperty("prompt_tokens_total");
    expect(completed).not.toHaveProperty("cost_usd_total");
    expect(completed).toMatchObject({
      tokens_complete: false,
      cost_complete: false,
      first_attempt_valid: true,
      attempts: 1
    });
    expect(of("$ai_generation")[0]).not.toHaveProperty("$ai_input_tokens");
    expect(of("$ai_generation")[0]).not.toHaveProperty("$ai_total_cost_usd");

    // Tokens reported but no cost: cost stays unknown.
    expect(parseUsage({ prompt_tokens: 10, completion_tokens: 2 })).toStrictEqual({
      promptTokens: 10,
      completionTokens: 2,
      costUsd: undefined
    });
    expect(parseUsage({ prompt_tokens: "10" })).toBeNull();
    expect(parseUsage(undefined)).toBeNull();
  });

  it("a user's Retry is its own trigger and counts as activity; provider failures are coded", async () => {
    const { of } = await run(
      vi.fn(async () => new Response("secret body", { status: 429 })),
      [payload(1)],
      "user_retry"
    );
    expect(of("commentary_requested")[0]).toMatchObject({ trigger: "user_retry" });
    expect(of("$ai_generation")[0]).toMatchObject({
      result: "rate_limited",
      $ai_http_status: 429,
      $ai_is_error: true,
      $ai_error: "rate_limited"
    });
    expect(of("$ai_generation")[0]).not.toHaveProperty("$ai_output_choices");
    expect(JSON.stringify(of("$ai_generation"))).not.toContain("secret body");
    expect(of("commentary_failed")[0]).toMatchObject({
      error_code: "rate_limited",
      trigger: "user_retry"
    });
    expect(of("user_active")).toHaveLength(1);
  });

  it("records prompts and answers for LLM analytics, but never the API key", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(completion(INVALID_ANSWER))
      .mockResolvedValueOnce(completion(GOOD_ANSWER));
    const { events, of } = await run(fetchImpl, [payload(1)]);
    const stored = JSON.stringify(events);
    expect(stored).not.toContain("unit-test-key");
    expect(stored).not.toContain('g1"');
    const generations = JSON.stringify(of("$ai_generation"));
    for (const recorded of ["Qh5", "grabs central space", "rnbqkbnr"]) {
      expect(generations).toContain(recorded);
    }
    // Only the AI events carry the conversation; the product events stay small.
    expect(JSON.stringify(of("commentary_completed"))).not.toContain("rnbqkbnr");
  });

  it("replaces player and engine names in what it records, not in what it sends", async () => {
    const named = payload(1, {
      context: { players: { white: "MagnusFan", black: "kakashi__ofleaf" } }
    });
    named.engines.stockfish.engineName = "My Secret Engine";
    named.analysis = {
      engineName: "My Secret Engine",
      moverOptions: [],
      replyOptions: [],
      secondOpinion: {
        engineName: "Private Net 7",
        bestMoveSan: "e4",
        lineSan: ["e4", "e5"],
        agreesWithBest: true,
        playedIsItsBest: true
      }
    };
    const sent: string[] = [];
    const fetchImpl = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      sent.push(bodyText(init));
      return completion(GOOD_ANSWER);
    });
    const { events, of } = await run(fetchImpl, [named]);
    expect(sent.join()).toContain("kakashi__ofleaf");
    const stored = JSON.stringify(events);
    expect(sent.join()).toContain("Private Net 7");
    for (const name of ["MagnusFan", "kakashi__ofleaf", "My Secret Engine", "Private Net 7"]) {
      expect(stored).not.toContain(name);
    }
    expect(JSON.stringify(of("$ai_generation"))).toContain("[Black]");

    const redact = analyticsRedactor(named);
    expect(redact("magnusfan (White) vs KAKASHI__OFLEAF, by my secret engine")).toBe(
      "[White] (White) vs [Black], by [engine]"
    );
    expect(redact("private net 7 agrees")).toBe("[second engine] agrees");
    expect(analyticsRedactor(payload(1))("unchanged")).toBe("unchanged");

    // Either Unicode spelling of a name, and case-insensitive matches the lowercase can't key.
    const unicode = analyticsRedactor(
      payload(1, { context: { players: { white: "Am\u00e9lie", black: "\u039f\u03a3" } } })
    );
    expect(unicode("Ame\u0301lie vs \u03bf\u03c2")).toBe("[White] vs [Black]");

    // A one-letter name is replaced too, as a whole word only.
    const short = analyticsRedactor(
      payload(1, { context: { players: { white: "A", black: "Bo" } } })
    );
    expect(short('{"white":"A","black":"Bo"} A and Bo play a Bongcloud')).toBe(
      '{"white":"[White]","black":"[Black]"} [White] and [Black] play [White] Bongcloud'
    );
  });
});
