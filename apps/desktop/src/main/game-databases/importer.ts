/**
 * Imports a PGN stream into a game database (store.ts): each game's headers and main-line moves,
 * its players, and its first plies into the opening index. Games of other variants, and games
 * whose opening moves aren't legal, are skipped. The caller wraps one import in a transaction, so
 * a stopped import leaves nothing behind.
 */
import type { DatabaseSync, StatementSync } from "node:sqlite";
import { Chess } from "chessops/chess";
import { makeUci } from "chessops/util";
import { parseSan } from "chessops/san";
import type { Game, PgnNodeData } from "chessops/pgn";
import { createPgnGameSplitter } from "@chaturanga/shared/chess/pgn-game-splitter";
import { positionHash } from "./position-hash";

/** Opening-index counts gathered in memory between flushes (openings repeat a lot). */
const FLUSH_EVERY_GAMES = 20_000;
/** Longest stored game; anything longer is cut there (no real game comes close). */
const MAX_PLIES = 1_000;
const MAX_HEADER = 200;

export type ImportProgress = { games: number; bytes: number };

type Counts = { white: number; draws: number; black: number; ratingSum: number; rated: number };

type Statements = {
  game: StatementSync;
  player: StatementSync;
  position: StatementSync;
};

/** Reads `chunks` (PGN text bytes) into `db`; `onProgress` hears now and then how far it got. */
export async function importPgn(
  db: DatabaseSync,
  chunks: AsyncIterable<Uint8Array>,
  options: {
    indexPlies: number;
    onProgress?: (progress: ImportProgress) => void;
  }
): Promise<{ games: number }> {
  const statements: Statements = {
    game: db.prepare(
      `INSERT INTO games (white, black, white_elo, black_elo, result, date, event, site, round, eco, fen, moves)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ),
    player: db.prepare("INSERT OR IGNORE INTO players (name) VALUES (?)"),
    position: db.prepare(
      `INSERT INTO positions (key, move, white, draws, black, rating_sum, rated)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(key, move) DO UPDATE SET
         white = white + excluded.white,
         draws = draws + excluded.draws,
         black = black + excluded.black,
         rating_sum = rating_sum + excluded.rating_sum,
         rated = rated + excluded.rated`
    )
  };
  const pending = new Map<string, Counts>();
  let games = 0;
  let bytes = 0;
  const flush = () => {
    for (const [entry, counts] of pending) {
      const split = entry.indexOf(":");
      statements.position.run(
        Number(entry.slice(0, split)),
        entry.slice(split + 1),
        counts.white,
        counts.draws,
        counts.black,
        counts.ratingSum,
        counts.rated
      );
    }
    pending.clear();
  };
  const splitter = createPgnGameSplitter((game) => {
    if (storeGame(game, statements, pending, options.indexPlies)) games += 1;
    if (games > 0 && games % FLUSH_EVERY_GAMES === 0 && pending.size) flush();
  });
  const decoder = new TextDecoder();
  let lastReport = 0;
  for await (const chunk of chunks) {
    bytes += chunk.byteLength;
    splitter.write(decoder.decode(chunk, { stream: true }));
    if (games - lastReport >= 1_000) {
      lastReport = games;
      options.onProgress?.({ games, bytes });
    }
  }
  splitter.write(decoder.decode());
  splitter.end();
  flush();
  options.onProgress?.({ games, bytes });
  return { games };
}

/** Stores one game (and indexes its opening); false when it is skipped. */
function storeGame(
  game: Game<PgnNodeData>,
  statements: Statements,
  pending: Map<string, Counts>,
  indexPlies: number
): boolean {
  const header = (name: string) => {
    const value = game.headers.get(name)?.trim();
    return value && value !== "?" ? value.slice(0, MAX_HEADER) : null;
  };
  const variant = header("Variant")?.toLowerCase();
  if (variant && variant !== "standard" && variant !== "chess") return false;
  const fen = header("FEN");
  const sans: string[] = [];
  for (const node of game.moves.mainline()) {
    if (sans.length >= MAX_PLIES) break;
    sans.push(node.san);
  }
  if (!sans.length) return false;
  const result = normalResult(header("Result"));
  const whiteElo = elo(header("WhiteElo"));
  const blackElo = elo(header("BlackElo"));
  // The opening is checked (and indexed) only for games from the starting position.
  if (!fen && !indexOpening({ sans, result, elos: [whiteElo, blackElo] }, pending, indexPlies))
    return false;
  const white = header("White") ?? "?";
  const black = header("Black") ?? "?";
  statements.game.run(
    white,
    black,
    whiteElo,
    blackElo,
    result,
    header("Date"),
    header("Event"),
    header("Site"),
    header("Round"),
    header("ECO"),
    fen,
    sans.join(" ")
  );
  if (white !== "?") statements.player.run(white);
  if (black !== "?") statements.player.run(black);
  return true;
}

/**
 * Plays the game's first plies, adding each position and move to the pending counts (finished
 * games only). False when one of those moves isn't legal: the game is skipped.
 */
function indexOpening(
  {
    sans,
    result,
    elos
  }: { sans: readonly string[]; result: string; elos: [number | null, number | null] },
  pending: Map<string, Counts>,
  indexPlies: number
): boolean {
  const position = Chess.default();
  const outcome = result === "1-0" ? 0 : result === "0-1" ? 2 : result === "1/2-1/2" ? 1 : null;
  const keys: string[] = [];
  for (let ply = 0; ply < Math.min(indexPlies, sans.length); ply += 1) {
    const move = parseSan(position, sans[ply]);
    if (!move) return false;
    keys.push(`${positionHash(position)}:${makeUci(move)}`);
    position.play(move);
  }
  if (outcome === null) return true;
  keys.forEach((entry, ply) => {
    const counts = pending.get(entry) ?? { white: 0, draws: 0, black: 0, ratingSum: 0, rated: 0 };
    if (outcome === 0) counts.white += 1;
    else if (outcome === 1) counts.draws += 1;
    else counts.black += 1;
    const rating = ply % 2 === 0 ? elos[0] : elos[1];
    if (rating !== null) {
      counts.ratingSum += rating;
      counts.rated += 1;
    }
    pending.set(entry, counts);
  });
  return true;
}

function normalResult(value: string | null): string {
  return value === "1-0" || value === "0-1" || value === "1/2-1/2" ? value : "*";
}

function elo(value: string | null): number | null {
  if (!value || !/^\d{1,4}$/.test(value)) return null;
  const rating = Number(value);
  return rating > 0 && rating <= 3500 ? rating : null;
}
