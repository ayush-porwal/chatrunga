#!/usr/bin/env node
// Filters a PGN into one of the app's downloadable databases (docs/databases.md). Streams, so a
// multi-gigabyte source never sits in memory: games are split line by line and written out as they
// are read.
//
//   node scripts/databases/build-database.mjs [--input source.pgn|-] [--output out.pgn|-] \
//     [--min-elo 2400] [--stats stats.json]
//
// Input and output default to stdin and stdout. `--min-elo N` keeps only games where both WhiteElo
// and BlackElo are whole numbers of at least N (0, the default, keeps every game). Each kept game
// is written as its tag lines, a blank line, its movetext and a blank line, with `\n` line endings
// and no trailing whitespace; tag values, comments, NAGs and clocks are otherwise untouched. A
// header block with no movetext, or movetext with no headers, is dropped. `--stats` writes
// `{ games, players, uncompressedBytes }`: kept games, distinct White/Black names, output bytes.
//
// Bytes are read as latin1, which maps each byte to one character and back, so splitting never
// depends on the source's text encoding. The app reads the output as UTF-8, so a kept game whose
// bytes aren't valid UTF-8 (a legacy single-byte source) is converted from Windows-1252, the
// superset of Latin-1 such files use; a UTF-8 game is written byte for byte.
import { isUtf8 } from "node:buffer";
import { once } from "node:events";
import { createReadStream, createWriteStream, writeFileSync } from "node:fs";
import { finished } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

/** A tag pair line. The value is greedy so an unescaped quote inside it still reads as one tag. */
const TAG_LINE = /^\[([A-Za-z0-9_]+)\s+"(.*)"\]$/;
const LINE_BREAK = /\r\n|\r|\n/;
/** The UTF-8 byte order mark as latin1 characters; concatenated sources can carry one per file. */
const BOM = "\u00ef\u00bb\u00bf";
const RESULTS = new Set(["1-0", "0-1", "1/2-1/2", "*"]);
/** A line longer than this is not PGN: fail rather than grow without bound. */
const MAX_LINE_CHARS = 16 * 1024 * 1024;
/** A game whose movetext outgrows this is dropped (no real game comes near it). */
const MAX_MOVETEXT_CHARS = 8 * 1024 * 1024;
/** Output is written in chunks of about this size. */
const FLUSH_CHARS = 1024 * 1024;

/**
 * Splits a byte (or string) stream into lines on `\r\n`, `\r` or `\n`, yielding each chunk's
 * complete lines as one array. A `\r` at the end of a chunk waits for the next one, which may start
 * with its `\n`.
 */
async function* readLineBatches(source) {
  let rest = "";
  for await (const chunk of source) {
    let text = rest + (Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)).toString("latin1");
    let carry = "";
    if (text.endsWith("\r")) {
      text = text.slice(0, -1);
      carry = "\r";
    }
    const lines = text.split(LINE_BREAK);
    rest = (lines.pop() ?? "") + carry;
    if (rest.length > MAX_LINE_CHARS) {
      throw new Error(`A line is longer than ${MAX_LINE_CHARS} characters; is this a PGN file?`);
    }
    if (lines.length > 0) yield lines;
  }
  if (rest !== "") yield [rest.replace(/\r$/, "")];
}

/**
 * The last movetext token on a line, ignoring `{…}` comments (which may span lines: `inComment`
 * carries that state over), `;` rest-of-line comments and `%` escape lines.
 */
function scanMovetext(line, inComment) {
  if (!inComment && line.startsWith("%")) return { inComment, lastToken: "" };
  let open = inComment;
  let lastToken = "";
  let token = "";
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (open) {
      open = char !== "}";
      continue;
    }
    if (char === ";") break;
    if (char === "{" || char === " " || char === "\t" || char === "(" || char === ")") {
      if (token !== "") lastToken = token;
      token = "";
      open = char === "{";
      if (char === "(" || char === ")") lastToken = char;
      continue;
    }
    token += char;
  }
  return { inComment: open, lastToken: token === "" ? lastToken : token };
}

const unescapeTagValue = (value) => value.replace(/\\(["\\])/g, "$1");

const isComplete = (game) => game.headers.length > 0 && game.moves.length > 0 && !game.oversized;

/**
 * A line-at-a-time game splitter. `push(line)` returns the game that line finished (or null);
 * `end()` returns the last one. A game starts at a tag line that follows anything but another tag
 * line, and ends at the next game's tags or at a result token closing its movetext; text between
 * games is ignored.
 */
export function createGameSplitter() {
  /** between | headers | afterHeaders | moves */
  let state = "between";
  let game = null;
  let inComment = false;

  const take = () => {
    const done = game;
    game = null;
    state = "between";
    return done && isComplete(done) ? done : null;
  };

  const addMoveLine = (line) => {
    if (!game.oversized) {
      game.movetextChars += line.length + 1;
      game.oversized = game.movetextChars > MAX_MOVETEXT_CHARS;
      if (game.oversized) game.moves = [];
      else game.moves.push(line);
    }
    const scan = scanMovetext(line, inComment);
    inComment = scan.inComment;
    return !inComment && RESULTS.has(scan.lastToken) ? take() : null;
  };

  const push = (rawLine) => {
    const line = (rawLine.startsWith(BOM) ? rawLine.slice(BOM.length) : rawLine).trimEnd();
    const trimmed = line.trimStart();
    const tag = TAG_LINE.exec(trimmed);
    if (tag) {
      const done = state === "headers" ? null : take();
      if (!game) {
        game = { headers: [], moves: [], movetextChars: 0, oversized: false };
        inComment = false;
      }
      state = "headers";
      game.headers.push({ name: tag[1], value: unescapeTagValue(tag[2]), line: trimmed });
      return done;
    }
    if (trimmed === "") {
      if (state === "headers") state = "afterHeaders";
      return null;
    }
    if (state === "between") return null;
    state = "moves";
    return addMoveLine(line);
  };

  return { push, end: take };
}

/** A rating tag's value as a whole number, or null when it is missing or not one. */
export function parseElo(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^\d{1,5}$/.test(trimmed) ? Number(trimmed) : null;
}

const tagValue = (game, name) => game.headers.find((header) => header.name === name)?.value;

function passesMinElo(game, minElo) {
  if (minElo <= 0) return true;
  const white = parseElo(tagValue(game, "WhiteElo"));
  const black = parseElo(tagValue(game, "BlackElo"));
  return white !== null && black !== null && white >= minElo && black >= minElo;
}

const formatGame = (game) =>
  `${game.headers.map((header) => header.line).join("\n")}\n\n${game.moves.join("\n")}\n\n`;

const legacyDecoder = new TextDecoder("windows-1252");

/** A game's text (latin1: one character per byte) as UTF-8 bytes, still one character per byte. */
function asUtf8(text) {
  const bytes = Buffer.from(text, "latin1");
  return isUtf8(bytes) ? text : Buffer.from(legacyDecoder.decode(bytes), "utf8").toString("latin1");
}

/**
 * Streams `source` (an async iterable of byte or string chunks, e.g. a readable stream) through
 * the game splitter and the rating filter into `output` (a writable stream, which is not ended),
 * honouring its backpressure. Resolves to `{ games, players, uncompressedBytes }`.
 */
export async function filterPgnStream(source, output, { minElo = 0 } = {}) {
  const splitter = createGameSplitter();
  const players = new Set();
  let games = 0;
  let uncompressedBytes = 0;
  let pending = "";

  const accept = (game) => {
    if (!game || !passesMinElo(game, minElo)) return;
    games += 1;
    for (const side of ["White", "Black"]) {
      const name = tagValue(game, side)?.trim();
      if (name && name !== "?") players.add(name);
    }
    const text = asUtf8(formatGame(game));
    uncompressedBytes += text.length;
    pending += text;
  };
  const flush = async () => {
    if (pending === "") return;
    const chunk = Buffer.from(pending, "latin1");
    pending = "";
    if (!output.write(chunk)) await once(output, "drain");
  };

  for await (const lines of readLineBatches(source)) {
    for (const line of lines) accept(splitter.push(line));
    if (pending.length >= FLUSH_CHARS) await flush();
  }
  accept(splitter.end());
  await flush();
  return { games, players: players.size, uncompressedBytes };
}

function parseCli(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      input: { type: "string", default: "-" },
      output: { type: "string", default: "-" },
      "min-elo": { type: "string", default: "0" },
      stats: { type: "string" }
    }
  });
  if (!/^\d{1,5}$/.test(values["min-elo"])) {
    throw new Error(`--min-elo must be a whole number, got "${values["min-elo"]}"`);
  }
  return { ...values, minElo: Number(values["min-elo"]) };
}

async function main() {
  const args = parseCli(process.argv.slice(2));
  const source =
    args.input === "-"
      ? process.stdin
      : createReadStream(args.input, { highWaterMark: 1024 * 1024 });
  const output = args.output === "-" ? process.stdout : createWriteStream(args.output);
  const stats = await filterPgnStream(source, output, { minElo: args.minElo });
  if (output !== process.stdout) {
    output.end();
    await finished(output);
  }
  if (args.stats) writeFileSync(args.stats, `${JSON.stringify(stats, null, 2)}\n`);
  console.error(
    `build-database: kept ${stats.games} games, ${stats.players} players, ${stats.uncompressedBytes} bytes`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`build-database: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
