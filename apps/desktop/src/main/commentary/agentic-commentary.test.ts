import { describe, expect, it, vi } from "vitest";
import { reviewInsightPayloadSchema, type ReviewInsightPayload } from "@chaturanga/shared/schemas";
import {
  explainBroadcastMoveWithOpenRouter,
  generateOpenRouterCommentary,
  type CommentaryReport
} from "./openrouter-commentary";
import { CommentaryCancelledError, type EngineOracle } from "./engine-oracle";
import { TOOLS_REFUSED_ERROR } from "./openrouter-chat";
import { logger } from "../logger";
import { AFTER, AFTER_NXF7, BEFORE, ITALIAN, fakeOracle } from "./__fixtures__/fake-oracle";

/** 4. Ng5 in the Two Knights, for the coach (the fake engines know its positions). */
function payload(overrides: Partial<ReviewInsightPayload> = {}): ReviewInsightPayload {
  return reviewInsightPayloadSchema.parse({
    schemaVersion: 4,
    player: { rating: 1800, color: "white" },
    game: {
      ply: 7,
      moveNumberSan: "4.",
      san: "Ng5",
      mover: "white",
      fenBefore: BEFORE,
      fenAfter: AFTER,
      phase: "opening"
    },
    engines: {
      stockfish: {
        evalBefore: "+0.35",
        evalAfter: "+0.25",
        evalLossCp: 10,
        bestMoveSan: "O-O",
        bestLineSan: ["O-O", "Bc5", "d3"]
      }
    },
    annotation: null,
    curatorReason: "move_review",
    tacticalFacts: [],
    engineSignals: [],
    analysis: {
      moverOptions: [],
      replyOptions: [
        { san: "d5", lineSan: ["d5", "exd5"], verdict: "best", facts: [] },
        { san: "h6", lineSan: ["h6", "Nxf7"], verdict: "blunder", humanProb: 0.45, facts: [] }
      ]
    },
    ...overrides
  });
}

const MAIA = {
  [AFTER.split(" ").slice(0, 4).join(" ")]: [
    { uci: "h7h6", prob: 0.45 },
    { uci: "d7d5", prob: 0.05 }
  ]
};

/** The engines for a comment: the Italian script, Maia, and what each comment was given. */
function engines(options: Parameters<typeof fakeOracle>[1] = { maia: MAIA }) {
  const opened: { signal: AbortSignal; oracle: ReturnType<typeof fakeOracle> }[] = [];
  const factory = vi.fn(async (signal: AbortSignal): Promise<EngineOracle | null> => {
    const oracle = fakeOracle(ITALIAN, options);
    opened.push({ signal, oracle });
    return oracle;
  });
  return { factory, opened };
}

type Call = { id: string; name: string; args: unknown };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function toolTurn(...calls: Call[]): Response {
  return json({
    choices: [
      {
        finish_reason: "tool_calls",
        message: {
          role: "assistant",
          content: null,
          reasoning_details: [{ type: "reasoning.encrypted", data: "opaque" }],
          tool_calls: calls.map((call) => ({
            id: call.id,
            type: "function",
            function: { name: call.name, arguments: JSON.stringify(call.args) }
          }))
        }
      }
    ],
    usage: { prompt_tokens: 100, completion_tokens: 20, cost: 0.001 }
  });
}

function answer(content: unknown): Response {
  return json({
    choices: [{ message: { role: "assistant", content: JSON.stringify(content) } }],
    usage: { prompt_tokens: 300, completion_tokens: 80, cost: 0.002 }
  });
}

type SentBody = {
  model: string;
  messages: {
    role: string;
    content: string | null;
    tool_calls?: unknown[];
    tool_call_id?: string;
    reasoning_details?: unknown;
  }[];
  tools?: { function: { name: string } }[];
  tool_choice?: string;
  reasoning?: unknown;
};

/**
 * A scripted OpenRouter: chat requests take the next answer of `turns`; the model's endpoints say
 * whether it takes tools (`tools`), or fail (null).
 */
function provider(
  turns: Array<Response | (() => Response | Promise<Response>)>,
  tools: boolean | null = true
) {
  const chats: SentBody[] = [];
  const capabilityChecks: string[] = [];
  const fetchImpl = vi.fn(async (url: string | URL, init?: RequestInit) => {
    const href = String(url);
    if (href.endsWith("/endpoints")) {
      capabilityChecks.push(href);
      if (tools === null) return new Response("", { status: 500 });
      return json({
        data: {
          endpoints: [{ supported_parameters: tools ? ["tools", "reasoning"] : ["reasoning"] }]
        }
      });
    }
    chats.push(JSON.parse(typeof init?.body === "string" ? init.body : "{}") as SentBody);
    const next = turns.shift();
    if (!next) throw new Error("no more scripted turns");
    return typeof next === "function" ? next() : next;
  });
  return { fetchImpl, chats, capabilityChecks };
}

const GOOD = {
  headline: "f7 is suddenly under fire",
  prose:
    "Ng5 puts f7 under fire at once, and now the pressure is on your opponent. The calm d5 keeps the balance, but the natural h6 walks into Nxf7 and a fork of the queen on d8 and the rook on h8.",
  claims: [
    {
      kind: "natural_blunder",
      side: "black",
      fen: "after",
      line: ["h6", "Nxf7"],
      because: "material",
      sentence:
        "The calm d5 keeps the balance, but the natural h6 walks into Nxf7 and a fork of the queen on d8 and the rook on h8."
    }
  ]
};

/** OpenRouter's refusal of a request with tools no provider of the model takes. */
const NO_TOOL_ENDPOINTS =
  "No endpoints found that support tool use. To learn more about provider routing, visit: https://openrouter.ai/docs/provider-routing";

let models = 0;
/** A model id of its own per test: whether a model takes tools is kept for the session. */
const model = () => `test/agentic-${++models}`;

describe("the commentator with tools", () => {
  it("looks ahead with the tools, then answers with checked claims and linkable lines", async () => {
    const { factory, opened } = engines();
    const { fetchImpl, chats, capabilityChecks } = provider([
      toolTurn(
        { id: "a", name: "analyse", args: { fen: "after" } },
        { id: "b", name: "likely_moves", args: { fen: "after" } }
      ),
      answer(GOOD)
    ]);
    const reports: CommentaryReport[] = [];
    const name = model();
    const result = await generateOpenRouterCommentary([payload()], {
      apiKey: "unit-test-key",
      model: name,
      fetchImpl,
      engines: factory,
      now: () => 5,
      report: (event) => reports.push(event)
    });

    expect(result.error).toBeNull();
    expect(result.commentary).toHaveLength(1);
    expect(result.commentary[0]).toMatchObject({
      ply: 7,
      headline: "f7 is suddenly under fire",
      prose: GOOD.prose,
      providerModel: name,
      generatedAt: 5
    });
    // The lines the tools looked at from after the move link on the board.
    expect(result.commentary[0].lines?.reply.map((line) => line.pv[0])).toStrictEqual(
      expect.arrayContaining(["d7d5", "f8c5", "c6d4", "h7h6"])
    );
    expect(capabilityChecks).toStrictEqual([
      `https://openrouter.ai/api/v1/models/${name}/endpoints`
    ]);

    // The first turn offers the tools with the tools' prompt; the second sends their results back.
    expect(chats[0].tools?.map((tool) => tool.function.name)).toHaveLength(6);
    expect(chats[0].tool_choice).toBe("auto");
    expect(chats[0].reasoning).toBeUndefined();
    expect(chats[0].messages[0].content).toContain("LOOKING DEEPER (tools)");
    expect(chats[0].messages[1].content).toContain("Look ahead with the tools first");
    const [, , assistant, first, second] = chats[1].messages;
    expect(assistant).toMatchObject({
      role: "assistant",
      content: null,
      reasoning_details: [{ type: "reasoning.encrypted", data: "opaque" }]
    });
    expect(first).toMatchObject({ role: "tool", tool_call_id: "a" });
    expect(second).toMatchObject({ role: "tool", tool_call_id: "b" });
    expect(JSON.parse(String(second.content))).toMatchObject({
      moves: [{ move: "h6", likelihood: "the obvious move", verdict: "blunder" }, { move: "d5" }]
    });

    // The claim was re-run on the engines; the engines stopped afterwards.
    expect(opened).toHaveLength(1);
    expect(opened[0].oracle.disposed).toBe(true);
    expect(opened[0].oracle.searches).toContainEqual({ fen: AFTER, searchMoves: ["h7h6"] });

    const attempts = reports.filter((event) => event.type === "attempt");
    expect(attempts.map((event) => [event.reason, event.result])).toStrictEqual([
      ["initial", "tool_calls"],
      ["tool_round", "accepted"]
    ]);
    // Analytics read the tool turn as its calls, never the reasoning.
    expect(attempts[1].request.messages[2].content).toContain('analyse({"fen":"after"})');
    expect(JSON.stringify(attempts)).not.toContain("opaque");
    expect(reports.at(-1)).toMatchObject({ type: "outcome", ok: true, attempts: 2 });
  });

  it("grounds the answer in what the tools returned, and only in that", async () => {
    const deeper = {
      headline: "f7 is suddenly under fire",
      prose: "Ng5 puts f7 under fire, and after h6 Nxf7 Qe7 Nxh8 the rook in the corner is gone.",
      claims: []
    };
    const looked = provider([
      toolTurn({ id: "a", name: "play_line", args: { fen: "after", moves: ["h6", "Nxf7"] } }),
      answer(deeper)
    ]);
    const options = { apiKey: "unit-test-key", engines: engines().factory };
    expect(
      (
        await explainBroadcastMoveWithOpenRouter(payload(), {
          ...options,
          model: model(),
          fetchImpl: looked.fetchImpl
        })
      ).commentary?.prose
    ).toBe(deeper.prose);
    // Without the look (and no natural move to warn about up front), Qe7 and Nxh8 are in no
    // fact: refused, even after the retry.
    const blind = provider([answer(deeper), answer(deeper)], false);
    expect(
      await explainBroadcastMoveWithOpenRouter(payload(), {
        ...options,
        engines: engines({}).factory,
        model: model(),
        fetchImpl: blind.fetchImpl
      })
    ).toStrictEqual({ commentary: null, error: expect.stringContaining("didn't match") as string });
    expect(blind.chats[1].messages.at(-1)?.content).toContain("You wrote the move Qe7");
  });

  it("keeps to the tool budget: calls past it are refused and the model is told to answer", async () => {
    const { factory, opened } = engines();
    const { fetchImpl, chats } = provider([
      toolTurn(
        { id: "a", name: "analyse", args: { fen: "after" } },
        { id: "b", name: "threats", args: { fen: "after" } },
        { id: "c", name: "play_line", args: { fen: "after", moves: ["h6", "Nxf7"] } }
      ),
      answer(GOOD)
    ]);
    const result = await explainBroadcastMoveWithOpenRouter(payload(), {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory,
      limits: { toolBudget: 2 }
    });
    expect(result).toMatchObject({ error: null, commentary: { prose: GOOD.prose } });
    const sent = chats[1].messages;
    expect(JSON.parse(String(sent[5].content))).toStrictEqual({
      error: "No more looks: answer now."
    });
    expect(sent.at(-1)).toMatchObject({
      role: "user",
      content: expect.stringContaining("last look")
    });
    expect(chats[1].tool_choice).toBe("none");
    // The third call never reached the engines.
    const searched = new Set(opened[0].oracle.searches.map((search) => search.fen));
    expect(searched.has(AFTER_NXF7)).toBe(false);
  });

  it("asks for the answer at once when the tool phase's time is already up", async () => {
    const { factory } = engines();
    const { fetchImpl, chats } = provider([answer(GOOD)]);
    await explainBroadcastMoveWithOpenRouter(payload(), {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory,
      limits: { toolPhaseMs: 0 }
    });
    expect(chats[0].tool_choice).toBe("none");
  });

  it("ends as a timeout when the whole comment runs past its cap", async () => {
    // Never answers: the cap aborts the request.
    const hanging = vi.fn(
      (_url: string | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")))
        )
    );
    const result = await explainBroadcastMoveWithOpenRouter(payload(), {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl: hanging,
      limits: { totalMs: 30 }
    });
    expect(result).toStrictEqual({
      commentary: null,
      error: "OpenRouter took too long to answer. Try again in a moment."
    });
  });

  it("is cancelled mid-tool: the engines stop and nothing is shown or counted", async () => {
    const controller = new AbortController();
    const factory = vi.fn(async (signal: AbortSignal) =>
      fakeOracle(ITALIAN, {
        beforeSearch: () =>
          new Promise<void>((_resolve, reject) => {
            signal.addEventListener("abort", () => reject(new CommentaryCancelledError()));
            controller.abort();
          })
      })
    );
    const { fetchImpl } = provider([
      toolTurn({ id: "a", name: "analyse", args: { fen: "after" } })
    ]);
    const reports: CommentaryReport[] = [];
    const batch = await generateOpenRouterCommentary([payload()], {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory,
      signal: controller.signal,
      report: (event) => reports.push(event)
    });
    expect(batch).toStrictEqual({ commentary: [], error: null, cancelled: true });
    expect(reports.some((event) => event.type === "outcome")).toBe(false);
  });

  it("answers without tools when the model can't call them, and still checks its claims", async () => {
    const { factory } = engines();
    const wrong = {
      ...GOOD,
      claims: [
        {
          kind: "only_move",
          side: "black",
          fen: "after",
          line: ["d5"],
          sentence:
            "The calm d5 keeps the balance, but the natural h6 walks into Nxf7 and a fork of the queen on d8 and the rook on h8."
        }
      ]
    };
    const { fetchImpl, chats } = provider([answer(wrong), answer(GOOD)], false);
    const result = await explainBroadcastMoveWithOpenRouter(payload(), {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory
    });
    expect(result.commentary?.prose).toBe(GOOD.prose);
    expect(chats[0]).not.toHaveProperty("tools");
    expect(chats[0].reasoning).toStrictEqual({ exclude: true });
    expect(chats[0].messages[0].content).not.toContain("LOOKING DEEPER");
    // The failed claim went back with the real result for the one revision.
    const revision = String(chats[1].messages.at(-1)?.content);
    expect(revision).toContain("CLAIM CHECK");
    expect(revision).toContain("d5 is not the only move: Bc5 is nearly as good");
    expect(chats[1]).not.toHaveProperty("tools");
  });

  it("falls back to answering without tools when a request with them is refused, and remembers it", async () => {
    const { factory } = engines();
    const name = model();
    const { fetchImpl, chats, capabilityChecks } = provider(
      [json({ error: { message: NO_TOOL_ENDPOINTS, code: 404 } }, 404), answer(GOOD), answer(GOOD)],
      null
    );
    const options = { apiKey: "unit-test-key", model: name, fetchImpl, engines: factory };
    expect((await explainBroadcastMoveWithOpenRouter(payload(), options)).commentary?.prose).toBe(
      GOOD.prose
    );
    expect(chats[0].tools).toBeDefined();
    expect(chats[1]).not.toHaveProperty("tools");
    await explainBroadcastMoveWithOpenRouter(payload(), options);
    expect(chats[2]).not.toHaveProperty("tools");
    expect(capabilityChecks).toHaveLength(1);
  });

  it("fails a comment on a 400 that isn't about tools, and still offers the tools to the next", async () => {
    const { factory } = engines();
    const overflow = {
      error: {
        message: "This endpoint's maximum context length is 8192 tokens.",
        code: 400,
        metadata: { raw: "context_length_exceeded: 512 tokens of tool input" }
      }
    };
    const { fetchImpl, chats } = provider([json(overflow, 400), answer(GOOD)], null);
    const options = { apiKey: "unit-test-key", model: model(), fetchImpl, engines: factory };
    const failed = await explainBroadcastMoveWithOpenRouter(payload(), options);
    expect(failed).toMatchObject({
      commentary: null,
      error: "OpenRouter returned an error (400). Try again in a moment."
    });
    expect(chats).toHaveLength(1);
    // Not taken for a refusal of tools: the next comment offers them again.
    expect((await explainBroadcastMoveWithOpenRouter(payload(), options)).commentary?.prose).toBe(
      GOOD.prose
    );
    expect(chats[1].tools).toBeDefined();
  });

  it("reports tools refused partway through a comment as the model's error, not the network", async () => {
    const { factory } = engines();
    const refusal = { error: { message: "tool_choice is not supported by this provider" } };
    const { fetchImpl } = provider(
      [toolTurn({ id: "a", name: "analyse", args: { fen: "after" } }), json(refusal, 400)],
      null
    );
    const result = await explainBroadcastMoveWithOpenRouter(payload(), {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory
    });
    expect(result.error).toBe(TOOLS_REFUSED_ERROR);
  });

  it("cuts a sentence whose claim still fails after the revision", async () => {
    const { factory } = engines();
    const claimed = {
      headline: "f7 is suddenly under fire",
      prose:
        "Ng5 puts f7 under fire at once, and now the pressure is on your opponent. Only d5 holds, and it is far from obvious.",
      claims: [
        {
          kind: "only_move",
          side: "black",
          fen: "after",
          line: ["d5"],
          sentence: "Only d5 holds, and it is far from obvious."
        }
      ]
    };
    const { fetchImpl } = provider([answer(claimed), answer(claimed)], false);
    const result = await explainBroadcastMoveWithOpenRouter(payload(), {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory
    });
    expect(result.commentary?.prose).toBe(
      "Ng5 puts f7 under fire at once, and now the pressure is on your opponent."
    );
  });

  it("sends a checkable sentence without a claim back, and keeps a revision that fixes it", async () => {
    const { factory } = engines();
    const unbacked = {
      ...GOOD,
      prose: "Ng5 sets a trap at once, and now the pressure is on your opponent.",
      claims: []
    };
    const { fetchImpl, chats } = provider([answer(unbacked), answer(GOOD)], false);
    const result = await explainBroadcastMoveWithOpenRouter(payload(), {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory
    });
    expect(chats[1].messages.at(-1)?.content).toContain("has no claim behind it");
    expect(result.commentary?.prose).toBe(GOOD.prose);
  });

  it("rejects an answer naming its sources, with one corrective retry", async () => {
    const { factory } = engines();
    const named = { ...GOOD, prose: "Ng5 is the engines' top choice here.", claims: [] };
    const { fetchImpl, chats } = provider([answer(named), answer(GOOD)], false);
    const result = await explainBroadcastMoveWithOpenRouter(payload(), {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory
    });
    expect(chats[1].messages.at(-1)?.content).toContain(
      "Never name where the knowledge comes from"
    );
    expect(result.commentary?.prose).toBe(GOOD.prose);
  });

  it("writes from the facts alone when no engine can be opened", async () => {
    for (const factory of [
      vi.fn(async () => null),
      vi.fn(async () => {
        throw new Error("no engine");
      })
    ]) {
      const { fetchImpl, chats, capabilityChecks } = provider([answer(GOOD)]);
      const result = await explainBroadcastMoveWithOpenRouter(payload(), {
        apiKey: "unit-test-key",
        model: model(),
        fetchImpl,
        engines: factory
      });
      expect(result.commentary?.prose).toBe(GOOD.prose);
      expect(chats[0]).not.toHaveProperty("tools");
      expect(capabilityChecks).toHaveLength(0);
    }
  });

  it("gives the model the lines up front: the best line and the natural moves that lose, with their mechanism", async () => {
    const { factory } = engines();
    const { fetchImpl, chats } = provider([answer(GOOD)]);
    await explainBroadcastMoveWithOpenRouter(payload(), {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory
    });
    const message = String(chats[0].messages[1].content);
    const lines = JSON.parse(
      message.slice(
        message.indexOf("LINES:") + 6,
        message.indexOf("\n\n", message.indexOf("LINES:"))
      )
    ) as {
      best: { line: string[] };
      naturalLosers: { after: Record<string, unknown>[] };
      refutation?: unknown;
    };
    expect(lines.best.line.slice(0, 3)).toStrictEqual(["O-O", "Bc5", "d3"]);
    expect(lines.naturalLosers.after).toMatchObject([
      {
        move: "h6",
        likelihood: "the obvious move",
        verdict: "blunder",
        refutation: ["Nxf7", "Qe7", "Nxh8"],
        story: {
          steps: [
            expect.stringMatching(/^4\.\.\. h6/),
            expect.stringMatching(/^5\. Nxf7.*forks the queen on d8 and the rook on h8/),
            expect.stringMatching(/^5\.\.\. Qe7/),
            expect.stringMatching(/^6\. Nxh8/)
          ],
          decides: expect.arrayContaining([{ feature: "material", text: expect.any(String) }])
        }
      }
    ]);
    // An ordinary move: no refutation.
    expect(lines.refutation).toBeUndefined();
  });

  it("after an error by the deep verdict: the refutation up front, an answer that traced no line is sent back, and so is one with no claim on the error", async () => {
    const { factory } = engines();
    const blunder = payload({
      annotation: "good",
      analysis: {
        moverOptions: [
          { san: "Ng5", lineSan: ["Ng5", "d5"], verdict: "blunder", played: true, facts: [] }
        ],
        replyOptions: [
          { san: "d5", lineSan: ["d5", "exd5"], verdict: "best", facts: [] },
          { san: "h6", lineSan: ["h6", "Nxf7"], verdict: "blunder", humanProb: 0.45, facts: [] }
        ]
      }
    });
    const { fetchImpl, chats } = provider([
      answer(GOOD),
      toolTurn({ id: "a", name: "play_line", args: { fen: "after", moves: ["d5", "exd5"] } }),
      answer(GOOD),
      answer(GOOD)
    ]);
    const result = await explainBroadcastMoveWithOpenRouter(blunder, {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory
    });
    expect(result.commentary?.prose).toBe(GOOD.prose);
    const facts = String(chats[0].messages[1].content);
    // The verdict words come from the deep search, not the review's mark.
    expect(facts).toContain('"annotation": "blunder"');
    expect(facts).toContain('"severity": "blunder"');
    expect(facts).toContain('"refutation"');
    expect(chats[1].messages.at(-1)).toMatchObject({
      role: "user",
      content: expect.stringContaining("trace its refutation with play_line")
    });
    expect(chats[2].messages.some((message) => message.role === "tool")).toBe(true);
    // No claim backed the verdict: the revision is asked for one (and kept without it).
    expect(String(chats[3].messages.at(-1)?.content)).toContain(
      "Ng5 is an error and no claim backs that"
    );
  });

  it("sends back a verdict without its mechanism, and cuts it if the revision still has none", async () => {
    const { factory } = engines();
    const bare = {
      ...GOOD,
      prose: "Ng5 puts f7 under fire at once. Castling instead was no mistake either."
    };
    const { fetchImpl, chats } = provider([answer(bare), answer(bare)], false);
    const result = await explainBroadcastMoveWithOpenRouter(payload(), {
      apiKey: "unit-test-key",
      model: model(),
      fetchImpl,
      engines: factory
    });
    expect(String(chats[1].messages.at(-1)?.content)).toContain(
      "calls a move an error without showing why"
    );
    expect(result.commentary?.prose).toBe("Ng5 puts f7 under fire at once.");
  });

  it("traces the verdict, each round's tool calls and the claim checks when CHATURANGA_COMMENTARY_TRACE=1", async () => {
    const info = vi.spyOn(logger, "info").mockReturnValue(undefined);
    vi.stubEnv("CHATURANGA_COMMENTARY_TRACE", "1");
    try {
      const { fetchImpl } = provider([
        toolTurn(
          { id: "a", name: "play_line", args: { fen: "after", moves: ["h6", "Nxf7"] } },
          { id: "b", name: "likely_moves", args: { fen: "after" } }
        ),
        answer(GOOD)
      ]);
      await explainBroadcastMoveWithOpenRouter(payload(), {
        apiKey: "unit-test-key",
        model: model(),
        fetchImpl,
        engines: engines().factory
      });
      const traced = info.mock.calls.filter(([scope]) => scope === "commentary-trace");
      expect(traced.map(([, event]) => event)).toStrictEqual([
        "verdict",
        "lines",
        "round 0",
        "claims"
      ]);
      expect(JSON.parse(String(traced[2][2]))).toStrictEqual([
        { name: "play_line", args: '{"fen":"after","moves":["h6","Nxf7"]}' },
        { name: "likely_moves", args: '{"fen":"after"}' }
      ]);
      expect(JSON.parse(String(traced[3][2]))).toMatchObject([
        { claim: { kind: "natural_blunder", because: "material" }, ok: true, reason: "" }
      ]);
      // Off by default.
      info.mockClear();
      vi.stubEnv("CHATURANGA_COMMENTARY_TRACE", "");
      const quiet = provider([answer(GOOD)]);
      await explainBroadcastMoveWithOpenRouter(payload(), {
        apiKey: "unit-test-key",
        model: model(),
        fetchImpl: quiet.fetchImpl,
        engines: engines().factory
      });
      expect(info.mock.calls.filter(([scope]) => scope === "commentary-trace")).toStrictEqual([]);
    } finally {
      vi.unstubAllEnvs();
      info.mockRestore();
    }
  });
});
