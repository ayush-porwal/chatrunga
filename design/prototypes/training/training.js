// Training prototype. Trainers come from docs/planning/lucas-chess-audit.md (the six bets and the P1
// items) and roadmap-2027.md (Q3 · Training depth). One trainer runs end to end: Play like a grandmaster,
// on the Opera game (opera.js holds a Stockfish eval for every legal White move, so any guess is scored).
(() => {
const { ic } = SHELL;
const C = window.CHESS, OP = window.OPERA;
Object.assign(SHELL.ICONS, {
  crown: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  castle: '<path d="M22 20v-9H2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2Z"/><path d="M18 11V4H6v7"/><path d="M15 22v-4a3 3 0 0 0-3-3a3 3 0 0 0-3 3v4"/><path d="M22 11V9"/><path d="M2 11V9"/><path d="M6 4V2"/><path d="M18 4V2"/><path d="M10 4V2"/><path d="M14 4V2"/>',
  crosshair: '<circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/>',
  "book-open": '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  "calendar-check": '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  "chevrons-up": '<path d="m17 11-5-5-5 5"/><path d="m17 18-5-5-5 5"/>',
  "grid-3x3": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/>',
  "list-checks": '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  shuffle: '<path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-7.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.972a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"/>',
  "eye-off": '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  "rotate-ccw": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  "arrow-up-right": '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
  "arrow-left": '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
});
const P = "../home/pieces/";
const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
// the shell's toast takes a notification object
const note = (title, sub = "", icon = "circle-help") => SHELL.toast({ id: "t" + Date.now(), icon, title, sub, acts: [] });
const fig = (c) => `<img class="fig" src="${P}w${c}.svg" alt="${{ K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight" }[c]} ">`;
const sanHTML = (san) => /^[KQRBN]/.test(san) ? fig(san[0]) + san.slice(1) : san;
const num = (i) => Math.floor(i / 2) + 1; // move number of ply index i (0 = 1.e4)
const signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v);

/* ---------- trainers ----------
   Grouped by what they train. Values and histories are prototype data; the rules, settings and the
   numbers each trainer keeps come from the Lucas Chess audit's mechanics reference. */
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";
const TB = { kqk: ["KQ v K", "8/8/3k4/8/8/8/8/3QK3 w - -"], krk: ["KR v K", "8/8/8/4k3/8/8/8/R3K3 w - -"], kbnk: ["KBN v K", "8/8/8/4k3/8/8/8/2B1K1N1 w - -"], kpk: ["KP v K", "8/8/8/3k4/8/8/4P3/4K3 w - -"], krpkr: ["KRP v KR", "1K1k4/1P6/8/8/8/8/r7/2R5 w - -"], kqkr: ["KQ v KR", "8/8/8/3k4/8/2r5/8/3QK3 w - -"] };
const GM = [["morphy", "Paul Morphy"], ["capablanca", "José Raúl Capablanca"], ["alekhine", "Alexander Alekhine"], ["botvinnik", "Mikhail Botvinnik"], ["tal", "Mikhail Tal"], ["fischer", "Bobby Fischer"], ["karpov", "Anatoly Karpov"], ["kasparov", "Garry Kasparov"], ["anand", "Viswanathan Anand"], ["carlsen", "Magnus Carlsen"]];
const BANDS = [1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000].map((b) => [String(b), `${b}–${b + 99}`]);
const T = {
  gm: { name: "Play like a grandmaster", icon: "crown", run: true,
    rules: "You play the grandmaster's side. The opponent answers from the grandmaster's games that reach the position. Each of your moves is scored in centipawns against the grandmaster's, then the game goes on with the grandmaster's move.",
    fen: OP.moves[OP.start].fen, lm: OP.moves[OP.start - 1].uci, cap: () => `${OP.white} – ${OP.black}, ${OP.event} ${OP.year}, after 3…Bg4`,
    sets: [["gm", "Grandmaster", "menu", GM, "morphy"], ["side", "Your side", "seg", [["w", "White"], ["b", "Black"]], "w"], ["book", "Skip book moves", "sw", null, true], ["reply", "Opponent's replies", "seg", [["games", "From the games"], ["choose", "You choose"]], "games"]],
    value: () => "−87 cp",
    hist: { cols: ["Game", "Found", "Score", "Date"], num: [1, 2], rows: [["Morphy – Paulsen, New York 1857", "21/31", "−164", "12 Dec"], ["Morphy – Anderssen, Paris 1858", "17/26", "−98", "6 Dec"], ["Morphy – Löwenthal, London 1858", "19/24", "−41", "1 Dec"]] } },
  rated: { name: "Real rated games", icon: "users",
    rules: "Guess one side of a real game from a rating band while the other side's real moves are replayed. Each move is checked by the engine against the real player's; the total decides a win (over +50), a draw or a loss (under −50), and your rating moves with the result.",
    fen: "r1bqk2r/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PP1B1PPP/R2QKB1R w KQkq -", cap: () => "A Lichess rapid game from the 1600–1699 band",
    sets: [["src", "Games from", "seg", [["lichess", "Lichess"], ["fide", "FIDE"]], "lichess"], ["band", "Rating band", "menu", BANDS, "1600"], ["time", "Engine check per move", "menu", [["1", "1 s"], ["3", "3 s"], ["5", "5 s"], ["10", "10 s"]], "5"]],
    note: "Only bands within 400 points of your rating are offered.",
    value: () => "1612", viz: "rating",
    hist: { cols: ["Band", "Score", "Result", "Rating"], num: [1, 3], rows: [["1600–1699", "+62", "Win", "+9"], ["1600–1699", "−18", "Draw", "+1"], ["1700–1799", "−71", "Loss", "−6"], ["1500–1599", "+55", "Win", "+7"]] } },
  tb: { name: "Tablebase endgames", icon: "castle", online: true,
    rules: "Win, or hold the draw, against a defender that plays tablebase moves and breaks ties with the move Maia would play at your rating. Help mode shows the tablebase's moves and allows takebacks, but a solve in help mode isn't recorded. Replay shows where you weren't optimal.",
    fen: () => TB[val("tb", "mat")][1], cap: () => `${TB[val("tb", "mat")][0]} · White to win`,
    sets: [["mat", "Material", "menu", Object.entries(TB).map(([k, v]) => [k, v[0]]), "krk"], ["help", "Help mode", "sw", null, false], ["after", "After a solve", "menu", [["stop", "Stop"], ["next", "Next position"], ["min", "Next, only if mated in the fewest moves"]], "next"]],
    value: () => "31/214",
    hist: { cols: ["Material", "Best time", "Moves", "Fewest"], num: [1, 2, 3], rows: [["KQ v K", "0:41", "9", "9"], ["KR v K", "1:58", "19", "16"], ["KP v K", "1:12", "14", "12"]] } },
  mate: { name: "Mate in N", icon: "crosshair",
    rules: "Mate in 1 to 7 against an engine defender, in 5 levels of 10 blocks. A level opens once every block before it is done with no errors.",
    fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq -", cap: () => "Level 1 · mate in 1",
    sets: [["lvl", "Level", "seg", [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]], () => (on("hist") ? "2" : "1"), () => (on("hist") ? 2 : 1)]],
    value: () => "Level 2", viz: "mate" },
  studies: { name: "Endgame studies", icon: "book-open",
    rules: "Classic positions to play out against the engine: basic mates, Lucena and Philidor, Réti and Saavedra, pawn endings from real games, technique positions.",
    fen: "8/8/1KP5/3r4/8/8/8/k7 w - -", cap: () => "Saavedra · White to win",
    sets: [["col", "Collection", "menu", [["mates", "Basic mates"], ["lucena", "Lucena and Philidor"], ["reti", "Réti and Saavedra"], ["pawn", "Pawn endings from games"], ["tech", "Technique"]], "reti"]],
    value: () => "7/40",
    hist: { cols: ["Collection", "Played out"], num: [1], rows: [["Basic mates", "5/6"], ["Lucena and Philidor", "2/4"], ["Réti and Saavedra", "0/3"], ["Pawn endings from games", "0/15"], ["Technique", "0/12"]] } },
  best: { name: "Find the best move", icon: "target",
    rules: "Every candidate move is ranked by the engine. A wrong try costs its rank and is shown on the board; the position ends when you find the best move. Each position gets a grade from 8, best move, down to 1.",
    fen: "2r3k1/p4ppp/1p2p3/8/3P4/1Q3N2/P4PPP/3R2K1 w - -", cap: () => "From your game against pawnstorm · White to move",
    sets: [["set", "Positions", "seg", [["mine", "Your mistakes"], ["masters", "Master games"]], "mine"], ["below", "Repeat only grades below", "menu", [["all", "Every position"], ["8", "8"], ["7", "7"], ["6", "6"], ["5", "5"], ["4", "4"]], "all"]],
    value: () => "5.6",
    hist: { cols: ["Positions", "Done", "Average grade"], num: [1, 2], rows: [["Your mistakes", "84", "5.1"], ["Master games", "36", "6.4"]] } },
  daily: { name: "Daily test", icon: "calendar-check",
    rules: "Five positions a day from master games. You make one move in each; the engine scores it by its loss against every engine line. Your average loss and average time are kept per day.",
    fen: "r2q1rk1/pp1n1ppp/4p3/2b1Pb2/8/4NN2/PP2BPPP/2RQ1RK1 w - -", cap: () => "Today's first position · White to move",
    sets: [["n", "Positions", "menu", [["5", "5"], ["10", "10"], ["20", "20"], ["40", "40"]], "5"], ["t", "Engine time per position", "menu", [["3", "3 s"], ["7", "7 s"], ["15", "15 s"]], "7"]],
    value: null, viz: "daily" },
  ladder: { name: "Maia ladder", icon: "chevrons-up", to: "../play/",
    rules: "Climb Maia's ratings from 600 to 2600, 100 at a time. Win with both colours to go up a rung, lose with both to go down. Games are played in Play.",
    fen: START, cap: () => "Next game · Maia 1500 · you play Black",
    sets: [], value: () => "1500", viz: "ladder" },
  ove: { name: "Opening vs engines", icon: "swords",
    rules: "Play your repertoire lines against a group of similar engines. At move 10 you pass if you lost under 20 centipawns since the line began; otherwise you play it again. Leaving your lines means repeating the game.",
    fen: "rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq -", cap: () => "Sicilian as White · after 5…a6",
    sets: [["rep", "Repertoire", "menu", [["sic", "Sicilian as White"], ["caro", "Caro-Kann as Black"], ["qgd", "Queen's Gambit Declined as Black"]], "sic"], ["lvl", "Level", "menu", [["1", "1 · engines think 0.5 s"], ["2", "2 · 1 s"], ["3", "3 · 2 s"], ["4", "4 · 4 s"], ["5", "5 · 8 s"]], "2"]],
    links: true, value: () => "Level 2",
    hist: { cols: ["Line", "Level", "Result"], num: [1], rows: [["Najdorf, 6.Be3", "2", "Passed · −12 cp"], ["Najdorf, 6.Bg5", "2", "Again · −46 cp"], ["Sveshnikov", "1", "Passed · +8 cp"]] } },
  forcing: { name: "Forcing-moves checklist", icon: "zap",
    rules: "Count every check, then every capture. Decide whether the best move is a check, a capture or a new threat, find it on the board, then click through the engine's line. Positions where you are in check are skipped.",
    fen: "r1b2rk1/pp1nqppp/2p5/4p3/2BP4/2R1PN2/PP3PPP/3Q1RK1 w - -", cap: () => "White to move · count the checks first",
    sets: [["src", "Positions", "seg", [["mine", "Your games"], ["masters", "Master games"]], "mine"]],
    value: () => "46",
    hist: { cols: ["Date", "Positions", "Best move found"], num: [1, 2], rows: [["18 Dec", "10", "7"], ["15 Dec", "10", "6"], ["11 Dec", "10", "4"]] } },
  coords: { name: "Coordinates", icon: "grid-3x3",
    rules: "Click the square that is named. A sprint counts the squares you get in 30 seconds; region blocks pass only when you match your best.",
    fen: "8/8/8/8/8/8/8/8 w - -", hl: ["f5"], cap: () => "Click f5",
    sets: [["mode", "Mode", "seg", [["sprint", "Sprint"], ["blocks", "Region blocks"]], "sprint"], ["side", "Board from", "seg", [["w", "White"], ["b", "Black"]], "w"], ["co", "Show coordinates", "sw", null, false]],
    value: () => "24",
    hist: { cols: ["Mode", "Side", "Best"], num: [2], rows: [["Sprint, 30 s", "White", "24"], ["Sprint, 30 s", "Black", "19"], ["Region blocks", "White", "6/16"]] } },
  allmoves: { name: "Find all moves", icon: "list-checks",
    rules: "Click every legal move in the position, king first and pawns last. 60 levels, each with more legal moves. You can also find the opponent's moves.",
    fen: "4k3/8/8/8/3N4/8/8/4K3 w - -", cap: () => "Level 1 · White to move",
    sets: [["side", "Moves for", "seg", [["me", "Side to move"], ["opp", "Opponent"]], "me"]],
    value: () => "14/60", viz: "levels", levels: [14, 60],
    hist: { cols: ["Level", "Legal moves", "Time"], num: [0, 1, 2], rows: [["14", "22", "0:48"], ["13", "21", "0:51"], ["12", "20", "0:39"]] } },
  knight: { name: "Knight tamer", icon: "route",
    rules: "Take the knight to every square in turn. Variants add forbidden squares: Levitt puts a queen on d4, four pawns guard the centre. Shortest-path hints are optional.",
    fen: "8/8/8/8/3q4/8/8/N7 w - -", cap: () => "Levitt · avoid every square the queen attacks",
    sets: [["v", "Variant", "seg", [["snake", "Snake"], ["levitt", "Levitt"], ["pawns", "Four pawns"]], "levitt"], ["hints", "Shortest-path hints", "sw", null, true]],
    value: () => "1:52",
    hist: { cols: ["Variant", "Best time"], num: [1], rows: [["Snake", "1:52"], ["Levitt", "4:31"], ["Four pawns", "3:05"]] } },
  between: { name: "Moves between positions", icon: "arrow-left-right",
    rules: "See a start and an end position 1 to 10 plies apart and play the missing moves on the board.",
    fen: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -", cap: () => "Level 4 · the start position",
    sets: [], value: () => "4/10", viz: "levels", levels: [4, 10] },
  unscramble: { name: "Unscramble the moves", icon: "shuffle",
    rules: "Put shuffled moves in order between a start and an end position. Each level is one ply longer.",
    fen: "rnbqkb1r/pp2pppp/3p1n2/8/3NP3/8/PPP2PPP/RNBQKB1R w KQkq -", cap: () => "Level 6 · the end position",
    sets: [], value: () => "6", viz: "levels", levels: [6, 20] },
  blind: { name: "Blindfold", icon: "eye-off", to: "../play/",
    rules: "Hide all pieces, yours or your opponent's in any game. The resistance test counts how many moves you last against an engine before you lose more than the budget.",
    fen: "8/8/8/8/8/8/8/8 w - -", cap: () => "All pieces hidden",
    sets: [["hide", "Hide", "seg", [["all", "All"], ["mine", "Yours"], ["opp", "Opponent's"]], "all"], ["budget", "Budget", "menu", [["100", "100 cp"], ["200", "200 cp"], ["300", "300 cp"]], "200"]],
    value: () => "58",
    hist: { cols: ["Engine", "Colour", "Moves lasted"], num: [2], rows: [["Maia 1500", "White", "58"], ["Stockfish 17", "White", "31"], ["Stockfish 17", "Black", "24"]] } },
};
const GROUPS = [["Guess the move", ["gm", "rated"]], ["Endgames", ["tb", "mate", "studies"]], ["Measure progress", ["best", "daily", "ladder"]], ["Openings", ["ove"]], ["Board vision", ["forcing", "coords", "allmoves", "knight", "between", "unscramble", "blind"]]];
const IDS = GROUPS.flatMap((g) => g[1]);
// training that lives in other screens, so the list says where to find it
const ELSEWHERE = [["Coach while you play", "graduation-cap", "../play/", "Play"], ["Puzzles", "puzzle", null, "Puzzles"]];

/* ---------- state ---------- */
const CONDS = [["hist", "Has history"], ["unfinished", "Unfinished session"], ["today", "Daily test taken today"], ["offline", "Offline"]];
const PRESETS = {
  first: { on: [], view: "hub" },
  history: { on: ["hist", "unfinished", "today"], view: "hub" },
  session: { on: ["hist"], view: "session" },
  finished: { on: ["hist"], view: "finished" },
  offline: { on: ["hist", "unfinished", "today", "offline"], view: "hub" },
};
const q = new URLSearchParams(location.search);
const st = { on: new Set(), view: "hub", sel: T[q.get("trainer")] ? q.get("trainer") : store.get("trn-sel", "gm"), vals: {}, conds: false };
if (!T[st.sel]) st.sel = "gm";
const on = (k) => st.on.has(k);
const val = (id, k) => { const s = T[id].sets.find((x) => x[0] === k), d = typeof s[4] === "function" ? s[4]() : s[4]; const v = st.vals[id + "." + k]; return v !== undefined && !(s[5] && +v > s[5]()) ? v : d; };
function applyPreset(p) {
  const pr = PRESETS[p] || PRESETS.history;
  st.on = new Set(pr.on);
  if (pr.view === "session") { st.sel = "gm"; startSession(16); }
  else if (pr.view === "finished") { st.sel = "gm"; startSession(OP.moves.length); }
  else { stopTimers(); st.view = "hub"; }
}

/* ---------- boards ---------- */
const FILES = "abcdefgh";
const xy = (s) => [FILES.indexOf(s[0]) + 0.5, 8 - +s[1] + 0.5];
function arrow(a, b, col, dash) {
  const [x1, y1] = xy(a), [x2, y2] = xy(b), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  const tx = x2 - ux * 0.1, ty = y2 - uy * 0.1, hl = 0.42, hw = 0.23, bx = tx - ux * hl, by = ty - uy * hl, px = -uy, py = ux;
  return `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${col}" stroke-width=".17" stroke-linecap="round"${dash ? ' stroke-dasharray=".3 .22"' : ""}/><polygon points="${tx},${ty} ${bx + px * hw},${by + py * hw} ${bx - px * hw},${by - py * hw}" fill="${col}"/>`;
}
// One renderer for every board on the page. o: lm (uci), sel, dots, hl, arrows, cursor, coords, lift, cls, attrs
function boardHTML(fen, o = {}) {
  const pos = C.parse(fen), lm = o.lm ? [o.lm.slice(0, 2), o.lm.slice(2, 4)] : [];
  let h = "";
  for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) {
    const s = r * 8 + f, n = C.name(s), p = pos.b[s];
    const cls = ["q", (r + f) % 2 ? "l" : "d"];
    if (lm.includes(n) || (o.hl || []).includes(n)) cls.push("lm");
    if (o.sel === n) cls.push("sel");
    if ((o.dots || []).includes(n)) cls.push("dot", ...(p ? ["cap"] : []));
    if (o.cursor === n) cls.push("cur");
    const cr = o.coords && f === 0 ? `<span class="cr" aria-hidden="true">${r + 1}</span>` : "", cf = o.coords && r === 0 ? `<span class="cf" aria-hidden="true">${FILES[f]}</span>` : "";
    const name = o.names ? ` role="img" aria-label="${n}, ${p ? `${C.colorOf(p) === "w" ? "white" : "black"} ${PIECE[p.toUpperCase()]}` : "empty"}${o.sel === n ? ", picked up" : ""}${(o.dots || []).includes(n) ? ", can move here" : ""}"` : "";
    h += `<div class="${cls.join(" ")}" data-sq="${n}"${name}>${p ? `<img src="${P}${p === p.toUpperCase() ? "w" : "b"}${p.toUpperCase()}.svg" alt=""${o.lift === n ? ' class="lift"' : ""}>` : ""}${cr}${cf}</div>`;
  }
  const arr = (o.arrows || []).map(([u, col, dash]) => arrow(u.slice(0, 2), u.slice(2, 4), col, dash)).join("");
  return `<div class="bd ${o.cls || ""}"${o.attrs || ""}>${h}<svg viewBox="0 0 8 8" aria-hidden="true">${arr}</svg></div>`;
}
const PIECE = { K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight", P: "pawn" };

/* ---------- page ---------- */
const main = document.querySelector("main.trn");
const $ = (s) => main.querySelector(s);
let menu = null;

/* hub: the list */
function rowValue(id) {
  const t = T[id];
  if (t.online && on("offline")) return `<span class="off">${ic("cloud-off", 14)}Offline</span>`;
  if (id === "daily") return on("hist") && on("today") ? `<span class="val">38 cp</span>` : `<span class="pill">Due</span>`;
  return on("hist") && t.value ? `<span class="val">${t.value()}</span>` : "";
}
const go = ic("arrow-up-right", 14).replace('class="i"', 'class="i go"');
function listHTML() {
  const g = GROUPS.map(([name, ids], gi) => `<div class="tgrp" role="group" aria-labelledby="tg${gi}"><div class="tgh" role="presentation" id="tg${gi}">${name}</div>${ids.map((id) => {
    const t = T[id], s = id === st.sel, off = t.online && on("offline");
    return `<div class="trow${off ? " dis" : ""}" role="option" id="tr-${id}" data-tr="${id}" aria-selected="${s}" tabindex="${s ? 0 : -1}">${ic(t.icon)}<span class="nm">${t.name}</span>${rowValue(id)}</div>`;
  }).join("")}</div>`).join("");
  const el = `<nav class="tgrp" aria-labelledby="tgx"><h2 id="tgx">In other screens</h2>${ELSEWHERE.map(([name, icon, href, where]) => href
    ? `<a class="trow out" href="${href}">${ic(icon)}<span class="nm">${name}</span><span class="val">${where}</span>${go}</a>`
    : `<button type="button" class="trow out" data-soon="${where}">${ic(icon)}<span class="nm">${name}</span>${go}</button>`).join("")}</nav>`;
  return `<div class="tlist" role="listbox" aria-label="Trainers">${g}</div>${el}`;
}

/* hub: the selected trainer */
// a setting: [key, label, type, options, default, highest open option (levels that are still locked)]
function setRow([k, label, type, opts, def, open], id) {
  const v = val(id, k), key = `${id}.${k}`, top = open ? open() : Infinity;
  let c = "";
  const why = open && opts.some(([o]) => +o > top) ? `${key}-why` : "";
  if (type === "seg") c = `<span class="seg" role="group" aria-label="${label}">${opts.map(([o, t]) => +o > top
    ? `<button type="button" aria-pressed="false" aria-disabled="true" aria-describedby="${why}" class="lockd">${ic("lock", 12)}${t}<span class="sr"> (locked)</span></button>`
    : `<button type="button" aria-pressed="${o === v}" data-set="${key}" data-v="${o}">${t}</button>`).join("")}</span>`;
  if (type === "menu") { const cur = opts.find((o) => o[0] === v)[1]; c = `<button type="button" class="selb" data-menu="${key}" aria-haspopup="menu" aria-label="${label}: ${cur}"><span>${cur}</span>${ic("chevron-down", 14)}</button>`; }
  if (type === "sw") c = `<span class="swhit"><button type="button" class="sw" role="switch" aria-checked="${!!v}" aria-label="${label}" data-sw="${key}"></button></span>`;
  return `<div class="setr"><span class="sl"${type === "sw" ? ' aria-hidden="true"' : ""}>${label}</span>${c}</div>${why ? `<p class="muted why" id="${why}">${label} ${top + 1} and up open once every block before them is done with no errors.</p>` : ""}`;
}
// an empty block: moving contours (patterns.js) behind a small card
const emptyHTML = (title, text) => `<div class="fr" data-pattern="backdrop"><div class="card"><b>${title}</b><p>${text}</p></div></div>`;
// a still dot bar for a known length (levels, moves played); the numbers sit beside it in words
const dotsHTML = (v, max, size = "lg") => `<span data-loader="bar" data-still data-size="${size}" data-value="${v}" data-max="${max}" aria-hidden="true"></span>`;
function vizHTML(t) {
  const H = on("hist");
  if (t.viz === "mate") {
    const lv = ["Mate in 1", "Mate in 2", "Mate in 3", "Mate in 4–5", "Mate in 6–7"];
    const state = (l, b) => !H ? (l === 0 ? "" : "lock") : l === 0 ? "ok" : l === 1 ? (b < 3 ? "ok" : b === 3 ? "err" : "") : "lock";
    const cells = lv.map((name, l) => `<span class="lv">${name}</span>${Array.from({ length: 10 }, (_, b) => `<i class="${state(l, b)}"></i>`).join("")}`).join("");
    return `<div class="blk"><h3>Blocks</h3><div class="mgrid" role="img" aria-label="${H ? "Level 1 done; level 2: blocks 1 to 3 done with no errors, block 4 has errors; levels 3 to 5 locked" : "Level 1 open; levels 2 to 5 locked"}">${cells}</div><div class="legend"><span><i class="ok"></i>No errors</span><span><i class="err"></i>Errors, play again</span><span><i></i>Open</span><span><i class="lock"></i>Locked</span></div></div>`;
  }
  if (t.viz === "ladder") {
    const cur = H ? 1500 : 1200, from = 1100;
    const rungs = Array.from({ length: 21 }, (_, k) => 600 + k * 100).map((r, k) => `<i style="--k:${k}" class="${r === cur ? "now" : H && r >= from && r < cur ? "done" : ""}"></i>`).join("");
    return `<div class="blk"><h3>Rungs <span class="sub">now Maia ${cur}</span></h3><div class="ladder" role="img" aria-label="Maia ladder from 600 to 2600, now at ${cur}">${rungs}</div><div class="lticks"><span>600</span><span>1100</span><span>1600</span><span>2100</span><span>2600</span></div>
      <div class="rung"><span><i class="sd w"></i>${H ? "Won as White" : "White: to play"}</span><span><i class="sd b"></i>Black: to play</span></div></div>`;
  }
  if (t.viz === "daily") {
    if (!H) return `<div class="blk"><h3>Average loss</h3>${emptyHTML("No tests yet", "Each day's average loss shows up here once you take a test.")}</div>`;
    // the days you took the test; flipped round the average, so a better day (less loss) sits above the line
    const v = [52, 47, 44, 61, 39, 42, 35, 40, 48, 33, 41, ...(on("today") ? [38] : [])], avg = Math.round(v.reduce((a, x) => a + x, 0) / v.length);
    return `<div class="blk"><h3>Average loss <span class="sub">last ${v.length} tests</span></h3><div class="dg" data-pattern="dither" data-evals="${v.join(",")}" data-base="${avg}" data-flip${on("today") ? ` data-cursor="${v.length - 1}"` : ""} role="img" aria-label="Average centipawn loss over your last ${v.length} tests, from 52 down to ${v[v.length - 1]}; your average is ${avg}"></div><div class="baxis"><span>7 Dec</span><span>${on("today") ? "Today" : "Yesterday"}</span></div>
      <p class="muted" style="margin-top:8px">Above the line: less loss than your ${avg} cp average.${on("today") ? " Today: 38 cp, 41 s a position." : ""}</p></div>`;
  }
  if (t.viz === "rating") {
    if (!H) return "";
    const r = [1600, 1596, 1593, 1601, 1608, 1602, 1603, 1612];
    return `<div class="blk"><h3>Rating <span class="sub">last ${r.length - 1} games</span></h3><div class="dg" data-pattern="dither" data-evals="${r.join(",")}" data-base="1600" data-cursor="${r.length - 1}" role="img" aria-label="Rating over your last ${r.length - 1} games, from 1600 to 1612"></div><div class="baxis"><span>20 Nov</span><span>Today</span></div><p class="muted" style="margin-top:8px">Above the line: higher than the 1600 you started at.</p></div>`;
  }
  if (t.viz === "levels") {
    const [l, n] = t.levels, at = H ? l : 1;
    return `<div class="blk"><h3>Level ${at} <span class="sub">of ${n}</span></h3><div class="prog" role="progressbar" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${at}" aria-label="Level">${dotsHTML(at, n)}</div></div>`;
  }
  return "";
}
function histHTML(t) {
  if (!t.hist) return "";
  if (!on("hist")) return `<div class="blk"><h3>History</h3>${emptyHTML("No sessions yet", "Each session you finish shows up here with its score.")}</div>`;
  const { cols, rows, num: nc = [] } = t.hist;
  const tone = (s) => /^\+/.test(s) ? "pos" : /^−/.test(s) ? "neg" : "";
  return `<div class="blk"><h3>History</h3><table class="tbl"><thead><tr>${cols.map((c, i) => `<th scope="col"${nc.includes(i) ? ' class="n"' : ""}>${c}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td class="${nc.includes(i) ? "n " + tone(c) : ""}" title="${c}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
const resumable = () => st.sel === "gm" && on("unfinished") && on("hist");
function detailHTML() {
  const id = st.sel, t = T[id], off = t.online && on("offline"), resume = resumable();
  const fen = typeof t.fen === "function" ? t.fen() : t.fen;
  // only Play like a grandmaster runs; the others say so where you start them
  const preview = !t.run && !t.to ? `<span class="where">Not in the prototype yet: settings and history only.</span>` : "";
  const acts = resume ? `<button type="button" class="btn lg" data-start>${ic("plus")}New game</button><button type="button" class="btn pri lg" data-resume>${ic("play", 14)}Resume</button>`
    : `<button type="button" class="btn pri lg" data-start${off ? ' aria-disabled="true"' : ""}>${ic(t.to ? "arrow-up-right" : "play", 14)}${t.to ? "Start in Play" : "Start"}</button>`;
  const notes = (off ? `<div class="note">${ic("cloud-off")}<span class="tx"><b>You're offline.</b> This trainer uses the Lichess tablebase; it works again when you reconnect.<span class="wait" data-loader="sweep" data-size="xs" data-label="Waiting for a connection" data-key="trn-offline"></span></span></div>` : "")
    + (t.note ? `<p class="muted">${t.note}</p>` : "");
  const res = resume ? `<div class="resume">${boardHTML(OP.moves[16].fen, { lm: OP.moves[15].uci, attrs: ' aria-hidden="true"' })}<span class="txt2"><b>${OP.white} – ${OP.black}</b><span>Stopped at move 9 · 5 of ${TOTAL} moves guessed</span></span></div>` : "";
  const links = t.links ? `<p class="muted">Lines come from your <a class="lnk2" href="../repertoire/">repertoire</a>; look up any position in the <a class="lnk2" href="../openings/">opening explorer</a>.</p>` : "";
  return `<header class="dhead"><span class="lead">${ic(t.icon, 18)}</span><span class="ttl"><h2 id="dh">${t.name}</h2>${preview}</span><span class="acts2">${acts}</span></header>
    <div class="dbody">
      <div class="pv">${boardHTML(fen, { lm: t.lm, hl: t.hl, coords: id === "coords" ? val("coords", "co") : false, attrs: ` role="img" aria-label="${t.cap()}"` })}<span class="cap2" aria-hidden="true">${t.cap()}</span></div>
      <div class="info">
        <p class="rules">${t.rules}</p>${notes}${res}${links}
        ${t.sets.length ? `<div class="blk"><h3>Settings</h3><div class="sets">${t.sets.map((s) => setRow(s, id)).join("")}</div></div>` : ""}
        ${vizHTML(t)}${histHTML(t)}
      </div>
    </div>`;
}
function paintHub() {
  main.innerHTML = `<div class="hub"><div class="lcol">${listHTML()}</div><section class="tdet" aria-labelledby="dh">${detailHTML()}</section></div>`;
  fitHub();
}
function paintDetail() {
  const d = $(".tdet"); if (!d) return;
  d.innerHTML = detailHTML();
  main.querySelectorAll("[data-tr]").forEach((r) => { const s = r.dataset.tr === st.sel; r.setAttribute("aria-selected", s); r.tabIndex = s ? 0 : -1; });
  fitHub();
}
// the list takes 30% (280–380 px); the preview board takes what the info column leaves (it keeps
// at least 380 px). Under 200 px the board goes away rather than squeezing the settings.
function fitHub() {
  const hub = $(".hub"); if (!hub) return;
  hub.style.setProperty("--lw", (parseFloat(main.style.getPropertyValue("--trn-lw")) || Math.max(280, Math.min(380, Math.round(main.clientWidth * 0.3)))) + "px");
  const b = $(".dbody"); if (!b) return;
  b.classList.remove("noboard");
  const W = b.clientWidth - 24 - 32 - 380, H = b.clientHeight - 24 - 24 - 28;
  const size = Math.floor(Math.min(W, H, 640) / 8) * 8;
  b.classList.toggle("noboard", size < 200);
  main.style.setProperty("--pbs", Math.max(200, size) + "px");
}

/* ---------- the session: Play like a grandmaster ---------- */
const S = { i: OP.start, log: [], phase: "guess", sel: null, dots: [], cursor: "e1", shown: null, timers: [], arrows: [] };
const TOTAL = (OP.moves.length - OP.start + 1) >> 1;
function stopTimers() { S.timers.forEach(clearTimeout); S.timers = []; }
const later = (fn, ms) => S.timers.push(setTimeout(fn, ms));
// prototype data: the guesses a session in progress, or a finished one, already has
const PRE = { 6: "d4e5", 8: "g2f3", 10: "f1c4", 12: "f3b3", 14: "b3b7", 16: "c1g5", 18: "g5f6", 20: "c4b5", 22: "e1c1", 24: "d1d5", 26: "c1b1", 28: "b5d7", 30: "b3b8", 32: "d1d8" };
// score = your move's eval minus Morphy's, from Stockfish (opera.js), held to ±500 so one move can't swamp the game
function scoreOf(i, u) {
  const ev = OP.evals[i] || {}, master = ev[OP.moves[i].uci];
  const mine = ev[u] ?? Math.min(...Object.values(ev)) - 50;
  return Math.max(-500, Math.min(500, mine - master));
}
function logGuess(i, u) {
  const pos = C.parse(OP.moves[i].fen), m = C.legal(pos).find((x) => C.uci(x) === u);
  S.log.push({ i, uci: u, san: C.san(pos, m), delta: scoreOf(i, u), hit: u === OP.moves[i].uci });
}
function startSession(at = OP.start) {
  stopTimers();
  st.view = "session"; S.log = []; S.sel = null; S.dots = []; S.arrows = []; S.lift = null;
  for (let i = OP.start; i < at && i < OP.moves.length; i += 2) logGuess(i, PRE[i]);
  S.i = Math.min(at, OP.moves.length);
  S.phase = S.i >= OP.moves.length ? "done" : "guess";
  S.shown = S.phase === "done" ? { fen: OP.final, lm: OP.moves[OP.moves.length - 1].uci } : { fen: OP.moves[S.i].fen, lm: OP.moves[S.i - 1].uci };
  S.cursor = "e1";
}
const totals = () => ({ score: S.log.reduce((a, g) => a + g.delta, 0), hit: S.log.filter((g) => g.hit).length, n: S.log.length });
function promptHTML() {
  const i = S.i, mv = OP.moves[i], last = S.log[S.log.length - 1];
  if (S.phase === "guess") return `<b>Your move</b><span>Find Morphy's move ${num(i)} on the board.</span>`;
  if (S.phase === "check") return `<b><span class="dots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>Checking ${num(i)}.${sanHTML(S.pending)}</b><span>Against Morphy's move</span>`;
  if (S.phase === "reveal") return `<b>Morphy played ${num(i)}.${sanHTML(mv.san)}</b><span>${last.hit ? "You found it." : `You played ${num(i)}.${sanHTML(last.san)}, ${signed(last.delta)} cp`}</span>`;
  const worst = S.log.reduce((a, g) => (g.delta < a.delta ? g : a), S.log[0]);
  return `<b>Morphy mates with 17.${sanHTML("Rd8#")}</b><span>${worst && worst.delta < 0 ? `Furthest from Morphy: ${num(worst.i)}.${sanHTML(worst.san)}, ${signed(worst.delta)} cp` : "Every move as good as Morphy's."}</span>`;
}
// the prompt as words, for the status region (the prompt itself is repainted)
function promptText() {
  const i = S.i, mv = OP.moves[i], last = S.log[S.log.length - 1];
  if (S.phase === "guess") return `Your move. Find Morphy's move ${num(i)} on the board.`;
  if (S.phase === "check") return `Checking ${num(i)}.${S.pending} against Morphy's move.`;
  if (S.phase === "reveal") return `Morphy played ${num(i)}.${mv.san}. ${last.hit ? "You found it." : `You played ${num(i)}.${last.san}, ${signed(last.delta)} centipawns.`}`;
  return "Morphy mates with 17.Rd8#. Game over.";
}
function scoreCell(g) {
  if (g.hit) return `<span class="hit">${ic("check", 12)}Found</span>`;
  return `<span class="${g.delta >= 0 ? "pos" : g.delta > -50 ? "" : g.delta > -150 ? "warn" : "neg"}">${signed(g.delta)}</span>`;
}
function logHTML() {
  const rows = S.log.map((g) => {
    const reply = OP.moves[g.i + 1];
    return `<tr><td class="no">${num(g.i)}.</td><td class="${g.hit ? "" : "miss"}">${sanHTML(g.san)}</td><td>${sanHTML(OP.moves[g.i].san)}</td><td class="rep">${reply ? "…" + sanHTML(reply.san) : ""}</td><td class="sc">${scoreCell(g)}</td></tr>`;
  });
  if (S.phase === "guess" || S.phase === "check") rows.push(`<tr class="cur"><td class="no">${num(S.i)}.</td><td class="wait">${S.phase === "check" ? sanHTML(S.pending) : "…"}</td><td class="wait">?</td><td></td><td class="sc"></td></tr>`);
  return `<table><caption class="sr2">Your moves against Morphy's</caption><thead><tr><th class="no" scope="col">Move</th><th scope="col">You</th><th scope="col">Morphy</th><th scope="col">Reply</th><th class="sc" scope="col">Score</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
}
function sessionBoardOpts() {
  const locked = S.phase !== "guess";
  return { lm: S.shown.lm, sel: S.sel, dots: S.dots, arrows: S.arrows, coords: true, cursor: S.kb && !locked ? S.cursor : null, lift: S.lift,
    cls: "main" + (locked ? " locked" : ""),
    names: true, attrs: ` tabindex="0" role="application" aria-roledescription="chess board" aria-label="Board, White at the bottom. ${locked ? "Wait for the next move." : "Your move. Arrow keys choose a square; Enter picks up and puts down a piece."}"` };
}
function paintSession() {
  const t = totals(), done = S.phase === "done", focused = !!document.activeElement?.closest?.(".bd.main");
  main.innerHTML = `<div class="sess">
    <section class="scol" aria-label="Board"><div class="bdhost">${boardHTML(S.shown.fen, sessionBoardOpts())}</div></section>
    <aside class="spanel" aria-label="Session">
      <div class="ghead">
        <h2 class="gtop"><span>Play like a grandmaster</span></h2>
        <div class="gpl"><span class="gp"><i class="sd w" aria-hidden="true"></i><b>${OP.white}</b><span class="you">You</span>${done ? `<span class="res"><span class="sr">Result </span>${OP.result}</span>` : ""}</span><span class="gp"><i class="sd b" aria-hidden="true"></i><b>${OP.black}</b></span></div>
        <p class="gmeta">${OP.event} ${OP.year} · <a href="../openings/" title="Open in the opening explorer">${OP.eco} ${OP.opening}</a></p>
      </div>
      <div class="prompt">${promptHTML()}</div>
      <dl class="stats"><div><dt>Score, cp</dt><dd class="${t.score > 0 ? "pos" : t.score < 0 ? "neg" : ""}">${signed(t.score) || "0"}</dd></div><div><dt>Found</dt><dd>${t.hit}/${t.n}</dd></div>${done ? `<div><dt>Per move</dt><dd class="${t.score < 0 ? "neg" : ""}">${signed(Math.round(t.score / Math.max(1, t.n))) || "0"}</dd></div>` : `<div><dt>Moves left</dt><dd>${TOTAL - t.n}</dd></div>`}</dl>
      <div class="sprog">${dotsHTML(t.n, TOTAL)}</div>
      ${S.phase === "reveal" && !S.log[S.log.length - 1].hit ? `<div class="key" aria-hidden="true"><span><i></i>Morphy</span><span><i class="y"></i>You</span></div>` : ""}
      <div class="slog">${logHTML()}</div>
      <div class="sfoot">${done
        ? `<button type="button" class="ib" data-leave aria-label="Back to trainers" title="Back to trainers">${ic("arrow-left")}</button><span class="grow"></span><a class="btn" href="../analysis/">Open in Analysis</a><button type="button" class="btn pri" data-again>${ic("rotate-ccw")}Play again</button>`
        : `<button type="button" class="btn ghost" data-leave>${ic("arrow-left")}Leave</button><span class="grow"></span><button type="button" class="btn" data-again>${ic("rotate-ccw")}Restart</button>`}</div>
    </aside>
    <div class="rz wk" role="separator" aria-orientation="vertical" aria-label="Panel width" tabindex="0"></div>
  </div>`;
  fitSession(); wireRz();
  main.querySelector(".slog").scrollTop = 1e6;
  if (focused) $(".bd.main")?.focus();
}
function paintBoardOnly() {
  const host = $(".bdhost"); if (!host) return;
  const had = !!document.activeElement?.closest?.(".bd.main");
  host.innerHTML = boardHTML(S.shown.fen, sessionBoardOpts());
  if (had) host.querySelector(".bd").focus();
}
function fitSession() {
  const c = $(".scol"); if (!c) return;
  const bs = Math.max(240, Math.floor(Math.min(c.clientWidth - 40, c.clientHeight - 32) / 8) * 8);
  main.style.setProperty("--bs", bs + "px");
}
// one status region for the screen, outside everything that repaints
const live = document.createElement("p");
live.className = "sr"; live.setAttribute("role", "status"); live.setAttribute("aria-live", "assertive");
document.body.append(live);
const say = (t) => { live.textContent = t; };

/* moves on the board: click a piece then a square, or drag it; the keyboard moves a square cursor */
const curPos = () => C.parse(S.shown.fen);
function pick(n) {
  if (S.phase !== "guess") return;
  const pos = curPos(), s = C.sq(n), p = pos.b[s];
  if (S.sel && S.dots.includes(n)) return tryMove(S.sel, n);
  if (p && C.colorOf(p) === "w" && S.sel !== n) {
    S.sel = n; S.dots = C.legal(pos).filter((m) => m.from === s).map((m) => C.name(m.to));
    say(`${PIECE[p.toUpperCase()]} on ${n} picked up, ${S.dots.length} moves`);
  } else { S.sel = null; S.dots = []; }
  paintBoardOnly();
}
function tryMove(from, to) {
  const pos = curPos(), m = C.legal(pos).find((x) => C.name(x.from) === from && C.name(x.to) === to);
  S.sel = null; S.dots = []; S.lift = null;
  if (!m) { paintBoardOnly(); return; }
  guess(m, pos);
}
function guess(m, pos) {
  const i = S.i, u = C.uci(m);
  S.pending = C.san(pos, m); S.phase = "check";
  S.shown = { fen: C.fen(C.play(pos, m)), lm: u };
  paintSession(); say(promptText());
  later(() => {
    logGuess(i, u);
    const g = S.log[S.log.length - 1], mv = OP.moves[i];
    S.phase = "reveal";
    S.shown = { fen: OP.moves[i + 1]?.fen || OP.final, lm: mv.uci };
    S.arrows = g.hit ? [] : [[mv.uci, "var(--arrow-master)"], [u, "var(--arrow-you)", true]];
    paintSession(); say(promptText());
    if (i + 1 >= OP.moves.length) return later(() => { S.phase = "done"; S.arrows = []; paintSession(); paintProto(); paintCoach(); say(promptText()); }, 1600);
    later(() => {
      S.i = i + 2; S.phase = "guess"; S.arrows = [];
      S.shown = { fen: OP.moves[S.i].fen, lm: OP.moves[i + 1].uci };
      paintSession();
      say(`Black replied ${OP.moves[i + 1].san}. Your move.`);
    }, g.hit ? 1200 : 2200);
  }, 600);
}
// pointer: pressing your piece selects it; dragging carries it under the pointer
let drag = null;
main.addEventListener("pointerdown", (e) => {
  const sq = e.target.closest(".bd.main .q"); if (!sq || e.button !== 0 || S.phase !== "guess") return;
  e.preventDefault(); // no text selection or native drag; focus is set by hand below
  S.kb = false;
  const n = sq.dataset.sq; S.cursor = n; // the arrow keys go on from the clicked square
  $(".bd.main")?.focus({ preventScroll: true });
  pick(n);
  if (S.sel === n) {
    const img = $(`.bd.main [data-sq="${n}"] img`); if (!img) return;
    drag = { from: n, x: e.clientX, y: e.clientY, src: img.src, moved: false };
  }
});
addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
  if (!drag.moved) {
    drag.moved = true; S.lift = drag.from; paintBoardOnly();
    drag.el = document.createElement("img"); drag.el.className = "trn-ghost"; drag.el.src = drag.src; drag.el.alt = "";
    const size = parseFloat(getComputedStyle(main).getPropertyValue("--bs")) / 8; drag.el.style.width = drag.el.style.height = size + "px";
    document.body.append(drag.el); document.body.style.cursor = "grabbing";
  }
  drag.el.style.left = e.clientX + "px"; drag.el.style.top = e.clientY + "px";
});
addEventListener("pointerup", (e) => {
  if (!drag) return;
  const d = drag; drag = null; document.body.style.cursor = "";
  if (!d.moved) return;
  d.el.remove();
  const t = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".bd.main .q");
  if (t && S.dots.includes(t.dataset.sq)) return tryMove(d.from, t.dataset.sq);
  S.lift = null; paintBoardOnly();
});

/* ---------- coach ---------- */
function paintCoach() {
  const chat = document.querySelector(".coachcol [data-chat]");
  const op = st.view === "hub"
    ? { text: "Pick a trainer on the left. Ask me which one fits what keeps going wrong in your games.", acts: ["Which trainer should I start with?", "What does each trainer score?"] }
    : S.phase === "done" ? { text: "That's the Opera game. Want to go through the moves where your choice and Morphy's differed?", acts: ["Where did I differ most?", "Why did Morphy play 10.Nxb5?"] }
    : { text: "Guess Morphy's move on the board. Ask me about the position whenever you like; I won't tell you his move.", acts: ["What should White be thinking about here?", "How is the score worked out?"] };
  if (chat?.setOpener && paintCoach.op !== op.text) { chat.setOpener(op); paintCoach.op = op.text; }
}

/* ---------- paint ---------- */
function paint() {
  closeMenu();
  if (st.view === "hub") paintHub(); else paintSession();
  paintProto(); paintCoach();
  // the shell's sample background job doesn't apply here
  const job = document.querySelector(".tb .job"); if (job) job.hidden = true;
  // offline shows where the account says how it syncs
  const acct = document.querySelector(".acct .an span"); if (acct) acct.textContent = on("offline") ? "Offline" : "Synced just now";
}
function setURL(push) {
  const p = new URLSearchParams();
  p.set("trainer", st.sel);
  if (st.view !== "hub") p.set("session", "1");
  const url = "?" + p.toString(), state = { view: st.view, sel: st.sel };
  if (push) history.pushState(state, "", url); else history.replaceState(state, "", url);
}
addEventListener("popstate", (e) => {
  const s = e.state || {};
  if (s.sel && T[s.sel]) st.sel = s.sel;
  if (s.view === "hub" || !s.view) { stopTimers(); st.view = "hub"; } else if (st.view === "hub") startSession();
  paint();
});

/* ---------- prototype controls ---------- */
const proto = document.querySelector(".proto");
function paintProto() {
  const key = [...st.on].sort().join(), view = st.view === "hub" ? "hub" : S.phase === "done" ? "finished" : "session";
  proto.querySelectorAll("[data-preset]").forEach((b) => { const p = PRESETS[b.dataset.preset]; b.setAttribute("aria-pressed", [...p.on].sort().join() === key && p.view === view); });
  const c = proto.querySelector("#conds");
  c.hidden = !st.conds;
  proto.querySelector('[data-act="conds"]').setAttribute("aria-expanded", st.conds);
  c.innerHTML = CONDS.map(([k, t]) => `<label><input type="checkbox" data-cond="${k}"${on(k) ? " checked" : ""}>${t}</label>`).join("");
}

/* ---------- menus (open upward near the window's bottom) ---------- */
function openMenu(anchor, items, onPick) {
  closeMenu();
  menu = document.createElement("div"); menu.className = "cmenu"; menu.setAttribute("role", "menu");
  menu.innerHTML = items.map(([v, t, checked]) => `<button type="button" role="menuitemradio" aria-checked="${!!checked}" data-v="${v}">${t}</button>`).join("");
  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(r.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8)) + "px"; menu.style.top = r.bottom + 4 + "px";
  const h = menu.offsetHeight, below = innerHeight - 8 - (r.bottom + 4), above = r.top - 4 - 8;
  if (h > below && above > below) { menu.style.top = Math.max(8, r.top - 4 - Math.min(h, above)) + "px"; menu.style.maxHeight = above + "px"; }
  else menu.style.maxHeight = below + "px";
  menu.anchor = anchor;
  (menu.querySelector('[aria-checked="true"]') || menu.querySelector("button")).focus();
  menu.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; onPick(b.dataset.v); closeMenu(); };
  menu.onkeydown = (e) => {
    const bs = [...menu.querySelectorAll("button")], i = bs.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); const a = menu.anchor; closeMenu(); a?.isConnected && a.focus(); }
    if (e.key === "Tab") { const a = menu.anchor; closeMenu(); a?.isConnected && a.focus(); }
  };
}
function closeMenu() { menu?.remove(); menu = null; }

/* ---------- restart asks first: it discards the guesses so far ---------- */
const dlg = document.createElement("dialog");
dlg.className = "tdlg"; dlg.setAttribute("aria-labelledby", "td-h"); dlg.setAttribute("aria-describedby", "td-p");
document.body.append(dlg);
function confirmRestart(go) {
  const n = S.log.length;
  dlg.innerHTML = `<h2 id="td-h">Restart the game?</h2><p id="td-p">Your ${n} guess${n === 1 ? "" : "es"} so far ${n === 1 ? "is" : "are"} discarded and the game starts again from move 4.</p><div class="df"><button type="button" class="btn ghost" data-dno>Keep playing</button><button type="button" class="btn pri" data-dyes>Restart</button></div>`;
  dlg.onclick = (e) => { if (e.target.closest("[data-dyes]")) { dlg.close(); go(); } else if (e.target === dlg || e.target.closest("[data-dno]")) dlg.close(); };
  dlg.onclose = () => { if (!main.contains(document.activeElement)) ($("[data-again]") || $(".bd.main"))?.focus(); };
  dlg.showModal(); dlg.querySelector("[data-dno]").focus();
}

/* ---------- events ---------- */
function select(id, focus) {
  if (!T[id]) return;
  if (id !== st.sel) { st.sel = id; store.set("trn-sel", id); paintDetail(); setURL(false); }
  if (focus) main.querySelector(`[data-tr="${id}"]`)?.focus();
}
function start(resume) {
  const t = T[st.sel];
  if (t.online && on("offline")) return;
  if (t.to) { location.href = t.to; return; }
  if (!t.run) return note(`${t.name} isn't in the prototype yet`, "Only Play like a grandmaster runs end to end.");
  if (resume) startSession(16); else startSession();
  st.on.delete("unfinished");
  setURL(true); paint();
  $(".bd.main")?.focus();
}
document.addEventListener("click", (e) => {
  if (menu && !menu.contains(e.target)) closeMenu();
  const t = e.target.closest("button,[data-tr],a"); if (!t) return;
  const d = t.dataset;
  if (d.preset) { applyPreset(d.preset); setURL(false); return paint(); }
  if (d.act === "conds") { st.conds = !st.conds; return paintProto(); }
  if (!main.contains(t)) return;
  if (d.tr) return select(d.tr);
  if (d.soon) return note(`${d.soon} isn't in the prototype yet`, "", "puzzle");
  if (d.start !== undefined) return start(false);
  if (d.resume !== undefined) return start(true);
  if (d.leave !== undefined) {
    stopTimers();
    if (S.phase !== "done" && S.log.length) { st.on.add("unfinished"); st.on.add("hist"); }
    st.view = "hub"; setURL(true); paint(); main.querySelector(`[data-tr="${st.sel}"]`)?.focus(); return;
  }
  if (d.again !== undefined) {
    const restart = () => { startSession(); setURL(false); paint(); $(".bd.main")?.focus(); say(promptText()); };
    return S.phase !== "done" && S.log.length ? confirmRestart(restart) : restart();
  }
  if (d.set) { st.vals[d.set] = d.v; paintDetail(); main.querySelector(`[data-set="${d.set}"][data-v="${d.v}"]`)?.focus(); return; }
  if (d.sw) { const [id, k] = d.sw.split("."); st.vals[d.sw] = !val(id, k); paintDetail(); main.querySelector(`[data-sw="${d.sw}"]`)?.focus(); return; }
  if (d.menu) {
    const [id, k] = d.menu.split("."), s = T[id].sets.find((x) => x[0] === k), cur = val(id, k);
    return openMenu(t, s[3].map(([v, label]) => [v, label, v === cur]), (v) => { st.vals[d.menu] = v; paintDetail(); main.querySelector(`[data-menu="${d.menu}"]`)?.focus(); });
  }
});
document.addEventListener("change", (e) => {
  const k = e.target.dataset.cond; if (!k) return;
  e.target.checked ? st.on.add(k) : st.on.delete(k);
  paint();
  proto.querySelector(`[data-cond=${k}]`)?.focus();
});
document.addEventListener("keydown", (e) => {
  // the list: arrows move the selection (it follows focus), Home/End jump, Enter starts
  const row = e.target.closest?.("[data-tr]");
  if (row) {
    const i = IDS.indexOf(row.dataset.tr);
    const to = { ArrowDown: IDS[Math.min(IDS.length - 1, i + 1)], ArrowUp: IDS[Math.max(0, i - 1)], Home: IDS[0], End: IDS[IDS.length - 1] }[e.key];
    if (to) { e.preventDefault(); select(to, true); main.querySelector(`[data-tr="${to}"]`)?.scrollIntoView({ block: "nearest" }); return; }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); return start(resumable()); }
  }
  // the board: a square cursor
  const bd = e.target.closest?.(".bd.main");
  if (bd && S.phase === "guess") {
    const f = FILES.indexOf(S.cursor[0]), r = +S.cursor[1];
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (mv) {
      e.preventDefault(); S.kb = true;
      S.cursor = FILES[Math.max(0, Math.min(7, f + mv[0]))] + Math.max(1, Math.min(8, r + mv[1]));
      const p = curPos().b[C.sq(S.cursor)];
      say(`${S.cursor}${p ? `, ${C.colorOf(p) === "w" ? "white" : "black"} ${PIECE[p.toUpperCase()]}` : ""}${S.dots.includes(S.cursor) ? ", can move here" : ""}`);
      paintBoardOnly(); return;
    }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); S.kb = true; pick(S.cursor); return; }
    if (e.key === "Escape" && S.sel) { e.preventDefault(); S.sel = null; S.dots = []; paintBoardOnly(); say("Put down"); return; }
  }
  if (e.key === "Escape" && menu) closeMenu();
});

/* ---------- sizing ---------- */
function wireRz() {
  const rz = $(".rz.wk"); if (!rz) return;
  const RW = { min: 340, max: 520 }, get = () => parseFloat(main.style.getPropertyValue("--rw")) || 380;
  const max = () => Math.max(RW.min, Math.min(RW.max, main.clientWidth - 480));
  const set = (w) => { const v = Math.round(Math.max(RW.min, Math.min(max(), w))); main.style.setProperty("--rw", v + "px"); rz.setAttribute("aria-valuenow", v); rz.setAttribute("aria-valuemin", RW.min); rz.setAttribute("aria-valuemax", max()); fitSession(); };
  set(get());
  rz.onpointerdown = (e) => {
    e.preventDefault(); rz.setPointerCapture(e.pointerId); const x0 = e.clientX, w0 = get(); rz.classList.add("on"); document.body.classList.add("resizing");
    rz.onpointermove = (ev) => set(w0 - (ev.clientX - x0));
    rz.onpointerup = () => { rz.classList.remove("on"); document.body.classList.remove("resizing"); rz.onpointermove = null; };
  };
  rz.ondblclick = () => set(380);
  rz.onkeydown = (e) => { const s = e.shiftKey ? 48 : 16, to = { ArrowLeft: get() + s, ArrowRight: get() - s, Home: RW.min, End: max(), Enter: 380 }[e.key]; if (to === undefined) return; e.preventDefault(); e.stopPropagation(); set(to); };
}
new ResizeObserver(() => requestAnimationFrame(() => { fitHub(); fitSession(); })).observe(main);
SHELL.split({ host: main, before: () => main.querySelector(".hub .tlist"), prop: "--trn-lw", side: "left", key: "trn-lw", min: 240, max: (W) => Math.min(560, W - 420), label: "List width", onChange: () => fitHub() });
document.querySelector(".app").addEventListener("transitionend", (e) => { if (e.propertyName === "grid-template-columns") { fitHub(); fitSession(); } });

/* ---------- boot: ?state=first|history|session|finished|offline, ?trainer=<id>, ?session=1 ---------- */
applyPreset(q.get("state") || "history");
if (T[q.get("trainer")]) st.sel = q.get("trainer");
if (q.get("session") === "1" && T[st.sel].run && st.view === "hub") startSession();
setURL(false);
paint();
})();
