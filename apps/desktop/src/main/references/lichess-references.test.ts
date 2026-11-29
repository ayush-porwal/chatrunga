import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { reviewInsightPayloadSchema, type ReviewInsightPayload } from "@chaturanga/shared/schemas";
import { withReferenceFacts } from "./enrich";
import { createLichessReferences } from "./lichess-references";

const KRK = "8/8/8/8/8/1k6/8/1K5R w - - 0 1";
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

const TABLEBASE = {
  category: "win",
  dtm: 23,
  dtz: 23,
  moves: [
    { uci: "h1c1", san: "Rc1", category: "loss", dtm: -22, dtz: -22 },
    { uci: "h1h3", san: "Rh3+", category: "loss", dtm: -24, dtz: -24 }
  ]
};

const MASTERS = {
  white: 300,
  draws: 500,
  black: 200,
  moves: [
    { uci: "c7c5", san: "c5", averageRating: 2400, white: 150, draws: 250, black: 100, game: null },
    { uci: "e7e5", san: "e5", averageRating: 2410, white: 100, draws: 200, black: 100, game: null },
    { uci: "e7e6", san: "e6", averageRating: 2390, white: 50, draws: 50, black: 0, game: null }
  ],
  topGames: [
    {
      uci: "c7c5",
      id: "x",
      winner: "black",
      white: { name: "Carlsen, M.", rating: 2839 },
      black: { name: "Nakamura, Hi", rating: 2816 },
      year: 2025,
      month: "2025-10"
    }
  ],
  opening: { eco: "B00", name: "King's Pawn Game" }
};

let dir = "";
/** Removes the test's scratch folder (and anything else a test left running). */
function cleanup(): void {
  vi.useRealTimers();
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
}

/** Lichess answering both endpoints. */
function answerBoth(url: string): Response {
  return Response.json(url.includes("tablebase") ? TABLEBASE : MASTERS);
}

/** The masters database refusing any token (and answering without one). */
function refuseTokens(_url: string, headers: Record<string, string>): Response {
  return headers.Authorization ? new Response("", { status: 401 }) : Response.json(MASTERS);
}

function lichess(
  respond: (url: string, headers: Record<string, string>) => Response,
  options: { token?: string | null; cachePath?: string | null; now?: () => number } = {}
) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const references = createLichessReferences({
    fetchImpl: async (url: string, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ url, headers });
      return respond(url, headers);
    },
    token: async () => options.token ?? null,
    cachePath: options.cachePath ?? null,
    now: options.now
  });
  return { references, calls };
}

describe("Lichess references", () => {
  afterEach(cleanup);

  it("reads the tablebase and the masters database, then answers again from the cache", async () => {
    const { references, calls } = lichess(answerBoth);
    expect(await references.tablebase(KRK)).toMatchObject({ category: "win", dtm: 23 });
    const masters = await references.masters(AFTER_E4);
    expect(masters).toMatchObject({ white: 300, opening: "King's Pawn Game" });
    expect(masters?.topGames[0]).toStrictEqual({
      white: "Carlsen, M.",
      black: "Nakamura, Hi",
      year: 2025,
      winner: "black",
      uci: "c7c5"
    });
    await references.tablebase(KRK);
    await references.masters(AFTER_E4);
    expect(calls).toHaveLength(2);
    expect(calls[0].headers["User-Agent"]).toMatch(/^Chaturanga/);
    expect(calls[0].url).toBe(
      `https://tablebase.lichess.org/standard?fen=${encodeURIComponent(KRK)}`
    );
  });

  it("keeps answers on disk between runs", async () => {
    dir = mkdtempSync(join(tmpdir(), "lichess-refs-"));
    const cachePath = join(dir, "cache.json");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const first = lichess(() => Response.json(TABLEBASE), { cachePath });
    await first.references.tablebase(KRK);
    await vi.runAllTimersAsync();
    vi.useRealTimers();
    await vi.waitFor(async () => {
      const second = lichess(() => new Response("offline", { status: 503 }), { cachePath });
      expect(await second.references.tablebase(KRK)).toMatchObject({ category: "win" });
    });
  });

  it("sends the Lichess token to the masters database, and falls back without it on a 401", async () => {
    const { references, calls } = lichess(refuseTokens, { token: "secret" });
    expect(await references.masters(AFTER_E4)).not.toBeNull();
    expect(calls.map((call) => call.headers.Authorization)).toStrictEqual([
      "Bearer secret",
      undefined
    ]);
  });

  it("pauses every request for a minute after a 429, and treats bad answers as none", async () => {
    let time = 1_000_000;
    const answers = [new Response("", { status: 429 }), Response.json({ nonsense: true })];
    const { references, calls } = lichess(() => answers.shift() as Response, {
      now: () => time
    });
    expect(await references.tablebase(KRK)).toBeNull();
    expect(await references.masters(AFTER_E4)).toBeNull();
    expect(calls).toHaveLength(1);
    time += 61_000;
    expect(await references.masters(AFTER_E4)).toBeNull();
    expect(calls).toHaveLength(2);
  });

  it("stops a cancelled request's lookups, the one in flight and the ones still queued", async () => {
    const requests: string[] = [];
    const references = createLichessReferences({
      // Never answers: only an abort settles it.
      fetchImpl: (url: string, init?: RequestInit) => {
        requests.push(url);
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        });
      },
      token: async () => null,
      cachePath: null
    });
    const controller = new AbortController();
    const tablebase = references.tablebase(KRK, controller.signal);
    const masters = references.masters(AFTER_E4, controller.signal);
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    controller.abort();
    await expect(tablebase).resolves.toBeNull();
    await expect(masters).resolves.toBeNull();
    expect(requests).toHaveLength(1);
  });
});

function payload(fenBefore: string, san: string, ply: number): ReviewInsightPayload {
  return reviewInsightPayloadSchema.parse({
    schemaVersion: 4,
    game: {
      ply,
      moveNumberSan: "1...",
      san,
      fenBefore,
      fenAfter: fenBefore,
      phase: "opening"
    },
    engines: {
      stockfish: {
        evalBefore: "+0.30",
        evalAfter: "+0.30",
        evalLossCp: 0,
        bestMoveSan: san,
        bestLineSan: [san]
      }
    },
    annotation: null,
    curatorReason: "move_review",
    tacticalFacts: [],
    engineSignals: []
  });
}

describe("withReferenceFacts", () => {
  afterEach(cleanup);

  it("adds the opening statistics and the tablebase verdict, leaving other moves alone", async () => {
    const { references } = lichess(answerBoth);
    const {
      payloads: [opening, endgame],
      credits
    } = await withReferenceFacts([payload(AFTER_E4, "e6", 2), payload(KRK, "Rc1", 80)], {
      online: references,
      local: async () => []
    });
    expect(opening.opening).toMatchObject({
      name: "King's Pawn Game",
      theory: "theory",
      sources: [{ source: "masters", games: 1000, played: { games: 100, sharePct: 10 } }]
    });
    expect(endgame.tablebase).toMatchObject({
      before: "win",
      after: "win",
      verdict: "keeps_result"
    });
    expect(endgame.opening).toBeUndefined();
    // Each move is credited with the sources of its facts.
    expect(credits).toStrictEqual([
      ["Masters games from the Lichess masters database (lichess.org)"],
      ["Endgame tablebase by Lichess (tablebase.lichess.org)"]
    ]);
  });

  it("works offline from the installed databases only", async () => {
    const {
      payloads: [enriched],
      credits
    } = await withReferenceFacts([payload(AFTER_E4, "c5", 2)], {
      online: null,
      local: async () => [
        {
          kind: "local",
          name: "Elite",
          attribution: "Games from Source",
          position: { ...MASTERS, topGames: [], opening: null, moves: MASTERS.moves }
        }
      ]
    });
    expect(enriched.opening).toMatchObject({ theory: "main_line", sources: [{ source: "local" }] });
    expect(enriched.tablebase).toBeUndefined();
    expect(credits).toStrictEqual([["Games from Source"]]);
  });
});
