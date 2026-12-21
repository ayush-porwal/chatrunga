// Game review prototype. Data: review-data.js, the Analysis sample game (pawnstorm – ayush) played on
// to its finish, with Stockfish lines for every position. Marks, accuracy and phases are worked out
// here from those lines with the app's rules (packages/shared/src/chess/move-assessment.ts):
// Lichess winning chances, 5 / 10 / 15 points for inaccuracy / mistake / blunder, Book until theory
// ends, Good for the best reply to an opponent's error, accuracy = 100 − average loss ÷ 8.
// URL: ?state=pick|running|done  ?side=w|b  ?tab=summary|moves  ?ply=N  ?coach=off  ?clocks=off
(() => {
const { ic } = SHELL;
Object.assign(SHELL.ICONS, {
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  "sliders-horizontal": '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  "panel-right": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>',
  "panel-bottom": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 15h18"/>',
  "chevrons-left": '<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>',
  "chevrons-right": '<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>',
  "arrow-up-down": '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
  "book-open": '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  crown: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
  "message-square-off": '<path d="M21 15V5a2 2 0 0 0-2-2H9"/><path d="m2 2 20 20"/><path d="M3.6 3.6c-.4.3-.6.8-.6 1.4v16l4-4h10"/>',
  "rotate-ccw": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  square: '<rect width="18" height="18" x="3" y="3" rx="2"/>',
  "corner-up-left": '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
});
const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// the shell's background-work sample is about other games; this screen shows its own run in the panel
const job = document.querySelector(".tb .job"); if (job) job.hidden = true;

/* ---------- the game and its review ---------- */
const G = window.RV_GAME, SF = window.RV_SF, BEST = window.RV_BEST, N = G.length;
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const key = (f) => f.split(" ").slice(0, 4).join(" ");
const fenAt = (ply) => (ply ? G[ply - 1].fen : START);
const top = (f) => SF[key(f)]?.lines?.[0];
const lcp = (l) => (!l ? 0 : l.mate != null ? (l.mate > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, l.cp)));
const win = (cp) => 100 / (1 + Math.exp(-0.00368208 * cp));
const evTxt = (l) => !l ? "" : l.mate != null ? (l.mate > 0 ? "+M" : "−M") + Math.abs(l.mate) : (l.cp > 0 ? "+" : l.cp < 0 ? "−" : "") + (Math.abs(l.cp) / 100).toFixed(1);
const PLAYERS = { w: { name: "pawnstorm", rt: 1630 }, b: { name: "ayush", rt: 1548, me: true } };
/** Analysis opens this game at the move shown: its ?line= is the SAN path, and a line it doesn't have opens on a new board titled with the players. */
const analyseHref = () => `../analysis/?${new URLSearchParams({ line: G.slice(0, st.ply).map((m) => m.san).join("."), title: `${PLAYERS.w.name} – ${PLAYERS.b.name}` })}`;
const GAME = { result: "0–1", end: "White resigned", eco: "C97", opening: "Ruy Lopez: Closed, Chigorin Defense", event: "Rapid 10+0", site: "Lichess", date: "19 Dec 2026" };
// Book until 15… a4 (the bundled opening book); the endgame starts when the rooks come off (38. Qxd1)
const BOOK_END = 30, END_FROM = 75;
const phaseOf = (ply) => ply <= BOOK_END ? "opening" : ply < END_FROM ? "middlegame" : "endgame";
const secs = (c) => { const [m, s] = c.split(":").map(Number); return m * 60 + s; };
const R = [null];
G.forEach((p) => {
  const i = p.ply, before = fenAt(i - 1), m = i % 2 ? 1 : -1, b = lcp(top(before)), a = lcp(top(p.fen));
  const lines = SF[key(before)].lines, wb = win(m * b), wa = win(m * a), drop = wb - wa;
  const prevClk = G.slice(0, i - 1).reverse().find((x) => x.ply % 2 === i % 2)?.clk || "10:00";
  R.push({ ply: i, side: m > 0 ? "w" : "b", wb, wa, drop, cpl: Math.max(0, m * (b - a)), played: p.uci === lines[0]?.uci,
    gap: lines[1] ? wb - win(m * lcp(lines[1])) : 0, sev: drop >= 15 ? "blunder" : drop >= 10 ? "mistake" : drop >= 5 ? "inaccuracy" : null,
    white: win(a), ev: evTxt(top(p.fen)), t: Math.max(0, secs(prevClk) - secs(p.clk)) });
});
/** White's winning chances (%) after ply p; p 0 is the start position */
const chanceAt = (p) => (p === 0 ? win(lcp(top(START))) : R[p].white);
const bigErr = (r) => r && (r.sev === "mistake" || r.sev === "blunder");
R.forEach((r, i) => {
  if (!r) return;
  const prev = R[i - 1];
  r.ann = i <= BOOK_END ? "book"
    : r.sev ? (r.sev === "inaccuracy" && (r.wa >= 90 || r.wb <= 10) ? null : r.sev !== "inaccuracy" && bigErr(prev) && r.wb >= 60 ? "miss" : r.sev)
    : r.played && bigErr(prev) && r.gap >= 5 && r.wa < 90 ? "good"
    : r.played && r.gap >= 10 && r.wb >= 30 && r.wa < 90 && !G[i - 1].san.includes("x") ? "great" : null;
  // Difficulty: how much worse the next-best move was for this player (the real chart uses Maia's
  // probability of the best move at the player's rating; this stands in for it)
  r.diff = Math.max(0, Math.min(1, r.gap / 22));
});
const MARK = { book: ["Book", "neutral", ""], brilliant: ["Brilliant", "special", "!!"], great: ["Great", "special", "!"], excellent: ["Excellent", "good", "★"], good: ["Good", "good", "✓"],
  miss: ["Miss", "bad", "✗"], inaccuracy: ["Inaccuracy", "dubious", "?!"], mistake: ["Mistake", "poor", "?"], blunder: ["Blunder", "bad", "??"] };
const ORDER = ["book", "brilliant", "great", "excellent", "good", "inaccuracy", "mistake", "blunder", "miss"];
const ERRORS = new Set(["inaccuracy", "mistake", "blunder", "miss"]);
const BOOKSVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SHELL.ICONS["book-open"] + "</svg>";
const disc = (a, deco = true) => `<span class="mk m-${a}"${deco ? ' aria-hidden="true"' : ` role="img" aria-label="${MARK[a][0]}"`}>${a === "book" ? BOOKSVG : MARK[a][2]}</span>`;
// What the coach says about each key moment (the coach commentary, written from the engine lines)
const COMMENT = {
  38: 'Taking back with the knight leaves a4 without a guard: <span class="cmv">20. Bxa4</span> wins the pawn, and the bishop goes back to b3 with tempo. <span class="cmv">19… dxe5</span> kept the pawn and the game level.',
  42: 'The king steps into a fork. After <span class="cmv">22. Ng5</span>, <span class="cmv">Nxf7+</span> hits the king on h8 and the rook on d8 at once. <span class="cmv">21… Re8</span> covers f7 and keeps White’s edge small.',
  45: 'Black’s king move left f7 weak. <span class="cmv">23. Bxf7</span> takes the pawn with a winning attack; <span class="cmv">23. Bd1</span> hands over a2 instead, and after <span class="cmv">23… Rxa2</span> the game is level.',
  49: 'The rook lands on c5, on the a3 bishop’s diagonal, and <span class="cmv">25… Bxc5</span> takes it. <span class="cmv">25. Ng5</span> kept the game level.',
  50: 'Taking the rook wins the exchange. From here Black is winning, and the evaluation never comes back.',
};
const THEME = { 38: "Hanging piece", 42: "Fork", 45: "Hanging piece", 49: "Hanging piece" };

/* ---------- state ---------- */
const Q = new URLSearchParams(location.search);
const CONDS = [["coach", "Coach commentary on"], ["clocks", "Clocks in the PGN"], ["maia", "Maia model installed"], ["stale", "Stale review"], ["short", "Game too short"]];
const DEF = ["coach", "clocks", "maia"];
const st = {
  phase: ["pick", "running", "done"].includes(Q.get("state")) ? Q.get("state") : Q.get("side") ? "running" : "pick",
  side: Q.get("side") === "w" ? "w" : "b", upto: 0, stopped: null,
  on: new Set(DEF.filter((k) => !(k === "coach" && Q.get("coach") === "off") && !(k === "clocks" && Q.get("clocks") === "off"))),
  ply: N, tab: Q.get("tab") === "moves" ? "moves" : "summary", var: null, open: null, conds: false,
  rinfo: false, fold: { acc: false, km: false, op: false, ph: false, pr: false, ch: false },
  show: { chances: true, diff: true, times: true }, chartsAt: store.get("rv-charts", "board"),
  dl: null, set: { engine: "Stockfish 17", time: "500", lines: "3", maia: true, maiaRt: "each", detail: "Balanced" }, applied: null,
};
st.flip = st.side === "b";
const on = (k) => st.on.has(k);
const U = () => st.phase === "pick" ? 0 : st.phase === "running" ? st.upto : st.stopped ?? (on("stale") ? N - 4 : N);
const done = () => st.phase === "done";
const progTxt = () => `Reviewing ${Math.min(Math.ceil((st.upto + 1) / 2), Math.ceil(N / 2))} of ${Math.ceil(N / 2)}`;
/* The coach writes its commentary once the engine review is done: until its words arrive, an open key
   moment shows the coach dots ("Looking at move 19"). */
let writeT = 0;
function writeCommentary() { if (!on("coach")) return; st.writing = true; clearTimeout(writeT); writeT = setTimeout(() => { st.writing = false; if (done()) paintSide(); }, 1800); }
const waiting = () => on("coach") && (st.phase === "running" || st.writing);
const moveNo = (ply) => ply % 2 ? `${Math.ceil(ply / 2)}.` : `${ply / 2}…`;
const label = (ply) => `${moveNo(ply)} ${G[ply - 1].san}`;
const sideName = (s) => (s === "w" ? "White" : "Black");

/* ---------- formatting ---------- */
const P = "../home/pieces/";
const fig = (c) => `<img class="fig" src="${P}w${c}.svg" alt="${{ K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight" }[c]} ">`;
// every move shows its piece (pawn moves the pawn, castling the king)
const sanHTML = (san) => { let s = san, lead; if (/^[KQRBN]/.test(s)) { lead = fig(s[0]); s = s.slice(1); } else if (s.startsWith("O-O")) lead = fig("K"); else lead = `<img class="fig" src="${P}wP.svg" alt="">`; return lead + s.replace(/=([QRBN])/, (_, p) => "=" + fig(p)); };
const hue = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const avatar = (p, s) => `<span class="pav${p.me ? " me" : ""}"${p.me ? ' data-avatar="me"' : ""} style="--h:${hue(p.name)}" aria-hidden="true">${p.name[0].toUpperCase()}<i class="sdot ${s}"></i></span>`;

/* ---------- boards ---------- */
const FILES = "abcdefgh";
const xy = (s, flip) => { const x = FILES.indexOf(s[0]) + 0.5, y = 8 - +s[1] + 0.5; return flip ? [8 - x, 8 - y] : [x, y]; };
function boardHTML(fen, lm, { flip = false, extra = "" } = {}) {
  const rows = fen.split(" ")[0].split("/"), last = lm ? [lm.slice(0, 2), lm.slice(2, 4)] : [];
  let cells = [];
  rows.forEach((r, ri) => { let f = 0; for (const ch of r) { if (/\d/.test(ch)) for (let k = 0; k < +ch; k++, f++) cells.push([ri, f, null]); else cells.push([ri, f++, ch]); } });
  if (flip) cells = cells.reverse();
  const h = cells.map(([ri, f, p], i) => {
    const s = FILES[f] + (8 - ri), c = (ri + f) % 2 ? "d" : "l";
    const cr = i % 8 === 0 ? `<span class="cr">${8 - ri}</span>` : "", cf = i >= 56 ? `<span class="cf">${FILES[f]}</span>` : "";
    return `<div class="q ${c}${last.includes(s) ? " lm" : ""}" data-sq="${s}">${p ? `<img src="${P}${p === p.toUpperCase() ? "w" : "b"}${p.toUpperCase()}.svg" alt="">` : ""}${cr}${cf}</div>`;
  }).join("");
  return `<div class="bd main">${h}<svg viewBox="0 0 8 8" aria-hidden="true">${extra}</svg></div>`;
}
// the mark's badge on the destination square of the move shown, as on the real review board
function badge(ply, flip) {
  const a = R[ply]?.ann; if (!a || ply > U()) return "";
  const g = G[ply - 1], to = g.san === "O-O" ? g.uci.slice(0, 1) === "e" && g.uci[1] === "1" ? "g1" : "g8" : g.uci.slice(2, 4);
  const [x, y] = xy(to, flip), cx = x + 0.32, cy = y - 0.32;
  return `<g class="bdg m-${a}"><circle cx="${cx}" cy="${cy}" r=".2"/>${a === "book" ? `<path d="M${cx - 0.1} ${cy - 0.07}h.08v.14M${cx + 0.1} ${cy - 0.07}h-.08"/>` : `<text x="${cx}" y="${cy + 0.075}">${MARK[a][2]}</text>`}</g>`;
}

/* ---------- page ---------- */
const main = document.querySelector("main.rv");
main.innerHTML = `
  <div class="work">
    <section class="bcol" aria-label="Board">
      <div class="vband" hidden></div>
      <div class="stagewrap" data-eval-field><div class="stage"><div class="brd" data-field-exclude><div class="evb" role="img"></div><div class="bdhost"></div></div></div></div>
      <div class="ch-rz" role="separator" aria-orientation="horizontal" aria-label="Charts height" tabindex="0"></div>
      <div class="ch-host"></div>
    </section>
    <aside class="side" aria-label="Review"></aside>
    <div class="rz wk" role="separator" aria-orientation="vertical" aria-label="Panel width" tabindex="0"></div>
  </div>
  <dialog class="rset" aria-labelledby="rset-h"></dialog>
  <div class="rv-msg" role="status" aria-live="polite"></div>`;
const $ = (s) => main.querySelector(s);
const toast = (title, sub = "", icon = "puzzle") => SHELL.toast({ id: "rv" + Date.now(), icon, title, sub, acts: [] });

/* ---------- game header (top of the panel): opening, players, result, clocks, where and when ---------- */
function clockAt(ply, s) { const c = G.slice(0, ply).reverse().find((x) => (x.ply % 2 ? "w" : "b") === s); return c ? c.clk : "10:00"; }
function gheadHTML() {
  const ply = st.var ? st.var.ply - 1 : st.ply, toMove = ply % 2 ? "b" : "w";
  const who = (s) => { const p = PLAYERS[s]; return `<span class="gp ${s}">${avatar(p, s)}<b title="${p.name}">${p.name}</b><span class="rt">(${p.rt})</span><span class="sr">, ${sideName(s)}</span></span>`; };
  const clk = (s) => { const run = toMove === s && ply < N; return `<span class="clk ${s}${run ? " run" : ""}"><span class="sr">${sideName(s)}'s clock </span>${clockAt(ply, s)}${run ? '<span class="sr">, to move</span>' : ""}</span>`; };
  return `<p class="gop"><span>${GAME.eco} · ${GAME.opening}</span></p>
    <div class="gplayers">${who("w")}<span class="res"><span class="sr">Result </span>${GAME.result}</span>${who("b")}
      ${on("clocks") ? `<span class="gc w">${clk("w")}</span><span></span><span class="gc b">${clk("b")}</span>` : ""}</div>
    <p class="gmeta">${GAME.event} · ${GAME.site} · ${GAME.date}</p>`;
}

/* ---------- panel ---------- */
const setBtn = `<button type="button" class="ib" data-a="settings" aria-haspopup="dialog" aria-label="Review settings" title="Review settings">${ic("sliders-horizontal")}</button>`;
function headHTML() {
  if (st.phase === "pick") return `<div class="phead"><h2>Review</h2><span class="grow"></span>${setBtn}</div>`;
  const tab = (k, t, n) => `<button type="button" role="tab" id="tab-${k}" aria-controls="pbody" aria-selected="${st.tab === k}" tabindex="${st.tab === k ? 0 : -1}" data-tab="${k}">${t}${n ? `<span class="pill">${n}</span>` : ""}</button>`;
  return `<div class="phead"><div class="ptabs" role="tablist" aria-label="Review">${tab("summary", "Summary")}${tab("moves", "Moves", Math.ceil(N / 2))}</div><span class="grow"></span>${setBtn}</div>`;
}
function bandsHTML() {
  if (st.phase === "running") {
    // the house dot bar (known length, shell/patterns.js): appears after 300 ms, "done" for 400 ms at the end
    return `<div class="band prog"><span class="pdots" data-loader="bar" data-key="rv-review" data-value="${st.upto}" data-max="${N}" role="progressbar" aria-label="Review progress" aria-valuemin="0" aria-valuemax="${N}" aria-valuenow="${st.upto}" aria-valuetext="${progTxt()} moves"></span><span class="ptxt">${progTxt()}</span><span class="grow"></span><button type="button" class="btn" data-a="stop">${ic("square", 14)}Stop</button></div>`;
  }
  if (!done()) return "";
  const rerun = `<button type="button" class="btn" data-a="rerun">${ic("rotate-ccw", 14)}Re-run review</button>`;
  if (st.stopped != null) return `<div class="band warn"><span>Review stopped at move ${Math.ceil((st.stopped + 1) / 2)} of ${Math.ceil(N / 2)}.</span>${rerun}</div>`;
  if (on("stale")) return `<div class="band warn"><span>The moves changed after this review, so it no longer covers 2 moves.</span>${rerun}</div>`;
  return "";
}
function pickHTML() {
  const opt = (s) => { const p = PLAYERS[s]; return `<button type="button" role="radio" aria-checked="${st.side === s}" data-side="${s}" tabindex="${st.side === s ? 0 : -1}"><span class="rdo" aria-hidden="true">${ic("check", 12)}</span><span class="sbox ${s}" aria-hidden="true"></span><span class="pt"><b>${sideName(s)}</b><span>${p.name} · ${p.rt}</span></span>${p.me ? '<span class="you">You</span>' : ""}</button>`; };
  return `<div class="pick"><h3 id="pick-h">Review this game as</h3><div class="opts" role="radiogroup" aria-labelledby="pick-h">${opt("w")}${opt("b")}</div>
    <button type="button" class="btn pri lg" data-a="start">Start review</button><p class="note">Remembered for this game. Review settings can switch to the other side later.</p></div>`;
}
const secHead = (k, title, rest = "") => `<div class="sh${rest ? " trk" : ""}"><span class="st"><button type="button" class="fold-b" data-fold="${k}" aria-expanded="${!st.fold[k]}" aria-controls="sb-${k}" aria-label="${title}">${ic("chevron-down")}</button><h3>${title}</h3></span>${rest}</div>`;
const sec = (k, title, body, rest) => `<section class="sec${st.fold[k] ? " fold" : ""}" aria-label="${title}">${secHead(k, title, rest)}<div class="sbody" id="sb-${k}">${body}</div></section>`;
function accuracy(side, to = U(), phase) {
  const L = R.slice(1, to + 1).filter((r) => r.side === side && (!phase || phaseOf(r.ply) === phase)).map((r) => Math.min(1000, r.cpl));
  return L.length ? Math.max(0, Math.min(100, 100 - L.reduce((a, b) => a + b, 0) / L.length / 8)) : null;
}
/* Game rating: the rating each player performed at in this game, over their own moves after book.
   With Maia 3 installed it's the Maia rating (600–2600, steps of 100) most likely to have played those
   moves; the browser can't run Maia, so MAIA_RT holds sample results. Without Maia it's worked out here
   from how much each move lost (Lucas Chess's method): a move rates 200 + 3100·e^(−loss/3), loss in
   win-% points; a blunder can't rate above 10% of that range, a mistake 30%, an inaccuracy 60%; the
   average weights inaccuracies ×2, mistakes ×6 and blunders ×12. */
const RATE_MIN = 10, MAIA_RT = { w: 1500, b: 1800 };
const CAP = { blunder: 0.1, mistake: 0.3, inaccuracy: 0.6 }, WT = { blunder: 12, mistake: 6, inaccuracy: 2 };
const rated = (side, to = U()) => R.slice(BOOK_END + 1, to + 1).filter((r) => r.side === side);
function engineRating(side, to = U()) {
  let sw = 0, sv = 0;
  for (const r of rated(side, to)) { const d = Math.max(0, r.drop), w = WT[r.sev] || 1; let e = 200 + 3100 * Math.exp(-d / 3); if (CAP[r.sev]) e = Math.min(e, 200 + CAP[r.sev] * 3100); sw += w; sv += w * e; }
  return sw ? Math.round(sv / sw) : null;
}
/** { v, txt } for a side, or null while too few of its moves are reviewed; "short" when the game itself is. */
function gameRating(side) {
  if (on("short")) return "short";
  if (rated(side).length < RATE_MIN) return null;
  if (!on("maia")) return { v: engineRating(side), txt: String(engineRating(side)) };
  const v = MAIA_RT[side]; return { v, txt: v > 2600 ? "2600+" : v < 600 ? "Under 600" : String(v) };
}
/* Downloading Maia 3: the house dot bar (known length) and the megabytes, in place of the button */
const MAIA_MB = 42;
const dlTxt = () => `Downloading Maia 3 · ${st.dl} of ${MAIA_MB} MB`;
function maiaDl(btn, icon = false) {
  if (st.dl == null) return `<button type="button" class="btn" data-a="maia">${icon ? ic("download", 14) : ""}${btn}</button>`;
  return `<span class="mdl"><span data-loader="bar" data-size="sm" data-key="rv-maia" data-value="${st.dl}" data-max="${MAIA_MB}" role="progressbar" aria-label="Maia 3 download" aria-valuemin="0" aria-valuemax="${MAIA_MB}" aria-valuenow="${st.dl}"></span><span class="mdt">${dlTxt()}</span></span>`;
}
let dlT = 0;
function downloadMaia(focusCharts) {
  if (st.dl != null) return;
  st.dl = 0; paintSide(); repaintCharts();
  dlT = setInterval(() => {
    st.dl = Math.min(MAIA_MB, st.dl + 3);
    main.querySelectorAll('[data-key="rv-maia"]').forEach((el) => { el.setAttribute("data-value", st.dl); el.setAttribute("aria-valuenow", st.dl); el.nextElementSibling.textContent = dlTxt(); });
    if (st.dl < MAIA_MB) return;
    clearInterval(dlT);
    const el = main.querySelector('[data-key="rv-maia"]');
    (el ? SHELL.patterns.finish(el) : Promise.resolve()).then(() => {
      st.dl = null; toggle("maia", true); paint(); paintProto();
      (focusCharts ? main.querySelector(".cplot") : $(".rinfo"))?.focus(); say("Maia 3 installed.");
    });
  }, 120);
}
const signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "±") + Math.abs(n);
function ratingHTML() {
  const gw = gameRating("w"), gb = gameRating("b"), short = gw === "short", maia = on("maia");
  const box = (s, g) => `<span class="abox ${s}${g && g !== "short" && g.txt.length > 4 ? " wide" : ""}">${g && g !== "short" ? g.txt : "–"}</span>`;
  const info = `<button type="button" class="ib rinfo" data-a="rinfo" aria-expanded="${st.rinfo}" aria-controls="rinfo" aria-label="How the game rating is worked out">${ic("info", 16)}</button>`;
  const sr = (s, g) => `${sideName(s)} ${short ? "too short to rate" : g ? `${g.txt}, rated ${PLAYERS[s].rt}, ${signed(g.v - PLAYERS[s].rt)}` : "not enough moves reviewed yet"}`;
  let h = `<div class="trk row rhead"><span class="lb">Game rating</span><span class="n">${box("w", gw)}</span><span class="gl">${info}</span><span class="n">${box("b", gb)}</span></div><div class="sr">${sr("w", gw)}. ${sr("b", gb)}.</div>`;
  if (short) h += `<p class="rsub">Too short to rate: fewer than ${RATE_MIN} moves each after the opening book.</p>`;
  else if (gw && gb) h += ["Rated", "Difference"].map((t, i) => `<div class="trk row rcmp" aria-hidden="true"><span class="lb">${t}</span>${["w", "b"].map((s, j) => `${j ? '<span class="gl"></span>' : ""}<span class="n">${i ? signed((s === "w" ? gw : gb).v - PLAYERS[s].rt) : PLAYERS[s].rt}</span>`).join("")}</div>`).join("");
  else h += `<p class="rsub">Shown once ${RATE_MIN} of each player's moves after the book are reviewed.</p>`;
  if (st.rinfo) h += `<div class="rnote" id="rinfo">${maia
    ? `<p>Matched against Maia 3 at each rating from 600 to 2600: the game rating is the one most likely to have played this player's moves after the opening book.</p>`
    : `<p>From how much each move lost, since Maia 3 isn't installed. Mistakes count more than good moves, so one blunder pulls the rating down a long way.</p>${maiaDl("Download Maia 3 (42 MB)", true)}`}</div>`;
  return `<div class="rblk">${h}</div>`;
}
const moments = () => R.slice(1, U() + 1).filter((r) => r.side === st.side && r.ann && r.ann !== "book").slice(0, 5);
function summaryHTML() {
  const u = U(), aw = accuracy("w"), ab = accuracy("b");
  const box = (s, v) => `<span class="abox ${s}">${v == null ? "–" : v.toFixed(1)}</span>`;
  // Accuracy: both sides' accuracy on the header row, then the marks on one scoreboard (label | White | glyph | Black)
  const counts = {}; R.slice(1, u + 1).forEach((r) => { if (!r.ann) return; (counts[r.ann] ||= { w: 0, b: 0 })[r.side]++; });
  const rows = ORDER.filter((a) => counts[a]).map((a) => `<div class="trk row"><span class="lb">${MARK[a][0]}</span><span class="n${counts[a].w ? "" : " z"}">${counts[a].w}</span><span class="gl">${disc(a)}</span><span class="n${counts[a].b ? "" : " z"}">${counts[a].b}</span></div>`).join("");
  const accHead = `<span class="n">${box("w", aw)}</span><span class="gl" title="Accuracy">${ic("target", 16)}</span><span class="n">${box("b", ab)}</span>`;
  let h = sec("acc", "Accuracy", `<div class="sr">White ${aw == null ? "not reviewed yet" : aw.toFixed(1)}, Black ${ab == null ? "not reviewed yet" : ab.toFixed(1)}</div>${u ? ratingHTML() : ""}${rows || '<p class="empty">No moves reviewed yet.</p>'}`, accHead);
  // Key moments: the reviewed side's marked moves; with coach commentary on, each opens on what the coach says about it
  const km = moments(), coach = on("coach");
  const kmBody = (km.length ? `<ol class="kms" aria-label="Key moments">${km.map((r) => {
    const open = coach && st.open === r.ply, sel = st.ply === r.ply && !st.var;
    return `<li class="km${open ? " open" : ""}${sel ? " sel" : ""}"><button type="button" class="kmh" data-km="${r.ply}"${coach ? ` aria-expanded="${open}" aria-controls="km-${r.ply}"` : ""} aria-label="${label(r.ply)}, ${MARK[r.ann][0]}">${disc(r.ann)}<span class="kmv"><span class="no">${moveNo(r.ply)}</span>${sanHTML(G[r.ply - 1].san)}</span><span class="kml t-${r.ann}">${MARK[r.ann][0]}</span>${coach ? `<span class="chev">${ic("chevron-down", 14)}</span>` : ""}</button>
      ${coach ? `<div class="kmb" id="km-${r.ply}"${open ? "" : " hidden"}>${waiting() ? `<p class="kmw"><span data-loader="coach" data-key="rv-km" aria-hidden="true"></span><span>Looking at move ${Math.ceil(r.ply / 2)}</span></p>` : `<p>${COMMENT[r.ply] || `The engine preferred ${SF[key(fenAt(r.ply - 1))].lines[0].san[0]} here.`}</p>${BEST[r.ply] ? `<button type="button" class="lnk" data-var="${r.ply}:0">${ic("corner-up-left", 14)}Show the better move</button>` : ""}`}</div>` : ""}</li>`; }).join("")}</ol>`
    : `<p class="empty">${st.phase === "running" ? "None yet." : "No key moments."}</p>`)
    + (coach ? "" : `<div class="cprompt"><span class="cp-art" data-pattern="engraving" aria-hidden="true"></span><div class="cp-b"><p>Turn on coach commentary to have each moment explained.</p><button type="button" class="btn" data-a="coach-on">Turn on</button></div></div>`);
  h += sec("km", "Key moments", kmBody);
  // Opening: the name, where theory ended, its puzzles and the repertoire
  if (u > BOOK_END) h += sec("op", "Opening", `<p class="op1">${GAME.eco} · ${GAME.opening}</p><p class="op2">Book until move ${BOOK_END / 2} · left theory with ${label(BOOK_END + 1)}</p><p class="op2">Not in your ${sideName(st.side)} repertoire yet.</p>
    <div class="two"><button type="button" class="btn" data-a="op-puzzles">${ic("puzzle", 14)}Opening puzzles</button><button type="button" class="btn" data-a="rep-add">${ic("book-marked", 14)}Add to repertoire</button></div>`);
  // Phases: each side's accuracy in the phases the game reached
  const PH = [["opening", "Opening", "book-open"], ["middlegame", "Middlegame", "swords"], ["endgame", "Endgame", "crown"]].filter(([p]) => R.slice(1, u + 1).some((r) => phaseOf(r.ply) === p));
  if (PH.length) h += sec("ph", "Phases", PH.map(([p, t, i]) => { const w = accuracy("w", u, p), b = accuracy("b", u, p); return `<div class="trk row"><span class="lb">${t}</span><span class="n">${w == null ? "–" : Math.round(w)}</span><span class="gl">${ic(i, 16)}</span><span class="n">${b == null ? "–" : Math.round(b)}</span></div>`; }).join(""));
  // Practice: puzzle themes behind the reviewed side's errors
  const th = {}; R.slice(1, u + 1).forEach((r) => { if (r.side === st.side && ERRORS.has(r.ann) && THEME[r.ply]) th[THEME[r.ply]] = (th[THEME[r.ply]] || 0) + 1; });
  const chips = Object.entries(th).sort((a, b) => b[1] - a[1]);
  if (u > BOOK_END) h += sec("pr", "Practice", chips.length ? `<p class="op2">Practise your mistakes</p><div class="chips">${chips.map(([t, n]) => `<button type="button" class="chip" data-theme="${t}" aria-label="Puzzles: ${t}, from ${n} error${n > 1 ? "s" : ""}">${t}<span class="pill">${n}</span></button>`).join("")}</div>` : `<p class="empty">No puzzle themes behind your errors.</p>`);
  return h;
}
function movesHTML() {
  const u = U(); let h = "";
  const cell = (ply) => {
    if (!G[ply - 1]) return `<span></span>`;
    const r = R[ply], a = ply <= u ? r.ann : null, sel = st.ply === ply && !st.var;
    return `<button type="button" class="mv${sel ? " sel" : ""}${a && a !== "book" ? " t-" + a : ""}" data-ply="${ply}" aria-label="${label(ply)}${a ? ", " + MARK[a][0] : ""}"${sel ? ' aria-current="step"' : ""}>${a ? disc(a) : '<span class="mk none"></span>'}<span class="san">${sanHTML(G[ply - 1].san)}</span>${ply <= u ? `<span class="ev">${r.ev}</span>` : ""}</button>`;
  };
  const bestRow = (ply) => { const r = R[ply]; if (!r || ply > u || !ERRORS.has(r.ann) || !BEST[ply]) return "";
    return `<div class="best"><span class="bl">Best</span><span class="bmv">${BEST[ply].slice(0, 5).map((m, i) => { const p = ply + i, sel = st.var && st.var.ply === ply && st.var.i === i; return `<button type="button" class="vm${i === 0 ? " t-" + r.ann : ""}${sel ? " sel" : ""}" data-var="${ply}:${i}">${p % 2 || i === 0 ? `<span class="no">${moveNo(p)}</span>` : ""}${sanHTML(m.san)}</button>`; }).join("")}</span></div>`; };
  for (let ply = 1; ply <= N; ply += 2) {
    h += `<div class="row"><span class="num">${Math.ceil(ply / 2)}.</span>${cell(ply)}${cell(ply + 1)}</div>`;
    h += bestRow(ply) + bestRow(ply + 1);
    if (ply + 1 === BOOK_END) h += `<div class="oob">${ic("book-open", 14)}Out of book</div>`;
  }
  return `<div class="mlist">${h}<div class="mres"><b>${GAME.result}</b> ${GAME.end}</div></div>`;
}
// keep focus on "the same" control across a repaint, by what it does
function keyOf(el) {
  for (const a of ["data-km", "data-fold", "data-var", "data-ply", "data-theme", "data-tab", "data-side", "data-show", "data-go", "data-a"]) { const v = el?.getAttribute?.(a); if (v != null) return `[${a}="${v}"]`; }
  return null;
}
// the control is gone (Start review → the run, Stop → done): the run's Stop, else the selected tab, else the panel
function refocus(k) {
  const el = k && $(".side").querySelector(k);
  (el && !el.disabled ? el : $('.side [data-a="stop"]') || $(".side .ptabs [aria-selected=true]") || $(".side [data-side][aria-checked=true]"))?.focus({ preventScroll: true });
}
function paintSide() {
  const S = $(".side"), body = S.querySelector(".pbody"), sc = body ? body.scrollTop : 0;
  const fe = document.activeElement, had = S.contains(fe), fk = had ? keyOf(fe) : null;
  const content = st.phase === "pick" ? pickHTML() : st.tab === "summary" ? summaryHTML() : movesHTML();
  const nav = `<footer class="pnav"><span class="navs" role="group" aria-label="Moves">
      <button type="button" class="ib" data-go="start" aria-label="First move" title="First move (Home)">${ic("chevrons-left")}</button><button type="button" class="ib" data-go="prev" aria-label="Previous move" title="Previous move (←)">${ic("chevron-left")}</button><button type="button" class="ib" data-go="next" aria-label="Next move" title="Next move (→)">${ic("chevron-right")}</button><button type="button" class="ib" data-go="end" aria-label="Last move" title="Last move (End)">${ic("chevrons-right")}</button></span>
    <button type="button" class="ib" data-a="flip" aria-label="Flip board" title="Flip board (F)">${ic("arrow-up-down")}</button><span class="grow"></span>
    <a class="btn" href="../analysis/" data-analyse>${ic("microscope", 14)}Analyse</a><a class="btn${done() ? " pri" : ""}" href="../play/?opp=pool&amp;tc=10%2B0">${ic("circle-play", 14)}Play again</a></footer>`;
  S.innerHTML = `<header class="ghead" aria-label="Game">${gheadHTML()}</header>${headHTML()}<div class="bands">${bandsHTML()}</div>
    <div class="pbody" id="pbody"${st.phase === "pick" ? "" : ` role="tabpanel" aria-labelledby="tab-${st.tab}"`}>${content}</div>
    ${st.chartsAt === "side" && st.phase !== "pick" ? '<div class="side-charts"></div>' : ""}${nav}`;
  S.querySelector(".pbody").scrollTop = sc;
  if (st.chartsAt === "side") paintCharts();
  if (had && !S.contains(document.activeElement)) refocus(fk);
}

/* ---------- board column ---------- */
function paintBoard() {
  let fen, lm, ply;
  if (st.var) { const m = BEST[st.var.ply][st.var.i]; fen = m.fen; lm = m.lm; }
  else { ply = st.ply; fen = fenAt(ply); lm = ply ? G[ply - 1].uci : ""; }
  $(".bdhost").innerHTML = boardHTML(fen, lm, { flip: st.flip, extra: st.var ? "" : badge(ply, st.flip) });
  const ev = $(".evb"), known = st.var || ply <= U(), l = known ? top(fen) : null;
  ev.hidden = st.phase === "pick";
  const cp = lcp(l), pct = Math.max(3, Math.min(97, win(cp))), whiteLeads = cp >= 0, atBottom = whiteLeads !== st.flip;
  ev.classList.toggle("flip", st.flip);
  ev.innerHTML = l ? `<i style="height:${pct}%"></i><b class="${atBottom ? "lo" : "hi"} ${whiteLeads ? "on-w" : "on-b"}">${l.mate != null ? "M" + Math.abs(l.mate) : (Math.abs(cp) / 100).toFixed(1)}</b>` : `<i style="height:50%"></i>`;
  ev.setAttribute("aria-label", l ? `Evaluation ${evTxt(l)}` : "Not reviewed yet");
  $(".stagewrap").dataset.eval = String(l ? Math.max(-10, Math.min(10, cp / 100)) : 0); // for the background lab's dot field
  // the best line, shown on the board instead of the game: a band over the board says so
  const vb = $(".vband");
  vb.hidden = !st.var;
  if (st.var) {
    const L = BEST[st.var.ply];
    vb.innerHTML = `<span class="vt">Instead of ${label(st.var.ply)}</span><span class="vl">${L.map((m, i) => { const p = st.var.ply + i; return `<button type="button" class="vm${i === st.var.i ? " sel" : ""}" data-var="${st.var.ply}:${i}">${p % 2 || i === 0 ? `<span class="no">${moveNo(p)}</span>` : ""}${sanHTML(m.san)}</button>`; }).join("")}</span><button type="button" class="btn" data-a="unvar">${ic("corner-up-left", 14)}Back to the game</button>`;
  }
}

/* ---------- charts: winning chances, difficulty, time per move; linked, a click goes to that move ---------- */
const CH = { chances: ["Winning chances", 80], diff: ["Difficulty · Maia", 22], times: ["Time per move", 36] };
const chartRows = () => Object.keys(CH).filter((k) => st.show[k] && (k !== "times" || on("clocks")) && (k !== "diff" || on("maia")));
function chartsHTML() {
  const tg = (k, t) => (k === "times" && !on("clocks")) ? "" : `<button type="button" class="ctg" data-show="${k}" aria-pressed="${st.show[k]}">${t}</button>`;
  const place = st.chartsAt === "board" ? ["panel-right", "Move charts to the side panel"] : ["panel-bottom", "Move charts under the board"];
  return `<div class="chead"><button type="button" class="fold-b" data-fold="ch" aria-expanded="${!st.fold.ch}" aria-controls="cbody" aria-label="Charts">${ic("chevron-down")}</button><h2>Charts</h2><span class="grow"></span>
    <span class="ctgs" role="group" aria-label="Show charts">${tg("chances", "Chances")}${tg("diff", "Difficulty")}${tg("times", "Times")}</span>
    <button type="button" class="ib" data-a="place" aria-label="${place[1]}" title="${place[1]}">${ic(place[0])}</button></div>
    <div class="cbody" id="cbody"${st.fold.ch ? " hidden" : ""}><div class="cplot" tabindex="0" role="slider" aria-label="Game charts: winning chances, difficulty and time per move" aria-valuemin="0" aria-valuemax="${N}"></div><div class="ctip" hidden></div>
    ${!on("maia") && st.show.diff ? `<div class="maia">${st.dl == null ? `${ic("download", 14)}<span>Maia 3 is available · difficulty needs it</span>` : ""}${maiaDl("Download (42 MB)")}</div>` : ""}</div>`;
}
const PAD = 8, LAB = 16, AXIS = 16;
function chartLayout(W) {
  let y = 0; const rows = chartRows().map((k) => { const r = { k, ly: y, y: y + LAB, h: CH[k][1] }; y += LAB + CH[k][1] + 4; return r; });
  return { rows, H: y + AXIS, x: (p) => PAD + (p / N) * (W - 2 * PAD) };
}
function paintCharts() {
  const host = st.chartsAt === "side" ? $(".side-charts") : $(".ch-host");
  if (!host) return;
  if (st.phase === "pick") { host.innerHTML = ""; return; }
  if (!host.querySelector(".chead")) host.innerHTML = chartsHTML();
  const plot = host.querySelector(".cplot"); if (!plot || st.fold.ch) return;
  const W = Math.max(200, plot.clientWidth), { rows, H, x } = chartLayout(W), u = U(), cur = st.var ? st.var.ply - 1 : st.ply;
  const bw = Math.max(1, (W - 2 * PAD) / N - 1), kmSet = new Set(moments().map((r) => r.ply));
  let s = "", dz = null;
  for (const r of rows) {
    s += `<text class="cl" x="${PAD}" y="${r.ly + 12}">${CH[r.k][0]}</text>`;
    if (r.k === "chances") {
      // the house dither graph (shell/patterns.js) over the reviewed moves: winning chances around 50%,
      // the reviewed side at the bottom (its fill in the accent), marked moves as discs, the move shown as
      // the cursor; the moves not reviewed yet stay a flat pending strip. Key moments get a ring on top.
      dz = { r, w: x(u) - PAD + 1, flip: st.side === "w" };
      const yv = (p) => { const v = (chanceAt(p) - 50) * (dz.flip ? -1 : 1); return r.y + 4 + ((50 - v) / 100) * (r.h - 8); };
      if (u < N) s += `<rect x="${x(u)}" y="${r.y}" width="${W - PAD - x(u)}" height="${r.h}" class="fpend"/>`;
      for (const p of [BOOK_END, END_FROM - 1]) s += `<line class="phl" x1="${x(p)}" x2="${x(p)}" y1="${r.y}" y2="${r.y + r.h}"/>`;
      R.slice(BOOK_END + 1, u + 1).forEach((q) => { if (kmSet.has(q.ply) && q.ann) s += `<circle class="ring m-${q.ann}" cx="${x(q.ply)}" cy="${yv(q.ply)}" r="6.5"/>`; });
    } else if (r.k === "diff") {
      R.slice(1, u + 1).forEach((q) => { const h = Math.max(1, q.diff * r.h); s += `<rect class="db${q.ply === cur ? " on" : ""}" x="${x(q.ply) - bw / 2}" y="${r.y + r.h - h}" width="${bw}" height="${h}"/>`; });
      s += `<line class="base" x1="${PAD}" x2="${W - PAD}" y1="${r.y + r.h}" y2="${r.y + r.h}"/>`;
    } else {
      // White's time up from the midline, Black's down
      const m = r.y + r.h / 2, mx = 60;
      G.forEach((g) => { const t = Math.min(mx, R[g.ply].t), h = Math.max(t ? 1 : 0, (t / mx) * (r.h / 2 - 1)), w = g.ply % 2;
        s += `<rect class="${w ? "tw" : "tb"}${g.ply === cur ? " on" : ""}" x="${x(g.ply) - bw / 2}" y="${w ? m - h : m}" width="${bw}" height="${h}"/>`; });
      s += `<line class="base" x1="${PAD}" x2="${W - PAD}" y1="${m}" y2="${m}"/>`;
    }
  }
  // phase axis under the charts
  const ay = H - AXIS + 12, mid = (a, b) => (x(a) + x(b)) / 2;
  if (rows.length) s += `<text class="ax" x="${mid(0, BOOK_END)}" y="${ay}">Opening</text><text class="ax" x="${mid(BOOK_END, END_FROM - 1)}" y="${ay}">Middlegame</text><text class="ax" x="${mid(END_FROM - 1, N)}" y="${ay}">Endgame</text>
    ${rows.filter((r) => r.k !== "chances").map((r) => `<line class="cur" x1="${x(cur)}" x2="${x(cur)}" y1="${r.y}" y2="${r.y + r.h}"/>`).join("")}<line class="hov" x1="0" x2="0" y1="${rows[0].y}" y2="${H - AXIS}" visibility="hidden"/>`;
  const hh = rows.length ? H : 0;
  plot.style.height = hh + "px";
  // the dither host stays put across repaints (only its data changes), so it never blinks
  let dh = plot.querySelector(".cdither");
  if (dz && u > 0) {
    if (!dh) { dh = document.createElement("div"); dh.className = "cdither"; dh.setAttribute("aria-hidden", "true"); plot.prepend(dh); }
    Object.assign(dh.style, { left: PAD + "px", top: dz.r.y + "px", width: dz.w + "px", height: dz.r.h + "px" });
    const marks = R.slice(BOOK_END + 1, u + 1).filter((q) => q.ann).map((q) => `${q.ply}:${q.ann}`).join(",");
    const attrs = { "data-evals": Array.from({ length: u + 1 }, (_, p) => ((chanceAt(p) - 50) / 10).toFixed(2)).join(","), "data-range": "5", "data-marks": marks, "data-cursor": cur <= u ? String(cur) : "" };
    for (const [k, v] of Object.entries(attrs)) if (dh.getAttribute(k) !== v) dh.setAttribute(k, v);
    dz.flip ? dh.setAttribute("data-flip", "") : dh.removeAttribute("data-flip");
    if (dh.dataset.pattern !== "dither") dh.dataset.pattern = "dither";
  } else dh?.remove();
  plot.querySelector("svg")?.remove();
  if (rows.length) plot.insertAdjacentHTML("beforeend", `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${s}</svg>`);
  plot.setAttribute("aria-valuenow", cur);
  plot.setAttribute("aria-valuetext", cur ? `${label(cur)}${R[cur].ann && cur <= u ? ", " + MARK[R[cur].ann][0] : ""}` : "Start");
}
function tipFor(plot, ev) {
  const W = plot.clientWidth, { x } = chartLayout(W), r = plot.getBoundingClientRect();
  const p = Math.max(1, Math.min(N, Math.round(((ev.clientX - r.left - PAD) / (W - 2 * PAD)) * N)));
  return { p, px: x(p), known: p <= U() };
}
function showTip(plot, ev) {
  const { p, px, known } = tipFor(plot, ev), tip = plot.parentElement.querySelector(".ctip"), q = R[p];
  const hov = plot.querySelector(".hov"); if (hov) { hov.setAttribute("x1", px); hov.setAttribute("x2", px); hov.setAttribute("visibility", "visible"); }
  tip.hidden = false;
  tip.innerHTML = `<b>${label(p)}${known && q.ann ? ` <span class="t-${q.ann}">${MARK[q.ann][0]}</span>` : ""}</b>${known ? `<span>White ${Math.round(q.white)}% · Black ${100 - Math.round(q.white)}%</span>` : "<span>Not reviewed yet</span>"}${on("clocks") ? `<span>${q.t}s on this move</span>` : ""}`;
  const w = tip.offsetWidth; tip.style.left = Math.max(4, Math.min(plot.clientWidth - w - 4, px - w / 2)) + "px";
}
function hideTip(plot) { plot.parentElement.querySelector(".ctip").hidden = true; plot.querySelector(".hov")?.setAttribute("visibility", "hidden"); }
main.addEventListener("pointermove", (e) => { const plot = e.target.closest(".cplot"); if (plot && plot.firstChild && e.pointerType !== "touch") showTip(plot, e); });
main.addEventListener("pointerout", (e) => { const plot = e.target.closest(".cplot"); if (plot && !plot.contains(e.relatedTarget)) hideTip(plot); });
main.addEventListener("keydown", (e) => {
  const plot = e.target.closest?.(".cplot"); if (!plot || e.metaKey || e.ctrlKey || e.altKey) return;
  const cur = st.var ? st.var.ply - 1 : st.ply;
  const to = { ArrowRight: cur + 1, ArrowUp: cur + 1, ArrowLeft: cur - 1, ArrowDown: cur - 1, PageUp: cur + 10, PageDown: cur - 10, Home: 0, End: N }[e.key];
  if (to === undefined) return;
  e.preventDefault(); e.stopPropagation();
  if (st.var) { st.var = null; paintBoard(); fit(); }
  select(to);
});
main.addEventListener("click", (e) => { const plot = e.target.closest(".cplot"); if (!plot || !plot.firstChild) return; const { p } = tipFor(plot, e); st.var = null; paintBoard(); fit(); select(p); plot.focus(); });

/* ---------- size: the board never scrolls; charts docked under it take what they need ---------- */
const BOARD_MIN = 240;
let chH = (() => { const v = +store.get("rv-chh", 0); return v > 0 ? v : null; })();
function fit() {
  const b = $(".bcol"), C = $(".ch-host"), rz = $(".ch-rz"), vb = $(".vband");
  const W = b.clientWidth - 40 - (st.phase === "pick" ? 0 : 28); let H = b.clientHeight - 24 - (vb.hidden ? 0 : vb.offsetHeight);
  const docked = st.chartsAt === "board" && st.phase !== "pick";
  rz.hidden = !docked || st.fold.ch;
  C.hidden = !docked;
  if (docked) {
    const head = C.querySelector(".chead")?.offsetHeight || 40, body = C.querySelector(".cbody"), natural = head + (st.fold.ch || !body ? 0 : body.scrollHeight);
    const max = Math.max(head, H - BOARD_MIN), h = Math.max(head, Math.round(st.fold.ch ? head : Math.min(chH ?? natural, max)));
    C.style.height = h + "px"; H -= h;
    rz.setAttribute("aria-valuenow", h); rz.setAttribute("aria-valuemin", 80); rz.setAttribute("aria-valuemax", Math.round(max));
  } else C.style.height = "";
  main.style.setProperty("--bs", Math.max(200, Math.floor(Math.min(W, H) / 8) * 8) + "px");
}
function morph() { if (reduced()) return; main.classList.add("morph"); clearTimeout(morph.t); morph.t = setTimeout(() => main.classList.remove("morph"), 320); }
{
  const rz = $(".ch-rz"), set = (h) => { chH = Math.max(80, Math.round(h)); store.set("rv-chh", chH); fit(); };
  rz.addEventListener("pointerdown", (e) => { const y0 = e.clientY, h0 = $(".ch-host").offsetHeight; rz.setPointerCapture(e.pointerId); rz.classList.add("drag");
    const mv = (ev) => set(h0 - (ev.clientY - y0)), end = () => { rz.removeEventListener("pointermove", mv); rz.removeEventListener("pointerup", end); rz.removeEventListener("pointercancel", end); rz.classList.remove("drag"); };
    rz.addEventListener("pointermove", mv); rz.addEventListener("pointerup", end); rz.addEventListener("pointercancel", end); });
  rz.addEventListener("dblclick", () => { chH = null; store.set("rv-chh", 0); morph(); fit(); });
  rz.addEventListener("keydown", (e) => { const s = e.shiftKey ? 48 : 16, cur = $(".ch-host").offsetHeight;
    if (e.key === "ArrowUp") set(cur + s); else if (e.key === "ArrowDown") set(cur - s); else if (e.key === "Enter") { chH = null; store.set("rv-chh", 0); fit(); } else return; e.preventDefault(); e.stopPropagation(); });
}
let lastW = 0;
new ResizeObserver(() => requestAnimationFrame(() => { fit(); const w = $(".bcol").clientWidth; if (w !== lastW) { lastW = w; paintCharts(); } })).observe($(".bcol"));
document.querySelector(".app").addEventListener("transitionend", (e) => { if (e.propertyName === "grid-template-columns") { fit(); paintCharts(); } });

/* ---------- select / paint ---------- */
function select(ply) {
  const from = st.ply;
  st.ply = Math.max(0, Math.min(N, ply));
  // one move forward on the board: the background lab's move ripple (theme-bridge) starts from its square
  if (!st.var && st.ply === from + 1) { const side = st.ply % 2 ? "w" : "b"; dispatchEvent(new CustomEvent("ash:move", { detail: { sq: G[st.ply - 1].uci.slice(2, 4), side, mine: !!PLAYERS[side]?.me } })); }
  paintBoard(); paintCharts();
  // the panel follows the move without losing its scroll
  const S = $(".side");
  S.querySelector(".ghead").innerHTML = gheadHTML();
  S.querySelectorAll(".mv").forEach((b) => { const sel = +b.dataset.ply === st.ply && !st.var; b.classList.toggle("sel", sel); sel ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"); });
  S.querySelectorAll(".vm").forEach((b) => b.classList.toggle("sel", !!st.var && b.dataset.var === `${st.var.ply}:${st.var.i}`));
  S.querySelectorAll(".km").forEach((li) => li.classList.toggle("sel", +li.querySelector(".kmh").dataset.km === st.ply && !st.var));
  const s = S.querySelector(".mv.sel"), L = S.querySelector(".pbody");
  if (s && L) { const r = s.getBoundingClientRect(), lr = L.getBoundingClientRect(); if (r.top < lr.top || r.bottom > lr.bottom) s.scrollIntoView({ block: "nearest" }); }
}
function setVar(v) { st.var = v; paintBoard(); fit(); select(st.ply); }
function paint() {
  main.dataset.phase = st.phase;
  paintSide(); paintBoard();
  $(".ch-host").innerHTML = "";
  fit(); paintCharts(); fit(); paintCharts(); paintProto(); coachOpener();
}
const repaintCharts = () => { const host = st.chartsAt === "side" ? $(".side-charts") : $(".ch-host"); if (host) host.innerHTML = ""; paintCharts(); fit(); paintCharts(); };

/* ---------- the review run ---------- */
let timer = null;
function startReview() {
  clearInterval(timer);
  Object.assign(st, { phase: "running", upto: 0, stopped: null, var: null, tab: "summary", open: null });
  st.on.delete("stale");
  paint();
  if (main.contains(document.activeElement)) say("Reviewing the game.");
  timer = setInterval(() => {
    st.upto++;
    const band = $(".bands .prog"), dots = band?.querySelector("[data-loader]");
    if (st.upto >= N) {
      // the dot bar shows "done" for 400 ms (at once if it never appeared), then the result replaces it
      clearInterval(timer);
      const end = () => { if (st.phase !== "running") return; st.phase = "done"; st.open = moments()[0]?.ply ?? null; writeCommentary(); paint(); say("Review finished."); };
      if (dots) { band.querySelector(".ptxt").textContent = "Review ready"; dots.setAttribute("aria-valuenow", N); SHELL.patterns.finish(dots).then(end); } else end();
      paintCharts(); paintBoard();
      return;
    }
    // the band updates in place (its Stop button keeps focus); the rest every few moves
    if (band) { band.querySelector(".ptxt").textContent = progTxt(); dots.setAttribute("data-value", st.upto); dots.setAttribute("aria-valuenow", st.upto); dots.setAttribute("aria-valuetext", progTxt() + " moves"); }
    if (st.upto % 4 === 0) { const B = $(".side .pbody"), sc = B.scrollTop, fk = B.contains(document.activeElement) ? keyOf(document.activeElement) : null; B.innerHTML = st.tab === "summary" ? summaryHTML() : movesHTML(); B.scrollTop = sc; if (fk) (B.querySelector(fk) || B).focus({ preventScroll: true }); }
    paintCharts(); if (st.ply <= st.upto + 1) paintBoard();
  }, 80);
}
function stopReview() { if (st.upto >= N) return; clearInterval(timer); st.stopped = st.upto; st.phase = "done"; paint(); $(".bands .btn")?.focus(); say(`Review stopped at move ${Math.ceil((st.stopped + 1) / 2)} of ${Math.ceil(N / 2)}.`); }

/* ---------- coach: the review's commentary is the coach's first message ---------- */
function coachOpener() {
  const chat = document.querySelector(".coachcol [data-chat]");
  if (!chat?.setOpener) return;
  const op = !done() || !on("coach") ? { text: "Ask me about any move in this game. I can show you where it turned and why.", acts: ["Where did this game turn?", "What should I practise?"] }
    : st.side === "b" ? { text: 'You were level out of the Chigorin until <span class="mv">19…Nxe5</span> gave up a4, and <span class="mv">21…Kh8</span> walked into a fork on f7. pawnstorm let you back in with <span class="mv">23.Bd1</span>, then dropped the exchange with <span class="mv">25.Rc5</span>, and you converted.', acts: ["Why was 21…Kh8 a blunder?", "What should I practise?"] }
    : { text: 'White was better after <span class="mv">21…Kh8</span>, and <span class="mv">23.Bxf7</span> would have kept a winning attack. <span class="mv">23.Bd1</span> let it go, and <span class="mv">25.Rc5</span> put the rook where the a3 bishop could take it.', acts: ["Why was 25.Rc5 a blunder?", "What should White play on move 23?"] };
  if (coachOpener.t !== op.text) { chat.setOpener(op); coachOpener.t = op.text; }
}

/* ---------- review settings (a dialog behind the sliders icon) ---------- */
const dlg = $(".rset");
const TIMES = [["100", "Blitz · 0.1s"], ["250", "Fast · 0.25s"], ["500", "Balanced · 0.5s"], ["1000", "Deep · 1s"], ["2000", "Maximum · 2s"]];
function paintSettings() {
  const S = st.set, opt = (v, t, cur) => `<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${t}</option>`;
  const sw = (k, val, lbl) => `<button type="button" class="sw" role="switch" aria-checked="${val}" data-sw="${k}" aria-label="${lbl}"></button>`;
  const changed = st.applied && ["engine", "time", "lines", "maia", "maiaRt"].some((k) => st.applied[k] !== S[k]);
  const side = (s) => `<button type="button" role="radio" aria-checked="${st.side === s}" data-rside="${s}" tabindex="${st.side === s ? 0 : -1}"><span class="sbox ${s}" aria-hidden="true"></span>${sideName(s)} · ${PLAYERS[s].name}</button>`;
  dlg.innerHTML = `<div class="dh"><h2 id="rset-h">Review settings</h2><button type="button" class="ib" data-a="close-set" aria-label="Close">${ic("x")}</button></div>
    <div class="dbd">
      <div class="g"><div class="r col"><span class="rl" id="ra-l">Review as<small>Rating ${PLAYERS[st.side].rt}</small></span><span class="seg" role="radiogroup" aria-labelledby="ra-l">${side("w")}${side("b")}</span></div></div>
      <h3>Engine</h3><div class="g">
        <label class="r"><span class="rl">Evaluation engine</span><select data-set="engine">${["Stockfish 17", "Lc0 0.31"].map((v) => opt(v, v, S.engine)).join("")}</select></label>
        <label class="r"><span class="rl">Search time</span><select data-set="time">${TIMES.map(([v, t]) => opt(v, t, S.time)).join("")}</select></label>
        <label class="r"><span class="rl">Engine lines</span><select data-set="lines">${["1", "2", "3", "4", "5"].map((v) => opt(v, v, S.lines)).join("")}</select></label></div>
      <h3>Maia</h3><div class="g">
        <div class="r"><span class="rl">Use Maia<small>Human move predictions by rating.</small></span>${sw("maia", S.maia, "Use Maia")}</div>
        <label class="r"><span class="rl">Maia rating<small>White ${PLAYERS.w.rt} · Black ${PLAYERS.b.rt}</small></span><select data-set="maiaRt"${S.maia ? "" : " disabled"}>${opt("each", "Each side’s rating", S.maiaRt)}${[1100, 1300, 1500, 1700, 1900].map((v) => opt(v, v, S.maiaRt)).join("")}</select></label></div>
      <h3>Commentary</h3><div class="g">
        <div class="r"><span class="rl">Coach commentary<small>Explains each key moment.</small></span>${sw("coach", on("coach"), "Coach commentary")}</div>
        <label class="r"><span class="rl">Detail</span><select data-set="detail"${on("coach") ? "" : " disabled"}>${["Concise", "Balanced", "Detailed"].map((v) => opt(v, v, S.detail)).join("")}</select></label></div>
    </div>
    <div class="df">${changed ? `<span class="dnote">Engine changes apply when the review runs again.</span><button type="button" class="btn" data-a="close-set">Later</button><button type="button" class="btn pri" data-a="rerun">Re-run review</button>` : `<button type="button" class="btn pri" data-a="close-set">Done</button>`}</div>`;
}
function openSettings() { st.applied = { ...st.set }; paintSettings(); dlg.showModal(); dlg.querySelector("[data-rside][aria-checked=true]")?.focus(); }
dlg.addEventListener("change", (e) => { const k = e.target.dataset.set; if (!k) return; st.set[k] = e.target.value; paintSettings(); dlg.querySelector(`[data-set="${k}"]`).focus(); });
dlg.addEventListener("close", () => main.querySelector('[data-a="settings"]')?.focus());
dlg.addEventListener("click", (e) => {
  if (e.target === dlg) return dlg.close();
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.a === "close-set") return dlg.close();
  if (b.dataset.a === "rerun") { dlg.close(); return startReview(); }
  if (b.dataset.rside) { setSide(b.dataset.rside); paintSettings(); return dlg.querySelector(`[data-rside="${b.dataset.rside}"]`).focus(); }
  if (b.dataset.sw === "maia") { st.set.maia = !st.set.maia; paintSettings(); return dlg.querySelector('[data-sw="maia"]').focus(); }
  if (b.dataset.sw === "coach") { toggle("coach"); paint(); paintSettings(); return dlg.querySelector('[data-sw="coach"]').focus(); }
});
dlg.addEventListener("keydown", (e) => { const r = e.target.closest?.("[data-rside]"); if (r && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) { e.preventDefault(); const s = r.dataset.rside === "w" ? "b" : "w"; setSide(s); paintSettings(); dlg.querySelector(`[data-rside="${s}"]`).focus(); } });
function setSide(s) { if (st.side === s) return; st.side = s; st.flip = s === "b"; st.open = done() ? moments()[0]?.ply ?? null : null; paint(); }

/* ---------- prototype controls ---------- */
const proto = document.querySelector(".proto");
const PRESETS = { pick: ["pick", DEF], running: ["running", DEF], done: ["done", DEF], stale: ["done", [...DEF, "stale"]], coachoff: ["done", DEF.filter((k) => k !== "coach")], noclk: ["done", DEF.filter((k) => k !== "clocks")] };
function paintProto() {
  const k = [...st.on].sort().join();
  proto.querySelectorAll("[data-preset]").forEach((b) => { const [ph, c] = PRESETS[b.dataset.preset]; b.setAttribute("aria-pressed", ph === st.phase && [...c].sort().join() === k && st.stopped == null); });
  const C = proto.querySelector("#conds");
  C.hidden = !st.conds; proto.querySelector('[data-act="conds"]').setAttribute("aria-expanded", st.conds);
  C.innerHTML = CONDS.map(([c, t]) => `<label><input type="checkbox" data-cond="${c}"${on(c) ? " checked" : ""}>${t}</label>`).join("");
}
function preset(name) {
  const [ph, c] = PRESETS[name];
  clearInterval(timer); st.on = new Set(c); st.stopped = null; st.var = null;
  if (ph === "running") return startReview();
  st.phase = ph; st.upto = ph === "done" ? N : 0;
  if (ph === "done") { st.open = moments()[0]?.ply ?? null; if (st.ply === N) st.ply = st.open || N; }
  paint();
}

/* ---------- events ---------- */
const toggle = (k, v = !on(k)) => { v ? st.on.add(k) : st.on.delete(k); };
let msgT;
const say = (t) => { const m = $(".rv-msg"); m.textContent = t; m.classList.add("on"); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove("on"), 2200); };
const go = (w) => {
  if (st.var) { const L = BEST[st.var.ply], i = w === "next" ? st.var.i + 1 : w === "prev" ? st.var.i - 1 : w === "start" ? 0 : L.length - 1; if (i >= 0 && i < L.length) setVar({ ply: st.var.ply, i }); else if (i < 0) setVar(null); return; }
  select(w === "start" ? 0 : w === "end" ? N : st.ply + (w === "next" ? 1 : -1));
};
document.addEventListener("click", (e) => {
  const an = e.target.closest?.("a[data-analyse]"); if (an) { an.href = analyseHref(); return; }
  const t = e.target.closest("button"); if (!t || (!main.contains(t) && !proto.contains(t))) return;
  const d = t.dataset;
  if (d.preset) return preset(d.preset);
  if (d.act === "conds") { st.conds = !st.conds; return paintProto(); }
  if (d.go) return go(d.go);
  if (d.side) { st.side = d.side; st.flip = d.side === "b"; paintSide(); paintBoard(); return main.querySelector(`[data-side="${d.side}"]`).focus(); }
  if (d.tab) { st.tab = d.tab; paintSide(); return main.querySelector(`[data-tab="${d.tab}"]`).focus(); }
  if (d.fold) {
    const k = d.fold; st.fold[k] = !st.fold[k];
    if (k === "ch") { if (st.chartsAt === "board") morph(); repaintCharts(); } else paintSide();
    return main.querySelector(`[data-fold="${k}"]`)?.focus();
  }
  if (d.km) { const p = +d.km; st.var = null; if (on("coach")) st.open = st.open === p ? null : p; paintSide(); paintBoard(); fit(); select(p); return main.querySelector(`[data-km="${p}"]`)?.focus(); }
  if (d.ply) { st.var = null; paintBoard(); fit(); return select(+d.ply); }
  if (d.var) { const [p, i] = d.var.split(":").map(Number); st.ply = p - 1; setVar({ ply: p, i }); return main.querySelector(`[data-var="${d.var}"]`)?.focus(); }
  if (d.show) { st.show[d.show] = !st.show[d.show]; repaintCharts(); return main.querySelector(`[data-show="${d.show}"]`)?.focus(); }
  if (d.theme) return toast(`Puzzles: ${d.theme}`, "Puzzles isn’t in the prototype yet.");
  const a = d.a; if (!a) return;
  if (a === "start" || a === "rerun") return startReview();
  if (a === "stop") return stopReview();
  if (a === "settings") return openSettings();
  if (a === "flip") { st.flip = !st.flip; return paintBoard(); }
  if (a === "unvar") { setVar(null); return (main.querySelector(".mv.sel") || main.querySelector(".km.sel .kmh"))?.focus(); }
  if (a === "coach-on") { toggle("coach", true); paint(); return main.querySelector(".kmh")?.focus(); }
  if (a === "op-puzzles") return toast("Opening puzzles: Ruy Lopez", "Puzzles isn’t in the prototype yet.");
  if (a === "rep-add") { location.href = "../repertoire/?new=game"; return; }
  if (a === "place") { st.chartsAt = st.chartsAt === "board" ? "side" : "board"; store.set("rv-charts", st.chartsAt); morph(); paint(); say(st.chartsAt === "side" ? "Charts moved to the side panel." : "Charts moved under the board."); return main.querySelector('[data-a="place"]')?.focus(); }
  if (a === "maia") { const inCharts = !!t.closest(".cbody"); downloadMaia(inCharts); (inCharts ? main.querySelector(".cplot") : $(".rinfo"))?.focus(); return say("Downloading Maia 3."); }
  if (a === "rinfo") { st.rinfo = !st.rinfo; paint(); return $(".rinfo")?.focus(); }
});
document.addEventListener("change", (e) => { const k = e.target.dataset.cond; if (!k) return; toggle(k, e.target.checked); paint(); proto.querySelector(`[data-cond=${k}]`).focus(); });
document.addEventListener("keydown", (e) => {
  const tabEl = e.target.closest?.("[role=tab]"), radio = e.target.closest?.(".pick [role=radio]");
  if ((tabEl || radio) && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) { e.preventDefault(); [...e.target.parentElement.children].find((x) => x !== e.target)?.click(); return; }
  if (e.target.closest?.("textarea,input,select,dialog,.coachcol,[role=separator],.proto") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "ArrowRight") { e.preventDefault(); go("next"); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); go("prev"); }
  else if (e.key === "Home" && !e.target.closest?.("button")) { e.preventDefault(); go("start"); }
  else if (e.key === "End" && !e.target.closest?.("button")) { e.preventDefault(); go("end"); }
  else if (e.key === "Escape" && st.var) setVar(null);
  else if (e.key.toLowerCase() === "f") { st.flip = !st.flip; paintBoard(); }
});

/* ---------- panel width ---------- */
const rz = $(".rz.wk"), RW = { min: 340, max: 560, def: 400 };
const rwMax = () => Math.max(RW.min, Math.min(RW.max, main.clientWidth - 520));
const rwGet = () => parseFloat(main.style.getPropertyValue("--rw")) || RW.def;
function rwSet(w) { const v = Math.round(Math.max(RW.min, Math.min(rwMax(), w))); main.style.setProperty("--rw", v + "px"); rz.setAttribute("aria-valuemin", RW.min); rz.setAttribute("aria-valuemax", rwMax()); rz.setAttribute("aria-valuenow", v); }
rz.addEventListener("pointerdown", (e) => { e.preventDefault(); rz.setPointerCapture(e.pointerId); const x0 = e.clientX, w0 = rwGet(); rz.classList.add("on"); document.body.classList.add("resizing");
  const move = (ev) => rwSet(w0 - (ev.clientX - x0)), end = () => { rz.classList.remove("on"); document.body.classList.remove("resizing"); rz.removeEventListener("pointermove", move); rz.removeEventListener("pointerup", end); rz.removeEventListener("pointercancel", end); };
  rz.addEventListener("pointermove", move); rz.addEventListener("pointerup", end); rz.addEventListener("pointercancel", end); });
rz.addEventListener("dblclick", () => rwSet(RW.def));
rz.addEventListener("keydown", (e) => { const s = e.shiftKey ? 48 : 16, to = { ArrowLeft: rwGet() + s, ArrowRight: rwGet() - s, Home: RW.min, End: rwMax(), Enter: RW.def }[e.key]; if (to === undefined) return; e.preventDefault(); e.stopPropagation(); rwSet(to); });
let lastSW = 0;
new ResizeObserver(() => requestAnimationFrame(() => { const w = $(".side").clientWidth; if (w !== lastSW) { lastSW = w; if (st.chartsAt === "side") paintCharts(); } })).observe($(".side"));
addEventListener("resize", () => rwSet(rwGet()));

/* ---------- boot ---------- */
rwSet(rwGet());
if (st.phase === "running") startReview();
else {
  if (st.phase === "done") { st.upto = N; st.open = moments()[0]?.ply ?? null; st.ply = st.open || N; }
  paint();
}
if (Q.get("ply")) select(+Q.get("ply"));
/* links that name a move number (e.g. from Insights): ?move=23&side=b */
else if (+Q.get("move") > 0) select(+Q.get("move") * 2 - (Q.get("side") === "b" ? 0 : 1));
addEventListener("DOMContentLoaded", coachOpener);
})();
