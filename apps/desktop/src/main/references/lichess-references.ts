/**
 * Lichess's endgame tablebase and masters database, asked by the commentary (enrich.ts). Lichess
 * asks API clients to go gently, so:
 * - one request at a time, each with a time limit;
 * - a 429 pauses every request for at least a minute (longer when Retry-After says so);
 * - answers are cached in memory and in a small file (tablebase answers for 14 days, masters
 *   answers for 3 hours), so the same position is never asked twice in a while.
 * The masters database is sent the user's Lichess token when they are signed in (Lichess lists it
 * as an OAuth endpoint); a 401 drops back to asking without it, then to no masters answers for an
 * hour. Every failure is "no answer": the commentary then goes on with local data only.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import {
  parseMastersResponse,
  parseTablebaseResponse
} from "@chaturanga/shared/schemas/lichess-reference";
import type { OpeningPosition, TablebasePosition } from "@chaturanga/shared/types/references";
import { isRecord } from "@chaturanga/shared/types/guards";
import { USER_AGENT, type FetchLike } from "../lichess/http";

const TABLEBASE_URL = "https://tablebase.lichess.org/standard";
const MASTERS_URL = "https://explorer.lichess.org/masters";
const REQUEST_TIMEOUT_MS = 8_000;
const RATE_LIMIT_PAUSE_MS = 60_000;
const MASTERS_REFUSED_PAUSE_MS = 60 * 60_000;
const TTL_MS = { tablebase: 14 * 24 * 60 * 60_000, masters: 3 * 60 * 60_000 } as const;
/** Entries kept per kind (memory and file); the oldest go first. */
const MAX_ENTRIES = 2_000;
const SAVE_DELAY_MS = 2_000;

type Kind = keyof typeof TTL_MS;
type Entry = { at: number; value: unknown };

export type LichessReferencesOptions = {
  fetchImpl?: FetchLike;
  now?: () => number;
  /** The signed-in user's Lichess token, or null. */
  token: () => Promise<string | null>;
  /** The cache file (userData/lichess-references.json); none in tests that pass null. */
  cachePath: string | null;
};

export function createLichessReferences(options: LichessReferencesOptions) {
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const now = options.now ?? Date.now;
  const cache: Record<Kind, Map<string, Entry>> = { tablebase: new Map(), masters: new Map() };
  let loaded: Promise<void> | null = null;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  let pausedUntil = 0;
  let mastersRefusedUntil = 0;

  function load(): Promise<void> {
    loaded ??= (async () => {
      if (!options.cachePath) return;
      const text = await readFile(options.cachePath, "utf8").catch(() => null);
      if (!text) return;
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        return;
      }
      if (!isRecord(json)) return;
      for (const kind of ["tablebase", "masters"] as const) {
        const entries = json[kind];
        if (!isRecord(entries)) continue;
        for (const [key, entry] of Object.entries(entries)) {
          if (isRecord(entry) && typeof entry.at === "number" && now() - entry.at < TTL_MS[kind])
            cache[kind].set(key, { at: entry.at, value: entry.value });
        }
      }
    })();
    return loaded;
  }

  function scheduleSave(): void {
    if (!options.cachePath || saveTimer) return;
    const path = options.cachePath;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      const snapshot = {
        tablebase: Object.fromEntries(cache.tablebase),
        masters: Object.fromEntries(cache.masters)
      };
      void mkdir(dirname(path), { recursive: true })
        .then(() => writeFile(path, JSON.stringify(snapshot)))
        .catch(() => undefined);
    }, SAVE_DELAY_MS);
    saveTimer.unref();
  }

  function remember(kind: Kind, key: string, value: unknown): void {
    const entries = cache[kind];
    entries.delete(key);
    entries.set(key, { at: now(), value });
    while (entries.size > MAX_ENTRIES) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
    scheduleSave();
  }

  /** Runs `task` after every earlier request has finished (one at a time). */
  function serial<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  }

  /**
   * One GET; null for any refusal or failure (a 429 also pauses every request). `signal` (the
   * request moved on) stops it in flight, and a lookup still queued when it aborts never asks.
   */
  async function get(
    url: string,
    token: string | null,
    signal: AbortSignal | undefined
  ): Promise<{ status: number; json: unknown }> {
    if (signal?.aborted) return { status: 0, json: null };
    const headers: Record<string, string> = {
      "User-Agent": USER_AGENT,
      Accept: "application/json"
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetchImpl(url, {
      headers,
      signal: AbortSignal.any([
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        ...(signal ? [signal] : [])
      ])
    });
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("retry-after"));
      const wait = Number.isFinite(retryAfter) ? retryAfter * 1000 : 0;
      pausedUntil = now() + Math.max(RATE_LIMIT_PAUSE_MS, wait);
    }
    if (!response.ok) {
      await response.body?.cancel();
      return { status: response.status, json: null };
    }
    return { status: response.status, json: await response.json() };
  }

  async function lookup<T>(
    kind: Kind,
    key: string,
    fetchAnswer: () => Promise<unknown>,
    parse: (json: unknown) => T
  ): Promise<T | null> {
    await load();
    const cached = cache[kind].get(key);
    if (cached && now() - cached.at < TTL_MS[kind]) {
      try {
        return parse(cached.value);
      } catch {
        cache[kind].delete(key);
      }
    }
    return serial(async () => {
      if (now() < pausedUntil) return null;
      try {
        const json = await fetchAnswer();
        if (json === null) return null;
        const value = parse(json);
        remember(kind, key, json);
        return value;
      } catch {
        return null;
      }
    });
  }

  return {
    /** The tablebase's answer for `fen` (seven pieces or fewer); null when there is none now. */
    tablebase(fen: string, signal?: AbortSignal): Promise<TablebasePosition | null> {
      const url = `${TABLEBASE_URL}?fen=${encodeURIComponent(fen)}`;
      return lookup(
        "tablebase",
        cacheKey(fen),
        async () => (await get(url, null, signal)).json,
        parseTablebaseResponse
      );
    },

    /** The masters database's record of `fen`'s position; null when there is none now. */
    masters(fen: string, signal?: AbortSignal): Promise<OpeningPosition | null> {
      const url = `${MASTERS_URL}?fen=${encodeURIComponent(fen)}&moves=30&topGames=4`;
      return lookup(
        "masters",
        cacheKey(fen),
        async () => {
          if (now() < mastersRefusedUntil) return null;
          const token = await options.token().catch(() => null);
          let answer = await get(url, token, signal);
          // A token Lichess doesn't take: ask as an anonymous client instead.
          if (answer.status === 401 && token) answer = await get(url, null, signal);
          if (answer.status === 401) mastersRefusedUntil = now() + MASTERS_REFUSED_PAUSE_MS;
          return answer.json;
        },
        parseMastersResponse
      );
    }
  };
}

export type LichessReferences = ReturnType<typeof createLichessReferences>;

/** The position without the move counters' full-move number (it doesn't change an answer). */
function cacheKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 5).join(" ");
}
