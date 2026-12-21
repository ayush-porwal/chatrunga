// Insights: patterns across your recent games, ranked, each ending in its fix. The report (left)
// lists findings by section; selecting one docks its position, its fix and its games on the right.
// Query params: ?state=plenty|few|running|none|offline · ?find=<finding id> · ?section=openings|
// accuracy|time|mistakes · ?period=50|100 · ?source=lichess|chesscom · ?speed=bullet|blitz|rapid|classical
(() => {
const { ic, ICONS } = SHELL;
Object.assign(ICONS, {
  timer: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
  pause: '<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/>',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
  "file-up": '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 12v6"/><path d="m15 15-3-3-3 3"/>',
  "chart-column": '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
});
const P = "../home/pieces/";
const main = document.querySelector("main.ins");
// paint() rewrites .ins-root; the status region stays put so what it says is announced
main.innerHTML = `<div class="ins-root"></div><div class="sr" role="status" aria-live="polite" id="ins-live"></div>`;
const root = main.querySelector(".ins-root");
const live = (t) => { const l = main.querySelector("#ins-live"); l.textContent = ""; requestAnimationFrame(() => (l.textContent = t)); };

/* ---------- prototype conditions ---------- */
const CONDS = [
  ["games", "Games synced"], ["analysed", "20+ games analysed"], ["running", "Analysis running"],
  ["clocks", "Clock times in games"], ["prev", "Previous period to compare"], ["puzzles", "Puzzles from games"], ["offline", "Offline"],
];
const PRESETS = {
  plenty: ["games", "analysed", "clocks", "prev", "puzzles"],
  few: ["games", "clocks", "prev"],
  running: ["games", "analysed", "running", "clocks", "prev", "puzzles"],
  none: [],
  offline: ["games", "analysed", "clocks", "prev", "puzzles", "offline"],
};
const Q = new URLSearchParams(location.search);
const st = {
  on: new Set(PRESETS[Q.get("state")] || PRESETS.plenty), conds: false, paused: false, runN: null,
  period: Q.get("period") === "50" ? 50 : 100, source: ["lichess", "chesscom"].includes(Q.get("source")) ? Q.get("source") : "all",
  speed: ["bullet", "blitz", "rapid", "classical"].includes(Q.get("speed")) ? Q.get("speed") : "all",
  sel: Q.get("find") || null,
};
const on = (k) => st.on.has(k);

/* ---------- filters ---------- */
const FILTERS = {
  period: { label: "Period", opts: [[100, "Last 100 games"], [50, "Last 50 games"]], def: 100 },
  source: { label: "Source", opts: [["all", "All sources"], ["lichess", "Lichess"], ["chesscom", "Chess.com"]], def: "all" },
  speed: { label: "Speed", opts: [["all", "All speeds"], ["bullet", "Bullet"], ["blitz", "Blitz"], ["rapid", "Rapid"], ["classical", "Classical"]], def: "all" },
};
const SRC_F = { all: 1, lichess: 0.68, chesscom: 0.32 }, SPD_F = { all: 1, bullet: 0.15, blitz: 0.55, rapid: 0.3, classical: 0 };
const optLabel = (k, v) => FILTERS[k].opts.find((o) => o[0] === v)[1];

/* ---------- formatting ---------- */
const NAMES = { K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight" };
const fig = (c) => `<img class="fig" src="${P}w${c}.svg" alt="${NAMES[c]} ">`;
// "4…Nc6" → number + figurine SAN
const mv = (s) => s.replace(/([KQRBN])(?=[a-h]?[1-8]?x?[a-h][1-8])/g, (_, c) => fig(c));
const pct = (n) => Math.round(n) + "%";
const plural = (n, w, ws = w + "s") => `${n} ${n === 1 ? w : ws}`;
const sc = (n, f, min = 0) => Math.max(min, Math.round(n * f));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/* ---------- games involved in each finding ---------- */
const OPPS = [["knightowl_22", 1712], ["pawnstorm", 1630], ["tal_fan", 1655], ["lucasfisch", 1588], ["bishop_pair", 1540], ["mehta_s", 1712], ["rao_k", 1702], ["e4_enjoyer", 1601], ["zugzwang_99", 1575], ["fianchetto_fan", 1622], ["kingswalk", 1560], ["rookie_ram", 1498], ["dragon_dhruv", 1680], ["castle_long", 1533]];
const DATES = ["19 Dec", "18 Dec", "17 Dec", "15 Dec", "14 Dec", "12 Dec", "10 Dec", "8 Dec", "5 Dec", "2 Dec", "29 Nov", "26 Nov", "22 Nov", "18 Nov"];
const SPEEDS = [["blitz", "Blitz 5+3"], ["blitz", "Blitz 3+2"], ["rapid", "Rapid 10+0"], ["bullet", "Bullet 1+0"], ["rapid", "Rapid 15+10"]];
function gamesFor(seed, n, side, move, results = "lll dlwl") {
  const out = [];
  for (let i = 0; i < n; i++) {
    const [opp, rt] = OPPS[(seed * 5 + i * 3) % OPPS.length], sp = SPEEDS[(seed + i) % SPEEDS.length];
    const r = results[i % results.length] === "w" ? "won" : results[i % results.length] === "d" ? "drawn" : "lost";
    const s = side === "mix" ? (i % 2 ? "b" : "w") : side;
    out.push({ id: `g${seed}${i}`, opp, rt, res: r, side: s, speed: sp[1], date: DATES[(seed + i * 2) % DATES.length], site: (seed + i) % 3 ? "Lichess" : "Chess.com", acc: 58 + ((seed * 7 + i * 11) % 30), move: move + (i % 3) });
  }
  return out;
}

/* ---------- the findings (sample data for the last 100 games) ---------- */
// Openings: from the repertoire comparison (forgot / new reply / in book / not covered) and the
// review's win chance after leaving book. Ranked by points dropped below an even score.
// opening moves (UCI) of each opening's games, for its fingerprint (the squares those games' moves used)
const FP = {
  alapin: "e2e4 c7c5 c2c3 d7d5 e4d5 d8d5 d2d4 e7e6 g1f3 g8f6 f1d3 b8c6 e1g1 f8e7 e2e4 c7c5 c2c3 d7d5 e4d5 d8d5 d2d4 g8f6 g1f3 c8g4 f1e2 e7e6 e2e4 c7c5 c2c3 g8f6 e4e5 f6d5 d2d4 c5d4 g1f3",
  london: "d2d4 d7d5 c1f4 g8f6 e2e3 e7e6 g1f3 c7c5 c2c3 b8c6 b1d2 f8d6 f4g3 e8g8 f1d3 d6g3 d2d4 g8f6 c1f4 d7d5 e2e3 c7c5 c2c3 b8c6 b1d2 d8b6 d1b3",
  caro: "e2e4 c7c6 d2d4 d7d5 e4e5 c6c5 c2c3 b8c6 g1f3 c8g4 f1e2 e7e6 e1g1 e2e4 c7c6 d2d4 d7d5 e4e5 c6c5 d4c5 e7e6 g1f3 f8c5 f1d3",
  french: "e2e4 e7e6 d2d4 d7d5 e4d5 e6d5 f1d3 b8c6 c2c3 f8d6 g1f3 g8e7 e1g1 e2e4 e7e6 d2d4 d7d5 e4d5 e6d5 g1f3 g8f6 f1d3 f8d6 e1g1 e8g8",
};
const OPENINGS = [
  { id: "alapin", name: "Sicilian, Alapin", side: "b", games: 12, w: 3, d: 2, l: 7, tone: "danger", where: "Forgot 4…Nc6", n: 3, after: 12,
    fix: ["Practise", "../repertoire/?view=practice&line=alapin"], alt: ["Open in explorer", "../openings/?line=alapin"],
    pos: { fen: "rnb1kbnr/pp2pppp/8/2pq4/3P4/2P5/PP3PPP/RNBQKBNR b KQkq - 0 4", flip: true, lm: "d2d4", arrows: [["e7", "e6", "bad"], ["b8", "c6", "good"]],
      ctx: "Sicilian, Alapin · you play Black", title: "Move 4, Black to move", note: `You played ${mv("4…e6")} in these games. Your repertoire has ${mv("4…Nc6")}.`, keys: [["bad", "You played"], ["good", "Your repertoire"]] } },
  { id: "london", name: "London System", side: "b", games: 9, w: 2, d: 2, l: 5, tone: "neutral", where: "In book to move 8", n: 7, nLabel: "reviewed", after: 14,
    fix: ["Open in explorer", "../openings/?line=london"], alt: ["Extend the line", "../repertoire/?view=study&line=london"],
    pos: { fen: "r1bq1rk1/pp3ppp/2nbpn2/2pp4/3P4/2PBPNB1/PP1N1PPP/R2QK2R b KQ - 5 8", flip: true, lm: "f1d3", arrows: [["d6", "g3", "bad"], ["b7", "b6", "good"]],
      ctx: "London System · you play Black", title: "Move 8, your repertoire ends here", note: `Most often you played ${mv("8…Bxg3")} here; the engine's best is ${mv("8…b6")}.`, keys: [["bad", "You played"], ["good", "Engine's best"]] } },
  { id: "caro", name: "Caro-Kann, Advance", side: "w", games: 8, w: 2, d: 1, l: 5, tone: "warn", where: "New reply 3…c5", n: 4, after: 9,
    fix: ["Prepare the reply", "../repertoire/?view=study&line=caro"], alt: ["Open in explorer", "../openings/?line=caro"],
    pos: { fen: "rnbqkbnr/pp2pppp/8/2ppP3/3P4/8/PPP2PPP/RNBQKBNR w KQkq c6 0 4", flip: false, lm: "c7c5", arrows: [["c2", "c3", "bad"], ["d4", "c5", "good"]],
      ctx: "Caro-Kann, Advance · you play White", title: "Move 4, White to move", note: `Your repertoire has no answer to ${mv("3…c5")}. You played ${mv("4.c3")}; the engine's best is ${mv("4.dxc5")}.`, keys: [["bad", "You played"], ["good", "Engine's best"]] } },
  { id: "french", name: "French Defence", side: "w", games: 6, w: 2, d: 1, l: 3, tone: "neutral", where: "Not covered: 1…e6", n: 6, after: 6,
    fix: ["Open in explorer", "../openings/?line=french"], alt: ["Add to repertoire", "../repertoire/?view=study&add=french"],
    pos: { fen: "rnbqkbnr/ppp2ppp/8/3p4/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 0 4", flip: false, lm: "e6d5", arrows: [["f1", "d3", "good"]],
      ctx: "French Defence · you play White", title: "Move 4, White to move", note: `Your White repertoire stops at ${mv("1…e6")}. In these games you chose the Exchange; ${mv("4.Bd3")} is the most played move here.`, keys: [["good", "Most played"]] } },
];
const PHASE = [["Opening", 84, 83], ["Middlegame", 76, 75], ["Endgame", 67, 72]];
const MONTHS = [["Aug", 74, 12], ["Sep", 76, 19], ["Oct", 75, 22], ["Nov", 77, 24], ["Dec", 78, 23]];
const ENDGAME = { id: "endgame", fix: ["Solve endgame puzzles", "toast:Endgame puzzles"],
  pos: { fen: "8/1R3pk1/p5p1/7p/P6P/6P1/r4PK1/8 w - - 0 41", flip: false, lm: "a3a2", arrows: [["g2", "f3", "bad"], ["b7", "b6", "good"]],
    ctx: "Endgames · your weakest phase", title: "Move 41, your costliest endgame move", note: `You played ${mv("41.Kf3")} and the a-pawn ran; the engine's best is ${mv("41.Rb6")}.`, keys: [["bad", "You played"], ["good", "Engine's best"]] } };
// Time: needs per-move clocks. Errors = the review's mistakes and blunders.
const CLOCK = [["Over 2 min", 0.4, 61], ["1–2 min", 0.7, 17], ["30–60 s", 1.1, 10], ["10–30 s", 1.9, 8], ["Under 10 s", 3.2, 4]];
const TIME = [
  { id: "low", title: "Errors with under 30 seconds left", sub: (f) => `${sc(46, f, 1)} errors in ${sc(29, f, 1)} games`, n: 29,
    fix: ["Open this game", "review"],
    pos: { fen: "r5k1/5ppp/p1q5/1p6/8/1P2Q1P1/P4P1P/3R2K1 w - - 0 34", flip: false, lm: "c8c6", arrows: [["d1", "d8", "bad"], ["h2", "h4", "good"]],
      ctx: "Time trouble · 0:04 on your clock", title: "Move 34, White to move", note: `With 4 seconds left you played ${mv("34.Rd8+")} and lost the rook; the engine's best is ${mv("34.h4")}.`, keys: [["bad", "You played"], ["good", "Engine's best"]] } },
  { id: "flag", title: "Lost on time", sub: (f) => `${sc(7, f, 1)} games, ${sc(3, f)} of them from a winning position`, n: 7,
    fix: ["Open this game", "review"],
    pos: { fen: "6k1/4Rpp1/7p/8/3Q4/6P1/5PKP/q7 w - - 0 52", flip: false, lm: "a2a1", arrows: [["e7", "e8", "good"]],
      ctx: "Time trouble · flag fell", title: "Move 52, your flag fell", note: `Your clock ran out here with the engine at +5.2 for you. ${mv("52.Re8+")} mates in 3.`, keys: [["good", "Engine's best"]] } },
  { id: "early", title: "Clock used by move 15", sub: (f, prev) => `38% of your time${prev ? ` · previous ${st.period} games: 31%` : ""}`, n: 14,
    fix: ["Open this game", "review"],
    pos: { fen: "r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 2 7", flip: false, lm: "e8g8", arrows: [],
      ctx: "Time use · Italian, Giuoco Pianissimo", title: "Move 7, 2:51 left of 5:00", note: `You spent 2:09 on moves 1–7 of a line you know; you lost on time at move 38.`, keys: [] } },
];
// Mistakes: the puzzle theme behind each of your errors (the review's error themes), counted across games.
const THEMES = [
  { id: "hanging", name: "Hanging piece", many: "Hanging pieces", errs: 31, games: 22, prev: 24,
    pos: { fen: "2r3k1/pb3ppp/8/3R4/8/1P6/P4PPP/6K1 b - - 0 28", flip: false, lm: "d1d5", arrows: [["b7", "d5", "bad"]],
      ctx: "Hanging piece · example", title: "Move 28, after 28.Rd5", note: `${mv("28.Rd5")} left the rook to ${mv("28…Bxd5")}.`, keys: [["bad", "Their reply"]] } },
  { id: "fork", name: "Fork", many: "Forks", errs: 18, games: 15, prev: 19,
    pos: { fen: "r1bqkbnr/pppp1ppp/8/4N3/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 4", flip: false, lm: "f3e5", arrows: [["d8", "g5", "bad"]],
      ctx: "Fork · example", title: "Move 4, after 4.Nxe5", note: `${mv("4.Nxe5")} allowed ${mv("4…Qg5")}, forking the knight and g2.`, keys: [["bad", "Their reply"]] } },
  { id: "pin", name: "Pin", many: "Pins", errs: 9, games: 8, prev: 11,
    pos: { fen: "r3r1k1/ppp2ppp/2n5/3q4/4N3/2N5/PPP2PPP/R2QK2R b KQ - 0 12", flip: false, lm: "e1e1", arrows: [["f7", "f5", "bad"]],
      ctx: "Pin · example", title: "Move 12, Black to move", note: `Your king stayed on e1, so ${mv("12…f5")} wins the pinned knight on e4.`, keys: [["bad", "Their reply"]] } },
  { id: "mate2", name: "Mate in 2", many: "Mates in 2", errs: 7, games: 6, prev: 4,
    pos: { fen: "3r2k1/1Q1r1ppp/8/8/8/8/5PPP/R5K1 b - - 1 30", flip: false, lm: "b3b7", arrows: [["d7", "d1", "bad"]],
      ctx: "Mate in 2 · example", title: "Move 30, after 30.Qb7", note: `${mv("30.Qb7")} took the queen off the back rank: ${mv("30…Rd1+")} mates in 2.`, keys: [["bad", "Their reply"]] } },
];

/* ---------- the slice the filters pick ---------- */
function slice() {
  const total = Math.round(st.period * SRC_F[st.source] * SPD_F[st.speed]);
  let analysed = on("analysed") ? Math.round(total * 0.86) : Math.min(total, 8);
  if (on("running") && on("analysed")) analysed = st.runN ?? Math.round(total * 0.64);
  const f = total / 100, fa = analysed / 86;
  return { total, analysed, f, fa, enough: analysed >= 20, running: on("running") && on("analysed") && analysed < total, prev: on("prev") };
}
function openingRows(s) {
  return OPENINGS.map((o) => {
    const g = sc(o.games, s.f), w = sc(o.w, s.f), d = sc(o.d, s.f), l = Math.max(0, g - w - d), n = Math.min(g, sc(o.n, s.f));
    return { ...o, games: g, w, d, l, n, score: g ? ((w + d / 2) / g) * 100 : 0 };
  }).filter((o) => o.games >= 2 && o.n >= 2 && o.score < 50).sort((a, b) => b.games * (50 - b.score) - a.games * (50 - a.score));
}

/* ---------- board ---------- */
const FILES = "abcdefgh";
const xy = (s, flip) => { let x = FILES.indexOf(s[0]) + 0.5, y = 8 - +s[1] + 0.5; return flip ? [8 - x, 8 - y] : [x, y]; };
function arrow(a, b, kind, flip) {
  const col = kind === "bad" ? "var(--ins-arrow-bad)" : "var(--ins-arrow-good)";
  const [x1, y1] = xy(a, flip), [x2, y2] = xy(b, flip), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  const tx = x2 - ux * 0.1, ty = y2 - uy * 0.1, hl = 0.42, hw = 0.23, bx = tx - ux * hl, by = ty - uy * hl, px = -uy, py = ux;
  return `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${col}" stroke-width=".17" stroke-linecap="round"${kind === "bad" ? ' stroke-dasharray=".3 .22"' : ""}/><polygon points="${tx},${ty} ${bx + px * hw},${by + py * hw} ${bx - px * hw},${by - py * hw}" fill="${col}"/>`;
}
function boardHTML(p, size) {
  const lm = p.lm ? [p.lm.slice(0, 2), p.lm.slice(2, 4)] : [];
  let cells = [];
  p.fen.split(" ")[0].split("/").forEach((r, ri) => { let f = 0; for (const ch of r) { if (/\d/.test(ch)) for (let k = 0; k < +ch; k++, f++) cells.push([ri, f, null]); else cells.push([ri, f++, ch]); } });
  if (p.flip) cells = cells.reverse();
  const h = cells.map(([ri, f, pc], i) => {
    const s = FILES[f] + (8 - ri), c = (ri + f) % 2 ? "d" : "l";
    const cr = i % 8 === 0 ? `<span class="cr">${8 - ri}</span>` : "", cf = i >= 56 ? `<span class="cf">${FILES[f]}</span>` : "";
    return `<div class="q ${c}${lm.includes(s) && p.lm.slice(0, 2) !== p.lm.slice(2) ? " lm" : ""}">${pc ? `<img src="${P}${pc === pc.toUpperCase() ? "w" : "b"}${pc.toUpperCase()}.svg" alt="">` : ""}${cr}${cf}</div>`;
  }).join("");
  const a = p.arrows.map(([f, t, k]) => arrow(f, t, k, p.flip)).join("");
  return `<div class="bd" style="width:${size}px" role="img" aria-label="${esc(p.title)}">${h}<svg viewBox="0 0 8 8" aria-hidden="true">${a}</svg></div>`;
}

/* ---------- charts (inline SVG, sized to their box) ---------- */
// Accuracy by phase: one bar per phase from a zero baseline, the previous period as a ghost bar
// behind it. The weakest phase is the only coloured bar.
function phaseBar(w, cur, prev, hi) {
  const x = (v) => (v / 100) * w, h = 10, y = 7;
  const r = (bw, cls) => `<path class="${cls}" d="M0 ${y}h${Math.max(0, bw - 4)}a4 4 0 0 1 4 4v${h - 8}a4 4 0 0 1 -4 4h${-Math.max(0, bw - 4)}z"/>`;
  return `<svg viewBox="0 0 ${w} 24" width="${w}" height="24" aria-hidden="true"><line class="grid" x1="0.5" y1="2" x2="0.5" y2="22"/>${prev != null ? r(x(prev), "ghost") : ""}${r(x(cur), "bar" + (hi ? " hi" : ""))}</svg>`;
}
// Accuracy by month: the ordered dither between the line and your average (above it in ink, below it in the
// accent), drawn by shell/patterns.js with data-base; the SVG on top carries the labels and the crosshair readout.
// Its scale is the dither's: the axis fits the data plus 8%, 4 px in from the top and bottom.
function trendSVG(w, s) {
  const H = 150, top = 12, bot = 28, left = 16, right = 56, pw = w - left - right, ph = H - top - bot;
  const avg = Math.round(MONTHS.reduce((a, m) => a + m[1] * m[2], 0) / MONTHS.reduce((a, m) => a + m[2], 0));
  const dv = MONTHS.map((m) => m[1] - avg), m8 = ((Math.max(0, ...dv) - Math.min(0, ...dv)) || 1) * 0.08;
  const hi = Math.max(0, ...dv) + m8, lo = Math.min(0, ...dv) - m8;
  const X = (i) => left + (i * (pw - 1)) / (MONTHS.length - 1), Y = (v) => top + 4 + ((hi - (v - avg)) / (hi - lo)) * (ph - 8);
  const last = [X(MONTHS.length - 1), Y(MONTHS[MONTHS.length - 1][1])];
  return `<div class="dg" data-pattern="dither" data-evals="${MONTHS.map((m) => m[1]).join(",")}" data-base="${avg}" data-cursor="${MONTHS.length - 1}" style="left:${left}px;top:${top}px;width:${pw}px;height:${ph}px" aria-hidden="true"></div>
    <svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="group" aria-label="Accuracy by month, against your average of ${avg}">
    <g aria-hidden="true"><text x="${w - right + 8}" y="${Y(avg) + 4}" class="s">Avg ${avg}</text>
    <text class="v" x="${last[0]}" y="${last[1] - 10}" text-anchor="middle">${MONTHS[MONTHS.length - 1][1]}</text>
    ${MONTHS.map((m, i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${m[0]}</text>`).join("")}</g>
    <line class="xh" x1="0" x2="0" y1="${top}" y2="${H - bot}" visibility="hidden" aria-hidden="true"/>
    ${MONTHS.map((m, i) => `<rect class="hit" tabindex="0" role="img" x="${X(i) - (w - left - right) / 8}" y="${top}" width="${(w - left - right) / 4}" height="${H - top - bot}" data-tip="${m[1]}|${m[0]} · ${plural(Math.max(1, Math.round(m[2] * s.fa)), "game")}" data-x="${X(i)}" aria-label="${m[0]}: accuracy ${m[1]}, ${plural(Math.max(1, Math.round(m[2] * s.fa)), "game")}"/>`).join("")}
  </svg>`;
}
// Errors per 10 moves by clock left: ordered columns; the two lowest-time buckets carry the story.
function clockSVG(w) {
  const H = 172, top = 22, bot = 42, left = 4, n = CLOCK.length, slot = (w - left) / n, bw = Math.min(24, slot * 0.5), max = 3.5;
  const Y = (v) => top + (1 - v / max) * (H - top - bot), base = H - bot;
  return `<svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="group" aria-label="Errors per 10 moves by clock left">
    <line class="grid" x1="0" x2="${w}" y1="${base + 0.5}" y2="${base + 0.5}" aria-hidden="true"/>
    ${CLOCK.map(([lb, v, share], i) => {
      const cx = left + slot * i + slot / 2, y = Y(v), hiB = i >= 3;
      return `<g><g aria-hidden="true"><path class="bar${hiB ? " hi" : ""}" d="M${cx - bw / 2} ${base}V${y + 4}a4 4 0 0 1 4 -4h${bw - 8}a4 4 0 0 1 4 4V${base}z"/>
        <text class="v" x="${cx}" y="${y - 7}" text-anchor="middle">${v.toFixed(1)}</text>
        <text x="${cx}" y="${base + 17}" text-anchor="middle">${lb}</text><text class="s" x="${cx}" y="${base + 33}" text-anchor="middle">${share}% of moves</text></g>
        <rect class="hit" tabindex="0" role="img" x="${cx - slot / 2 + 2}" y="${top - 18}" width="${slot - 4}" height="${base - top + 18}" data-tip="${v.toFixed(1)} errors per 10 moves|${lb} left · ${share}% of your moves" aria-label="${lb} left: ${v.toFixed(1)} errors per 10 moves, ${share}% of your moves"/></g>`;
    }).join("")}
  </svg>`;
}
function themeBar(w, v, max) {
  const bw = Math.max(4, (v / max) * w);
  return `<svg viewBox="0 0 ${w} 16" width="${w}" height="16" aria-hidden="true"><path class="bar" d="M0 3h${bw - 4}a4 4 0 0 1 4 4v2a4 4 0 0 1 -4 4h${-(bw - 4)}z"/></svg>`;
}

/* ---------- report ---------- */
const btn = (label, data, cls = "btn") => `<button type="button" class="${cls}" ${data}>${label}</button>`;
const fixBtn = (fx, id) => btn(fx[0], `data-fix="${id}"`);
let FIND = {};   // id → { pos, fix, alt, games, ctx }
function secOpenings(s) {
  const rows = openingRows(s), half = Math.round(s.total / 2);
  const col = (side, w, d, l, prevPct) => {
    const g = w + d + l, p = g ? ((w + d / 2) / g) * 100 : 0;
    return `<div class="colour"><span class="lbl"><i class="sd ${side}"></i>As ${side === "w" ? "White" : "Black"}</span><span class="pct">${pct(p)}</span>
      <span class="seg" role="img" aria-label="${w} won, ${d} drawn, ${l} lost">${w ? `<i class="w" style="flex:${w}"></i>` : ""}${d ? `<i class="d" style="flex:${d}"></i>` : ""}${l ? `<i class="l" style="flex:${l}"></i>` : ""}</span>
      <small>${w} won · ${d} drawn · ${l} lost${s.prev ? ` · previous ${st.period}: ${prevPct}%` : ""}</small></div>`;
  };
  const fw = half / 50;
  const head = rows.length ? `<div class="colhead op-grid" role="row"><span role="columnheader">Opening</span><span role="columnheader">Score</span><span role="columnheader">Where it goes wrong</span><span class="r after" role="columnheader">After book</span><span role="columnheader"><span class="sr">Fix</span></span></div>` : "";
  const body = rows.length ? rows.map((o) => {
    FIND[o.id] = { pos: o.pos, fix: o.fix, alt: o.alt, games: gamesFor(o.id.length, o.n, o.side, 4), kind: "opening" };
    const after = s.enough ? `<span class="num">−${o.after}%</span>` : `<span class="num muted" title="Needs 20 analysed games">–</span>`;
    return `<div class="fr op-grid" role="row" data-find="${o.id}" tabindex="0" aria-current="false">
      <span class="op-nm" role="cell"><span class="fp" data-pattern="fingerprint" data-moves="${FP[o.id]}" aria-hidden="true"></span><span class="nm"><b><i class="sd ${o.side}" aria-hidden="true"></i>${o.name}</b><span>As ${o.side === "w" ? "White" : "Black"} · ${plural(o.games, "game")}</span></span></span>
      <span class="wdl" role="cell"><span class="num">${pct(o.score)}</span><span class="seg" role="img" aria-label="${o.w} won, ${o.d} drawn, ${o.l} lost">${o.w ? `<i class="w" style="flex:${o.w}"></i>` : ""}${o.d ? `<i class="d" style="flex:${o.d}"></i>` : ""}${o.l ? `<i class="l" style="flex:${o.l}"></i>` : ""}</span></span>
      <span class="where" role="cell"><b><i class="tone ${o.tone}" aria-hidden="true"></i><span>${mv(o.where)}</span></b><span>${plural(o.n, o.nLabel && s.enough ? "reviewed game" : "game")}</span></span>
      <span class="after" role="cell"${s.enough ? ` title="Average win chance lost over the 10 moves after leaving book"` : ""}>${after}</span>
      <span class="fx" role="cell">${fixBtn(o.fix, o.id)}</span></div>`;
  }).join("") : `<p class="quiet">No opening has cost you twice in these games.</p>`;
  const lede = rows.length ? `<p class="lede">The <b>${rows[0].name}</b> costs you most: ${pct(rows[0].score)} from ${plural(rows[0].games, "game")}${s.enough ? `, and ${rows[0].after}% win chance right after you leave book` : ""}.</p>` : "";
  return `<section class="ins-sec" id="openings" aria-labelledby="h-op"><div class="sh"><h2 id="h-op">Openings that cost you</h2></div>${lede}
    <div class="colours">${col("w", sc(24, fw), sc(6, fw), Math.max(0, half - sc(24, fw) - sc(6, fw)), 56)}${col("b", sc(18, fw), sc(7, fw), Math.max(0, s.total - half - sc(18, fw) - sc(7, fw)), 49)}</div>
    <div class="legend" aria-hidden="true"><span><i style="background:var(--ins-win)"></i>Won</span><span><i style="background:var(--ins-draw)"></i>Drawn</span><span><i style="background:var(--ins-loss)"></i>Lost</span></div>
    ${rows.length ? `<div role="table" aria-labelledby="h-op">${head}${body}</div>` : body}</section>`;
}
function secAccuracy(s) {
  const reached = Math.max(1, Math.round(s.analysed * 0.48));
  FIND.endgame = { pos: ENDGAME.pos, fix: ENDGAME.fix, games: gamesFor(9, Math.min(6, reached), "mix", 38, "lldlwl"), kind: "endgame" };
  const lowest = PHASE[2];
  return `<section class="ins-sec" id="accuracy" aria-labelledby="h-acc"><div class="sh"><h2 id="h-acc">Accuracy by phase</h2></div>
    <p class="lede">Your <b>endgames</b> run ${PHASE[1][1] - lowest[1]} points below your middlegames${s.prev ? `, and ${lowest[2] - lowest[1]} below the previous ${st.period} games` : ""}.</p>
    <div class="charts"><div>
      ${s.prev ? `<div class="legend" style="margin:0 0 8px;padding:0 12px" aria-hidden="true"><span><i style="background:var(--ins-bar)"></i>Last ${st.period} games</span><span><i style="background:var(--ins-ghost)"></i>Previous ${st.period}</span></div>` : ""}
      ${PHASE.map(([name, cur, prev], i) => {
        const weak = i === 2, d = cur - prev;
        return `<div class="fr phase phase-grid"${weak ? ` role="button" data-find="endgame" tabindex="0" aria-current="false"` : ""}>
          <span class="nm"><b>${name}</b><span>In ${plural(weak ? reached : s.analysed, "game")}</span></span>
          <span class="pb" data-pb="${cur},${s.prev ? prev : ""},${weak ? 1 : 0}"></span>
          <span class="val"><span class="num">${cur}</span>${s.prev ? `<span>${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d)} vs previous</span>` : ""}</span></div>`;
      }).join("")}
      ${btn(ENDGAME.fix[0], `data-fix="endgame" style="margin:10px 0 0 12px"`)}
    </div>
    <div class="chart" data-chart="trend"><h3 class="sub">By month</h3><div class="cv"></div></div></div></section>`;
}
function secTime(s) {
  const fc = (s.total * 0.92) / 100;
  if (!on("clocks")) return `<section class="ins-sec" id="time" aria-labelledby="h-t"><div class="sh"><h2 id="h-t">Time trouble</h2></div>
    <div class="need"><span class="lead">${ic("timer")}</span><span class="txt"><b>No clock times in these games</b><span>Time use needs games that record each move's clock. Lichess and Chess.com games do; most imported PGNs don't.</span></span></div></section>`;
  const rows = TIME.map((t) => {
    FIND[t.id] = { pos: t.pos, fix: t.fix, games: gamesFor(t.id.length + 3, Math.min(6, sc(t.n, fc, 1)), "mix", t.id === "early" ? 7 : 34, t.id === "flag" ? "l" : "lldl"), kind: "time" };
    return `<div class="fr t-grid" role="button" data-find="${t.id}" tabindex="0" aria-current="false"><span class="nm"><b>${t.title}</b><span>${t.sub(fc, s.prev)}</span></span><span class="ib dim" aria-hidden="true">${ic("chevron-right", 14)}</span></div>`;
  }).join("");
  return `<section class="ins-sec" id="time" aria-labelledby="h-t"><div class="sh"><h2 id="h-t">Time trouble</h2><span class="aside">From ${plural(Math.round(s.total * 0.92), "game")} with clock times</span></div>
    <p class="lede">With <b>under 30 seconds</b> left you make an error every 4 moves; with over 2 minutes, every 25.</p>
    <div class="charts"><div class="chart" data-chart="clock"><h3 class="sub">Errors per 10 moves, by clock left</h3><div class="cv"></div></div><div>${rows}</div></div></section>`;
}
function secMistakes(s) {
  const rows = THEMES.map((t) => ({ ...t, errs: sc(t.errs, s.fa), games: sc(t.games, s.fa) })).filter((t) => t.errs >= 2).sort((a, b) => b.errs - a.errs);
  const max = rows[0]?.errs || 1;
  const body = rows.map((t) => {
    FIND[t.id] = { pos: t.pos, fix: ["Solve puzzles", `toast:${t.name} puzzles`], games: gamesFor(t.id.length + 6, Math.min(6, t.games), "mix", 22, "lldllw"), kind: "theme" };
    return `<div class="fr m-grid" role="row" data-find="${t.id}" tabindex="0" aria-current="false"><span class="nm" role="cell"><b>${t.name}</b><span>In ${plural(t.games, "game")}${s.prev ? ` · previous ${st.period}: ${t.prev} errors` : ""}</span></span>
      <span class="tb-w" role="cell" data-tb="${t.errs},${max}"></span><span class="num" role="cell">${t.errs}</span><span class="fx" role="cell">${fixBtn(FIND[t.id].fix, t.id)}</span></div>`;
  }).join("");
  const puz = on("puzzles") ? `<div class="puz"><span class="lead">${ic("puzzle")}</span><span class="nm" style="flex:1"><b>${sc(82, s.fa)} puzzles from these games, ${sc(12, s.fa)} due</b><span>${sc(41, s.fa)} from your mistakes · ${sc(23, s.fa)} missed chances · ${sc(18, s.fa)} opponent's chances</span></span>${btn("Train", `data-toast="Puzzles from your games"`)}</div>` : "";
  const top = rows[0];
  return `<section class="ins-sec" id="mistakes" aria-labelledby="h-m"><div class="sh"><h2 id="h-m">Mistakes that repeat</h2><span class="aside">Errors per puzzle theme</span></div>
    ${top ? `<p class="lede"><b>${top.many}</b> are behind ${top.errs} of your errors, more than any other theme.</p>` : ""}${rows.length ? `<div role="table" aria-labelledby="h-m"><div class="sr" role="row"><span role="columnheader">Theme</span><span role="columnheader">Share</span><span role="columnheader">Errors</span><span role="columnheader">Fix</span></div>${body}</div>` : ""}${puz}</section>`;
}
function secNeed(s) {
  const short = s.total < 20;
  return `<section class="ins-sec" id="accuracy"><div class="need few"><span class="eng" data-pattern="engraving" aria-hidden="true"></span><span class="txt">
    <b>Accuracy, time trouble and mistakes need 20 analysed games</b>
    <span>${short ? `Only ${plural(s.total, "game")} match these filters.` : `${s.analysed} of ${plural(s.total, "game")} analysed so far.`}</span>
    ${short ? "" : `<span class="need-bar" data-loader="bar" data-size="sm" data-value="${s.analysed}" data-max="20" data-still role="progressbar" aria-label="Analysed games" aria-valuemin="0" aria-valuemax="20" aria-valuenow="${s.analysed}"></span>`}
    <span class="acts">${short ? btn("Show all games", "data-clear") : btn(`Analyse ${20 - s.analysed} more`, "data-analyse")}</span></span></div></section>`;
}
function emptyAll() {
  return `<div class="empty-all back" data-pattern="backdrop"><div class="card"><h2>No games yet</h2>
    <p>Insights come from your games. Connect an account and your recent games are fetched and analysed.</p>
    <div class="acts">${btn("Connect Lichess", 'data-toast="Connected accounts"', "btn pri")}${btn("Connect Chess.com", 'data-toast="Connected accounts"')}${btn(`${ic("file-up")}Import PGN`, 'data-toast="Import PGN"', "btn ghost")}</div></div></div>`;
}
function emptySlice() {
  const what = [st.speed !== "all" && optLabel("speed", st.speed).toLowerCase(), st.source !== "all" && optLabel("source", st.source)].filter(Boolean).join(" ");
  return `<div class="empty-all"><span class="eng" data-pattern="engraving" aria-hidden="true"></span><h2>No ${what} games in your last ${st.period}</h2>
    <div class="acts">${btn("Show all games", "data-clear")}</div></div>`;
}
/* ---------- filter bar ---------- */
function bar(s) {
  const flt = (k) => {
    const v = st[k], nd = v !== FILTERS[k].def;
    return `<button type="button" class="flt" data-flt="${k}" aria-haspopup="menu" aria-expanded="false" aria-label="${FILTERS[k].label}: ${optLabel(k, v)}">${nd ? '<i class="dot" aria-hidden="true"></i>' : ""}${optLabel(k, v)}${ic("chevron-down", 14)}</button>`;
  };
  const any = st.period !== 100 || st.source !== "all" || st.speed !== "all";
  let base = "";
  if (s.total) {
    if (s.running) base = `<span data-loader="bar" data-size="sm" data-value="${s.analysed}" data-max="${s.total}" data-key="ins-run"${st.paused ? " data-still" : ""} role="progressbar" aria-label="Analysed games" aria-valuemin="0" aria-valuemax="${s.total}" aria-valuenow="${s.analysed}"></span><span><b>${s.analysed} of ${s.total}</b> analysed${st.paused ? ", paused" : ""}</span>${btn(`${ic(st.paused ? "play" : "pause", 14)}${st.paused ? "Resume" : "Pause"}`, "data-pause", "btn ghost")}`;
    else if (s.enough) base = `<span><span class="long">From </span><b>${s.analysed}</b> analysed games of ${s.total}</span>${s.analysed < s.total ? btn(`Analyse ${s.total - s.analysed} more`, "data-analyse") : ""}`;
  }
  return `${flt("period")}${flt("source")}${flt("speed")}${any ? btn("Clear", "data-clear", "lnk flt-clear") : ""}<span class="base">${base}</span>`;
}

/* ---------- detail pane ---------- */
function paneHTML(id, s) {
  const F = FIND[id];
  if (!F) return "";
  const p = F.pos, review = (g) => `../review/?game=${g.id}&move=${g.move}&side=${g.side}`;
  const acts = [];
  const fixA = (fx, pri) => {
    if (fx[1] === "review") return `<a class="btn${pri ? " pri" : ""}" href="${review(F.games[0])}">${fx[0]}</a>`;
    if (fx[1].startsWith("toast:")) return btn(fx[0], `data-toast="${fx[1].slice(6)}"`, "btn" + (pri ? " pri" : ""));
    return `<a class="btn${pri ? " pri" : ""}" href="${fx[1]}">${fx[0]}</a>`;
  };
  acts.push(fixA(F.fix, true));
  if (F.alt) acts.push(fixA(F.alt, false));
  acts.push(`<a class="btn ghost" href="../analysis/?fen=${encodeURIComponent(p.fen)}">${ic("microscope", 14)}Open on board</a>`);
  const RES = { won: "W", lost: "L", drawn: "D" };
  return `<div class="pn-top"><span class="t"><span>${p.ctx}</span><h2>${p.title}</h2></span></div>
    <div class="pn-board" data-board></div>
    <p class="pn-note">${p.note}</p>
    ${p.keys.length ? `<div class="pn-keys" aria-hidden="true">${p.keys.map(([k, t]) => `<span><i class="${k}"></i>${t}</span>`).join("")}</div>` : ""}
    <div class="pn-acts">${acts.join("")}</div>
    <div class="pn-games"><h3>Games <span class="n">${F.games.length}</span></h3><ul class="pn-list">${F.games.map((g) =>
      `<li><a class="gr" href="${review(g)}" aria-label="Review: ${g.res} against ${g.opp}, ${g.date}, move ${g.move}"><span class="res ${g.res}" aria-hidden="true">${RES[g.res]}</span>
        <span class="nm"><b><i class="sd ${g.side}" aria-hidden="true"></i>vs ${g.opp} <span class="num muted">${g.rt}</span></b><span>${g.speed} · ${g.site} · ${g.date}</span></span>
        ${s.enough ? `<span class="acc">${g.acc}%<span>move ${g.move}</span></span>` : `<span class="acc"><span>move ${g.move}</span></span>`}</a></li>`).join("")}</ul></div>`;
}
function sizeBoard() {
  const pane = main.querySelector(".ins-pane"), host = pane?.querySelector("[data-board]");
  if (!host || pane.hidden) return;
  const F = FIND[st.sel];
  const bs = Math.floor(Math.max(200, Math.min(pane.clientWidth - 32, pane.clientHeight * 0.5)) / 8) * 8;
  host.innerHTML = boardHTML(F.pos, bs);
}

/* ---------- paint ---------- */
function paint() {
  FIND = {};
  const s = slice(), rep = main.querySelector(".ins-report"), y = rep ? rep.scrollTop : 0;
  const hasGames = on("games"), any = hasGames && s.total > 0;
  let report;
  if (!hasGames) report = emptyAll();
  else if (!s.total) report = emptySlice();
  else report = secOpenings(s) + (s.enough ? secAccuracy(s) + secTime(s) + secMistakes(s) : secNeed(s));
  const ids = Object.keys(FIND);
  if (!ids.includes(st.sel)) st.sel = ids[0] || null;
  const fk = focusKey();
  root.innerHTML = `<div class="ins-bar" role="group" aria-label="Filters"${hasGames ? "" : " hidden"}>${hasGames ? bar(s) : ""}</div>
    <div class="ins-band"${on("offline") && hasGames ? "" : " hidden"}>${ic("cloud-off")}<span>You're offline. Showing games synced 2 h ago; new Lichess and Chess.com games arrive when you're back.</span></div>
    <div class="ins-work${any && st.sel ? "" : " solo"}"><div class="ins-report">${report}</div>
    <aside class="ins-pane" aria-label="Selected finding"${any && st.sel ? "" : " hidden"}>${st.sel ? paneHTML(st.sel, s) : ""}</aside></div>`;
  main.querySelector(".ins-report").scrollTop = y;
  markSel(); drawCharts(); sizeBoard(); paintShell(s); paintProto();
  restoreFocus(fk);
}
// repaints put focus back on the same control (by its data key); a control that went away hands it to the first filter
const FK = ["flt", "find", "fix", "pause", "analyse", "clear", "toast"];
function focusKey() {
  const a = document.activeElement;
  if (!a || !root.contains(a)) return null;
  const k = FK.find((x) => a.dataset?.[x] !== undefined);
  return k ? `[data-${k}${a.dataset[k] ? `="${CSS.escape(a.dataset[k])}"` : ""}]` : null;
}
function restoreFocus(k) {
  if (!k || (document.activeElement && document.activeElement !== document.body)) return;
  (root.querySelector(k) || root.querySelector("[data-flt]") || root.querySelector("[data-find]"))?.focus({ preventScroll: true });
}
function markSel() {
  main.querySelectorAll("[data-find]").forEach((r) => r.setAttribute("aria-current", r.dataset.find === st.sel));
}
function select(id, focusPane) {
  if (!FIND[id] || id === st.sel) return;
  st.sel = id;
  const pane = main.querySelector(".ins-pane");
  pane.innerHTML = paneHTML(id, slice());
  markSel(); sizeBoard();
  live(`Shown on the right: ${FIND[id].pos.ctx.replace(/ · /g, ", ")}.`);
  if (focusPane) pane.querySelector(".pn-acts .btn")?.focus();
}
function drawCharts() {
  // a redraw replaces the hit areas: drop the tooltip, and put focus back on the same one
  const fh = document.activeElement?.closest?.(".hit"), fc = fh?.closest("[data-chart]")?.dataset.chart, fi = fh ? [...fh.ownerSVGElement.querySelectorAll(".hit")].indexOf(fh) : -1;
  hideTip();
  main.querySelectorAll("[data-pb]").forEach((el) => { const [c, p, h] = el.dataset.pb.split(","); el.innerHTML = phaseBar(Math.max(60, el.clientWidth), +c, p === "" ? null : +p, h === "1"); });
  main.querySelectorAll("[data-tb]").forEach((el) => { const [v, m] = el.dataset.tb.split(","); el.innerHTML = themeBar(Math.max(40, el.clientWidth), +v, +m); });
  const s = slice();
  main.querySelectorAll("[data-chart]").forEach((c) => { const cv = c.querySelector(".cv"), w = Math.max(220, Math.min(560, cv.clientWidth)); cv.innerHTML = c.dataset.chart === "trend" ? trendSVG(w, s) : clockSVG(w); });
  if (fc) main.querySelectorAll(`[data-chart="${fc}"] .hit`)[fi]?.focus({ preventScroll: true });
}
let shellKey = "";
function paintShell(s) {
  document.querySelector(".tb .job").hidden = true;   // progress shows in the filter row here
  const sync = document.querySelector(".acct .an span");
  if (sync) sync.textContent = on("offline") ? "Offline" : "Synced just now";
  const chat = document.querySelector(".coachcol [data-chat]");
  const key = [on("games"), s.enough].join();
  if (chat?.setOpener && key !== shellKey) {
    shellKey = key;
    chat.setOpener(!on("games") ? { text: "Connect Lichess or Chess.com and I'll look for patterns across your games with you.", acts: ["Connect Lichess", "What can you do?"] }
      : !s.enough ? { text: "Once 20 of your games are analysed I can tell you where your games slip. Your openings already show a pattern in the Alapin.", acts: ["What happens in the Alapin?", "Analyse more games"] }
      : { text: "Your endgames are where your last games slip most, and the Alapin keeps costing you. Want to start with one?", acts: ["Show me the endgame", "Go through the Alapin"] });
  }
}
function paintProto() {
  const preset = Object.keys(PRESETS).find((k) => PRESETS[k].length === st.on.size && PRESETS[k].every(on));
  document.querySelectorAll("[data-data]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.data === preset));
  const cp = document.querySelector(".conds");
  cp.hidden = !st.conds;
  document.querySelector("[data-act=conds]").setAttribute("aria-expanded", st.conds);
  cp.innerHTML = CONDS.map(([k, t]) => `<label><input type="checkbox" data-cond="${k}"${on(k) ? " checked" : ""}> ${t}</label>`).join("");
}

/* ---------- menus ---------- */
let menu = null, menuBtn = null;
function closeMenu(focus) {
  if (!menu) return;
  menu.remove(); menu = null;
  menuBtn?.setAttribute("aria-expanded", "false");
  if (focus) main.querySelector(`[data-flt="${menuBtn.dataset.flt}"]`)?.focus();
  menuBtn = null;
}
function openMenu(b) {
  const k = b.dataset.flt;
  closeMenu();
  menuBtn = b; b.setAttribute("aria-expanded", "true");
  menu = document.createElement("div");
  menu.className = "ins-menu"; menu.setAttribute("role", "menu"); menu.setAttribute("aria-label", FILTERS[k].label);
  const count = (v) => { const t = { ...st, [k]: v }; return Math.round(t.period * SRC_F[t.source] * SPD_F[t.speed]); };
  menu.innerHTML = FILTERS[k].opts.map(([v, t]) => `<button type="button" role="menuitemradio" aria-checked="${st[k] === v}" data-v="${v}"><span class="ck">${st[k] === v ? ic("check", 14) : ""}</span><span>${t}</span><em>${count(v)}</em></button>`).join("");
  document.body.append(menu);
  const r = b.getBoundingClientRect(), h = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + "px";
  menu.style.top = (r.bottom + 4 + h > innerHeight - 8 ? Math.max(8, r.top - 4 - h) : r.bottom + 4) + "px";
  (menu.querySelector("[aria-checked=true]") || menu.querySelector("button")).focus();
  menu.addEventListener("click", (e) => {
    const o = e.target.closest("[data-v]");
    if (!o) return;
    st[k] = k === "period" ? +o.dataset.v : o.dataset.v;
    st.runN = null;
    closeMenu(); paint();
    main.querySelector(`[data-flt="${k}"]`)?.focus();
    const n = slice(); live(`${optLabel(k, st[k])}: ${plural(n.total, "game")}.`);
  });
  menu.addEventListener("keydown", (e) => {
    const items = [...menu.querySelectorAll("button")], i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus(); }
    if (e.key === "Home") { e.preventDefault(); items[0].focus(); }
    if (e.key === "End") { e.preventDefault(); items[items.length - 1].focus(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
    if (e.key === "Tab") closeMenu(true); // close, then Tab moves on from the filter
  });
}

/* ---------- tooltip ---------- */
const tip = document.createElement("div");
tip.className = "ins-tip"; tip.hidden = true; tip.setAttribute("aria-hidden", "true");
document.body.append(tip);
function showTip(el, x, y) {
  const [v, l] = el.dataset.tip.split("|");
  tip.replaceChildren(Object.assign(document.createElement("b"), { textContent: v }), Object.assign(document.createElement("span"), { textContent: l }));
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(x - w / 2, innerWidth - w - 8)) + "px";
  tip.style.top = Math.max(8, y - h - 12) + "px";
  const svg = el.ownerSVGElement, xh = svg?.querySelector(".xh");
  if (xh && el.dataset.x) { xh.setAttribute("x1", el.dataset.x); xh.setAttribute("x2", el.dataset.x); xh.setAttribute("visibility", "visible"); }
  el.parentNode.classList?.add("on");
}
function hideTip(el) {
  tip.hidden = true;
  el?.ownerSVGElement?.querySelector(".xh")?.setAttribute("visibility", "hidden");
  el?.parentNode.classList?.remove("on");
}
main.addEventListener("pointermove", (e) => { const h = e.target.closest?.(".hit"); if (h) showTip(h, e.clientX, h.getBoundingClientRect().top); });
main.addEventListener("pointerout", (e) => { const h = e.target.closest?.(".hit"); if (h) hideTip(h); });
main.addEventListener("focusin", (e) => { const h = e.target.closest?.(".hit"); if (h) { const r = h.getBoundingClientRect(); showTip(h, r.left + r.width / 2, r.top); } });
main.addEventListener("focusout", (e) => { const h = e.target.closest?.(".hit"); if (h) hideTip(h); });

/* ---------- events ---------- */
const note = (title) => SHELL.toast({ id: "t" + Date.now(), icon: "circle-help", title, sub: "Not in this prototype yet.", acts: [] });
document.addEventListener("click", (e) => {
  if (menu && !menu.contains(e.target) && !e.target.closest("[data-flt]")) closeMenu();
  const a = e.target.closest("[data-act],[data-data],[data-flt],[data-fix],[data-find],[data-toast],[data-clear],[data-analyse],[data-pause]");
  if (!a) return;
  const d = a.dataset;
  if (d.data) { st.on = new Set(PRESETS[d.data]); st.runN = null; st.paused = false; return paint(); }
  if (d.act === "conds") { st.conds = !st.conds; return paintProto(); }
  if (d.flt) return menu && menuBtn === a ? closeMenu() : openMenu(a);
  if (d.toast) return note(d.toast);
  if (d.clear !== undefined) { st.period = 100; st.source = "all"; st.speed = "all"; paint(); return live("Filters cleared: last 100 games, all sources, all speeds."); }
  if (d.pause !== undefined) { st.paused = !st.paused; paint(); return live(st.paused ? "Analysis paused." : "Analysis resumed."); }
  if (d.analyse !== undefined) {
    const s = slice();
    st.on.add("running"); st.on.add("analysed"); st.paused = false; st.runN = s.analysed;
    paint(); main.querySelector("[data-pause]")?.focus(); return live(`Analysing ${s.total - s.analysed} more games.`);
  }
  if (d.fix) {
    const F = FIND[d.fix], fx = F.fix;
    if (fx[1].startsWith("toast:")) return note(fx[1].slice(6));
    location.href = fx[1] === "review" ? `../review/?game=${F.games[0].id}&move=${F.games[0].move}` : fx[1];
    return;
  }
  if (d.find) select(d.find);
});
document.addEventListener("keydown", (e) => {
  const r = e.target.closest?.("[data-find]");
  if (!r || e.target !== r) return;
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(r.dataset.find, true); return; }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    const rows = [...main.querySelectorAll("[data-find]")], i = rows.indexOf(r), n = rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
    e.preventDefault(); n.focus(); n.scrollIntoView({ block: "nearest" }); select(n.dataset.find);
  }
});
document.addEventListener("change", (e) => {
  const k = e.target.dataset.cond;
  if (!k) return;
  e.target.checked ? st.on.add(k) : st.on.delete(k);
  st.runN = null;
  paint();
  document.querySelector(`[data-cond=${k}]`)?.focus();
});
let rzT;
SHELL.split({ host: main, before: () => main.querySelector(".ins-pane") ? main.querySelector(".ins-report") : null, prop: "--ins-pw", key: "ins-pw", min: 300, max: (W) => Math.min(720, W - 420), label: "Pane width", onChange: () => requestAnimationFrame(() => { drawCharts(); sizeBoard(); }) });
new ResizeObserver(() => { cancelAnimationFrame(rzT); rzT = requestAnimationFrame(() => { drawCharts(); sizeBoard(); if (menu) closeMenu(); }); }).observe(main);

paint();
// an incoming link can land on a section (?section=time) or a finding (?find=fork)
const sec = Q.get("section");
if (sec) main.querySelector(`#${CSS.escape(sec)}`)?.scrollIntoView({ block: "start" });
else if (Q.get("find")) main.querySelector(`[data-find="${CSS.escape(st.sel || "")}"]`)?.scrollIntoView({ block: "center" });
})();
