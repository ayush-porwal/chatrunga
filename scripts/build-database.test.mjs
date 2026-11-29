import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { test } from "node:test";
import { createGameSplitter, filterPgnStream, parseElo } from "./databases/build-database.mjs";
import { entryProblems, mergeCatalogEntry } from "./databases/update-catalog.mjs";

// The app's own catalogue schema: whatever update-catalog writes must read back through it.
const { parseDatabaseCatalog } = await import("../packages/shared/src/schemas/database-catalog.ts");

const game = ({ white = "Carlsen, Magnus", black = "Caruana, Fabiano", whiteElo, blackElo }) =>
  [
    '[Event "Test"]',
    `[White "${white}"]`,
    `[Black "${black}"]`,
    ...(whiteElo === undefined ? [] : [`[WhiteElo "${whiteElo}"]`]),
    ...(blackElo === undefined ? [] : [`[BlackElo "${blackElo}"]`]),
    '[Result "1-0"]',
    "",
    "1. e4 e5 2. Nf3 { [%clk 0:59:58] } Nc6 $1 3. Bb5 1-0",
    ""
  ].join("\n");

/** Runs `chunks` through the filter; resolves to the output text and the stats. */
async function run(chunks, options) {
  const parts = [];
  const output = new Writable({
    write(chunk, _encoding, done) {
      parts.push(chunk);
      done();
    }
  });
  const stats = await filterPgnStream(chunks, output, options);
  return { text: Buffer.concat(parts).toString("utf8"), stats };
}

const whites = (text) => [...text.matchAll(/^\[White "(.*)"\]$/gm)].map((match) => match[1]);

test("parses ratings as whole numbers only", () => {
  assert.equal(parseElo("2450"), 2450);
  assert.equal(parseElo(" 2450 "), 2450);
  assert.equal(parseElo("0"), 0);
  for (const invalid of ["", "?", "-", "24x0", "2450.5", undefined]) {
    assert.equal(parseElo(invalid), null, String(invalid));
  }
});

test("a minimum rating keeps games where both players reach it", async () => {
  const pgn = [
    game({ white: "Both", whiteElo: 2400, blackElo: 2650 }),
    game({ white: "WhiteLow", whiteElo: 2399, blackElo: 2700 }),
    game({ white: "BlackLow", whiteElo: 2700, blackElo: 2100 }),
    game({ white: "Missing", whiteElo: 2500 }),
    game({ white: "Unknown", whiteElo: "?", blackElo: 2500 }),
    game({ white: "Dash", whiteElo: 2500, blackElo: "-" }),
    game({ white: "Empty", whiteElo: "", blackElo: 2500 }),
    game({ white: "Zero", whiteElo: 0, blackElo: 2500 })
  ].join("\n");
  const { text, stats } = await run([pgn], { minElo: 2400 });
  assert.deepEqual(whites(text), ["Both"]);
  assert.equal(stats.games, 1);
});

test("without a minimum every game is kept, rated or not", async () => {
  const pgn = [
    game({ white: "Rated", whiteElo: 1200, blackElo: 1300 }),
    game({ white: "Unrated" }),
    game({ white: "Unknown", whiteElo: "?", blackElo: "?" })
  ].join("\n");
  const { text, stats } = await run([pgn], { minElo: 0 });
  assert.deepEqual(whites(text), ["Rated", "Unrated", "Unknown"]);
  assert.equal(stats.games, 3);
});

test("counts kept games, distinct players and output bytes", async () => {
  const pgn = [
    game({ white: "Anand", black: "Kramnik" }),
    game({ white: "Kramnik", black: "Anand" }),
    game({ white: " Anand ", black: "anand" }),
    game({ white: "?", black: "" }),
    game({ white: "Tal, Mikhail", black: "Ljubojević, Ljubomir" })
  ].join("\n");
  const { text, stats } = await run([pgn]);
  // Anand (trimmed), Kramnik, anand (case kept), Tal, Ljubojević; "?" and "" are not players.
  assert.equal(stats.players, 5);
  assert.equal(stats.games, 5);
  assert.equal(stats.uncompressedBytes, Buffer.byteLength(text, "utf8"));
});

test("writes each game as tags, a blank line, movetext and a blank line", async () => {
  const pgn =
    '﻿[Event "A"]\r\n[White "X"]   \r\n\r\n\r\n1. e4 {a\r\ncomment} e5   \r\n2. Nf3 1-0\r\n' +
    '\r\n\r\n\r\n[Event "B"]\r[White "Y"]\r\r1. d4 d5 *\r';
  const { text } = await run([pgn]);
  assert.equal(
    text,
    '[Event "A"]\n[White "X"]\n\n1. e4 {a\ncomment} e5\n2. Nf3 1-0\n\n' +
      '[Event "B"]\n[White "Y"]\n\n1. d4 d5 *\n\n'
  );
});

test("a byte order mark on a later concatenated file doesn't hide its first game", async () => {
  const pgn = `${game({ white: "First" })}\n﻿${game({ white: "Second" })}`;
  const { text } = await run([pgn]);
  assert.equal(text, `${game({ white: "First" })}\n${game({ white: "Second" })}\n`);
});

test("games split across stream chunks, CRLF pairs included, read the same as whole", async () => {
  const pgn = [game({ white: "Ivanchuk" }), game({ white: "Topalov" }), game({ white: "Leko" })]
    .join("\n")
    .replace(/\n/g, "\r\n");
  const whole = await run([pgn]);
  const bytes = Buffer.from(pgn);
  for (const size of [1, 2, 3, 7, 64]) {
    const chunks = [];
    for (let start = 0; start < bytes.length; start += size) {
      chunks.push(bytes.subarray(start, start + size));
    }
    const split = await run(chunks);
    assert.equal(split.text, whole.text, `chunks of ${size}`);
    assert.deepEqual(split.stats, whole.stats);
  }
  assert.deepEqual(whites(whole.text), ["Ivanchuk", "Topalov", "Leko"]);
});

test("drops stray text, header-only blocks and movetext without headers", async () => {
  const pgn = [
    "Downloaded from somewhere. Enjoy!",
    "",
    '[Event "No moves"]',
    '[White "Ghost"]',
    "",
    game({ white: "Real" }),
    "Some trailing notes after the result.",
    "",
    "1. e4 e5 *",
    "",
    game({ white: "Also real" })
  ].join("\n");
  const { text, stats } = await run([pgn]);
  assert.deepEqual(whites(text), ["Real", "Also real"]);
  assert.equal(stats.games, 2);
  assert.doesNotMatch(text, /trailing notes|somewhere/);
});

test("a result inside a comment doesn't end the game", () => {
  const splitter = createGameSplitter();
  const lines = ['[Event "C"]', "", "1. e4 { 1-0 was expected", "here } e5 2. Nf3 *"];
  const finished = lines.map((line) => splitter.push(line)).filter(Boolean);
  assert.equal(finished.length, 1);
  assert.deepEqual(finished[0].moves, ["1. e4 { 1-0 was expected", "here } e5 2. Nf3 *"]);
  assert.equal(splitter.end(), null);
});

test("writes every game as UTF-8, whatever its source's text encoding", async () => {
  // "Ljubojević" in UTF-8 comes out byte for byte; "Müller" in Latin-1 comes out in UTF-8.
  const pgn = Buffer.concat([
    Buffer.from(game({ white: "Ljubojević" })),
    Buffer.from(game({ white: "Müller" }), "latin1")
  ]);
  const parts = [];
  const output = new Writable({
    write(chunk, _encoding, done) {
      parts.push(chunk);
      done();
    }
  });
  const stats = await filterPgnStream([pgn], output);
  const out = Buffer.concat(parts);
  assert.ok(out.includes(Buffer.from('[White "Ljubojević"]')));
  assert.ok(out.includes(Buffer.from('[White "Müller"]')));
  assert.ok(!out.includes(Buffer.from('[White "Müller"]', "latin1")));
  assert.equal(stats.uncompressedBytes, out.length);
});

const entry = (overrides = {}) => ({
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
  players: 54_321,
  sha256: "a".repeat(64),
  source: { name: "Lumbra's Gigabase", url: "https://lumbrasgigabase.com" },
  licence: { name: "CC BY-NC 4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/" },
  attribution: "Games from Lumbra's Gigabase (lumbrasgigabase.com), CC BY-NC 4.0",
  ...overrides
});

test("a missing catalogue starts a new one the app reads", () => {
  const catalog = mergeCatalogEntry(null, entry());
  assert.deepEqual(catalog, { schemaVersion: 1, databases: [entry()] });
  assert.deepEqual(parseDatabaseCatalog(catalog).databases, [entry()]);
});

test("republishing an id replaces its entry in place; a new id is appended", () => {
  const other = { id: "other", untouched: true };
  const later = { id: "later", untouched: true };
  const catalog = { schemaVersion: 1, databases: [other, entry(), later] };
  const replaced = mergeCatalogEntry(catalog, entry({ version: "2026.12", games: 9 }));
  assert.deepEqual(replaced.databases, [other, entry({ version: "2026.12", games: 9 }), later]);

  const added = mergeCatalogEntry(
    replaced,
    entry({ id: "lumbras-all", asset: "lumbras-all.pgn.zst" })
  );
  assert.deepEqual(
    added.databases.map((database) => database.id),
    ["other", "lumbras-elite-2400", "later", "lumbras-all"]
  );
  // The input catalogue isn't changed.
  assert.equal(catalog.databases[1].version, "2026.11");
});

test("optional counts may be left out", () => {
  const { players: _players, uncompressedBytes: _bytes, ...minimal } = entry();
  assert.deepEqual(entryProblems(minimal), []);
  assert.equal(parseDatabaseCatalog(mergeCatalogEntry(null, minimal)).databases.length, 1);
});

test("an entry the app's schema would skip is refused", () => {
  const invalid = [
    entry({ sha256: "A".repeat(64) }),
    entry({ sha256: "abc" }),
    entry({ source: { name: "Lumbra", url: "http://lumbrasgigabase.com" } }),
    entry({ licence: { name: "CC", url: "not a url" } }),
    entry({ asset: "something-else.pgn.zst" }),
    entry({ id: "Bad_Id" }),
    entry({ sizeBytes: 0 }),
    entry({ games: Number.NaN }),
    entry({ updatedAt: "29/11/2026" }),
    entry({ name: "  " }),
    entry({ kind: "openings" })
  ];
  for (const candidate of invalid) {
    assert.throws(() => mergeCatalogEntry(null, candidate), /Invalid catalogue entry/);
    // The app's schema agrees: it would skip the entry.
    assert.deepEqual(
      parseDatabaseCatalog({ schemaVersion: 1, databases: [candidate] }).databases,
      []
    );
  }
});

test("a catalogue of another schema version isn't rewritten", () => {
  assert.throws(
    () => mergeCatalogEntry({ schemaVersion: 2, databases: [] }, entry()),
    /schema version 1/
  );
});
