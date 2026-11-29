import { describe, expect, it } from "vitest";
import {
  DATABASE_CATALOG_URL,
  catalogAssetUrl,
  isAllowedDatabaseUrl,
  parseDatabaseCatalog
} from "./database-catalog";

const entry = {
  id: "lumbras-elite-2400",
  kind: "games",
  name: "Lumbra's Gigabase · Elite 2400+",
  description: "Over-the-board games where both players are rated 2400 or more.",
  version: "2026.11",
  updatedAt: "2026-11-29",
  asset: "lumbras-elite-2400.pgn.zst",
  format: "pgn.zst",
  sizeBytes: 123_456_789,
  uncompressedBytes: 987_654_321,
  games: 1_234_567,
  players: 45_678,
  sha256: "a".repeat(64),
  source: { name: "Lumbra's Gigabase", url: "https://lumbrasgigabase.com" },
  licence: { name: "CC BY-NC 4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/" },
  attribution: "Games from Lumbra's Gigabase (lumbrasgigabase.com), CC BY-NC 4.0"
};

describe("parseDatabaseCatalog", () => {
  it("reads every valid entry and skips bad ones, unknown kinds and repeated ids", () => {
    const catalog = parseDatabaseCatalog({
      schemaVersion: 1,
      databases: [
        entry,
        { ...entry, id: "openings", asset: "openings.pgn.zst", kind: "openings" },
        { ...entry, id: "bad-sha", asset: "bad-sha.pgn.zst", sha256: "xyz" },
        {
          ...entry,
          id: "plain-http",
          asset: "plain-http.pgn.zst",
          source: { name: "S", url: "http://x.org" }
        },
        { ...entry, id: "wrong-asset", asset: "other.pgn.zst" },
        { ...entry, name: "A second copy" },
        "not an entry"
      ]
    });
    expect(catalog.databases).toStrictEqual([entry]);
  });

  it("refuses a document that isn't a catalogue of this version", () => {
    expect(() => parseDatabaseCatalog({ databases: [] })).toThrow(/schemaVersion/);
    expect(() => parseDatabaseCatalog({ schemaVersion: 2, databases: [] })).toThrow(/version 2/);
    expect(() => parseDatabaseCatalog("<html>")).toThrow(/object/);
  });
});

describe("database URLs", () => {
  it("point at the databases release and only allow GitHub's https hosts", () => {
    expect(DATABASE_CATALOG_URL).toBe(
      "https://github.com/ayush-porwal/chatrunga/releases/download/databases/catalog.json"
    );
    expect(catalogAssetUrl(entry)).toBe(
      "https://github.com/ayush-porwal/chatrunga/releases/download/databases/lumbras-elite-2400.pgn.zst"
    );
    expect(isAllowedDatabaseUrl(catalogAssetUrl(entry))).toBe(true);
    expect(isAllowedDatabaseUrl("https://objects.githubusercontent.com/x")).toBe(true);
    expect(isAllowedDatabaseUrl("http://github.com/x")).toBe(false);
    expect(isAllowedDatabaseUrl("https://example.com/x")).toBe(false);
    expect(isAllowedDatabaseUrl("not a url")).toBe(false);
  });
});
