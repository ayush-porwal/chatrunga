import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { zstdCompressSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DATABASE_CATALOG_URL } from "@chaturanga/shared/schemas/database-catalog";
import type { GameDatabaseProgress } from "@chaturanga/shared/types/game-databases";

/** The next rename onto a `.sqlite` file fails (promoting a new copy) when set. */
const renames = vi.hoisted(() => ({ failNextDatabase: false }));
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    rename: async (from: string, to: string) => {
      if (renames.failNextDatabase && to.endsWith(".sqlite")) {
        renames.failNextDatabase = false;
        throw new Error("rename failed");
      }
      return actual.rename(from, to);
    }
  };
});
import { runImportJob } from "./import-job";
import { closeAllReaders } from "./readers";
import { createGameDatabaseService } from "./service";
import { planInstall, readSources } from "./sources";

const game = (white: string, black: string, moves: string, result = "1-0") =>
  `[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n\n${moves} ${result}\n\n`;
const pack = (pgn: string) => Buffer.from(zstdCompressSync(Buffer.from(pgn)));
const sha = (data: Buffer) => createHash("sha256").update(data).digest("hex");

const ASSET = pack(game("Carlsen", "Anand", "1. e4 e5") + game("Anand", "Carlsen", "1. d4 d5"));
const ASSET_V2 = pack(game("Ding", "Gukesh", "1. c4 e5"));
const MONTHS: Record<string, Buffer> = {
  "2026-09": pack(game("Firouzja", "So", "1. e4 c5")),
  "2026-10": pack(game("Caruana", "Nepo", "1. Nf3 d5") + game("So", "Firouzja", "1. e4 e6"))
};
const BROADCAST = "https://database.lichess.org/broadcast/";
const monthUrl = (month: string) => `${BROADCAST}lichess_db_broadcast_${month}.pgn.zst`;

function catalogEntry(data: Buffer, version: string) {
  return {
    id: "elite",
    kind: "games",
    name: "Elite",
    description: "Strong games.",
    version,
    updatedAt: "2026-11-01",
    asset: "elite.pgn.zst",
    format: "pgn.zst",
    sizeBytes: data.length,
    games: 2,
    players: 2,
    sha256: sha(data),
    source: { name: "Source", url: "https://example.org" },
    licence: { name: "CC BY-NC 4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/" },
    attribution: "Games from Source"
  };
}

/** The catalogue (with entries the app must skip), its asset, and Lichess's monthly files. */
function remote(
  options: {
    asset?: Buffer;
    version?: string;
    months?: string[];
    /** The catalogue answers this status instead. */
    catalogStatus?: number;
    /** The asset's bytes as served (a tampered file). */
    served?: string;
  } = {}
) {
  const asset = options.asset ?? ASSET;
  const months = options.months ?? ["2026-10", "2026-09"];
  const requested: string[] = [];
  const fetchImpl = async (url: string) => {
    requested.push(url);
    if (url === DATABASE_CATALOG_URL && options.catalogStatus)
      return new Response("down", { status: options.catalogStatus });
    if (url === DATABASE_CATALOG_URL) {
      return Response.json({
        schemaVersion: 1,
        databases: [
          catalogEntry(asset, options.version ?? "2026.11"),
          { ...catalogEntry(asset, "1"), id: "puzzles", asset: "puzzles.pgn.zst", kind: "puzzles" },
          { ...catalogEntry(asset, "1"), id: "broken", asset: "broken.pgn.zst", sha256: "nope" }
        ]
      });
    }
    if (url.endsWith("/elite.pgn.zst"))
      return new Response(options.served ?? new Uint8Array(asset));
    if (url === `${BROADCAST}list.txt`) {
      return new Response(
        [
          ...months.map(monthUrl),
          "https://evil.example/lichess_db_broadcast_2026-08.pgn.zst",
          `${BROADCAST}lichess_db_broadcast_2026-13.pgn.zst`
        ].join("\n")
      );
    }
    if (url === `${BROADCAST}sha256sums.txt`) {
      return new Response(
        Object.entries(MONTHS)
          .map(([month, data]) => `${sha(data)}  lichess_db_broadcast_${month}.pgn.zst`)
          .join("\n")
      );
    }
    const month = /broadcast_(\d{4}-\d{2})\.pgn\.zst$/.exec(url)?.[1];
    if (month && Object.hasOwn(MONTHS, month)) return new Response(new Uint8Array(MONTHS[month]));
    return new Response("missing", { status: 404 });
  };
  return { fetchImpl, requested };
}

let dir = "";
/** Removes the test's scratch folder (and anything else a test left running). */
function cleanup(): void {
  renames.failNextDatabase = false;
  closeAllReaders();
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
}

function service(fetchImpl: (url: string) => Promise<Response>) {
  dir ||= mkdtempSync(join(tmpdir(), "game-dbs-"));
  return createGameDatabaseService({
    dir,
    fetchImpl,
    runner: (job, onProgress) => runImportJob(job, onProgress)
  });
}

describe("readSources", () => {
  afterEach(cleanup);

  it("offers the catalogue's valid game databases and the monthly sources' verified months", async () => {
    const snapshot = await readSources(remote().fetchImpl);
    expect(snapshot.error).toBeNull();
    expect(snapshot.offers.map((offer) => [offer.id, offer.origin, offer.version])).toStrictEqual([
      ["elite", "catalog", "2026.11"],
      ["lichess-broadcasts", "monthly", "2026-10"]
    ]);
    expect(snapshot.months.get("lichess-broadcasts")?.map((file) => file.month)).toStrictEqual([
      "2026-10",
      "2026-09"
    ]);
    // An update only fetches the months not imported yet, oldest first.
    expect(
      planInstall("lichess-broadcasts", snapshot, ["2026-09"]).parts.map((part) => part.key)
    ).toStrictEqual(["2026-10"]);
  });

  it("still offers what it could read when a source fails", async () => {
    const snapshot = await readSources(remote({ catalogStatus: 503 }).fetchImpl);
    expect(snapshot.error).toMatch(/catalogue.*503/);
    expect(snapshot.offers.map((offer) => offer.id)).toStrictEqual(["lichess-broadcasts"]);
  });
});

describe("the game database service", () => {
  afterEach(cleanup);

  it("installs a catalogue database, then replaces it when a new version is published", async () => {
    const progress: GameDatabaseProgress[] = [];
    const first = service(remote().fetchImpl);
    const installed = await first.install("elite", (event) => progress.push(event));
    expect(installed).toMatchObject({
      id: "elite",
      origin: "catalog",
      version: "2026.11",
      games: 2
    });
    expect(installed?.credit.attribution).toBe("Games from Source");
    expect(progress.map((event) => event.state)).toStrictEqual(
      expect.arrayContaining(["downloading", "importing", "completed"])
    );
    expect(await first.installed()).toHaveLength(1);
    // The download is gone once imported.
    expect(existsSync(join(dir, "downloads", "elite"))).toBe(false);

    const second = service(remote({ asset: ASSET_V2, version: "2026.12" }).fetchImpl);
    const updated = await second.install("elite", () => undefined);
    expect(updated).toMatchObject({ version: "2026.12", games: 1 });
    expect(readdirSync(dir).filter((name) => name.endsWith(".sqlite"))).toStrictEqual([
      "elite.sqlite"
    ]);

    await second.remove("elite");
    expect(await second.installed()).toStrictEqual([]);
  });

  it("keeps the installed copy when the new one can't take its place", async () => {
    await service(remote().fetchImpl).install("elite", () => undefined);
    const update = service(remote({ asset: ASSET_V2, version: "2026.12" }).fetchImpl);
    renames.failNextDatabase = true;
    await expect(update.install("elite", () => undefined)).rejects.toThrow(/rename failed/);
    expect(await update.installed()).toMatchObject([{ id: "elite", version: "2026.11" }]);
  });

  it("an install asked for during a removal waits for it, then installs afresh", async () => {
    const databases = service(remote().fetchImpl);
    await databases.install("elite", () => undefined);
    const removal = databases.remove("elite");
    const reinstall = databases.install("elite", () => undefined);
    await removal;
    await expect(reinstall).resolves.toMatchObject({ id: "elite", games: 2 });
    expect(await databases.installed()).toMatchObject([{ id: "elite" }]);
  });

  it("installs every month of a monthly source, and an update adds only the new ones", async () => {
    const before = remote({ months: ["2026-09"] });
    const installed = await service(before.fetchImpl).install(
      "lichess-broadcasts",
      () => undefined
    );
    expect(installed).toMatchObject({ version: "2026-09", games: 1, origin: "monthly" });

    const after = remote();
    const updated = await service(after.fetchImpl).install("lichess-broadcasts", () => undefined);
    expect(updated).toMatchObject({ version: "2026-10", games: 3 });
    expect(after.requested).toContain(monthUrl("2026-10"));
    expect(after.requested).not.toContain(monthUrl("2026-09"));
  });

  it("stops when cancelled, keeping the installed copy, and reports a bad file as failed", async () => {
    const running = service(remote().fetchImpl);
    const progress: GameDatabaseProgress[] = [];
    const install = running.install("elite", (event) => progress.push(event));
    running.cancel("elite");
    await expect(install).resolves.toBeNull();
    expect(progress.at(-1)?.state).toBe("cancelled");

    // The right size, the wrong bytes.
    const failing = service(remote({ served: "x".repeat(ASSET.length) }).fetchImpl);
    const failures: GameDatabaseProgress[] = [];
    await expect(failing.install("elite", (event) => failures.push(event))).rejects.toThrow(
      /checksum/
    );
    expect(failures.at(-1)).toMatchObject({ state: "failed" });
    expect(await failing.installed()).toStrictEqual([]);
  });
});
