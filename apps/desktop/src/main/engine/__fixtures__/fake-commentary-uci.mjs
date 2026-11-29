// Scripted UCI engine for the commentary analysis tests (move-analysis.test.ts): MultiPV lines for
// the positions of 1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5, by FEN (board, side, castling, en
// passant). A bounded `go` prints the position's first MultiPV lines; with `searchmoves` it prints
// one line per searched move instead (from the position's lines or its extra lines), as Stockfish
// does with MultiPV set to their number. Every command received is appended to the file argv[2].
// argv[3] = the engine's name (`id name …`); argv[4] = "crash": the process dies on its first `go`.
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

const log = (line) => appendFileSync(process.argv[2], `${line}\n`);
const out = (line) => process.stdout.write(`${line}\n`);
const name = process.argv[3] ?? "Stockfish";
const crash = process.argv[4] === "crash";

/** Per position: its MultiPV lines, then lines only a `searchmoves` search reports. */
const POSITIONS = {
  // Before 4. Ng5.
  "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -": {
    lines: [
      "cp 35 wdl 200 700 100 pv e1g1 f8c5 d2d3",
      "cp 30 pv d2d3 f8c5 c2c3",
      "cp 20 pv b1c3 f8b4",
      "cp -150 pv c4f7 e8f7 f3g5 f7g8"
    ],
    extra: ["cp 25 pv f3g5 d7d5 e4d5 c6a5", "cp 15 pv c2c3 f6e4"]
  },
  // After 4. Ng5 (Black to move).
  "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq -": {
    lines: [
      "cp -25 wdl 150 600 250 pv d7d5 e4d5 c6a5 c4b5 c7c6",
      "cp -60 pv f8c5 g5f7 c5f2",
      "cp -70 pv c6d4 c2c3"
    ],
    extra: ["cp -250 pv h7h6 g5f7 d8e7 f7h8"]
  },
  // After 4. Ng5 with White to move again (the threat).
  "r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq -": {
    lines: ["cp 450 pv g5f7 d8e7 f7h8 d7d5"],
    extra: []
  }
};

let multipv = 1;
let position = "";

function answerGo(command) {
  if (crash) process.exit(3);
  const scripted = POSITIONS[position] ?? { lines: [], extra: [] };
  const searchMoves = command.includes(" searchmoves ")
    ? command.split(" searchmoves ")[1].trim().split(/\s+/)
    : null;
  const lines = searchMoves
    ? searchMoves.flatMap((move) =>
        [...scripted.lines, ...scripted.extra].filter((line) => line.includes(`pv ${move}`))
      )
    : scripted.lines.slice(0, multipv);
  lines.forEach((line, index) =>
    out(`info depth 30 seldepth 41 multipv ${index + 1} nodes 5000 score ${line}`)
  );
  const best = lines[0]?.split(" pv ")[1]?.split(" ")[0] ?? "0000";
  out(`bestmove ${best}`);
}

createInterface({ input: process.stdin }).on("line", (raw) => {
  const line = raw.trim();
  log(line);
  if (line === "uci") {
    out(`id name ${name}`);
    for (const option of ["Threads", "Hash", "MultiPV"])
      out(`option name ${option} type spin default 1 min 1 max 512`);
    out("option name UCI_ShowWDL type check default false");
    out("uciok");
  } else if (line === "isready") out("readyok");
  else if (line.startsWith("setoption name MultiPV value "))
    multipv = Number(line.split(" ").pop());
  else if (line.startsWith("position fen ")) {
    position = line.slice("position fen ".length).split(" ").slice(0, 4).join(" ");
  } else if (line.startsWith("go")) answerGo(line);
  else if (line === "quit") process.exit(0);
});
