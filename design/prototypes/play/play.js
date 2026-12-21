// Play prototype: setup → game → game over, on one screen. The opponent plays random legal moves
// (chess.js), clocks tick, and every state Play can be in is reachable from the Prototype bar or the
// URL: ?state=setup|game|over, &opp=maia|stockfish|lc0|pool|friend|ai, &tc=5+3, &color=white|black|random,
// &from=position (a position handed in, e.g. Analysis › Play from here).
(() => {
const { ic } = SHELL;
Object.assign(SHELL.ICONS, {
  flag: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  handshake: '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>',
  bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
  "user-plus": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  infinity: '<path d="M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
  minus: '<path d="M5 12h14"/>',
  "rotate-ccw": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  "arrow-up-down": '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
  "circle-pause": '<circle cx="12" cy="12" r="10"/><line x1="10" x2="10" y1="15" y2="9"/><line x1="14" x2="14" y1="15" y2="9"/>',
  "wifi-off": '<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>',
});
const C = window.CHESS, TREE = window.TREE;
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const PC = "../home/pieces/", CL = "../coach-lab/";
const PIECE = { K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight", P: "Pawn" };
const main = document.querySelector("main.playscr");

/* ---------- what Play offers (Chaturanga's opponents and presets) ---------- */
// features/play/play-card-views.tsx, PlaySettingsDialog.tsx; Maia 3 rating 600–2600 (one Maia);
// strength only where the engine supports a limited strength (Stockfish's UCI_Elo).
// The coach (coach-lab's figure and name) can sit across the board too, playing as any engine.
const COACH = () => (typeof coachName === "function" ? coachName() : "Tusky");
const coachFig = (px) => (typeof figure === "function" ? figure("coach", px) : "");
const OPP = {
  coach: { group: "coach", get name() { return COACH(); }, sub: "Plays as any engine, talks through your mistakes", coach: true },
  maia: { group: "engine", name: "Maia 3", sub: "Plays like a human", img: "maia.webp" },
  stockfish: { group: "engine", name: "Stockfish 17.1", img: "stockfish.webp", strength: true },
  lc0: { group: "engine", name: "Lc0 0.31", img: "lc0.webp" },
  pool: { group: "lichess", name: "Quick pairing", sub: "Lichess's rapid and classical pools", icon: "globe" },
  friend: { group: "lichess", name: "Challenge a friend", sub: "By Lichess username", icon: "user-plus" },
  ai: { group: "lichess", name: "Play the Lichess AI", sub: "Levels 1 to 8", icon: "bot" },
};
// time-control.ts ENGINE_CLOCK_PRESETS; lichess-game.ts SEEK_PRESETS and CHALLENGE_PRESETS
const CLOCKS = {
  coach: ["none", "2+1", "3+0", "5+0", "5+3", "15+10", "custom"],
  engine: ["none", "2+1", "3+0", "5+0", "5+3", "15+10", "custom"],
  pool: ["10+0", "10+5", "15+10", "30+0", "30+20"],
  challenge: ["3+2", "5+0", "5+3", "10+0", "15+10"],
};
const clockKind = (o) => (o === "coach" ? "coach" : OPP[o].group === "engine" ? "engine" : o === "pool" ? "pool" : "challenge");
const engineLike = (o) => OPP[o].group !== "lichess";
// which colour choice an opponent keeps: none for Quick pairing (Lichess picks)
const colorKey = (o) => (o === "pool" ? null : o === "coach" ? "coach" : OPP[o].group === "engine" ? "engine" : o);
const PLAYS_AS = [["maia", "Maia 3"], ["stockfish", "Stockfish 17.1"], ["lc0", "Lc0 0.31"]];
const RATINGS = Array.from({ length: 21 }, (_, i) => 600 + i * 100);
const STRENGTHS = ["full", 1400, 1600, 1800, 2000, 2200, 2400, 2600, 2800, 3000];
const ME = { name: "ayush", ratings: { Bullet: 1480, Blitz: 1548, Rapid: 1712, Classical: null } };
const parseTc = (id, custom) => id === "none" ? null : id === "custom" ? { m: custom.m, i: custom.i } : { m: +id.split("+")[0], i: +id.split("+")[1] };
// lichess-game.ts speedForClock
const speedOf = (m, i) => { const t = m * 60 + 40 * i; return t < 30 ? "UltraBullet" : t < 180 ? "Bullet" : t < 480 ? "Blitz" : t < 1500 ? "Rapid" : "Classical"; };
// time-control.ts clockText / engineClockText
const tcText = (tc) => !tc ? "No clock" : `${speedOf(tc.m, tc.i)} · ${tc.m} min + ${tc.i} s`;

/* ---------- prototype conditions ---------- */
const CONDS = [
  ["lichess", "Lichess connected"], ["maia", "Maia 3 installed"], ["pos", "Position handed in"],
  ["seek", "Waiting for opponent"], ["offer", "Opponent offers a draw"], ["gone", "Opponent left the game"],
  ["reconn", "Reconnecting"], ["resume", "Resumed after restart"], ["mistake", "Coach spots a mistake"], ["starting", "Engine starting"],
  ["offline", "Offline"],
];
const BASE = ["lichess", "maia"];
const PRESETS = { setup: BASE, coach: BASE, lichess: BASE, engine: BASE, over: BASE };
const q = new URLSearchParams(location.search);
const st = {
  on: new Set(BASE), conds: false, preset: null, flip: false,
  setup: { opp: OPP[q.get("opp")] ? q.get("opp") : "maia", rating: 1700, strength: "full", level: 3, friend: "", rated: true,
    tc: { coach: "none", engine: "5+3", pool: "10+0", challenge: "5+3" }, custom: { m: 10, i: 5 }, color: { coach: "white", engine: "white", friend: "random", ai: "white" }, from: "new", coachAs: "maia" },
  wait: null, dl: null, connecting: false,
};
const on = (k) => st.on.has(k);
const S = st.setup;
if (q.get("tc")) { const k = clockKind(S.opp); if (CLOCKS[k].includes(q.get("tc"))) S.tc[k] = q.get("tc"); }
if (q.get("color")) { const k = colorKey(S.opp); if (k && ["white", "black", "random"].includes(q.get("color")) && (k === "friend" || q.get("color") !== "random")) S.color[k] = q.get("color"); }
if (q.get("from") === "position") { st.on.add("pos"); S.from = "position"; }

// the position a handoff brings (Analysis › Play from here): the sample game after 12…b5
const HANDOFF = TREE[11];
const handoffHint = () => { const s = C.parse(HANDOFF.fen); return `Move ${s.full} · ${s.turn === "w" ? "White" : "Black"} to move`; };

/* ---------- game ---------- */
let G = null;                 // the game on the board, null in setup
let viewIdx = null;           // a past move being looked at (index into G.moves), null = the latest
let sel = null, focusSq = null, thinkT = null, tickT = null, lastTick = 0, msgT = null, resignT = null, goneT = null;

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const hue = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
function avatar(p, side, cls = "") {
  if (p.coach) return `<span class="pav coachav ${cls}" aria-hidden="true">${coachFig(28)}${side ? `<i class="sd ${side}"></i>` : ""}</span>`;
  const inner = p.img ? `<img src="${CL}${p.img}" alt="">` : p.icon ? ic(p.icon, 16) : p.name[0].toUpperCase();
  return `<span class="pav${p.me ? " me" : ""}${p.icon ? " tile" : ""} ${cls}"${p.me ? ' data-avatar="me"' : ""} style="--h:${hue(p.name)}" aria-hidden="true">${inner}${side ? `<i class="sd ${side}"></i>` : ""}</span>`;
}
const youName = () => ({ name: ME.name, me: true });

// who you face, as named on the board (engine-game.ts maiaPlayerName etc.)
const playsAs = () => S.coachAs === "maia" ? `Maia ${S.rating}` : S.coachAs === "stockfish" ? (S.strength === "full" ? "Stockfish 17.1" : `Stockfish 17.1 at ${S.strength}`) : "Lc0 0.31";
function opponentFor(o) {
  if (o === "coach") return { name: COACH(), coach: true, as: playsAs(), engine: true };
  if (o === "maia") return { name: `Maia ${S.rating}`, img: "maia.webp", engine: true };
  if (o === "stockfish") return { name: "Stockfish 17.1", rating: S.strength === "full" ? null : S.strength, img: "stockfish.webp", engine: true };
  if (o === "lc0") return { name: "Lc0 0.31", img: "lc0.webp", engine: true };
  if (o === "pool") return { name: "knightowl_22", rating: 1734 };
  if (o === "friend") return { name: S.friend.trim() || "mehta_s", rating: 1712 };
  return { name: `Lichess AI level ${S.level}`, icon: "bot" };
}

function newGame({ opp, you, tc, fen = START, moves = [], clocks = null, lichess, rated, oppInfo }) {
  clearTimeout(thinkT); clearTimeout(goneT);
  const s = C.parse(fen);
  G = { opp, you, start: fen, s, moves, lichess, rated, o: oppInfo || opponentFor(opp), tc,
    clock: tc ? { w: clocks ? clocks.w : tc.m * 60000, b: clocks ? clocks.b : tc.m * 60000, inc: tc.i * 1000 } : null,
    over: null, offered: false, confirm: false, msg: "", goneLeft: null,
    coach: opp === "coach", pause: null, forced: null, takebacks: 0, moments: [], evals: null, check: null };
  for (const m of moves) G.s = C.parse(m.fen);
  viewIdx = null; sel = null;
  lastTick = performance.now();
}
// the sample game (analysis/game.js) to move 16, as a game in progress
function scripted(plies) {
  return TREE.slice(0, plies).map((n) => ({ san: n.san, fen: n.fen, from: n.lm.slice(0, 2), to: n.lm.slice(2, 4) === "h1" && n.san === "O-O" ? "g1" : n.lm.slice(2, 4) === "h8" && n.san === "O-O" ? "g8" : n.lm.slice(2, 4) }));
}
const clkMs = (t) => { const [m, s] = t.split(":").map(Number); return (m * 60 + s) * 1000; };
// castling as king to its square (review-data.js writes e1h1)
const kingTo = (san, to) => (san.startsWith("O-O") ? (san.startsWith("O-O-O") ? "c" : "g") + to[1] : to);
// Game over shows the game Review opens (review-data.js): its moves and Stockfish's evaluation after each
function reviewGame() {
  const RG = window.RV_GAME, SF = window.RV_SF, key = (f) => f.split(" ").slice(0, 4).join(" ");
  const ev = (f) => { const l = SF[key(f)]?.lines?.[0]; return !l ? 0 : l.mate != null ? (l.mate > 0 ? 10 : -10) : l.cp / 100; };
  const last = (odd) => RG.filter((p) => p.ply % 2 === odd).pop()?.clk || "10:00";
  return {
    moves: RG.map((p) => ({ san: p.san, fen: p.fen, from: p.uci.slice(0, 2), to: kingTo(p.san, p.uci.slice(2, 4)) })),
    evals: [ev(START), ...RG.map((p) => ev(p.fen))], clocks: { w: clkMs(last(1)), b: clkMs(last(0)) },
  };
}
function scriptedClocks(plies) {
  const w = TREE.slice(0, plies).filter((n) => n.ply % 2).pop(), b = TREE.slice(0, plies).filter((n) => !(n.ply % 2)).pop();
  return { w: clkMs(w?.clk || "10:00"), b: clkMs(b?.clk || "10:00") };
}

function startFromSetup() {
  const o = S.opp, kind = clockKind(o), engine = engineLike(o);
  const tc = parseTc(S.tc[kind], S.custom);
  let color = o === "pool" ? (Math.random() < 0.5 ? "white" : "black") : S.color[colorKey(o)];
  if (color === "random") color = Math.random() < 0.5 ? "white" : "black";
  const fen = engine && on("pos") && S.from === "position" ? HANDOFF.fen : START;
  newGame({ opp: o, you: color[0], tc, fen, lichess: !engine, rated: o === "ai" || o === "coach" ? false : S.rated });
  st.flip = G.you === "b";
  enterGame(true);
  if (G.coach) coachStart();
}
function enterGame(animate) {
  main.classList.remove("is-setup");
  if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) { main.classList.add("starting"); setTimeout(() => main.classList.remove("starting"), 320); }
  paint();
  if (G.lichess && on("gone")) startGone();
  maybeThink();
  main.querySelector(".bd .q[tabindex='0']")?.focus({ preventScroll: true });
}

const turn = () => G.s.turn;
const myTurn = () => G && !G.over && !G.pause && turn() === G.you && viewIdx === null && !(G.lichess && on("reconn"));
const plies = () => G.moves.length;
const canAbort = () => G.lichess && plies() < 2;
const oppSide = () => (G.you === "w" ? "b" : "w");

function play(m, all) {
  const san = C.san(G.s, m, all), mover = turn(), prev = G.s, prevClock = G.clock && { ...G.clock };
  G.s = C.make(G.s, m);
  G.moves.push({ san, fen: C.fen(G.s), from: C.name(m.from), to: C.name(m.to) });
  // the background lab's move ripple (theme-bridge) starts from this square on the user's own moves
  dispatchEvent(new CustomEvent("ash:move", { detail: { sq: C.name(m.to), side: mover, mine: mover === G.you } }));
  if (G.clock) G.clock[mover] += G.clock.inc;
  G.offered = false; G.confirm = false;
  if (mover === G.you) { G.msg = ""; }
  // the opponent's moves are said in words (the persistent status region); yours you just made
  const said = mover === G.you ? "" : `${G.o.name} played ${sanWords(san)}.`;
  const end = C.status(G.s);
  if (end) {
    if (end.end === "mate") return finish(end.winner, "checkmate", said);
    return finish(null, { stalemate: "stalemate", material: "insufficient material", fifty: "the fifty-move rule" }[end.end], said);
  }
  if (said) announce(said);
  // against the coach: a move that loses material stops the game until you decide
  if (G.coach && mover === G.you && spotMistake(prev, prevClock, m)) return;
  paint();
  maybeThink();
}
function maybeThink() {
  clearTimeout(thinkT);
  if (!G || G.over || G.pause || turn() === G.you || (G.lichess && on("gone"))) return;
  // Maia thinks like a person in a timed game; engines answer fast; Lichess players take a moment
  const d = G.opp === "maia" && G.tc ? 900 + Math.random() * 1800 : G.lichess ? 700 + Math.random() * 1600 : 350 + Math.random() * 300;
  thinkT = setTimeout(() => {
    if (!G || G.over || turn() === G.you) return;
    const all = C.legal(G.s).filter((m) => !m.promo || m.promo === "Q");
    const f = G.forced && all.find((m) => m.from === G.forced.from && m.to === G.forced.to);
    G.forced = null;
    play(f || choose(all), all);
  }, d);
}
// a mate when there is one, often a capture, otherwise anything legal
function choose(all) {
  for (const m of all) { const n = C.make(G.s, m); if (C.inCheck(n) && !C.legal(n).length) return m; }
  const V = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const caps = all.filter((m) => m.cap).sort((a, b) => (V[(G.s.b[b.to] || "p").toLowerCase()] || 1) - (V[(G.s.b[a.to] || "p").toLowerCase()] || 1));
  if (caps.length && Math.random() < 0.7) return caps[0];
  return all[Math.floor(Math.random() * all.length)];
}

// winner: "w" | "b" | null (a draw); how: why it ended
function finish(winner, how, said = "") {
  clearTimeout(thinkT); clearTimeout(goneT); clearTimeout(resignT);
  const result = winner === "w" ? "1–0" : winner === "b" ? "0–1" : "½–½";
  G.over = { winner, how, result };
  G.pause = null;
  viewIdx = null; sel = null;
  paint();
  const r = resultText(); announce(`${said} ${r.title}, ${r.why}.`.trim());
  if (G.coach) coachSummary();
  startCheck();
}

/* ---------- the game's evaluation (game over) ---------- */
// A finished game gets a quick pass over every move (a dot bar of known length), then the ordered-dither
// graph. The prototype has no engine: material stands in for the evaluation of a game played here.
function matEval(fen) {
  let v = 0;
  for (const p of C.parse(fen).b) if (p) v += (C.colorOf(p) === "w" ? 1 : -1) * (C.VAL[p.toLowerCase()] || 0);
  return v;
}
function startCheck() {
  const g = G, n = plies(); if (!n || g.evals) return;
  g.check = { done: 0, n };
  const step = () => {
    if (G !== g) return;
    g.check.done = Math.min(n, g.check.done + Math.max(1, Math.ceil(n / 12)));
    paintEval();
    if (g.check.done < n) return setTimeout(step, 150);
    SHELL.patterns.finish($('[data-key="play-check"]')).then(() => {
      if (G !== g) return;
      g.check = null; g.evals = [matEval(g.start), ...g.moves.map((m) => matEval(m.fen))]; paintEval();
    });
  };
  setTimeout(step, 150);
}
// winning chances (Lichess's curve, pawns) and the moves that dropped them: 10 points a mistake, 15 a blunder
const winOf = (p) => 100 / (1 + Math.exp(-0.368208 * p));
function evalMarks(ev) {
  const whiteFirst = C.parse(G.start).turn === "w", out = [];
  for (let i = 1; i < ev.length; i++) {
    const m = (i % 2 === 1) === whiteFirst ? 1 : -1, drop = winOf(m * ev[i - 1]) - winOf(m * ev[i]);
    if (drop >= 10) out.push([i, drop >= 15 ? "blunder" : "mistake"]);
  }
  return out;
}
function evalHTML() {
  if (G.check) return `<div class="evw"><span data-loader="bar" data-size="sm" data-value="${G.check.done}" data-max="${G.check.n}" data-key="play-check" data-label="Checking ${G.check.done} of ${G.check.n} moves"></span></div>`;
  if (!G.evals) return "";
  const ev = G.evals, marks = evalMarks(ev), end = ev[ev.length - 1];
  // material alone misses a piece left hanging: the moves the coach stopped on (and you kept) are marked too
  if (G.coach) for (const mo of G.moments) if (mo.kept && mo.ply < ev.length && !marks.some(([i]) => i === mo.ply)) marks.push([mo.ply, "mistake"]);
  marks.sort((x, y) => x[0] - y[0]);
  const ahead = end > 0.5 ? "White ahead" : end < -0.5 ? "Black ahead" : "level";
  const aria = `Evaluation after each move, ${marks.length} mistake${marks.length === 1 ? "" : "s"} marked, ${ahead} at the end`;
  const cur = viewIdx === null ? plies() : viewIdx + 1;
  return `<div class="evg" data-pattern="dither" data-evals="${ev.map((v) => +v.toFixed(2)).join(",")}"${G.you === "b" ? " data-flip" : ""} data-range="6" data-marks="${marks.map(([i, k]) => `${i}:${k}`).join(",")}" data-cursor="${cur}" role="img" aria-label="${aria}"></div><p class="evc">Above the line, you're ahead. Click the graph to see that move.</p>`;
}
function paintEval() { const x = $(".side .evx"); if (x) x.innerHTML = evalHTML(); }

/* ---------- the coach as the opponent ---------- */
// It talks in the coach column: who it plays as, a stop after a move that loses material (take it
// back, show me, play on; its reply and the clocks wait), and a line at the end.
// look: what the coach is looking at; its reply waits behind the coach dots (patterns.js) until the first
// words arrive. A newer line lands the pending one first.
let sayT = null, pendingSay = null;
function flushSay() { clearTimeout(sayT); const f = pendingSay; pendingSay = null; f?.(); }
function coachSay(html, acts = [], look = null) {
  flushSay();
  const th = document.querySelector(".coachcol .thread"); if (!th) return;
  th.querySelectorAll(".msg[data-pc] .acts").forEach((a) => a.remove());
  const el = document.createElement("div");
  el.className = "msg"; el.dataset.pc = "1";
  el.innerHTML = `${coachFig(32)}<div><div class="name" data-coach-name>${COACH()}</div><div class="text"></div></div>`;
  th.append(el);
  const fill = () => {
    el.querySelector(".text").innerHTML = html;
    if (acts.length) el.querySelector(".text").insertAdjacentHTML("afterend", `<div class="acts">${acts.map(([k, t, href]) => `<button type="button" data-act="pc" data-act3="${k}"${href ? ` data-href="${href}"` : ""}>${t}</button>`).join("")}</div>`);
    th.scrollTop = th.scrollHeight;
  };
  if (!look) return fill();
  el.querySelector(".text").innerHTML = `<span class="coach-wait"><span data-loader="coach" data-key="play-coach" aria-hidden="true"></span><span>${look}</span></span>`;
  th.scrollTop = th.scrollHeight;
  pendingSay = fill; sayT = setTimeout(flushSay, 1100);
}
const appEl = () => document.querySelector(".app");
function openCoach() {
  if (appEl().classList.contains("coach-open")) return;
  // the shell focuses the chat box when the column opens; keep focus where it was (the board)
  const f = document.activeElement, wasSq = f?.matches?.(".q");
  SHELL.coach(true);
  setTimeout(() => {
    if (!document.activeElement?.closest?.(".coachcol")) return;
    if (wasSq) main.querySelector(".bd .q[tabindex='0']")?.focus({ preventScroll: true });
    else if (f?.isConnected && f !== document.body) f.focus({ preventScroll: true });
  }, 260);
}
function coachStart() {
  const th = document.querySelector(".coachcol .thread"); if (th) th.innerHTML = "";
  openCoach();
  coachSay(`I'm playing ${G.you === "w" ? "Black" : "White"} as ${esc(G.o.as)}${G.tc ? `, ${tcText(G.tc)}` : ", no clock"}. If one of your moves loses material, I'll stop before I reply.`);
}
const mvTag = (t) => `<span class="mv">${t}</span>`;
function spotMistake(prev, prevClock, m) {
  const t = C.threat(G.s);
  if (!t || t.gain < 2) return false;
  const took = m.cap ? (m.ep ? 1 : C.VAL[prev.b[m.to].toLowerCase()]) : 0;
  if (t.gain - took < 2) return false;
  const label = moveLabel(plies() - 1), piece = PIECE[t.victim.toUpperCase()].toLowerCase(), sq = C.name(t.m.to);
  G.pause = { prev, prevClock, from: C.name(m.from), threat: t, label, piece, sq, shown: false };
  G.moments.push({ label, piece, sq, ply: plies() });
  paint();
  announce(`The coach paused the game before replying to ${label}. Take it back, or play on.`);
  coachSay(t.m.to === m.to
    ? `Before I reply, look at ${mvTag(label)} again. Is your ${piece} on ${sq} safe?`
    : `Before I reply, look at ${mvTag(label)} again. What did it leave undefended?`,
    [["ck-back", "Take it back"], ["ck-show", "Show me"], ["ck-on", "Play on"]], `Looking at ${label}`);
  return true;
}
function coachShow() {
  const P2 = G.pause; if (!P2) return;
  P2.shown = true; paintBoard(); openCoach();
  const t = P2.threat, by = PIECE[G.s.b[t.m.from].toUpperCase()].toLowerCase(), defended = t.gain < C.VAL[t.victim];
  coachSay(`The ${by} on ${C.name(t.m.from)} takes your ${P2.piece} on ${P2.sq}${defended ? "; you can take back, but you come out behind" : ", and nothing of yours can take back"}.`,
    [["ck-back", "Take it back"], ["ck-on", "Play on"]], "Looking at the position");
}
function coachBack() {
  const P2 = G.pause; if (!P2) return;
  G.moves.pop(); G.s = P2.prev; if (P2.prevClock) G.clock = P2.prevClock;
  G.pause = null; G.takebacks++; st.on.delete("mistake");
  focusSq = P2.from; sel = null; lastTick = performance.now();
  paint();
  coachSay("Try again.");
  announce(`${P2.label} taken back. Your move.`);
  main.querySelector(`.q[data-sq="${focusSq}"]`)?.focus({ preventScroll: true });
}
function coachOn() {
  const P2 = G.pause; if (!P2) return;
  G.moments[G.moments.length - 1].kept = true;
  G.forced = P2.threat.m; G.pause = null; st.on.delete("mistake"); lastTick = performance.now();
  paint(); maybeThink();
  main.querySelector(`.q[data-sq="${focusSq}"]`)?.focus({ preventScroll: true });
}
function coachSummary() {
  const o = G.over, tb = G.takebacks, mo = G.moments.find((x) => x.kept) || G.moments[0];
  const head = o.winner === null ? "A draw." : o.winner === G.you ? "You won." : o.how === "resign" ? "You resigned." : "I won this one.";
  let t = `${head} ${tb ? `You took back ${tb} move${tb > 1 ? "s" : ""}.` : "No takebacks this game."}`;
  if (mo) t += mo.kept ? ` The moment that mattered was ${mvTag(mo.label)}, which left your ${mo.piece} on ${mo.sq} to be taken.`
    : ` The moment that mattered was ${mvTag(mo.label)}, before you took it back: it left your ${mo.piece} on ${mo.sq} to be taken.`;
  // with the panel hidden for room, the game's next steps come with the line
  const acts = main.classList.contains("narrow") ? [["go", "Review with the coach", `../review/?side=${G.you}`], ["go", "Analyse", "../analysis/"], ["again", "Play again"]] : [];
  openCoach();
  coachSay(t, acts, "Looking back at the game");
}
// the coach is off during a live game against anyone else: the column closes and its toggle and ⌘J are off
const coachOff = () => !!(G && !G.over && !G.coach);
let gated = false, wasOpen = false;
function coachGate() {
  const btn = document.querySelector('.tb [data-act="coach"]'); if (!btn) return;
  const off = coachOff();
  // off, not disabled: it keeps its place in the Tab order and says why when pressed
  btn.disabled = false;
  if (off) btn.setAttribute("aria-disabled", "true"); else btn.removeAttribute("aria-disabled");
  btn.setAttribute("aria-label", off ? "Coach, off while you play" : "Coach");
  btn.title = off ? "The coach is off while you play" : "Coach ⌘J";
  if (off && !gated) { wasOpen = appEl().classList.contains("coach-open"); if (wasOpen) SHELL.coach(false); }
  // it comes back when the game ends, as it was
  if (!off && gated && wasOpen && G && G.over) openCoach();
  gated = off;
}
// the coach floats over the content in a small window: in a coach game the board steps left of it
// and draw and resign move into your row, since the panel is under the coach
const narrowNow = () => !!(G && G.coach) && appEl().classList.contains("coach-open") && appEl().classList.contains("coach-over");
addEventListener("shell:coach", () => { if (G && G.coach) { paintBoard(); fit(); if (G.pause) paintSide(); } });
const coachOffToast = () => SHELL.toast({ id: "coach-off", icon: "graduation-cap", title: "The coach is off while you play", sub: "It comes back when the game ends.", acts: [] });
addEventListener("keydown", (e) => {
  if ((e.key === "j" || e.key === "J") && e.metaKey && coachOff()) { e.preventDefault(); e.stopImmediatePropagation(); coachOffToast(); }
}, true);
addEventListener("click", (e) => {
  if (coachOff() && e.target.closest?.('.tb [data-act="coach"]')) { e.preventDefault(); e.stopImmediatePropagation(); coachOffToast(); }
}, true);

/* ---------- clocks ---------- */
const fmt = (ms) => {
  ms = Math.max(0, ms);
  if (ms < 10000) return `0:0${Math.floor(ms / 1000)}.${Math.floor((ms % 1000) / 100)}`;
  const s = Math.ceil(ms / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60);
  return h ? `${h}:${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}` : `${m}:${String(s % 60).padStart(2, "0")}`;
};
// Lichess clocks start once both sides have moved; an engine game's start at once
const running = () => G && G.clock && !G.over && !G.pause && !(G.lichess && plies() < 2) && !(G.lichess && on("gone") && turn() !== G.you);
function tick() {
  const now = performance.now(), dt = now - lastTick; lastTick = now;
  if (!running() || main.classList.contains("is-setup")) return;
  const t = turn();
  G.clock[t] -= dt;
  if (G.clock[t] <= 0) { G.clock[t] = 0; return finish(t === "w" ? "b" : "w", "time"); }
  paintClocks();
}
function paintClocks() {
  if (!G) return;
  for (const side of ["w", "b"]) {
    const el = main.querySelector(`.clock[data-side="${side}"]`); if (!el) continue;
    if (!G.clock) { el.classList.add("none"); continue; }
    const ms = G.clock[side], run = turn() === side && running();
    el.textContent = fmt(ms);
    el.classList.toggle("run", run); el.classList.toggle("low", ms < 20000);
    el.setAttribute("aria-label", `${side === "w" ? "White" : "Black"}'s clock, ${fmt(ms)}`);
  }
}

/* ---------- board ---------- */
const FILES = "abcdefgh";
function shownFen() {
  if (!G) return on("pos") && engineLike(S.opp) && S.from === "position" ? HANDOFF.fen : START;
  if (viewIdx === null) return C.fen(G.s);
  return viewIdx < 0 ? G.start : G.moves[viewIdx].fen;
}
function boardHTML() {
  const s = C.parse(shownFen()), live = G && viewIdx === null && !G.over;
  const lm = G ? (viewIdx === null ? G.moves[plies() - 1] : viewIdx >= 0 ? G.moves[viewIdx] : null) : null;
  const targets = live && sel ? C.legal(G.s).filter((m) => C.name(m.from) === sel) : [];
  const chk = C.inCheck(s) ? C.name(C.kingSq(s, s.turn)) : null;
  if (!focusSq) focusSq = st.flip ? "e8" : "e1";
  let order = [...Array(64).keys()];
  if (st.flip) order = order.reverse();
  const cells = order.map((i, k) => {
    const sq = C.name(i), p = s.b[i], f = i % 8, r = i >> 3;
    const t = targets.find((m) => m.to === i);
    const cls = ["q", (f + r) % 2 ? "d" : "l", lm && (lm.from === sq || lm.to === sq) ? "lm" : "", sel === sq && live ? "sel" : "", t ? "to" : "", t && t.cap ? "cap" : "", chk === sq ? "chk" : ""].filter(Boolean).join(" ");
    const lab = `${sq}${p ? `, ${C.colorOf(p) === "w" ? "White" : "Black"} ${PIECE[p.toUpperCase()].toLowerCase()}` : ""}${t ? ", move here" : ""}${sel === sq && live ? ", selected" : ""}`;
    const cr = k % 8 === 0 ? `<span class="cr">${sq[1]}</span>` : "", cf = k >= 56 ? `<span class="cf">${sq[0]}</span>` : "";
    return `<button type="button" class="${cls}" data-sq="${sq}" tabindex="${G && sq === focusSq ? 0 : -1}" aria-label="${lab}">${p ? `<img src="${PC}${C.colorOf(p)}${p.toUpperCase()}.svg" alt="">` : ""}${cr}${cf}</button>`;
  }).join("");
  const P2 = G && viewIdx === null && G.pause && G.pause.shown ? G.pause.threat.m : null;
  const arw = P2 ? `<svg class="arw" viewBox="0 0 8 8" aria-hidden="true">${arrow(C.name(P2.from), C.name(P2.to))}</svg>` : "";
  return `<div class="bd${G && viewIdx !== null ? " past" : ""}" data-field-exclude role="group" aria-label="Board${G && viewIdx !== null ? ", an earlier move" : ""}${P2 ? `, the coach shows ${C.name(P2.from)} takes ${C.name(P2.to)}` : ""}" aria-describedby="play-sr">${cells}${arw}</div>`;
}
function arrow(a, b) {
  const xy = (s) => { const x = FILES.indexOf(s[0]) + 0.5, y = 8 - +s[1] + 0.5; return st.flip ? [8 - x, 8 - y] : [x, y]; };
  const [x1, y1] = xy(a), [x2, y2] = xy(b), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  const tx = x2 - ux * 0.1, ty = y2 - uy * 0.1, hl = 0.42, hw = 0.23, bx = tx - ux * hl, by = ty - uy * hl, px = -uy, py = ux;
  return `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="var(--play-threat)" stroke-width=".17" stroke-linecap="round"/><polygon points="${tx},${ty} ${bx + px * hw},${by + py * hw} ${bx - px * hw},${by - py * hw}" fill="var(--play-threat)"/>`;
}
function clickSquare(sq) {
  focusSq = sq;
  if (!G) return;
  if (viewIdx !== null) { viewIdx = null; return paint(); }   // back to the game first
  if (G.over) return;
  if (!myTurn()) { const p = G.s.b[C.idx(sq)]; if (p && C.colorOf(p) === G.you) { sel = sq; paintBoard(); } return; }
  const all = C.legal(G.s);
  if (sel) {
    const m = all.find((x) => C.name(x.from) === sel && C.name(x.to) === sq && (!x.promo || x.promo === "Q"));
    if (m) { sel = null; return play(m, all); }
  }
  const p = G.s.b[C.idx(sq)];
  sel = p && C.colorOf(p) === G.you && sel !== sq ? sq : null;
  paintBoard();
}

/* ---------- player rows ---------- */
function rowHTML(side, where) {
  const meSide = G ? G.you : setupColor()[0];
  const isMe = side === meSide;
  const p = isMe ? youName() : G ? G.o : opponentFor(S.opp);
  const rt = isMe ? myRating() : p.rating;
  let badge = "";
  if (G && !isMe && G.lichess && on("gone") && !G.over) badge = `<span class="badge warn">${ic("wifi-off", 12)}Left the game</span>`;
  // engine starting: the dot sweep (unknown length)
  else if (G && !isMe && G.o.engine && on("starting") && !G.over) badge = `<span class="badge turn"><span data-loader="sweep" data-size="xs" data-key="engine-start" aria-hidden="true"></span>Starting ${esc(p.name)}</span>`;
  else if (G && !G.over && turn() === side && !G.pause && !G.clock && !isMe && G.o.engine) badge = `<span class="badge turn">Thinking…</span>`;
  else if (G && G.pause && isMe) badge = `<span class="badge warn">${ic("circle-pause", 12)}Paused</span>`;
  const prt = p.coach ? `as ${esc(p.as)}` : rt;
  // against the coach, a narrow window hides the panel: draw and resign sit in your row
  const mine2 = G && G.coach && !G.over && isMe && turn() === G.you && !G.pause;
  const racts = G && G.coach && G.pause && isMe ? `<span class="racts"><button type="button" class="btn" data-act3="ck-back">Take it back</button><button type="button" class="btn" data-act3="ck-on">Play on</button></span>`
    : G && G.coach && !G.over && isMe ? `<span class="racts"><button type="button" class="ib" data-act3="draw" aria-label="Offer draw" title="Offer draw"${mine2 ? "" : " disabled"}>${ic("handshake")}</button><button type="button" class="ib" data-act3="resign" aria-label="Resign" title="Resign"${mine2 ? "" : " disabled"}>${ic("flag")}</button></span>` : "";
  return `<div class="prow ${where}">${avatar(p, side)}<b class="pname" title="${esc(p.name)}">${isMe ? "You" : esc(p.name)}</b>${prt ? `<span class="prt">${prt}</span>` : ""}${badge}${racts}<span class="clock" data-side="${side}" role="timer"></span></div>`;
}
function myRating() {
  if (!G || !G.lichess || G.opp === "ai") return null;
  return G.tc ? ME.ratings[speedOf(G.tc.m, G.tc.i)] : null;
}
function setupColor() { const k = colorKey(S.opp); const c = k ? S.color[k] : "white"; return c === "random" ? "white" : c; }

/* ---------- panel: setup ---------- */
const seg = (name, value, opts, cls = "") => `<div class="seg ${cls}" role="radiogroup" aria-label="${name}" data-seg="${name}">${opts.map(([v, t, extra = ""]) => `<button type="button" role="radio" aria-checked="${v === value}" tabindex="${v === value ? 0 : -1}" data-v="${v}"${extra}>${t}</button>`).join("")}</div>`;
const oppTile = (o) => avatar({ name: OPP[o].name, img: OPP[o].img, icon: OPP[o].icon, coach: OPP[o].coach }, null);
const lichessLocked = () => OPP[S.opp].group === "lichess" && !on("lichess");
// a Lichess opponent while offline or not connected: the block replaces the controls and the foot
const lichessBlocked = () => OPP[S.opp].group === "lichess" && (!on("lichess") || on("offline"));
const maiaMissing = () => (S.opp === "maia" || (S.opp === "coach" && S.coachAs === "maia")) && !on("maia");

function opponentSec() {
  const o = OPP[S.opp];
  let ctl = "";
  const asEngine = S.opp === "coach" ? S.coachAs : S.opp;
  const asSel = S.opp !== "coach" ? "" : `<div class="field"><label for="pl-as">Plays as</label><span class="selw"><select id="pl-as" data-set="coachAs">${PLAYS_AS.map(([v, t]) => `<option value="${v}"${v === S.coachAs ? " selected" : ""}>${t}</option>`).join("")}</select>${ic("chevron-down", 14)}</span></div>`;
  // sign-in and offline: the moving contours behind a card (patterns.js backdrop)
  if (OPP[S.opp].group === "lichess" && on("offline")) {
    ctl = `<div class="gate" data-pattern="backdrop"><div class="gcard" role="status"><p class="gt">${ic("wifi-off", 14)}<b>You're offline</b></p><p>Lichess games need a connection. Engines and the coach play offline.</p></div></div>`;
  } else if (lichessLocked()) {
    ctl = `<div class="gate" data-pattern="backdrop"><div class="gcard"><p>Lichess games, challenges and the Lichess AI use your Lichess account.</p>${st.connecting
      ? `<div class="gl" role="status"><span data-loader="sweep" data-size="xs" data-key="lichess-connect" aria-hidden="true"></span><span>Connecting to Lichess</span></div>`
      : `<div><button type="button" class="btn" data-act3="connect">${ic("link", 14)}Connect Lichess</button></div>`}</div></div>`;
  } else if (asEngine === "maia") {
    ctl = maiaMissing()
      ? `<div class="way"><div class="row"><span class="t"><b>Maia 3 is available</b><span class="hint">${st.dl === null ? "45.7 MB" : `Downloading · ${Math.round(st.dl)}%`}</span></span>${st.dl === null ? `<button type="button" class="btn" data-act3="download">${ic("download", 14)}Download</button>` : ""}</div>${st.dl === null ? "" : `<span class="dl" data-loader="bar" data-size="sm" data-value="${Math.round(st.dl)}" data-max="100" data-key="maia-dl" role="progressbar" aria-label="Maia 3 download" aria-valuenow="${Math.round(st.dl)}"></span>`}</div>`
      : `<div class="field"><label for="pl-rating">Rating</label><span class="selw"><select id="pl-rating" data-set="rating">${RATINGS.map((r) => `<option${r === S.rating ? " selected" : ""}>${r}</option>`).join("")}</select>${ic("chevron-down", 14)}</span></div>`;
  } else if (OPP[asEngine].strength) {
    ctl = `<div class="field"><label for="pl-strength">Strength</label><span class="selw"><select id="pl-strength" data-set="strength">${STRENGTHS.map((v) => `<option value="${v}"${String(v) === String(S.strength) ? " selected" : ""}>${v === "full" ? "Full strength" : `${v} Elo`}</option>`).join("")}</select>${ic("chevron-down", 14)}</span></div>`;
  } else if (S.opp === "friend") {
    ctl = `<div class="fieldcol"><label class="lb" for="pl-friend">Lichess username</label><input id="pl-friend" type="text" data-set="friend" value="${esc(S.friend)}" placeholder="Friend’s username" spellcheck="false" autocomplete="off"></div>${seg("Rated or casual", S.rated ? "rated" : "casual", [["rated", "Rated"], ["casual", "Casual"]])}`;
  } else if (S.opp === "pool") {
    ctl = seg("Rated or casual", S.rated ? "rated" : "casual", [["rated", "Rated"], ["casual", "Casual"]]);
  } else if (S.opp === "ai") {
    ctl = `<div class="fieldcol"><span class="lb" id="pl-lvl">Level</span>${seg("Lichess AI level", String(S.level), [1, 2, 3, 4, 5, 6, 7, 8].map((n) => [String(n), String(n)]), "num")}</div>`;
  }
  const sub = S.opp === "pool" || S.opp === "friend" || S.opp === "ai" ? (on("offline") ? "Lichess · offline" : on("lichess") ? `Lichess · ${ME.name}` : "Lichess") : o.sub || "";
  return `<section class="sec" aria-labelledby="pl-opp-h"><div class="sh"><h2 id="pl-opp-h">Opponent</h2></div><div class="stack">
    <button type="button" class="opp" data-act3="pick" aria-haspopup="menu" aria-expanded="false">${oppTile(S.opp)}<span class="t"><b>${o.name}</b>${sub ? `<span>${sub}</span>` : ""}</span>${ic("chevron-down")}</button>${asSel}${ctl}</div></section>`;
}
function timeSec() {
  const k = clockKind(S.opp), cur = S.tc[k], tc = parseTc(cur, S.custom);
  const chip = (id) => {
    const lab = id === "none" ? ic("infinity", 16) : id === "custom" ? "Custom" : id;
    const aria = id === "none" ? ' aria-label="No clock"' : "";
    return `<button type="button" class="chip${id === "custom" ? " word" : ""}" role="radio" aria-checked="${id === cur}" tabindex="${id === cur ? 0 : -1}" data-tc="${id}"${aria}>${lab}</button>`;
  };
  const steppers = cur !== "custom" ? "" : `<div class="steppers">
    <div class="field"><span class="lb" id="pl-min">Minutes</span><span class="stepper" role="group" aria-labelledby="pl-min"><button type="button" data-step="m:-1" aria-label="Fewer minutes"${S.custom.m <= 1 ? " disabled" : ""}>${ic("minus", 14)}</button><output aria-live="polite">${S.custom.m}</output><button type="button" data-step="m:1" aria-label="More minutes"${S.custom.m >= 180 ? " disabled" : ""}>${ic("plus", 14)}</button></span></div>
    <div class="field"><span class="lb" id="pl-inc">Increment</span><span class="stepper" role="group" aria-labelledby="pl-inc"><button type="button" data-step="i:-1" aria-label="Less increment"${S.custom.i <= 0 ? " disabled" : ""}>${ic("minus", 14)}</button><output aria-live="polite">${S.custom.i} s</output><button type="button" data-step="i:1" aria-label="More increment"${S.custom.i >= 60 ? " disabled" : ""}>${ic("plus", 14)}</button></span></div></div>`;
  return `<section class="sec" aria-labelledby="pl-time-h"><div class="sh"><h2 id="pl-time-h">Time</h2><span class="note">${tcText(tc)}</span></div><div class="chips" role="radiogroup" aria-labelledby="pl-time-h">${CLOCKS[k].map(chip).join("")}</div>${steppers}</section>`;
}
function colourSec() {
  const k = colorKey(S.opp);
  if (!k) return "";
  const opts = [["white", '<i class="sd w"></i>White']];
  if (k === "friend") opts.push(["random", '<i class="sd r"></i>Random']);
  opts.push(["black", '<i class="sd b"></i>Black']);
  return `<section class="sec" aria-labelledby="pl-col-h"><div class="sh"><h2 id="pl-col-h">You play</h2></div>${seg("You play", S.color[k], opts)}</section>`;
}
function fromSec() {
  if (!on("pos") || !engineLike(S.opp)) return "";
  return `<section class="sec" aria-labelledby="pl-from-h"><div class="sh"><h2 id="pl-from-h">Start from</h2></div><div class="stack">${seg("Start from", S.from, [["new", "New game"], ["position", "This position"]])}${S.from === "position" ? `<span class="hint">${handoffHint()}</span>` : ""}</div></section>`;
}
function footHTML() {
  if (lichessBlocked()) return "";
  const k = clockKind(S.opp), tc = S.tc[k];
  if (st.wait) {
    const secs = Math.floor((Date.now() - st.wait.since) / 1000), t = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    const lab = st.wait.kind === "friend" ? `Waiting for ${esc(S.friend.trim())}…` : "Finding an opponent…";
    return `<div class="foot"><div class="wait"><span data-loader="sweep" data-size="xs" data-key="seek" aria-hidden="true"></span><b>${lab}</b><time data-wait>${t}</time><button type="button" class="btn ghost" data-act3="cancel">Cancel</button></div></div>`;
  }
  const L = { pool: [`Play ${tc}`, "play"], friend: ["Send challenge", "send"], ai: ["Play", "play"] }[S.opp] || ["Start game", "play"];
  const off = maiaMissing() || (S.opp === "friend" && !S.friend.trim());
  return `<div class="foot"><button type="button" class="btn pri lg" data-act3="start"${off ? " disabled" : ""}>${ic(L[1], 14)}${L[0]}</button></div>`;
}
function setupHTML() {
  const locked = lichessBlocked();
  return `<div class="scroll">${opponentSec()}${locked ? "" : timeSec() + colourSec() + fromSec()}</div>${footHTML()}`;
}

/* ---------- panel: game and game over ---------- */
const fig = (c) => `<img class="fig" src="${PC}w${c}.svg" alt="${PIECE[c]} ">`;
const sanHTML = (san) => { let s = san, lead = ""; if (/^[KQRBN]/.test(s)) { lead = fig(s[0]); s = s.slice(1); } return lead + s.replace(/=([QRBN])/, (_, p) => "=" + fig(p)); };
function movesHTML() {
  if (!plies()) return `<div class="nt" id="pl-moves" role="group" aria-label="Moves"><p class="empty">${G.you === "w" ? "Your move." : `${G.o.name} moves first.`}</p></div>`;
  const startBlack = C.parse(G.start).turn === "b", startNo = C.parse(G.start).full;
  const cur = viewIdx === null ? plies() - 1 : viewIdx;
  const mv = (i) => i < plies() ? `<button type="button" class="mv${i === cur ? " sel" : ""}" data-mv="${i}" aria-label="${moveLabel(i)}"${i === cur ? ' aria-current="true"' : ""}>${sanHTML(G.moves[i].san)}</button>` : "";
  let rows = "", i = 0, no = startNo;
  if (startBlack) { rows += `<div class="mrow"><span class="num">${no}.</span><span class="muted" style="padding-left:8px">…</span>${mv(0)}</div>`; i = 1; no++; }
  for (; i < plies(); i += 2, no++) rows += `<div class="mrow"><span class="num">${no}.</span>${mv(i)}${mv(i + 1)}</div>`;
  if (G.over) rows += `<p class="endrow">${G.over.result}</p>`;
  return `<div class="nt" id="pl-moves" role="group" aria-label="Moves">${rows}</div>`;
}
function moveLabel(i) {
  const s = C.parse(G.start), ply = i + (s.turn === "b" ? 1 : 0), no = s.full + Math.floor(ply / 2);
  return `${no}${ply % 2 ? "…" : "."} ${G.moves[i].san}`;
}
const metaText = () => [tcText(G.tc), G.lichess ? (G.rated ? "Rated" : "Casual") : G.coach ? "Casual" : null, G.lichess ? "Lichess" : null].filter(Boolean).join(" · ");
const flipBtn = `<button type="button" class="ib" data-act3="flip" aria-label="Flip board" title="Flip board (F)">${ic("arrow-up-down")}</button>`;
function gameHTML() {
  const back = viewIdx !== null ? `<button type="button" class="lnk" data-act3="latest">Back to the game</button>` : "";
  const notice = on("resume") && !G.lichess ? `<div class="notice">${ic("rotate-ccw", 14)}<span>Resumed after a restart. The clock of the side to move kept running while Ashwamat was closed.</span></div>` : "";
  return `<div class="gbar"><span class="meta">${metaText()}</span>${back}${flipBtn}</div>${notice}${movesHTML()}<div class="fb">${G.msg}</div>${pauseHTML()}<div class="acts">${actionsHTML()}</div>`;
}
// the coach stopped before replying: the same choices as in the coach column, and a way to open it
function pauseHTML() {
  const P2 = G.pause; if (!P2) return "";
  const open = appEl().classList.contains("coach-open");
  return `<div class="pause"><p>${ic("circle-pause", 14)}<span>The coach paused the game before replying to ${esc(P2.label)}. Your ${P2.piece} on ${P2.sq} may not be safe.</span></p><div class="pa"><button type="button" class="btn" data-act3="ck-back">Take it back</button>${P2.shown ? "" : `<button type="button" class="btn" data-act3="ck-show">Show me</button>`}<button type="button" class="btn" data-act3="ck-on">Play on</button>${open ? "" : `<button type="button" class="btn ghost" data-act3="coach-show">${ic("graduation-cap", 14)}Show the coach</button>`}</div></div>`;
}
function actionsHTML() {
  const mine = turn() === G.you && !G.pause;
  const reconn = G.lichess && on("reconn") ? `<span class="badge warn"><span data-loader="sweep" data-size="xs" data-key="reconn" aria-hidden="true"></span>Reconnecting…</span>` : "";
  if (!G.lichess) {
    return `<button type="button" class="btn" data-act3="draw"${!mine ? " disabled" : ""}>${ic("handshake", 14)}Offer draw</button><button type="button" class="btn danger" data-act3="resign"${!mine ? " disabled" : ""}>${ic("flag", 14)}Resign</button>`;
  }
  const busy = on("reconn") ? " disabled" : "";
  let h = reconn;
  if (on("gone")) {
    const left = G.goneLeft ?? 0;
    // the 30 seconds they have to come back: a dot bar of known length, then the claim
    if (left > 0) h += `<span class="waitln"><span data-loader="bar" data-size="xs" data-value="${30 - left}" data-max="30" data-key="gone" aria-hidden="true"></span><span>${esc(G.o.name)} can come back for 0:${String(left).padStart(2, "0")}</span></span>`;
    h += `<button type="button" class="btn${left > 0 ? "" : " pri"}" data-act3="claim"${left > 0 ? " disabled" : ""}>Claim victory</button>`;
    h += `<button type="button" class="btn ghost" data-act3="claimdraw"${left > 0 ? " disabled" : ""}>Call it a draw</button>`;
    return h;
  }
  if (canAbort()) return h + `<button type="button" class="btn" data-act3="abort"${busy}>${ic("x", 14)}Abort</button>`;
  if (on("offer")) h += `<button type="button" class="btn" data-act3="decline"${busy}>Decline draw</button><button type="button" class="btn pri" data-act3="accept"${busy}>${ic("handshake", 14)}Accept draw</button>`;
  else h += `<button type="button" class="btn" data-act3="draw"${G.offered ? ' aria-disabled="true"' : busy}>${ic("handshake", 14)}${G.offered ? "Draw offered" : "Offer draw"}</button>`;
  h += `<button type="button" class="btn danger${G.confirm ? " confirm" : ""}" data-act3="resign"${busy}>${ic("flag", 14)}${G.confirm ? "Confirm resign" : "Resign"}</button>`;
  return h;
}
function resultText() {
  const o = G.over, you = o.winner === null ? "drawn" : o.winner === G.you ? "won" : "lost";
  const loser = o.winner === null ? null : o.winner === "w" ? "b" : "w";
  const who = (side) => side === G.you ? "You" : G.o.name;
  const why = {
    checkmate: `Checkmate`, time: `${who(loser)} ran out of time`, resign: `${who(loser)} resigned`, gone: `${who(loser)} left the game`,
    agreed: "Draw agreed", stalemate: "Stalemate", "insufficient material": "Insufficient material", "the fifty-move rule": "Fifty-move rule", "called": "Draw called after your opponent left",
  }[o.how] || o.how;
  return { title: { won: "You won", lost: `${G.o.name} won`, drawn: "Draw" }[you], why };
}
function overHTML() {
  const o = G.over, { title, why } = resultText();
  return `<div class="result"><div class="rl"><h2 tabindex="-1" data-land>${title}</h2><span class="score">${o.result}</span></div><p class="why">${why}</p><p class="meta">${metaText()}</p><div class="evx">${evalHTML()}</div>
    <div class="ra"><a class="btn pri lg" href="../review/?side=${G.you}">${ic("graduation-cap", 14)}Review with the coach</a><a class="btn lg" href="../analysis/">${ic("microscope", 14)}Analyse</a><button type="button" class="btn lg" data-act3="again">${ic("swords", 14)}Play again</button></div></div>
    <div class="gbar"><span class="meta">Moves</span>${flipBtn}</div>${movesHTML()}`;
}

/* ---------- paint ---------- */
main.innerHTML = `<section class="bcol" aria-label="Board" data-eval-field="ripple"><div class="stage"></div></section><aside class="side" aria-label="Game"></aside><p class="sr" id="play-sr">Arrow keys move between squares. Enter picks a piece, then Enter on a square moves it.</p><p class="sr" id="play-live" role="status" aria-live="polite"></p>`;
const $ = (s) => main.querySelector(s);
// one status region for the screen: results, feedback, the wait, the opponent's moves
let liveT = null;
function announce(t) { const el = $("#play-live"); el.textContent = ""; clearTimeout(liveT); liveT = setTimeout(() => (el.textContent = t), 60); }
// a move in words: "knight takes e5, check"
function sanWords(san) {
  if (san.startsWith("O-O")) return `castles ${san.startsWith("O-O-O") ? "queenside" : "kingside"}${san.endsWith("#") ? ", checkmate" : san.endsWith("+") ? ", check" : ""}`;
  const m = san.match(/^([KQRBN])?([a-h]?[1-8]?)(x)?([a-h][1-8])(?:=([QRBN]))?([+#])?$/);
  if (!m) return san;
  const [, pc, dis, cap, to, promo, chk] = m;
  const piece = pc ? PIECE[pc].toLowerCase() : dis && cap ? `${dis} pawn` : "pawn";
  return `${piece}${pc && dis ? ` from ${dis}` : ""} ${cap ? "takes" : "to"} ${to}${promo ? `, promotes to ${PIECE[promo].toLowerCase()}` : ""}${chk === "#" ? ", checkmate" : chk ? ", check" : ""}`;
}
function paintBoard() {
  const had = main.contains(document.activeElement) && document.activeElement.matches(".q");
  // a button in your row (draw, resign, the coach's pause choices): the same one, else the board
  const rk = document.activeElement?.closest?.(".stage .racts") ? document.activeElement.dataset.act3 : null;
  const topSide = st.flip ? "w" : "b";
  $(".stage").innerHTML = rowHTML(topSide, "top") + boardHTML() + rowHTML(topSide === "w" ? "b" : "w", "bot");
  paintClocks();
  if (!G) setupClocks();
  if (had) main.querySelector(`.q[data-sq="${focusSq}"]`)?.focus({ preventScroll: true });
  else if (rk) { const r = $(`.stage .racts [data-act3="${rk}"]`); (r && !r.disabled ? r : main.querySelector(`.q[data-sq="${focusSq}"]`))?.focus({ preventScroll: true }); }
}
// in setup the rows are hidden but keep their space, so the board doesn't move when the game starts
function setupClocks() { main.querySelectorAll(".clock").forEach((c) => (c.textContent = "")); }
function paintSide() {
  const side = $(".side"), focusKey = document.activeElement?.closest?.(".side") ? keyOf(document.activeElement) : null;
  const nt = side.querySelector(".nt"), atEnd = nt ? nt.scrollTop + nt.clientHeight >= nt.scrollHeight - 4 : true, top = nt?.scrollTop || 0;
  const sc = side.querySelector(".scroll")?.scrollTop || 0;
  side.setAttribute("aria-label", !G ? "New game" : G.over ? "Result" : "Game");
  side.innerHTML = !G ? setupHTML() : G.over ? overHTML() : gameHTML();
  const n2 = side.querySelector(".nt");
  if (n2) n2.scrollTop = atEnd || viewIdx === null ? n2.scrollHeight : top;
  if (n2 && viewIdx !== null) n2.querySelector(".mv.sel")?.scrollIntoView({ block: "nearest" });
  const s2 = side.querySelector(".scroll"); if (s2) s2.scrollTop = sc;
  if (focusKey && !refocus(focusKey)) land();
}
// when the control that had focus is gone (Confirm resign → the result, Abort → setup): the result's
// heading, else the game's actions, else the picker
function land() {
  const t = $(".side [data-land]") || (G && !G.over && main.querySelector(`.bd .q[data-sq="${focusSq}"]`)) || $(".side .foot .btn:not(:disabled)") || $(".side .opp");
  t?.focus({ preventScroll: true });
}
// keep focus on "the same" control across repaints
function keyOf(el) {
  for (const a of ["data-act3", "data-tc", "data-mv", "data-step", "data-set"]) { const v = el.getAttribute?.(a); if (v !== null && v !== undefined) return `[${a}="${v}"]`; }
  if (el.closest?.("[data-seg]")) return `[data-seg="${el.closest("[data-seg]").dataset.seg}"] [aria-checked=true]`;
  return null;
}
function refocus(k) { const el = $(".side").querySelector(k); if (!el || el.disabled) return false; el.focus({ preventScroll: true }); return true; }
function paint() {
  main.classList.toggle("is-setup", !G);
  main.classList.toggle("vs-coach", !!(G && G.coach));
  coachGate();
  fit();
  paintBoard(); paintSide(); paintProto();
  // the sidebar's count: a game in progress
  // the sidebar badge is the shell's ("waiting for you"), the same number on every screen
  document.querySelector(".tb .job").hidden = true;
}

/* ---------- fit the board ---------- */
function fit() {
  // against the coach the coach column takes room: under 900 px the panel steps aside for the board
  main.classList.toggle("narrow", narrowNow());
  const b = $(".bcol"), W = b.clientWidth - 40, H = b.clientHeight - 24 - 96;
  const bs = Math.max(200, Math.min(920, Math.floor(Math.min(W, H) / 8) * 8));
  main.style.setProperty("--bs", bs + "px");
}
new ResizeObserver(() => requestAnimationFrame(fit)).observe($(".bcol"));
SHELL.split({ host: main, before: () => $(".bcol"), prop: "--rw", key: "play-rw", min: 256, max: (W) => Math.min(640, W - 360) });
document.querySelector(".app").addEventListener("transitionend", (e) => { if (e.propertyName === "grid-template-columns") fit(); });

/* ---------- opponent menu ---------- */
let menu = null;
function openOpp(anchor) {
  closeMenu();
  menu = document.createElement("div"); menu.className = "play-menu"; menu.setAttribute("role", "menu"); menu.setAttribute("aria-label", "Opponent");
  const item = (k) => `<button type="button" class="mi" role="menuitemradio" aria-checked="${S.opp === k}" data-opp="${k}">${oppTile(k)}<span class="t"><b>${OPP[k].name}</b>${OPP[k].sub ? `<span>${OPP[k].sub}</span>` : ""}</span>${ic("check", 14).replace('class="i"', 'class="i ck"')}</button>`;
  menu.innerHTML = `<div class="mg">Coach</div>${item("coach")}<div class="sepl"></div><div class="mg">Engines</div>${["maia", "stockfish", "lc0"].map(item).join("")}<button type="button" class="mi add" role="menuitem" data-opp="add">${ic("plus", 14)}Add an engine…</button><div class="sepl"></div><div class="mg">${on("lichess") ? `Lichess · ${ME.name}` : "Lichess"}</div>${["pool", "friend", "ai"].map(item).join("")}`;
  const r = anchor.getBoundingClientRect();
  menu.style.setProperty("--mw", Math.max(280, r.width) + "px");
  menu.style.left = Math.min(r.left, innerWidth - Math.max(280, r.width) - 8) + "px";
  document.body.append(menu);
  // below the picker, or above it when the window's bottom is too close; scroll inside if neither fits
  const h = menu.offsetHeight, below = innerHeight - 8 - (r.bottom + 4), above = r.top - 4 - 8;
  if (h > below && above > below) { menu.style.top = Math.max(8, r.top - 4 - Math.min(h, above)) + "px"; menu.style.maxHeight = above + "px"; }
  else { menu.style.top = r.bottom + 4 + "px"; menu.style.maxHeight = below + "px"; }
  anchor.setAttribute("aria-expanded", "true");
  (menu.querySelector("[aria-checked=true]") || menu.querySelector("button")).focus();
  menu.onkeydown = (e) => {
    const bs = [...menu.querySelectorAll("button")], i = bs.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    if (e.key === "Home") { e.preventDefault(); bs[0].focus(); }
    if (e.key === "End") { e.preventDefault(); bs[bs.length - 1].focus(); }
    if (e.key === "Escape") { e.preventDefault(); closeMenu(); $(".opp")?.focus(); }
    // Tab closes the menu and moves on from the picker (the menu sits at the end of the page)
    if (e.key === "Tab") { closeMenu(); $(".opp")?.focus(); }
  };
  menu.onclick = (e) => {
    const b = e.target.closest("[data-opp]"); if (!b) return;
    closeMenu();
    if (b.dataset.opp === "add") { SHELL.toast({ id: "add", icon: "settings", title: "Opens Settings › Engines", sub: "Add any UCI engine.", acts: [] }); return $(".opp")?.focus(); }
    S.opp = b.dataset.opp; st.wait = null; paint(); $(".opp")?.focus();
  };
}
function closeMenu() { if (!menu) return; menu.remove(); menu = null; $(".opp")?.setAttribute("aria-expanded", "false"); }

/* ---------- Lichess-only moments ---------- */
function startGone() {
  clearTimeout(goneT); G.goneLeft = 30;
  const step = () => { if (!G || G.over || !on("gone")) return; G.goneLeft--; paintSide(); if (G.goneLeft > 0) goneT = setTimeout(step, 1000); else announce("You can claim victory now."); };
  goneT = setTimeout(step, 1000);
}
function say(t) { G.msg = t; paintSide(); announce(t); clearTimeout(msgT); msgT = setTimeout(() => { if (G) { G.msg = ""; const fb = $(".fb"); if (fb) fb.textContent = ""; } }, 3500); }

/* ---------- presets and states ---------- */
function preset(name) {
  clearTimeout(thinkT); clearTimeout(goneT); st.wait = null; closeMenu();
  st.on = new Set(PRESETS[name]); st.preset = name;
  if (name === "setup") { G = null; st.flip = false; S.opp = "maia"; paint(); return; }
  if (name === "coach") {
    S.coachAs = "maia";
    newGame({ opp: "coach", you: "w", tc: null, lichess: false, rated: false });
    st.flip = false; enterGame(false); coachStart(); return;
  }
  if (name === "over") {
    const rv = reviewGame();
    newGame({ opp: "pool", you: "b", tc: { m: 10, i: 0 }, moves: rv.moves, clocks: rv.clocks, lichess: true, rated: true, oppInfo: { name: "pawnstorm", rating: 1630 } });
    G.evals = rv.evals; st.flip = true; G.over = { winner: "b", how: "resign", result: "0–1" }; enterGame(false); return;
  }
  const lich = name === "lichess";
  newGame({ opp: lich ? "pool" : "maia", you: "b", tc: { m: 10, i: 0 }, moves: scripted(16), clocks: scriptedClocks(16), lichess: lich, rated: true,
    oppInfo: lich ? { name: "pawnstorm", rating: 1630 } : { name: "Maia 1500", img: "maia.webp", engine: true } });
  st.flip = true;
  if (!lich && on("resume")) G.clock.w -= 41000;
  enterGame(false);
}
function paintProto() {
  const C2 = document.querySelector("#conds");
  const key = [...st.on].sort().join();
  const stateNow = !G ? "setup" : G.over ? "over" : G.coach ? "coach" : G.lichess ? "lichess" : "engine";
  document.querySelectorAll("[data-preset]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.preset === stateNow && [...PRESETS[b.dataset.preset]].sort().join() === key));
  C2.hidden = !st.conds;
  document.querySelector('[data-act="conds"]').setAttribute("aria-expanded", st.conds);
  if (!C2.contains(document.activeElement)) C2.innerHTML = CONDS.map(([k, t]) => `<label><input type="checkbox" data-cond="${k}"${on(k) ? " checked" : ""}>${t}</label>`).join("");
  else C2.querySelectorAll("[data-cond]").forEach((x) => (x.checked = on(x.dataset.cond)));
}
// a condition belongs to one state: switching it on goes there so it can be seen
// "Coach spots a mistake": the sample game to move 12 against the coach, then 12.Bf4, which leaves
// the bishop to the e5 pawn
function coachDemo() {
  preset("coach");
  G.moves = scripted(22); G.s = C.parse(G.moves[21].fen);
  const th = document.querySelector(".coachcol .thread"); if (th) th.innerHTML = "";
  coachSay(`I'm playing Black as ${esc(G.o.as)}, no clock. If one of your moves loses material, I'll stop before I reply.`);
  st.on.add("mistake");
  const all = C.legal(G.s), m = all.find((x) => C.name(x.from) === "c1" && C.name(x.to) === "f4");
  play(m, all);
}
function cond(k, v) {
  if (k === "mistake") { if (v) coachDemo(); else preset("coach"); return paint(); }
  v ? st.on.add(k) : st.on.delete(k);
  const lichessGame = G && !G.over && G.lichess, engineGame = G && !G.over && !G.lichess;
  if (v && ["offer", "gone", "reconn"].includes(k) && !lichessGame) { const keep = new Set(st.on); preset("lichess"); st.on = keep; }
  else if (v && k === "resume" && !engineGame) { const keep = new Set(st.on); preset("engine"); st.on = keep; G.clock.w -= 41000; }
  else if (v && k === "seek") { G = null; S.opp = "pool"; st.on.add("lichess"); st.wait = { kind: "pool", since: Date.now() }; }
  else if (v && k === "pos") { G = null; if (!engineLike(S.opp)) S.opp = "maia"; S.from = "position"; }
  else if (v && k === "offline") { G = null; st.wait = null; st.on.delete("seek"); if (OPP[S.opp].group !== "lichess") S.opp = "pool"; st.flip = setupColor() === "black"; }
  else if (!v && k === "seek") st.wait = null;
  if (k === "gone" && G && v) startGone();
  if (v && G && !G.over) {
    const t = { gone: `${G.o.name} left the game. You can claim victory in 30 seconds.`, reconn: "Reconnecting…", offer: `${G.o.name} offers a draw.`, starting: `Starting ${G.o.name}…` }[k];
    if (t) announce(t);
  }
  if (k === "lichess" && !v && st.wait) st.wait = null;
  if (G && !G.over) { lastTick = performance.now(); maybeThink(); }
  paint();
}

/* ---------- events ---------- */
document.addEventListener("click", (e) => {
  if (menu && !menu.contains(e.target) && !e.target.closest(".opp")) closeMenu();
  // the game-over graph: a click goes to that move (the move list is the keyboard way)
  const eg = e.target.closest?.(".evg");
  if (eg && G && G.over) { const i = SHELL.patterns.indexAt(eg, e.clientX); if (i >= 0) { viewIdx = Math.min(plies() - 1, i - 1); sel = null; paintBoard(); paintSide(); } return; }
  const t = e.target.closest("button,a");
  if (!t) return;
  const d = t.dataset;
  if (d.preset) return preset(d.preset);
  if (d.act === "conds") { st.conds = !st.conds; return paintProto(); }
  if (d.sq) return clickSquare(d.sq);
  if (d.mv !== undefined) { const i = +d.mv; viewIdx = G.over || i !== plies() - 1 ? i : null; sel = null; paintBoard(); paintSide(); return main.querySelector(`[data-mv="${i}"]`)?.focus(); }
  if (d.tc) { S.tc[clockKind(S.opp)] = d.tc; paintSide(); return main.querySelector(`[data-tc="${d.tc}"]`)?.focus(); }
  if (d.step) { const [f, by] = d.step.split(":"); const lim = f === "m" ? [1, 180] : [0, 60]; S.custom[f] = Math.max(lim[0], Math.min(lim[1], S.custom[f] + +by)); return paintSide(); }
  if (d.v && t.closest("[data-seg]")) return pickSeg(t.closest("[data-seg]").dataset.seg, d.v);
  if (d.href) { location.href = d.href; return; }
  const a = d.act3; if (!a) return;
  if (a === "pick") return menu ? closeMenu() : openOpp(t);
  if (a === "connect") {
    // the sign-in runs in the browser; the sweep holds the block until it comes back
    st.connecting = true; paintSide(); $(".opp")?.focus(); announce("Connecting to Lichess…");
    setTimeout(() => { if (!st.connecting) return; st.connecting = false; st.on.add("lichess"); paint(); SHELL.toast({ id: "lc", icon: "check", title: "Lichess connected", sub: `Signed in as ${ME.name}.`, acts: [] }); }, 1600);
    return;
  }
  if (a === "download") {
    st.dl = 0; paintSide();
    const step = () => {
      st.dl = Math.min(100, st.dl + 7 + Math.random() * 9); paintSide();
      if (st.dl < 100) return setTimeout(step, 140);
      // all lit for 400 ms, then the rating control replaces it
      SHELL.patterns.finish($('[data-key="maia-dl"]')).then(() => { st.dl = null; st.on.add("maia"); paint(); });
    };
    return setTimeout(step, 140);
  }
  if (a === "start") {
    if (S.opp === "pool" || S.opp === "friend") {
      st.wait = { kind: S.opp, since: Date.now() };
      paintSide(); main.querySelector('[data-act3="cancel"]')?.focus();
      announce(S.opp === "friend" ? `Challenge sent. Waiting for ${S.friend.trim()}…` : "Finding an opponent…");
      // someone answers after a moment, unless "Waiting for opponent" is switched on in the Prototype bar
      const w = st.wait;
      setTimeout(() => { if (st.wait === w && !on("seek")) { st.wait = null; startFromSetup(); } }, 2600);
      return;
    }
    return startFromSetup();
  }
  if (a === "cancel") { st.wait = null; st.on.delete("seek"); paint(); announce("Stopped looking."); return main.querySelector('[data-act3="start"]')?.focus(); }
  if (a === "flip") { st.flip = !st.flip; focusSq = null; paintBoard(); return; }
  if (a === "latest") { viewIdx = null; paintBoard(); paintSide(); return main.querySelector(`.q[data-sq="${focusSq}"]`)?.focus(); }
  if (a === "again") { const o = G.opp; if (G.lichess && o === "pool") { G = null; S.opp = "pool"; paint(); return main.querySelector('[data-act3="start"]')?.click(); } G = null; S.opp = o; return startFromSetup(); }
  if (!G || G.over) return;
  if (a === "ck-back") return coachBack();
  if (a === "ck-show") return coachShow();
  if (a === "ck-on") return coachOn();
  if (a === "coach-show") { openCoach(); paintSide(); return $(".side .pause .btn")?.focus(); }
  if (a === "abort") { clearTimeout(thinkT); G = null; paint(); $(".side .opp")?.focus(); announce("Game aborted."); SHELL.toast({ id: "ab", icon: "x", title: "Game aborted", sub: "Aborted games aren't saved.", acts: [] }); return; }
  if (a === "resign") {
    if (G.lichess && !G.confirm) { G.confirm = true; paintSide(); refocus('[data-act3="resign"]'); clearTimeout(resignT); resignT = setTimeout(() => { if (G && !G.over) { G.confirm = false; paintSide(); } }, 3000); return; }
    return finish(oppSide(), "resign");
  }
  if (a === "draw") {
    if (G.offered) return;
    if (G.coach) { openCoach(); coachSay("I'd rather play on."); return announce(`${COACH()} would rather play on.`); }
    if (!G.lichess) return say(`${G.o.name} declines the draw.`);
    G.offered = true; paintSide();
    return setTimeout(() => { if (G && !G.over && G.offered) { G.offered = false; say(`${G.o.name} declined the draw.`); } }, 2200);
  }
  if (a === "accept") { st.on.delete("offer"); return finish(null, "agreed"); }
  if (a === "decline") { st.on.delete("offer"); paint(); return say("Draw declined."); }
  if (a === "claim") { st.on.delete("gone"); return finish(G.you, "gone"); }
  if (a === "claimdraw") { st.on.delete("gone"); return finish(null, "called"); }
});
function pickSeg(name, v) {
  if (name === "Rated or casual") S.rated = v === "rated";
  if (name === "Lichess AI level") S.level = +v;
  if (name === "Start from") S.from = v;
  if (name === "You play") { const k = colorKey(S.opp); S.color[k] = v; st.flip = (v === "black"); }
  paint();
  main.querySelector(`[data-seg="${name}"] [aria-checked=true]`)?.focus();
}
document.addEventListener("change", (e) => {
  const k = e.target.dataset.cond;
  if (k) { cond(k, e.target.checked); return document.querySelector(`[data-cond=${k}]`)?.focus(); }
  const s = e.target.dataset.set;
  if (s === "rating") S.rating = +e.target.value;
  if (s === "strength") S.strength = e.target.value === "full" ? "full" : +e.target.value;
  if (s === "coachAs") { S.coachAs = e.target.value; paintSide(); return $("#pl-as")?.focus(); }
  if (s) paintBoard();
});
document.addEventListener("input", (e) => {
  if (e.target.dataset.set !== "friend") return;
  S.friend = e.target.value;
  const b = main.querySelector('[data-act3="start"]'); if (b) b.disabled = !S.friend.trim();
});
document.addEventListener("keydown", (e) => {
  if (e.target.dataset?.set === "friend" && e.key === "Enter" && S.friend.trim()) { main.querySelector('[data-act3="start"]')?.click(); return; }
  // radio groups: arrows move the choice
  const sg = e.target.closest?.("[data-seg], .chips");
  if (sg && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
    const bs = [...sg.querySelectorAll("button:not(:disabled)")], i = bs.indexOf(e.target), dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    e.preventDefault(); bs[(i + dir + bs.length) % bs.length].click(); return;
  }
  // the board: arrows move between squares as you see them
  const qEl = e.target.closest?.(".bd .q");
  if (qEl && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
    e.preventDefault();
    let f = FILES.indexOf(qEl.dataset.sq[0]), r = +qEl.dataset.sq[1];
    const k = st.flip ? -1 : 1;
    if (e.key === "ArrowLeft") f -= k; if (e.key === "ArrowRight") f += k; if (e.key === "ArrowUp") r += k; if (e.key === "ArrowDown") r -= k;
    if (f < 0 || f > 7 || r < 1 || r > 8) return;
    focusSq = FILES[f] + r;
    main.querySelectorAll(".bd .q").forEach((b) => (b.tabIndex = b.dataset.sq === focusSq ? 0 : -1));
    main.querySelector(`.q[data-sq="${focusSq}"]`).focus(); return;
  }
  if (e.target.closest?.("input,textarea,select,.coachcol,.play-menu") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape" && sel) { sel = null; paintBoard(); return; }
  if (e.key.toLowerCase() === "f") { st.flip = !st.flip; focusSq = null; paintBoard(); return; }
  if (!G || qEl) return;
  // moves: ← → step through the game, End returns to the latest
  const last = plies() - 1, cur = viewIdx === null ? last : viewIdx;
  const to = { ArrowLeft: Math.max(-1, cur - 1), ArrowRight: Math.min(last, cur + 1), Home: -1, End: last }[e.key];
  if (to === undefined || e.target.closest?.("[data-seg], .chips")) return;
  e.preventDefault(); sel = null;
  viewIdx = to === last && !G.over ? null : to; paintBoard(); paintSide();
});

/* ---------- start ---------- */
const startState = q.get("state");
tickT = setInterval(() => { tick(); if (st.wait) { const w = document.querySelector("[data-wait]"); if (w) { const s = Math.floor((Date.now() - st.wait.since) / 1000); w.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; } } }, 100);
if (startState === "game") preset(q.get("opp") === "coach" ? "coach" : q.get("opp") && OPP[q.get("opp")]?.group === "engine" ? "engine" : "lichess");
else if (startState === "over") preset("over");
else { st.preset = q.get("opp") ? null : "setup"; st.flip = setupColor() === "black"; paint(); }
fit();
})();
