// Scripted UCI engine for EngineManager tests. argv[2] = a log file: one line per process start
// ("spawn"), per command received, per SIGTERM ("sigterm") and per exit ("exit"), so tests can count
// spawns and check what was sent.
// `go infinite` streams info lines until `stop`; any other `go` answers after 30 ms.
// argv[3] = "slow-start": `uciok` only after 10 s (a large network loading); "slow-exit": quit and
// SIGTERM take 300 ms to end the process (a network being freed); "stubborn": both are ignored;
// "lines": `go infinite` streams three lines that fit the position (LINES below, by the moves after
// the start position), and none for a position it doesn't know.
// "review": a bounded `go` (a game review's search) answers with scripted MultiPV lines for the
// position set by `position fen` (REVIEW below: the Blackburne Shilling trap, 1. e4 e5 2. Nf3 Nc6
// 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3#), and `searchmoves` keeps only the
// lines of those moves. "review-unstable": the same with two changes for the verification tests
// (REVIEW_UNSTABLE): 4. Nxe5's loss lands near a severity boundary unless the played move is
// searched alone, and a deeper search of 4... Qg5 (a larger budget than the first `go`) disagrees.
// "review-stuck-check": REVIEW, but a deeper search never answers until `stop` (a check that hangs).
// "review-gated": REVIEW, but a search of a position N plies into the game answers only once the
// file `<argv[2]>.gate` holds a number ≥ N (missing: 0), so a journey releases a running review
// move by move: with the gate at N, moves 1…N finish and move N + 1 is being analysed.
// "puzzles": REVIEW's bounded `go`, with the lines of GAME_PUZZLES below (a game in which White
// misses 4. Qxf7#), for puzzle generation from the user's games.
// "health": REVIEW's bounded `go`, with the lines of HEALTH below (the repertoire health check: at
// the start 1. f3 loses about 18 win-% to 1. e4).
// "stockfish": output shaped like Stockfish 19's. `go infinite` starts with `info string` lines,
// then streams, for each depth, one line per MultiPV of the position's legal moves (seldepth,
// score with a bound now and then, wdl, nodes, nps, hashfull, tbhits, time, pv) and a `currmove`
// progress report (as older releases send). A `position` with an illegal move (castling as the
// king taking its rook, `e1h1`, included) is refused the way Stockfish 19 refuses it: a CRITICAL
// ERROR `info string`, then the process quits (exit 1).
// Its error line is written straight to the pipe and the process ends at once, as a C++ engine's
// do: nothing waits for the line to be read, so the app may learn of the exit first.
// "stockfish-crash": "stockfish", but the process dies without a word during every search (killed,
// as by the system when memory runs out): at the fifth depth of `go infinite`, at once for a
// bounded `go` (an engine game's).
// "deaf-stop": `stop` goes unanswered (no bestmove; the search runs on), as an engine stuck in its
// search; `quit` still ends it.
import { appendFileSync, readFileSync, writeSync } from "node:fs";
import { createInterface } from "node:readline";

const log = (line) => appendFileSync(process.argv[2], `${line}\n`);
const out = (line) => process.stdout.write(`${line}\n`);
/** Writes an engine's last line straight to the pipe and quits (exit 1) at once. */
const quitWith = (line) => {
  writeSync(1, `${line}\n`);
  process.exit(1);
};
const crash = () => process.kill(process.pid, "SIGKILL");
let timer = null;
let depth = 0;
/** The moves of the last `position` command (after `moves`). */
let positionMoves = "";
/** "lines" mode: the three lines for each position, by its moves from the start position. */
const LINES = {
  "": ["e2e4 e7e5 g1f3", "d2d4 d7d5", "g1f3 g8f6"],
  e2e4: ["e7e5 g1f3", "c7c5 g1f3", "e7e6 d2d4"],
  "e2e4 e7e5": ["g1f3 b8c6", "f1c4 g8f6", "b1c3 g8f6"],
  "e2e4 e7e5 g1f3": ["b8c6 f1b5", "g8f6 f3e5", "d7d6 d2d4"],
  "e2e4 e7e5 g1f3 b8c6": ["f1b5 a7a6", "f1c4 f8c5", "d2d4 e5d4"],
  "e2e4 e7e5 g1f3 b8c6 f1c4": ["g8f6 d2d3", "f8c5 c2c3", "f8e7 d2d4"],
  "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6": ["d2d3 f8c5", "f3g5 d7d5", "b1c3 f8c5"]
};
/** Scripted review lines by FEN (board, side, castling, en passant): `score … pv …` per MultiPV line. */
const REVIEW = {
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -": {
    lines: ["cp 30 pv e2e4 e7e5", "cp 25 pv d2d4 d7d5", "cp 20 pv g1f3 d7d5"]
  },
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -": {
    lines: ["cp -30 pv e7e5 g1f3", "cp -35 pv c7c5 g1f3", "cp -40 pv e7e6 d2d4"]
  },
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -": {
    lines: ["cp 35 pv g1f3 b8c6", "cp 30 pv f1c4 g8f6", "cp 25 pv b1c3 g8f6"]
  },
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -": {
    lines: ["cp -35 pv b8c6 f1b5", "cp -40 pv g8f6 f3e5", "cp -45 pv d7d6 d2d4"]
  },
  "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -": {
    lines: ["cp 40 pv f1b5 a7a6", "cp 30 pv f1c4 f8c5", "cp 30 pv d2d4 e5d4"]
  },
  "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -": {
    lines: ["cp -20 pv g8f6 d2d3", "cp -30 pv f8c5 c2c3", "cp -120 pv c6d4 f3d4"]
  },
  "r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq -": {
    lines: ["cp 120 pv f3d4 e5d4", "cp 100 pv c2c3 d4f3", "cp 80 pv e1g1 g8f6"]
  },
  "r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq -": {
    lines: ["cp 250 pv d8g5 e5f7 g5g2", "cp 40 pv d8e7 e5f3", "cp 0 pv d4c2 e1f1"]
  },
  "r1b1kbnr/pppp1ppp/8/4N1q1/2BnP3/8/PPPP1PPP/RNBQK2R w KQkq -": {
    lines: ["cp -120 pv c4f7 e8e7", "cp -160 pv e5g4 d7d5", "cp -200 pv d2d4 g5g2"]
  },
  "r1b1kbnr/pppp1Npp/8/6q1/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq -": {
    lines: ["cp 500 pv g5g2 h1f1 g2e4", "cp 430 pv d4c2 e1f1", "cp 300 pv g8f6 f7h8"]
  },
  "r1b1kbnr/pppp1Npp/8/8/2BnP3/8/PPPP1PqP/RNBQK2R w KQkq -": {
    lines: ["cp -500 pv h1f1 g2e4", "cp -550 pv d1f3 d4f3", "cp -900 pv f7h8 g2h1"]
  },
  "r1b1kbnr/pppp1Npp/8/8/2BnP3/8/PPPP1PqP/RNBQKR2 b Qkq -": {
    lines: ["mate 2 pv g2e4 c4e2 d4f3", "cp 400 pv d4f3 d1f3"]
  },
  "r1b1kbnr/pppp1Npp/8/8/2Bnq3/8/PPPP1P1P/RNBQKR2 w Qkq -": {
    lines: ["cp -800 pv d1e2 e4e2", "mate -1 pv c4e2 d4f3"]
  },
  "r1b1kbnr/pppp1Npp/8/8/3nq3/8/PPPPBP1P/RNBQKR2 b Qkq -": { lines: ["mate 1 pv d4f3"] }
};
/** "review-unstable": what differs from REVIEW (`deeper`: a deeper search's lines; `only`: a lone move's). */
const REVIEW_UNSTABLE = {
  "r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq -": {
    lines: ["cp 50 pv d8g5 e5f7 g5g2", "cp -100 pv d8e7 e5f3", "cp -150 pv d4c2 e1f1"],
    deeper: ["cp 60 pv d8e7 e5f3", "cp 40 pv d8g5 e5f7 g5g2"]
  },
  "r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq -": {
    lines: ["cp 120 pv f3d4 e5d4", "cp 100 pv c2c3 d4f3", "cp 80 pv e1g1 g8f6"],
    only: { f3e5: "cp -30 pv f3e5 d8g5" }
  }
};
/**
 * "puzzles": the lines of 1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6?? 4. d3?? Nxh5. White's 4. d3 misses
 * Qxf7# (a mistake, after a chance Black gave): one puzzle. Black's 3... Nf6 is a mistake too, but
 * its best move isn't clear-cut (g6 and Qe7 are as good), so it makes none.
 */
const GAME_PUZZLES = {
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -": { lines: ["cp 30 pv e2e4 e7e5"] },
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -": { lines: ["cp -30 pv e7e5 g1f3"] },
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -": { lines: ["cp 35 pv f1c4 b8c6"] },
  "rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq -": { lines: ["cp -35 pv b8c6 d1h5"] },
  "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq -": {
    lines: ["cp 40 pv d1h5 g8f6"]
  },
  "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq -": {
    lines: ["cp -40 pv g7g6 h5f3", "cp -60 pv d8e7 g1f3", "cp -80 pv d8f6 b1c3"]
  },
  "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq -": {
    lines: ["mate 1 pv h5f7", "cp -60 pv h5e2 f8c5", "cp -900 pv d2d3 f6h5"]
  },
  "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/3P4/PPP2PPP/RNB1K1NR b KQkq -": {
    lines: ["cp 900 pv f6h5 g1f3"]
  },
  "r1bqkb1r/pppp1ppp/2n5/4p2n/2B1P3/3P4/PPP2PPP/RNB1K1NR w KQkq -": {
    lines: ["cp -900 pv g1f3 d7d6"]
  }
};
const mode = process.argv[3];
/** "stockfish" modes: chessops, to play the `position` moves and list the legal ones. */
const chess =
  mode === "stockfish" || mode === "stockfish-crash"
    ? {
        ...(await import("chessops/chess")),
        ...(await import("chessops/fen")),
        ...(await import("chessops/util"))
      }
    : null;
/** "stockfish" modes: the position set by the last `position` command, and the MultiPV asked for. */
let stockfishPosition = null;
let stockfishMultipv = 1;

/**
 * Plays a `position` command as Stockfish does: a move that isn't one of the position's legal
 * moves in standard UCI (castling is the king's two-square move) gets its CRITICAL ERROR line,
 * and the process quits.
 */
function stockfishPositionFor(line) {
  const [setup, moves = ""] = line.slice("position ".length).split(" moves ");
  const fen = setup === "startpos" ? chess.INITIAL_FEN : setup.replace(/^fen /, "");
  const position = chess.Chess.fromSetup(chess.parseFen(fen).unwrap()).unwrap();
  for (const uci of moves.split(" ").filter(Boolean)) {
    const move = chess.parseUci(uci);
    const target = move && position.board.get(move.to);
    const kingOntoRook = target?.role === "rook" && position.board.get(move.from)?.role === "king";
    if (!move || kingOntoRook || !position.isLegal(move))
      quitWith(
        `info string CRITICAL ERROR: Command \`${line}\` failed. Reason: Illegal move: ${uci}`
      );
    position.play(move);
  }
  return position;
}

/**
 * The position's legal moves in standard UCI, castling as the king's two-square move (chessops
 * lists it as the king taking its rook).
 */
function legalUcis(position) {
  const ucis = [];
  for (const [from, dests] of position.allDests()) {
    for (const to of dests) {
      const target = position.board.get(to);
      const castling = target?.role === "rook" && target.color === position.turn;
      const kingTo = castling ? (to > from ? from + 2 : from - 2) : to;
      const promotion =
        position.board.get(from)?.role === "pawn" && (to >> 3 === 0 || to >> 3 === 7) ? "q" : "";
      ucis.push(`${chess.makeSquare(from)}${chess.makeSquare(kingTo)}${promotion}`);
    }
  }
  return ucis.sort();
}

/** One depth of a Stockfish-shaped search: a line per MultiPV, then a `currmove` progress report. */
function stockfishDepth(moves) {
  const nodes = depth * 4096;
  moves.slice(0, stockfishMultipv).forEach((move, index) => {
    const bound = depth % 4 === 0 && index === 0 ? " lowerbound" : "";
    out(
      `info depth ${depth} seldepth ${depth + 4} multipv ${index + 1} score cp ${35 - index * 20}${bound} ` +
        `wdl 120 840 40 nodes ${nodes} nps 1048576 hashfull ${Math.min(depth, 1000)} tbhits 0 ` +
        `time ${depth * 5} pv ${move}`
    );
  });
  if (moves[0]) out(`info depth ${depth + 1} currmove ${moves[0]} currmovenumber 1`);
}
/** "health": the start position's two best lines, and 1. f3 searched alone (`searchmoves`). */
const HEALTH = {
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -": {
    lines: ["cp 80 pv e2e4 e7e5", "cp 70 pv d2d4 d7d5"],
    only: { f2f3: "cp -120 pv f2f3 e7e5" }
  }
};
const review =
  mode === "review" || mode === "review-stuck-check" || mode === "review-gated"
    ? REVIEW
    : mode === "review-unstable"
      ? { ...REVIEW, ...REVIEW_UNSTABLE }
      : mode === "puzzles"
        ? GAME_PUZZLES
        : mode === "health"
          ? HEALTH
          : null;
/** "review-stuck-check": a deeper search is hanging (it answers `stop` with a bestmove). */
let stuck = false;
/** The FEN of the last `position fen` command. */
let positionFen = "";
/** The first bounded search's budget (`movetime` / `depth` / `nodes`): a larger one is "deeper". */
let baseBudget = null;

/** "review-gated": the plies the gate file lets searches reach. */
function gatePly() {
  try {
    return Number(readFileSync(`${process.argv[2]}.gate`, "utf8")) || 0;
  } catch {
    return 0;
  }
}
/** "review-gated": the search waiting for its gate (cleared by `stop`). */
let gated = null;

/** The first move of a scripted `score … pv …` line. */
const firstMove = (line) => line.split(" pv ")[1]?.split(" ")[0];

/**
 * The scripted lines a bounded `go` gets: the deeper ones for a larger budget than the first, and
 * with `searchmoves` only those moves' lines (or their `only` lines when none is scripted).
 */
function reviewLines(entry, deeper, go) {
  const lines = (deeper && entry?.deeper) || entry?.lines || [];
  const only = go.match(/ searchmoves (.+)$/)?.[1].split(" ") ?? null;
  if (!only) return lines;
  const kept = lines.filter((line) => only.includes(firstMove(line)));
  if (kept.length || !entry?.only) return kept;
  return only.flatMap((move) => (entry.only[move] ? [entry.only[move]] : []));
}

/** Answers a bounded `go` with the scripted lines of the current position. */
function answerReview(go) {
  const entry = review[positionFen.split(" ").slice(0, 4).join(" ")];
  const budget = Number(go.match(/\b(?:movetime|depth|nodes) (\d+)/)?.[1] ?? 0);
  baseBudget ??= budget;
  if (mode === "review-stuck-check" && budget > baseBudget) {
    stuck = true;
    return;
  }
  const lines = reviewLines(entry, budget > baseBudget, go);
  lines.forEach((line, index) =>
    out(`info depth 12 seldepth 14 multipv ${index + 1} nodes 1000 score ${line}`)
  );
  out(`bestmove ${(lines[0] && firstMove(lines[0])) ?? "0000"}`);
}
log("spawn");
log(`pid ${process.pid}`);
// "exit" is logged as the process goes (quit or kill), so tests can tell it has ended.
process.on("exit", () => log("exit"));
const quit = () => {
  if (mode === "slow-exit") setTimeout(() => process.exit(0), 300);
  else if (mode !== "stubborn") process.exit(0);
};
process.on("SIGTERM", () => {
  log("sigterm");
  quit();
});

/** Keeps what later commands need: the position (its moves and FEN) and the MultiPV count. */
function trackState(line) {
  if (line.startsWith("position ")) positionMoves = line.split(" moves ")[1] ?? "";
  if (line.startsWith("position ") && chess) stockfishPosition = stockfishPositionFor(line);
  if (line.startsWith("setoption name MultiPV value "))
    stockfishMultipv = Number(line.slice("setoption name MultiPV value ".length));
  if (line.startsWith("position fen "))
    positionFen = line.slice("position fen ".length).split(" moves ")[0];
}

function answerUci() {
  out("id name Fake live");
  for (const name of ["Threads", "Hash", "MultiPV"])
    out(`option name ${name} type spin default 1 min 1 max 512`);
  if (mode === "slow-start") setTimeout(() => out("uciok"), 10_000);
  else out("uciok");
}

/** "stockfish": `go infinite` streams Stockfish-shaped depths of the position's legal moves. */
function stockfishSearch() {
  depth = 0;
  out("info string Available processors: 0-7");
  out("info string Using 1 thread");
  out("info string NNUE evaluation using nn-fake.nnue (1MiB, (1, 1, 1, 1, 1))");
  const moves = stockfishPosition ? legalUcis(stockfishPosition) : [];
  timer = setInterval(() => {
    depth += 1;
    if (mode === "stockfish-crash" && depth === 5) crash();
    stockfishDepth(moves);
  }, 5);
}

/** `go infinite`: one line per depth ("lines": the position's scripted lines) until `stop`. */
function infiniteSearch() {
  depth = 0;
  const lines = mode === "lines" ? (LINES[positionMoves] ?? []) : null;
  timer = setInterval(() => {
    depth += 1;
    if (!lines) out(`info depth ${depth} multipv 1 score cp 20 nodes ${depth * 100} pv e2e4 e7e5`);
    else if (!lines.length) out(`info depth ${depth} multipv 1 score cp 0 nodes ${depth * 100}`);
    lines?.forEach((pv, index) =>
      out(
        `info depth ${depth} multipv ${index + 1} score cp ${30 - index * 25} nodes ${depth * 100} pv ${pv}`
      )
    );
  }, 5);
}

/** "review-gated": answers once the gate file lets searches reach this position's ply. */
function gatedReview(go) {
  const [, side, , , , fullmove] = positionFen.split(" ");
  const ply = (Number(fullmove) - 1) * 2 + (side === "b" ? 1 : 0);
  gated = setInterval(() => {
    if (gatePly() < ply) return;
    clearInterval(gated);
    gated = null;
    answerReview(go);
  }, 20);
}

/** Any other bounded `go`: one line and its bestmove after 30 ms. */
function boundedSearch() {
  timer = setTimeout(() => {
    timer = null;
    out("info depth 5 multipv 1 score cp 30 pv g1f3");
    out("bestmove g1f3");
  }, 30);
}

function answerGo(go) {
  if (go === "go infinite" && chess) stockfishSearch();
  else if (mode === "stockfish-crash") crash();
  else if (go === "go infinite") infiniteSearch();
  else if (mode === "review-gated") gatedReview(go);
  else if (review) answerReview(go);
  else boundedSearch();
}

/** `stop` ends a waiting gated search, a hanging check, or a running search, with a bestmove. */
function answerStop() {
  if (gated) {
    clearInterval(gated);
    gated = null;
    out("bestmove 0000");
  } else if (stuck) {
    stuck = false;
    out("bestmove 0000");
  } else if (timer) {
    clearInterval(timer);
    clearTimeout(timer);
    timer = null;
    out("bestmove e2e4");
  }
}

createInterface({ input: process.stdin }).on("line", (raw) => {
  const line = raw.trim();
  log(line);
  trackState(line);
  if (line === "uci") answerUci();
  else if (line === "isready") out("readyok");
  else if (line.startsWith("go")) answerGo(line);
  else if (line === "stop" && mode !== "deaf-stop") answerStop();
  else if (line === "quit") quit();
});
