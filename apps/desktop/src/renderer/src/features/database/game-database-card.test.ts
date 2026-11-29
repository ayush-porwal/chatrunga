import { describe, expect, it } from "vitest";
import type {
  GameDatabaseOffer,
  GameDatabaseProgress,
  InstalledGameDatabase
} from "@chaturanga/shared/types/game-databases";
import {
  gameDatabaseAction,
  gameDatabaseFacts,
  gameDatabaseItems,
  gameDatabaseProgressText,
  updateAvailable
} from "./game-database-card";

const credit = {
  sourceName: "Lumbra's Gigabase",
  sourceUrl: "https://lumbrasgigabase.com",
  licenceName: "CC BY-NC 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by-nc/4.0/",
  attribution: "Games from Lumbra's Gigabase"
};

const offer = (overrides: Partial<GameDatabaseOffer> = {}): GameDatabaseOffer => ({
  id: "elite",
  name: "Elite",
  description: "Strong games.",
  origin: "catalog",
  version: "2026.11",
  updatedAt: "2026-11-01",
  sha256: "a".repeat(64),
  downloadBytes: 150 * 1024 * 1024,
  games: 1_234_567,
  players: 45_000,
  credit,
  ...overrides
});

const installed = (overrides: Partial<InstalledGameDatabase> = {}): InstalledGameDatabase => ({
  id: "elite",
  name: "Elite",
  description: "Strong games.",
  origin: "catalog",
  version: "2026.11",
  sha256: "a".repeat(64),
  games: 1_234_567,
  players: 45_000,
  fileSizeBytes: 900 * 1024 * 1024,
  installedAt: 1,
  updatedAt: 1,
  credit,
  ...overrides
});

const progress = (overrides: Partial<GameDatabaseProgress> = {}): GameDatabaseProgress => ({
  databaseId: "elite",
  state: "downloading",
  doneBytes: 0,
  totalBytes: null,
  percent: null,
  games: 0,
  step: null,
  ...overrides
});

const item = (o: GameDatabaseOffer | null, i: InstalledGameDatabase | null) =>
  gameDatabaseItems(o ? [o] : [], i ? [i] : [])[0];

describe("gameDatabaseItems", () => {
  it("pairs offers with what is installed and keeps installed databases no source offers now", () => {
    const items = gameDatabaseItems(
      [offer(), offer({ id: "lichess-broadcasts", name: "Lichess Broadcasts", origin: "monthly" })],
      [installed(), installed({ id: "retired", name: "Retired" })]
    );
    expect(
      items.map((entry) => [entry.id, Boolean(entry.offer), Boolean(entry.installed)])
    ).toStrictEqual([
      ["elite", true, true],
      ["lichess-broadcasts", true, false],
      ["retired", false, true]
    ]);
  });
});

describe("updateAvailable and gameDatabaseAction", () => {
  it("installs, updates when the catalogue's version or file changes, and browses otherwise", () => {
    expect(
      gameDatabaseAction({ item: item(offer(), null), progress: undefined, starting: true })
    ).toStrictEqual({
      kind: "install",
      starting: true
    });
    expect(
      gameDatabaseAction({ item: item(offer(), installed()), progress: undefined, starting: false })
    ).toStrictEqual({ kind: "installed" });
    expect(updateAvailable(item(offer({ version: "2026.12" }), installed()))).toBe(true);
    expect(updateAvailable(item(offer({ sha256: "b".repeat(64) }), installed()))).toBe(true);
    expect(
      gameDatabaseAction({
        item: item(offer({ version: "2026.12" }), installed()),
        progress: undefined,
        starting: false
      })
    ).toStrictEqual({ kind: "update", starting: false });
    expect(
      gameDatabaseAction({ item: item(null, installed()), progress: undefined, starting: false })
    ).toStrictEqual({ kind: "installed" });
  });

  it("offers a monthly source's update only for a newer month", () => {
    const monthly = { origin: "monthly" as const, sha256: null };
    expect(
      updateAvailable(
        item(
          offer({ ...monthly, version: "2026-11" }),
          installed({ ...monthly, version: "2026-10" })
        )
      )
    ).toBe(true);
    expect(
      updateAvailable(
        item(
          offer({ ...monthly, version: "2026-10" }),
          installed({ ...monthly, version: "2026-10" })
        )
      )
    ).toBe(false);
  });

  it("shows a running install, its failure, and the full bar until the new copy lists", () => {
    const running = progress({ state: "importing", games: 1200 });
    expect(
      gameDatabaseAction({ item: item(offer(), null), progress: running, starting: false })
    ).toStrictEqual({
      kind: "progress",
      progress: running
    });
    expect(
      gameDatabaseAction({
        item: item(offer(), null),
        progress: progress({ state: "failed", message: "Checksum mismatch" }),
        starting: false
      })
    ).toStrictEqual({ kind: "failed", message: "Checksum mismatch" });
    const done = progress({ state: "completed", percent: 100 });
    expect(
      gameDatabaseAction({ item: item(offer(), null), progress: done, starting: false }).kind
    ).toBe("progress");
    expect(
      gameDatabaseAction({ item: item(offer(), installed()), progress: done, starting: false }).kind
    ).toBe("installed");
  });
});

describe("gameDatabaseFacts and gameDatabaseProgressText", () => {
  it("lists what the source says before an install and what is on disk after", () => {
    expect(gameDatabaseFacts(item(offer(), null)).map((fact) => fact.label)).toStrictEqual([
      "Games",
      "Players",
      "Download",
      "Version"
    ]);
    expect(
      gameDatabaseFacts(
        item(
          offer({
            origin: "monthly",
            games: null,
            players: null,
            downloadBytes: null,
            version: "2026-10"
          }),
          null
        )
      )
    ).toStrictEqual([{ label: "Up to", value: "2026-10" }]);
    expect(gameDatabaseFacts(item(offer(), installed())).map((fact) => fact.label)).toStrictEqual([
      "Games",
      "Players",
      "On disk",
      "Version"
    ]);
  });

  it("says which file, how far the download is and how many games are in", () => {
    expect(
      gameDatabaseProgressText(
        progress({
          doneBytes: 1024 * 1024,
          totalBytes: 4 * 1024 * 1024,
          step: { index: 3, count: 82 }
        })
      )
    ).toBe("File 3 of 82 · Downloading… 1.0 MB of 4.0 MB");
    expect(gameDatabaseProgressText(progress({ state: "importing", games: 45210 }))).toMatch(
      /^Importing… 45.210 games$/
    );
    expect(gameDatabaseProgressText(progress({ message: "Connecting…" }))).toBe("Connecting…");
  });
});
