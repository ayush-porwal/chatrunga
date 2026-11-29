/**
 * Where game databases come from, as offers the Databases page shows and install plans the
 * service runs (service.ts). Two kinds, one model:
 * - catalogue databases: the `databases` release's catalog.json (schemas/database-catalog.ts);
 *   one file each, replaced in place when its version changes;
 * - monthly sources: a remote site's list of monthly files with a SHA-256 list beside it (Lichess's
 *   broadcasts); an install fetches every month, an update only the months not installed yet.
 * Every list is read strictly: unexpected names, hosts and sizes are left out.
 */
import {
  DATABASE_CATALOG_URL,
  catalogAssetUrl,
  isAllowedDatabaseUrl,
  parseDatabaseCatalog,
  type CatalogDatabase
} from "@chaturanga/shared/schemas/database-catalog";
import type {
  GameDatabaseCredit,
  GameDatabaseOffer
} from "@chaturanga/shared/types/game-databases";
import type { DownloadPart, FetchLike } from "./download";
import type { StoreMeta } from "./store";

/** A remote source publishing one file per month, newest first in its list. */
type MonthlySource = {
  id: string;
  name: string;
  description: string;
  credit: GameDatabaseCredit;
  listUrl: string;
  /** `<sha256>  <file name>` lines. */
  sumsUrl: string;
  /** A listed file's URL; its one group is the month ("2026-10"). */
  fileUrl: RegExp;
  host: string;
  /** Largest month accepted. */
  maxMonthBytes: number;
};

const MONTHLY_SOURCES: readonly MonthlySource[] = [
  {
    id: "lichess-broadcasts",
    name: "Lichess Broadcasts",
    description:
      "Every game of the tournaments relayed on Lichess since January 2020, as Lichess publishes them each month.",
    credit: {
      sourceName: "Lichess database",
      sourceUrl: "https://database.lichess.org/#broadcasts",
      licenceName: "CC BY-SA 4.0",
      licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      attribution: "Games from Lichess.org broadcasts (database.lichess.org), CC BY-SA 4.0"
    },
    listUrl: "https://database.lichess.org/broadcast/list.txt",
    sumsUrl: "https://database.lichess.org/broadcast/sha256sums.txt",
    fileUrl:
      /^https:\/\/database\.lichess\.org\/broadcast\/lichess_db_broadcast_(\d{4}-(?:0[1-9]|1[0-2]))\.pgn\.zst$/,
    host: "database.lichess.org",
    maxMonthBytes: 2 * 1024 ** 3
  }
];

/** Longest list or catalogue read (they are a few kilobytes). */
const MAX_LIST_BYTES = 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;

/** What every source offers now, read together; one that can't be read is left out. */
export type SourceSnapshot = {
  offers: GameDatabaseOffer[];
  catalog: CatalogDatabase[];
  months: Map<string, MonthFile[]>;
  /** Why a source couldn't be read (the first such reason). */
  error: string | null;
};

type MonthFile = { month: string; url: string; sha256: string };

export async function readSources(fetchImpl: FetchLike = fetch): Promise<SourceSnapshot> {
  const [catalog, ...monthly] = await Promise.allSettled([
    readCatalog(fetchImpl),
    ...MONTHLY_SOURCES.map((source) => readMonthly(source, fetchImpl))
  ]);
  const offers: GameDatabaseOffer[] = [];
  const months = new Map<string, MonthFile[]>();
  let error: string | null = null;
  const entries = catalog.status === "fulfilled" ? catalog.value : [];
  if (catalog.status === "rejected")
    error = readableReason("the database catalogue", catalog.reason);
  for (const entry of entries) offers.push(catalogOffer(entry));
  monthly.forEach((result, index) => {
    const source = MONTHLY_SOURCES[index];
    if (result.status === "rejected") {
      error ??= readableReason(source.name, result.reason);
      return;
    }
    const newest = result.value.at(0);
    if (!newest) return;
    months.set(source.id, result.value);
    offers.push({
      id: source.id,
      name: source.name,
      description: source.description,
      origin: "monthly",
      version: newest.month,
      updatedAt: null,
      sha256: null,
      downloadBytes: null,
      games: null,
      players: null,
      credit: source.credit
    });
  });
  return { offers, catalog: entries, months, error };
}

function readableReason(what: string, reason: unknown): string {
  const detail = reason instanceof Error ? reason.message : String(reason);
  return `Couldn't read ${what}: ${detail}`;
}

function catalogOffer(entry: CatalogDatabase): GameDatabaseOffer {
  return {
    id: entry.id,
    name: entry.name,
    description: entry.description,
    origin: "catalog",
    version: entry.version,
    updatedAt: entry.updatedAt,
    sha256: entry.sha256,
    downloadBytes: entry.sizeBytes,
    games: entry.games,
    players: entry.players ?? null,
    credit: creditOf(entry)
  };
}

function creditOf(entry: CatalogDatabase): GameDatabaseCredit {
  return {
    sourceName: entry.source.name,
    sourceUrl: entry.source.url,
    licenceName: entry.licence.name,
    licenceUrl: entry.licence.url,
    attribution: entry.attribution
  };
}

/** The catalogue's game databases (other kinds aren't installable here). */
async function readCatalog(fetchImpl: FetchLike): Promise<CatalogDatabase[]> {
  const text = await fetchText(DATABASE_CATALOG_URL, isAllowedDatabaseUrl, fetchImpl);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("the catalogue isn't valid JSON");
  }
  return parseDatabaseCatalog(json).databases.filter((entry) => entry.kind === "games");
}

/** A monthly source's files, newest first, each with its SHA-256. */
async function readMonthly(source: MonthlySource, fetchImpl: FetchLike): Promise<MonthFile[]> {
  const allowed = (url: string) => isHttpsHost(url, source.host);
  const [list, sums] = await Promise.all([
    fetchText(source.listUrl, allowed, fetchImpl),
    fetchText(source.sumsUrl, allowed, fetchImpl)
  ]);
  const checksums = new Map<string, string>();
  for (const line of sums.split(/\r?\n/)) {
    const match = /^([0-9a-f]{64})\s+\*?([\w.-]+)$/.exec(line.trim());
    if (match) checksums.set(match[2], match[1]);
  }
  const files = new Map<string, MonthFile>();
  for (const line of list.split(/\r?\n/)) {
    const url = line.trim();
    const month = source.fileUrl.exec(url)?.[1];
    const sha256 = checksums.get(url.slice(url.lastIndexOf("/") + 1));
    // A month without a checksum can't be verified, so it isn't offered.
    if (month && sha256 && !files.has(month)) files.set(month, { month, url, sha256 });
  }
  return [...files.values()].sort((a, b) => b.month.localeCompare(a.month));
}

function isHttpsHost(url: string, host: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname === host;
  } catch {
    return false;
  }
}

/** A small text file, following redirects only to allowed hosts, with a size cap and a timeout. */
async function fetchText(
  url: string,
  isAllowed: (url: string) => boolean,
  fetchImpl: FetchLike
): Promise<string> {
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!isAllowed(current)) throw new Error("it was sent to a server it may not use");
    const response = await fetchImpl(current, { signal, redirect: "manual" });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      current = new URL(location, current).href;
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`the server answered ${response.status}`);
    }
    const length = Number(response.headers.get("content-length"));
    if (length > MAX_LIST_BYTES) {
      await response.body?.cancel();
      throw new Error("the list is larger than expected");
    }
    const text = await response.text();
    if (text.length > MAX_LIST_BYTES) throw new Error("the list is larger than expected");
    return text;
  }
  throw new Error("it was redirected too many times");
}

/** One file an install fetches and imports. */
export type PlannedPart = {
  /** Its name in the database's meta (a catalogue version, or a month). */
  key: string;
  download: DownloadPart;
  /** Games it holds, when its source says (for progress). */
  expectedGames: number | null;
};

export type InstallPlan = {
  /** replace: a new database is built from scratch; append: files are added to the one there. */
  mode: "replace" | "append";
  meta: Omit<StoreMeta, "games" | "players" | "parts" | "indexPlies" | "installedAt" | "updatedAt">;
  parts: PlannedPart[];
};

/**
 * What installing (or updating) `id` takes, from the sources as read: the files to fetch, oldest
 * first, and the database's meta. `importedParts` are the files already in the database (or in a
 * stopped install of it). Throws when nothing offers `id` now.
 */
export function planInstall(
  id: string,
  snapshot: SourceSnapshot,
  importedParts: readonly string[]
): InstallPlan {
  const entry = snapshot.catalog.find((candidate) => candidate.id === id);
  if (entry) {
    return {
      mode: "replace",
      meta: {
        schemaVersion: 1,
        id,
        name: entry.name,
        description: entry.description,
        origin: "catalog",
        version: entry.version,
        sha256: entry.sha256,
        credit: creditOf(entry)
      },
      parts: [
        {
          key: entry.version,
          download: {
            url: catalogAssetUrl(entry),
            sha256: entry.sha256,
            sizeBytes: entry.sizeBytes,
            maxBytes: entry.sizeBytes,
            isAllowedUrl: isAllowedDatabaseUrl
          },
          expectedGames: entry.games
        }
      ]
    };
  }
  const source = MONTHLY_SOURCES.find((candidate) => candidate.id === id);
  const files = source ? snapshot.months.get(id) : undefined;
  if (!source || !files?.length) {
    throw new Error(snapshot.error ?? "This database isn't offered any more.");
  }
  const imported = new Set(importedParts);
  const newest = [...imported, files[0].month].sort().at(-1) ?? files[0].month;
  return {
    mode: "append",
    meta: {
      schemaVersion: 1,
      id,
      name: source.name,
      description: source.description,
      origin: "monthly",
      version: newest,
      sha256: null,
      credit: source.credit
    },
    parts: files
      .filter((file) => !imported.has(file.month))
      .reverse()
      .map((file) => ({
        key: file.month,
        download: {
          url: file.url,
          sha256: file.sha256,
          sizeBytes: null,
          maxBytes: source.maxMonthBytes,
          isAllowedUrl: (url) => isHttpsHost(url, source.host)
        },
        expectedGames: null
      }))
  };
}
