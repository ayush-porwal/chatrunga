// Analysis prototype. Data: game.js (the sample game, from prototypes/notation), engine-lines.js
// (Stockfish 17) and lc0-lines.js (Lc0), all computed for real on every position of the game.
(() => {
const { ic } = SHELL;
Object.assign(SHELL.ICONS, {
  "panel-right": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>',
  "panel-bottom": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 15h18"/>',
  "sliders-horizontal": '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  "lock-open": '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  "shield-alert": '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  "arrow-up-down": '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
  "chevrons-left": '<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>',
  "chevrons-right": '<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>',
  minus: '<path d="M5 12h14"/>',
  gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  "message-square": '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  "maximize-2": '<path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/><path d="M9 21H3v-6"/>',
  "pin-off": '<path d="M12 17v5"/><path d="M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89"/><path d="m2 2 20 20"/><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
  "file-search": '<path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M4.268 21a2 2 0 0 0 1.727 1H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v3"/><path d="m9 18-1.5-1.5"/><circle cx="5" cy="14" r="3"/>',
  clipboard: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  "layout-grid": '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
});
const P = "../home/pieces/";
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const TREE = window.TREE;
const byId = {}, parent = {}, lineOf = {}, ALL = [];
(function idx(line, par) { line.forEach((n, i) => { byId[n.id] = n; ALL.push(n); parent[n.id] = par; lineOf[n.id] = { line, i }; n.vars.forEach((v) => idx(v, i ? line[i - 1].id : par)); }); })(TREE, null);
const tabFen = () => st.tabs.find((t) => t.id === st.tab)?.fen;
const key = (n) => (n ? n.fen : tabFen() || START).split(" ").slice(0, 4).join(" ");
const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

/* ---------- state ---------- */
const CONDS = [
  ["game", "A game is open"],
  ["marks", "Game has clocks and evals"],
  ["tabs", "Several tabs open"],
  ["eng2", "Second engine"],
  ["paused", "Engine paused"],
  ["starting", "Engine starting"],
  ["threat", "Threat shown (T)"],
  ["annot", "Annotation bar"],
];
const PRESETS = { game: ["game", "marks", "annot"], blank: ["annot"], all: CONDS.map((c) => c[0]) };
const st = {
  layout: store.get("an-layout", "A"),
  on: new Set(PRESETS.game),
  sel: null, flip: true, lines: 3, lock: null, compare: false,
  fold: { eng: false, moves: false, book: false, top: false },
  // Top games: games that reach the board's position, filtered by these settings
  top: { src: "Masters", min: 2500, since: 2000, sort: "rating", speeds: ["Rapid", "Classical"] },
  book: "Lichess", engines: ["sf", "lc0"],
  tabs: [{ id: "t1", title: "pawnstorm – ayush", game: true }, { id: "t2", title: "New board", game: false }, { id: "t3", title: "Ruy Lopez, Chigorin", game: true }],
  tab: "t1", conds: false, src: 3,
};
const on = (k) => st.on.has(k);
const ENG = {
  // hw: what it runs on (footer). speed: how far and how fast it has searched (header), stable per position
  sf: { name: "Stockfish 17", mono: "SF", data: () => window.SF, hw: "4 threads · 256 MB",
    speed: (d, h) => ({ depth: d.depth, sel: d.depth + 9 + (h % 8), rate: `${(4.2 + (h % 17) / 10).toFixed(1)} MN/s`, full: (x) => `Depth ${x}/${d.depth + 9 + (h % 8)}` }) },
  lc0: { name: "Lc0 0.31", mono: "L0", data: () => window.LC0 || {}, hw: "Metal · BT4",
    speed: (d, h) => ({ depth: d.depth, sel: d.depth + 6 + (h % 5), rate: `${(1.4 + (h % 9) / 10).toFixed(1)} kN/s`, full: (x) => `Depth ${x}/${d.depth + 6 + (h % 5)} · ${(d.nodes || 1500).toLocaleString("en")} nodes` }) },
};
const PLAYERS = { w: { name: "pawnstorm", rt: 1630 }, b: { name: "ayush", rt: 1548, me: true } };
const GAME = { result: "0–1", eco: "C97", opening: "Ruy Lopez: Closed, Chigorin", event: "Rapid 10+0", site: "Lichess (lichess.org)", date: "19 Dec 2026" };
SHELL.ICONS["square-pen"] = '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>';
// a player's picture: their account photo when the site has one, else their initial on a colour from their name;
// you are always your own picture (the sidebar's). The side they play sits on the picture's corner.
const hue = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const avatar = (p, s) => `<span class="pav${p.me ? " me" : ""}"${p.me ? ' data-avatar="me"' : ""} style="--h:${hue(p.name)}" aria-hidden="true">${p.img ? `<img src="${p.img}" alt="">` : p.name[0].toUpperCase()}<i class="sd ${s}"></i></span>`;

/* ---------- formatting ---------- */
const fig = (c) => `<img class="fig" src="${P}w${c}.svg" alt="${{ K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight" }[c]} ">`;
const sanHTML = (san) => { let s = san, lead = ""; if (/^[KQRBN]/.test(s)) { lead = fig(s[0]); s = s.slice(1); } return lead + s.replace(/=([QRBN])/, (_, p) => "=" + fig(p)); };
const plyOf = (n) => (n ? n.ply : 0);
const label = (n) => { const num = Math.ceil(n.ply / 2); return n.ply % 2 ? `${num}. ${n.san}` : `${num}… ${n.san}`; };
const evTxt = (l) => l.mate != null ? (l.mate > 0 ? "+#" : "−#") + Math.abs(l.mate) : (l.cp > 0 ? "+" : l.cp < 0 ? "−" : "") + (Math.abs(l.cp) / 100).toFixed(2);
// a line reads as moves, not a string: numbers recede, each move has room, the first move stands out
function lineHTML(n, sans, max = 12) {
  const p0 = plyOf(n);
  return sans.slice(0, max).map((s, i) => { const p = p0 + 1 + i; const num = p % 2 ? `${(p + 1) / 2}.` : i === 0 ? `${p / 2}…` : ""; const m = sanHTML(s);
    return `<span class="mv">${num ? `<span class="no">${num}</span>` : ""}${i === 0 ? `<em>${m}</em>` : m}</span>`; }).join(" ");
}
const NAG_NAME = { "!!": "brilliant", "!": "good move", "!?": "interesting", "?!": "dubious", "?": "mistake", "??": "blunder" };
const nagCls = (g) => g === "!!" ? "special" : g === "!" ? "good" : g === "?!" || g === "!?" ? "dub" : g === "?" ? "poor" : g === "??" ? "bad" : "neutral";

/* ---------- boards ---------- */
const FILES = "abcdefgh";
const xy = (s, flip) => { let x = FILES.indexOf(s[0]) + 0.5, y = 8 - +s[1] + 0.5; return flip ? [8 - x, 8 - y] : [x, y]; };
function arrow(a, b, col, flip, dash) {
  const [x1, y1] = xy(a, flip), [x2, y2] = xy(b, flip), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  const tx = x2 - ux * 0.1, ty = y2 - uy * 0.1, hl = 0.42, hw = 0.23, bx = tx - ux * hl, by = ty - uy * hl, px = -uy, py = ux;
  return `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" style="stroke:${col}" stroke-width=".17" stroke-linecap="round"${dash ? ' stroke-dasharray=".3 .22"' : ""}/><polygon points="${tx},${ty} ${bx + px * hw},${by + py * hw} ${bx - px * hw},${by - py * hw}" style="fill:${col}"/>`;
}
// arrow colours are the page's tokens (analysis.css), so a theme can restyle them
const COL = { best: "var(--color-arrow-best)", threat: "var(--color-arrow-threat)", coach: "var(--color-arrow-coach)", you: "var(--color-arrow-you)" };
function boardHTML(n, { size, flip = false, coords = false, cls = "", extra = "" } = {}) {
  const fen = n ? n.fen : tabFen() || START, rows = fen.split(" ")[0].split("/"), lm = n && n.lm ? [n.lm.slice(0, 2), n.lm.slice(2, 4)] : [];
  let cells = [];
  rows.forEach((r, ri) => { let f = 0; for (const ch of r) { if (/\d/.test(ch)) for (let k = 0; k < +ch; k++, f++) cells.push([ri, f, null]); else cells.push([ri, f++, ch]); } });
  if (flip) cells = cells.reverse();
  const h = cells.map(([ri, f, p], i) => {
    const s = FILES[f] + (8 - ri), c = (ri + f) % 2 ? "d" : "l";
    const cr = coords && i % 8 === 0 ? `<span class="cr">${8 - ri}</span>` : "", cf = coords && i >= 56 ? `<span class="cf">${FILES[f]}</span>` : "";
    return `<div class="q ${c}${lm.includes(s) ? " lm" : ""}" data-sq="${s}">${p ? `<img src="${P}${p === p.toUpperCase() ? "w" : "b"}${p.toUpperCase()}.svg" alt="">` : ""}${cr}${cf}</div>`;
  }).join("");
  const a = (n?.arrows || []).map(([f, t, by]) => arrow(f, t, COL[by] || COL.you, flip)).join("") + (n?.circles || []).map(([s, by]) => { const [x, y] = xy(s, flip); return `<circle cx="${x}" cy="${y}" r=".44" fill="none" style="stroke:${COL[by] || COL.you}" stroke-width=".09"/>`; }).join("");
  return `<div class="bd ${cls}" data-node="${n ? n.id : ""}"${size ? ` style="width:${size}px"` : ""}>${h}<svg viewBox="0 0 8 8" aria-hidden="true"><g opacity=".85">${a}</g>${extra}</svg></div>`;
}

/* ---------- the page ---------- */
const main = document.querySelector("main.anl");
main.innerHTML = `
  <div class="work" data-eval-field>
    <section class="bcol" aria-label="Board">
      <div class="stagewrap"><div class="stage"><div class="brd" data-field-exclude><div class="evb" role="img"></div><div class="bdhost"></div></div></div></div>
      <div class="rz eh-rz" role="separator" aria-orientation="horizontal" aria-label="Engine panel height" tabindex="0"></div>
      <div class="eng-host"></div>
    </section>
    <aside class="side" aria-label="Analysis panels"></aside>
    <div class="rz wk" role="separator" aria-orientation="vertical" aria-label="Panel width" tabindex="0"></div>
  </div>
  <div class="an-msg" role="status" aria-live="polite"></div>`;
const $ = (s) => main.querySelector(s);
let msgT;
const say = (t) => { const m = $(".an-msg"); m.textContent = t; m.classList.add("on"); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove("on"), 2200); };

/* ---------- tabs ----------
   Document tabs live in the top bar, after the screen name, browser-style: always shown on Analysis
   (one tab names the open game or board), with New board (+) always visible. Tabs shrink to a
   minimum; any that still don't fit go into a "n more" menu, never a sideways scroll. */
const tabBar = document.createElement("div");
tabBar.className = "dtabs";
tabBar.setAttribute("role", "tablist");
tabBar.setAttribute("aria-label", "Open boards");
document.querySelector(".tb .place").after(tabBar);
document.querySelector(".tb .place").classList.add("sr");
const shownTabs = () => on("tabs") ? st.tabs : st.tabs.filter((t) => t.id === st.tab);
// what the tab holds: a game (half white, half black) or an empty board (a small checkerboard)
const tabGlyph = (t) => t.game
  ? `<svg class="tgi" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" style="fill:var(--color-side-black);stroke:color-mix(in oklch,var(--color-side-white) 35%,transparent)"/><path d="M8 2.5a5.5 5.5 0 0 0 0 11z" fill="var(--color-side-white)"/></svg>`
  : `<svg class="tgi" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="none" stroke="currentColor"/><rect x="2.5" y="2.5" width="5.5" height="5.5" rx="1" fill="currentColor" opacity=".55"/><rect x="8" y="8" width="5.5" height="5.5" rx="1" fill="currentColor" opacity=".55"/></svg>`;
function paintTabs() {
  const list = shownTabs(), one = list.length === 1;
  // each tab and its close button are siblings in a presentational wrapper, so the tab's name is only its
  // title; Delete on a focused tab closes it too
  tabBar.innerHTML = list.map((t) => `<div class="dtab${t.id === st.tab ? " on" : ""}" role="presentation" data-tabwrap="${t.id}"><div class="dtab-t" role="tab" tabindex="${t.id === st.tab ? 0 : -1}" aria-selected="${t.id === st.tab}" data-tab="${t.id}"${one ? "" : ' aria-keyshortcuts="Delete"'}>${one ? "" : tabGlyph(t)}<span>${t.title}</span></div>${one ? "" : `<button type="button" class="x" data-tabclose="${t.id}" aria-label="Close ${t.title}" title="Close">${ic("x", 14)}</button>`}</div>`).join("")
    + `<button type="button" class="ib tmore" data-tmore hidden aria-haspopup="menu"></button><button type="button" class="ib add" data-tadd aria-label="New board" title="New board">${ic("plus")}</button>`;
  fitTabs();
}
// hide tabs from the end (never the open one) until the strip fits, and list them under "n more"
function fitTabs() {
  const tabs = [...tabBar.querySelectorAll(".dtab")], more = tabBar.querySelector(".tmore");
  tabs.forEach((t) => (t.hidden = false)); more.hidden = true;
  let hidden = [];
  for (let i = tabs.length - 1; i >= 0 && tabBar.scrollWidth > tabBar.clientWidth + 1; i--) {
    if (tabs[i].classList.contains("on")) continue;
    tabs[i].hidden = true; hidden.unshift(tabs[i].dataset.tabwrap);
    more.hidden = false; more.textContent = `${hidden.length} more`; more.setAttribute("aria-label", `${hidden.length} more tabs`);
  }
  more.dataset.ids = hidden.join(",");
}
new ResizeObserver(() => requestAnimationFrame(fitTabs)).observe(document.querySelector(".tb .nav"));

/* ---------- board column ---------- */
function clocks() {
  if (!on("game") || !on("marks")) return null;
  let n = byId[st.sel]; while (n && lineOf[n.id].line !== TREE) n = byId[parent[n.id]];
  const i = n ? lineOf[n.id].i : -1, w = TREE.slice(0, i + 1).filter((x) => x.ply % 2).pop(), b = TREE.slice(0, i + 1).filter((x) => !(x.ply % 2)).pop();
  return { w: w?.clk || "10:00", b: b?.clk || "10:00" };
}
function paintBoard() {
  const n = byId[st.sel], d = engData("sf", n), turn = (n ? n.fen : tabFen() || START).split(" ")[1];
  let extra = "";
  if (!on("paused") && d?.lines[0]?.uci) extra += arrow(d.lines[0].uci.slice(0, 2), d.lines[0].uci.slice(2, 4), COL.best, st.flip);
  if (on("threat") && !on("paused") && d?.threat?.uci) extra += arrow(d.threat.uci.slice(0, 2), d.threat.uci.slice(2, 4), COL.threat, st.flip, true);
  $(".bdhost").innerHTML = boardHTML(n, { flip: st.flip, coords: true, cls: "main", extra });
  // eval bar
  const top = d?.lines[0], ev = $(".evb");
  const cp = !top ? 0 : top.mate != null ? (top.mate > 0 ? 10000 : -10000) : top.cp;
  const pct = Math.max(3, Math.min(97, 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)));
  const whiteLeads = cp >= 0, num = !top ? "" : top.mate != null ? "M" + Math.abs(top.mate) : (Math.abs(cp) / 100).toFixed(1);
  const atBottom = whiteLeads !== st.flip;
  ev.classList.toggle("flip", st.flip);
  ev.innerHTML = `<i style="height:${pct}%"></i><b class="${atBottom ? "lo" : "hi"} ${whiteLeads ? "on-w" : "on-b"}">${num}</b>`;
  ev.setAttribute("aria-label", top ? `Evaluation ${evTxt(top)}` : "No evaluation");
  $(".work").dataset.eval = String(Math.max(-10, Math.min(10, cp / 100))); // for the background lab's dot field
  main.querySelector(".egraph .eg")?.setAttribute("data-cursor", mainPly());
  paintPlayers();
}
/* The game's header, at the top of the side panel, so the board gets the column's full height:
   the opening, then White – result – Black with pictures and ratings, then where and when.
   Clocks stay in the move list, next to each move. */
function paintPlayers() {
  const el = main.querySelector(".ghead"); if (!el) return;
  const who = (s) => { const p = PLAYERS[s]; return `<span class="gp ${s}">${avatar(p, s)}<b title="${p.name}">${p.name}</b><span class="rt">(${p.rt})</span><span class="sr">, ${s === "w" ? "White" : "Black"}</span></span>`; };
  el.innerHTML = `<p class="gop"><span>${GAME.eco} · ${GAME.opening}</span><button type="button" class="ib" data-act2="game-edit" aria-label="Edit game details" title="Edit game details">${ic("square-pen")}</button></p>
    <div class="gplayers">${who("w")}<span class="res"><span class="sr">Result </span>${GAME.result}</span>${who("b")}</div>
    <p class="gmeta">${GAME.event} · ${GAME.site} · ${GAME.date}</p>`;
}

/* ---------- engine ---------- */
const engData = (id, n) => ENG[id].data()[key(st.lock ? byId[st.lock] : n)];
// threat, lock, add, pause: on the engine's own header with one engine, on the shared "Engines" header with two
// where the engines sit is the user's choice: under the board (more room for moves) or in the side panel
// (a bigger board). The button shows where they will go; the choice is remembered.
const placeBtn = () => { const toSide = st.layout === "A", t = toSide ? "Move engines to the side panel" : "Move engines under the board";
  return `<button type="button" class="tgl" data-act2="place" aria-label="${t}" title="${t}">${ic(toSide ? "panel-right" : "panel-bottom")}</button>`; };
function setLayout(L) { st.layout = L; store.set("an-layout", L); main.style.removeProperty("--rw"); paint(); }
function engControls() {
  const n = st.lock ? byId[st.lock] : byId[st.sel], paused = on("paused");
  return `${placeBtn()}<button type="button" class="tgl" data-act2="threat" aria-pressed="${on("threat")}" aria-label="Threat" title="Threat (T)">${ic("shield-alert")}</button>
    <button type="button" class="tgl" data-act2="lock" aria-pressed="${!!st.lock}" aria-label="${st.lock ? "Unlock position" : "Lock to this position"}" title="${st.lock ? "Unlock" : "Lock to this position"} (L)">${ic(st.lock ? "lock" : "lock-open")}</button>
    ${on("eng2") ? "" : `<button type="button" class="ib" data-act2="add-eng" aria-label="Add engine" title="Add engine">${ic("plus")}</button>`}
    <span class="sw-hit"><button type="button" class="sw" role="switch" aria-checked="${!paused}" data-act2="pause" aria-label="Analysis" title="${paused ? "Resume" : "Pause"} analysis"></button></span>`;
}
// with two engines each one can be removed; the other stays and goes back to the single layout
const rmBtn = (id) => `<button type="button" class="ib" data-rm="${id}" aria-label="Remove ${ENG[id].name}" title="Remove ${ENG[id].name}">${ic("x")}</button>`;
/* Depth and speed, top right of each engine like a status readout. Running: a pulsing dot and the depth
   counting up as the search deepens (instant with reduced motion). Paused: the dot goes and the numbers stay. */
const hashStr = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function speedHTML(id, n, d, paused) {
  if (!d) return "";
  const sp = ENG[id].speed(d, hashStr(key(n)));
  return `<span class="espd${paused ? "" : " run"}" data-spd="${id}" data-depth="${sp.depth}" title="${sp.full(sp.depth)}"><i aria-hidden="true"></i><span><span class="k">Depth </span><span class="dv">${sp.depth}</span>/${sp.sel}</span><span class="sep" aria-hidden="true">·</span><span>${sp.rate}</span></span>`;
}
let lastSpeedKey = "";
function countUp() {
  const k = key(st.lock ? byId[st.lock] : byId[st.sel]);
  if (k === lastSpeedKey) return; lastSpeedKey = k;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  main.querySelectorAll(".espd.run").forEach((el) => {
    const to = +el.dataset.depth, dv = el.querySelector(".dv"); let x = Math.max(1, to - 9);
    const t = setInterval(() => { if (!dv.isConnected || x >= to) { clearInterval(t); if (dv.isConnected) dv.textContent = to; return; } dv.textContent = ++x; }, 70);
  });
}
function engBlock(id, i, solo) {
  const e = ENG[id], n = st.lock ? byId[st.lock] : byId[st.sel], d = engData(id, n), paused = on("paused");
  const lines = d?.lines?.slice(0, st.lines) || [];
  const fold = solo && st.fold.eng;
  const head = `<div class="eh">${solo ? `<button type="button" class="fold-b" data-fold="eng" aria-expanded="${!fold}" aria-label="${fold ? "Show" : "Hide"} engine lines">${ic("chevron-down")}</button>` : `<span style="width:4px"></span>`}
    <button type="button" class="pick" data-pick="${i}" aria-haspopup="menu" aria-label="Engine: ${e.name}"><span class="logo" aria-hidden="true">${e.mono}</span>${e.name}<span class="chev">${ic("chevron-down", 14)}</span></button>
    <span class="state">${solo && st.lock ? `Locked at ${n ? label(n) : "start"}` : ""}</span><span class="grow"></span>
    ${speedHTML(id, n, d, paused)}
    ${solo ? engControls() : rmBtn(id)}
    <button type="button" class="ib" data-act2="eng-settings" aria-label="${e.name} settings" title="Engine settings">${ic("settings")}</button></div>`;
  const threat = i !== 0 ? "" : on("threat") && d?.threat ? `<div class="threat"><b>Threat</b><span>${d.threat.san.slice(0, 4).map((s, k) => k ? sanHTML(s) : `<em>${sanHTML(s)}</em>`).join(" ")}</span></div>` : `<div class="threat off" aria-hidden="true"></div>`;
  // starting: the dot bar sweep (unknown length), inline in the first line's place
  const body = !d || !lines.length || (on("starting") && i === 0) ? `<div class="lines"><div class="ln"><span class="lev"></span><span class="lmv" role="status"><span data-loader="sweep" data-size="xs" data-key="eng-start-${id}" aria-hidden="true"></span> Starting ${e.name}</span></div></div>`
    : `<div class="lines">${lines.map((l) => `<div class="ln"><span class="lev">${evTxt(l)}</span><span class="lmv">${lineHTML(n, l.san)}</span></div>`).join("")}</div>`;
  const max = Math.min(5, d?.lines?.length || 3);
  const foot = `<div class="ef"><button type="button" class="ib" data-lines="-1" aria-label="Fewer lines"${st.lines <= 1 ? " disabled" : ""}>${ic("minus", 14)}</button><span class="n">${st.lines} line${st.lines > 1 ? "s" : ""}</span><button type="button" class="ib" data-lines="1" aria-label="More lines"${st.lines >= max ? " disabled" : ""}>${ic("plus", 14)}</button><span class="stat">${e.hw}</span>${speedHTML(id, n, d, paused)}</div>`;
  return `<div class="eng${paused ? " paused" : ""}${fold ? " fold" : ""}" data-eng="${id}">${head}${body}${threat}${foot}</div>`;
}
function compareHTML() {
  const n = st.lock ? byId[st.lock] : byId[st.sel];
  const rows = st.engines.map((id) => { const d = engData(id, n), l = d?.lines?.[0]; return { id, l }; });
  const first = rows.map((r) => r.l?.san?.[0]);
  const agree = first[0] && first.every((s) => s === first[0]);
  return `<div class="cmp${on("paused") ? " paused" : ""}"><table><thead><tr><th scope="col">Engine</th><th scope="col">Eval</th><th scope="col">Best move</th><th scope="col">Then</th></tr></thead><tbody>${rows.map(({ id, l }) => `<tr><td><span class="cmp-eng">${ENG[id].name}${rmBtn(id)}</span></td><td class="num">${l ? evTxt(l) : "…"}</td><td>${l ? lineHTML(n, l.san, 1) : ""}</td><td style="color:var(--color-fg-subtle)">${l ? l.san.slice(1, 4).map(sanHTML).join(" ") : ""}</td></tr>`).join("")}</tbody></table>
    <p class="agree">${!first[1] ? "" : agree ? `Both engines play ${sanHTML(first[0])} here.` : `The engines disagree: ${sanHTML(first[0])} or ${sanHTML(first[1])}.`}</p></div>`;
}
function engineHTML() {
  if (!on("eng2")) return `<div class="engs">${engBlock(st.engines[0], 0, true)}</div>`;
  const state = st.lock ? `Locked at ${label(byId[st.lock])}` : "";
  const seg = `<span class="state">${state}</span><span class="grow" style="flex:1"></span><span class="seg2" role="group" aria-label="Show engines"><button type="button" data-cmp="0" aria-pressed="${!st.compare}">Side by side</button><button type="button" data-cmp="1" aria-pressed="${st.compare}">Compare</button></span>${engControls()}`;
  return { seg, body: st.compare ? compareHTML() : `<div class="engs">${st.engines.map((id, i) => engBlock(id, i, false)).join("")}</div>` };
}

/* ---------- sections ---------- */
const secHead = (k, title, tools = "") => `<div class="sh"><button type="button" class="fold-b" data-fold="${k}" aria-expanded="${!st.fold[k]}" aria-label="${st.fold[k] ? "Show" : "Hide"} ${title}">${ic("chevron-down")}</button><h2>${title}</h2>${tools.includes('class="grow"') ? "" : '<span class="grow" style="flex:1"></span>'}${tools}</div>`;
function movesTools() {
  const t = [];
  if (on("game") && on("marks")) t.push(["clk", "clock", "Clocks"], ["ev", "gauge", "Evals"]);
  if (on("game")) t.push(["coach", "graduation-cap", "Coach notes"]);
  return t.map(([k, i, name]) => `<button type="button" class="tgl" data-hide="${k}" aria-pressed="${!main.classList.contains("hide-" + k)}" aria-label="${name}" title="${name}">${ic(i)}</button>`).join("");
}
function bookRows(n) {
  const ply = plyOf(n), base = Math.round(4.2e6 * Math.pow(0.6, ply));
  if (base < 3) return null;
  const next = n ? lineOf[n.id].line[lineOf[n.id].i + 1] : TREE[0];
  const d = engData("sf", n), cand = [...new Set([next?.san, ...(d?.lines || []).map((l) => l.san[0])].filter(Boolean))].slice(0, 4);
  const share = [0.52, 0.27, 0.14, 0.07];
  return cand.map((m, i) => { const g = Math.max(1, Math.round(base * share[i])), cp = (d?.lines || []).find((l) => l.san[0] === m)?.cp ?? 0, w = Math.round(Math.max(20, Math.min(62, 38 + cp / 18 + (i * 7) % 5))), dr = 30 - (i * 3) % 7; return { m, g, w, dr, b: 100 - w - dr }; });
}
const fmtG = (g) => g >= 1e6 ? (g / 1e6).toFixed(1) + "M" : g >= 1e4 ? Math.round(g / 1e3) + "k" : g >= 1e3 ? (g / 1e3).toFixed(1) + "k" : String(g);
function bookHTML() {
  const n = byId[st.sel], rows = bookRows(n);
  const tools = `<button type="button" class="sel-b" data-book aria-haspopup="menu" aria-label="Book source: ${st.book}">${st.book}${ic("chevron-down", 14)}</button>`;
  const seg = (v, c) => `<i class="${c}" style="width:${v}%">${v >= 14 ? v + "%" : ""}</i>`;
  const body = !rows ? `<div class="empty"><b>No games from here</b>None of the ${st.book === "My games" ? "games you've played" : st.book === "Masters" ? "master games" : "Lichess games"} reach this position.</div>`
    : `<div class="bk"><table><thead><tr><th scope="col" class="mv-c">Move</th><th scope="col" class="g">Games</th><th scope="col">White · Draw · Black</th></tr></thead><tbody>${rows.map((r) => `<tr class="row" data-bookmv="${r.m}"><td class="mv-c"><button type="button" class="bkmv" data-bookmv="${r.m}">${sanHTML(r.m)}</button></td><td class="g">${fmtG(r.g)}</td><td><span class="sr">White ${r.w}%, draw ${r.dr}%, Black ${r.b}%</span><div class="bar" aria-hidden="true">${seg(r.w, "w")}${seg(r.dr, "dr")}${seg(r.b, "b")}</div></td></tr>`).join("")}</tbody></table></div>`;
  return `<section class="sec book${st.fold.book ? " fold" : ""}" aria-label="Book">${secHead("book", "Book", tools)}${body}</section>`;
}
/* Top games: the strongest games that reach this position, newest filters applied.
   Settings (source, rating floor, speeds, since, sort) sit behind the filter button; the line under
   the header says what is applied. A game opens in a new tab at this position. */
const PEOPLE = {
  Masters: ["Novak, P.", "Ferreira, L.", "Okafor, T.", "Lindqvist, A.", "Haddad, S.", "Moreau, J.", "Takeda, R.", "Petrov, I.", "Silva, M.", "Kowalski, D.", "Brandt, E.", "Ruiz, C."],
  Lichess: ["zugzwang_77", "fianchetto_fox", "tempo_thief", "rookie_no_more", "endgame_owl", "gambit_gal", "outpost", "deep_pawn", "sacrifice_sam", "the_bishop_pair", "kingwalk", "zwischenzug"],
  "My games": ["pawnstorm", "knightowl_22", "rao_k", "mehta_s", "lucasfisch", "bishop_pair", "tal_fan", "e4_or_bust"],
};
const SPEEDS = ["Bullet", "Blitz", "Rapid", "Classical"];
function topGames(n) {
  const rows = bookRows(n); if (!rows) return [];
  const T = st.top, ply = plyOf(n), pool = PEOPLE[T.src], out = [];
  for (let i = 0; i < 14; i++) {
    const h = (ply * 31 + i * 17) % 97, me = T.src === "My games";
    const wi = (i * 5 + ply) % pool.length, bi = (wi + 1 + ((i * 7 + ply) % (pool.length - 1))) % pool.length;
    const w = me && i % 2 === 0 ? "ayush" : pool[wi], b = me && i % 2 ? "ayush" : pool[bi];
    const top = T.src === "Masters" ? 2790 : T.src === "Lichess" ? 2950 : 1720;
    const wr = top - ((h * 7 + i * 23) % 260), br = top - ((h * 5 + i * 29) % 260);
    const year = 2024 - ((h + i * 3) % 26), speed = SPEEDS[(h + i) % 4], res = ["1–0", "½–½", "0–1", "½–½", "1–0"][(h + i) % 5];
    out.push({ w, b, wr: me ? (w === "ayush" ? 1548 : wr) : wr, br: me ? (b === "ayush" ? 1548 : br) : br, year, speed, res, mv: rows[(h + i) % rows.length].m });
  }
  return out.filter((g) => (T.src === "My games" || Math.min(g.wr, g.br) >= T.min) && g.year >= T.since && (T.src === "Masters" || T.speeds.includes(g.speed)))
    .sort((x, y) => T.sort === "new" ? y.year - x.year : (y.wr + y.br) - (x.wr + x.br)).slice(0, 8);
}
const topSummary = () => { const T = st.top; return [T.src, T.src === "My games" ? "" : T.min ? `${T.min}+` : "any rating", T.src === "Masters" ? "" : T.speeds.length === 4 ? "all speeds" : T.speeds.join(", "), `since ${T.since}`, T.sort === "new" ? "newest first" : "highest rated first"].filter(Boolean).join(" · "); };
function topHTML() {
  const n = byId[st.sel], games = topGames(n), T = st.top;
  const tools = `<button type="button" class="ib" data-topf aria-haspopup="dialog" aria-label="Top games settings" title="Top games settings">${ic("sliders-horizontal")}</button>`;
  const body = !games.length
    ? `<div class="empty"><b>No games reach this position</b>${bookRows(n) ? "Nothing matches the filters." : `None of the ${T.src === "My games" ? "games you've played" : T.src === "Masters" ? "master games" : "Lichess games"} get here.`}${T.src !== "Lichess" ? `<div class="acts"><button type="button" class="btn" data-topsrc="Lichess">Search Lichess games</button></div>` : ""}</div>`
    : `<div class="tg" role="list" aria-label="Top games at this position"><div class="tgh" aria-hidden="true"><span>Result</span><span>Players</span><span>Avg</span><span>Year</span><span>Next</span></div>${games.map((g, i) => { const sn = (x) => x.split(",")[0]; return `<div role="listitem"><button type="button" class="tgr" data-topg="${i}" title="${g.w} ${g.wr} – ${g.b} ${g.br}, ${g.speed.toLowerCase()}, ${g.year}" aria-label="${g.w} ${g.wr} against ${g.b} ${g.br}, ${g.res}, ${g.year}. Played ${g.mv} here. Opens in a new tab."><span class="res">${g.res}</span><span class="who">${sn(g.w)} – ${sn(g.b)}</span><span class="elo">${Math.round((g.wr + g.br) / 2)}</span><span class="yr">${g.year}</span><span class="nx">${sanHTML(g.mv)}</span></button></div>`; }).join("")}</div>`;
  return `<section class="sec top${st.fold.top ? " fold" : ""}" aria-label="Top games">${secHead("top", "Top games", tools)}<p class="tsum">${topSummary()}</p>${body}</section>`;
}
function openTopFilters(anchor) {
  closeMenu();
  const T = st.top, opt = (v, t, cur) => `<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${t}</option>`;
  menu = document.createElement("div"); menu.className = "cmenu tgf"; menu.setAttribute("role", "dialog"); menu.setAttribute("aria-label", "Top games settings");
  menu.innerHTML = `<h3>Top games</h3>
    <label><span>Games from</span><select data-tf="src">${["Masters", "Lichess", "My games"].map((v) => opt(v, v, T.src)).join("")}</select></label>
    <label${T.src === "My games" ? " hidden" : ""}><span>Both players rated</span><select data-tf="min">${[[0, "Any rating"], [2000, "2000+"], [2200, "2200+"], [2400, "2400+"], [2500, "2500+"], [2600, "2600+"], [2700, "2700+"]].map(([v, t]) => opt(v, t, T.min)).join("")}</select></label>
    <fieldset${T.src === "Masters" ? " hidden" : ""}><legend>Speeds</legend>${SPEEDS.map((v) => `<label class="ck"><input type="checkbox" data-tf="speed" value="${v}"${T.speeds.includes(v) ? " checked" : ""}>${v}</label>`).join("")}</fieldset>
    <label><span>Played since</span><select data-tf="since">${[1950, 1990, 2000, 2010, 2020].map((v) => opt(v, v, T.since)).join("")}</select></label>
    <label><span>Order</span><select data-tf="sort">${opt("rating", "Highest rated first", T.sort)}${opt("new", "Newest first", T.sort)}</select></label>
    <div class="tgf-f"><button type="button" class="btn" data-tfreset>Reset</button><button type="button" class="btn pri" data-tfdone>Done</button></div>`;
  const r = anchor.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(r.right - 280, innerWidth - 288)) + "px"; menu.style.top = r.bottom + 4 + "px";
  document.body.append(menu);
  // open upward when there is no room below; never past the window
  const h = menu.offsetHeight;
  if (r.bottom + 4 + h > innerHeight - 8) menu.style.top = Math.max(8, r.top - 4 - h) + "px";
  menu.querySelector("select").focus();
  // the popover is rebuilt on every change: put focus back on the same control (a filter, or Reset)
  const apply = () => { const a = document.activeElement, keep = a?.dataset?.tf, kv = a?.value, reset = !!a?.closest?.("[data-tfreset]");
    paintSide(); fit(); openTopFilters(main.querySelector("[data-topf]"));
    (reset ? menu.querySelector("[data-tfreset]") : keep ? menu.querySelector(keep === "speed" ? `[data-tf="speed"][value="${kv}"]` : `[data-tf="${keep}"]`) : null)?.focus(); };
  menu.onchange = (e) => {
    const k = e.target.dataset.tf;
    if (k === "speed") T.speeds = [...menu.querySelectorAll('[data-tf="speed"]:checked')].map((x) => x.value);
    else T[k] = k === "min" || k === "since" ? +e.target.value : e.target.value;
    apply();
  };
  menu.onclick = (e) => {
    if (e.target.closest("[data-tfreset]")) { st.top = { src: "Masters", min: 2500, since: 2000, sort: "rating", speeds: ["Rapid", "Classical"] }; apply(); say("Top games filters reset."); }
    if (e.target.closest("[data-tfdone]")) { closeMenu(); main.querySelector("[data-topf]")?.focus(); }
  };
  menu.onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); closeMenu(); main.querySelector("[data-topf]")?.focus(); } };
}
// layout A's engine area: one engine renders its own header; two share a header that folds them both
const hostHTML = (eng) => typeof eng === "string" ? eng
  : `<div class="hosthead"><button type="button" class="fold-b" data-fold="eng" aria-expanded="${!st.fold.eng}" aria-label="${st.fold.eng ? "Show" : "Hide"} engines">${ic("chevron-down")}</button><h2>Engines</h2>${eng.seg}</div>${st.fold.eng ? "" : eng.body}`;
function annotHTML() {
  if (!on("annot") || !on("game")) return "";
  const n = byId[st.sel];
  return `<div class="annot" role="toolbar" aria-label="Annotate ${n ? label(n) : "move"}">${["!!", "!", "!?", "?!", "?", "??"].map((g) => `<button type="button" data-nag="${g}" aria-pressed="${n?.nag === g}" aria-label="Mark ${g}" title="${NAG_NAME[g][0].toUpperCase() + NAG_NAME[g].slice(1)}"${n ? "" : " disabled"}>${g}</button>`).join("")}<button type="button" class="cmt" data-act2="comment"${n ? "" : " disabled"}>${ic("message-square", 14)}Comment</button></div>`;
}
function paintSide() {
  const S = main.querySelector(".side"), E = $(".eng-host"), eng = engineHTML();
  const engSec = typeof eng === "string" ? eng : `${eng.body}`;
  const movesSec = `<section class="sec grow moves${st.fold.moves ? " fold" : ""}" aria-label="Moves">${secHead("moves", "Moves", movesTools())}<div class="nt" id="list"></div>${annotHTML()}</section>`;
  if (st.layout === "A") {
    E.classList.toggle("folded", st.fold.eng);
    E.innerHTML = hostHTML(eng);
    S.innerHTML = gameHead() + movesSec + bookHTML() + topHTML();
  } else {
    E.innerHTML = "";
    const engS = typeof eng === "string" ? `<section class="sec engsec" aria-label="Engine">${eng}</section>`
      : `<section class="sec engsec${st.fold.eng ? " fold" : ""}" aria-label="Engines">${secHead("eng", "Engines", eng.seg)}${eng.body}</section>`;
    S.innerHTML = gameHead() + engS + movesSec + bookHTML() + topHTML();
  }
  renderMoves();
  paintPlayers();
  roomy();
}
const gameHead = () => on("game") ? `<header class="ghead" role="group" aria-label="Game"></header>${graphHTML()}` : "";
/* The game's eval graph, an ordered dither (shell/patterns.js): Stockfish's eval of every main-line position
   from White's side, your side on top. The cursor follows the board; a click jumps to the nearest move.
   Marks are the game's own ?!, ? and ?? (and !!). Shown when the game has evals. */
const MARK = { "?!": "inaccuracy", "?": "mistake", "??": "blunder", "!!": "brilliant" };
const evalOf = (fen, prev) => { const l = window.SF[fen.split(" ").slice(0, 4).join(" ")]?.lines?.[0]; return !l ? prev : l.mate != null ? Math.sign(l.mate) * 8 : Math.max(-8, Math.min(8, l.cp / 100)); };
function gameEvals() { const out = [evalOf(START, 0)]; TREE.forEach((n) => out.push(evalOf(n.fen, out[out.length - 1]))); return out.map((v) => +v.toFixed(2)); }
// the board's move on the main line (a variation counts as the move it branches from)
function mainPly() { let n = byId[st.sel]; while (n && lineOf[n.id].line !== TREE) n = byId[parent[n.id]]; return n ? n.ply : 0; }
function graphHTML() {
  if (!on("marks")) return "";
  const ev = gameEvals(), marks = TREE.filter((n) => MARK[n.nag]), me = PLAYERS.b.me ? "b" : "w";
  const last = ev[ev.length - 1], fmt = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
  const sum = `Eval graph, ${me === "b" ? "Black" : "White"}'s side on top: ${fmt(ev[0])} at the start, ${fmt(last)} after ${label(TREE[TREE.length - 1])}${marks.length ? `; marked ${marks.map((n) => `${label(n)} (${MARK[n.nag]})`).join(", ")}` : ""}. Click to go to a move.`;
  return `<div class="egraph"><div class="eg" data-pattern="dither" data-evals="${ev.join(",")}"${me === "b" ? " data-flip" : ""} data-cursor="${mainPly()}" data-marks="${marks.map((n) => `${n.ply}:${MARK[n.nag]}`).join(",")}" role="img" aria-label="${sum}" title="Click to go to a move"></div></div>`;
}

/* ---------- notation (ported from prototypes/notation) ---------- */
function mvBtn(n, prefix) {
  const b = document.createElement("button");
  // no aria-label: the name is what the button shows (number, move, mark, eval, clock), so a hidden column
  // (Clocks, Evals) drops out of the name too; the mark and the numbers get words for screen readers
  b.type = "button"; b.className = "mv"; b.dataset.id = n.id;
  b.innerHTML = `${prefix ? `<span>${prefix} </span>` : ""}<span class="san">${sanHTML(n.san)}</span>${n.nag ? `<span class="nag ${nagCls(n.nag)}"><span aria-hidden="true">${n.nag}</span><span class="sr">, ${NAG_NAME[n.nag]}</span></span>` : ""}${n.eval && on("marks") ? `<span class="ev"><span class="sr">, eval </span>${n.eval}</span>` : ""}${n.clk && on("marks") ? `<span class="clk"><span class="sr">, clock </span>${n.clk}</span>` : ""}`;
  return b;
}
function extras(n, into) {
  if (n.comment) { const c = document.createElement("div"); c.className = "cm" + (n.comment.by === "coach" ? " coach" : ""); c.innerHTML = `<span class="by">${n.comment.by === "coach" ? "Coach" : "You"}:</span> ${n.comment.text}`; into.append(c); }
  n.vars.forEach((v) => into.append(varBlock(v, 0)));
  if (n.pin) into.append(pinBox(n)); else if (n.unpinned) into.append(undoRow(n));
}
function varBlock(line, depth) {
  const v = document.createElement("div");
  v.className = "var" + (line[0].coachVar ? " coachv coach" : "");
  if (depth >= 2) v.classList.add("folded");
  const ref = line[0].ref;
  const newLine = () => { const vl = document.createElement("div"); vl.className = "vline"; const p = document.createElement("div"); p.className = "vp"; return { vl, p }; };
  let { vl, p } = newLine();
  const f = document.createElement("button"); f.type = "button"; f.className = "fold"; f.setAttribute("aria-label", `Variation from ${label(line[0])}`); f.innerHTML = ic("chevron-down", 12);
  f.onclick = () => { v.classList.toggle("folded"); f.setAttribute("aria-expanded", !v.classList.contains("folded")); };
  vl.append(f, p); v.append(vl);
  if (ref) p.insertAdjacentHTML("afterbegin", `<span class="vlabel">${ref.label}</span>`);
  let count = 0, forceNum = true;
  line.forEach((n, i) => {
    const pre = n.ply % 2 ? `${Math.ceil(n.ply / 2)}.` : forceNum ? `${Math.ceil(n.ply / 2)}…` : "";
    p.append(mvBtn(n, pre)); count++; forceNum = false;
    if (n.comment || n.vars.length || n.pin || n.unpinned) { extras(n, v); if (i < line.length - 1) { ({ vl, p } = newLine()); vl.insertAdjacentHTML("afterbegin", '<span style="width:24px;flex:none"></span>'); vl.append(p); v.append(vl); forceNum = true; } }
  });
  const more = document.createElement("span"); more.className = "more"; more.textContent = count > 1 ? `+${count - 1}` : ""; v.querySelector(".vp").append(more);
  // the source isn't a page in the prototype: a button that says where it would go, not a link to "#"
  if (ref) { const a = document.createElement("button"); a.type = "button"; a.className = "source"; a.textContent = ref.source; a.onclick = () => say(`${ref.source.split(",")[0]} opens in your browser. Sources aren't in the prototype yet.`); v.querySelector(".vline").after(a); }
  if (depth === 0) v.querySelectorAll(":scope > .var").forEach((s) => { if (s.querySelectorAll(".var").length) s.querySelectorAll(".var").forEach((ss) => ss.classList.add("folded")); });
  return v;
}
function pinBox(n) {
  const shown = byId[n.pinStep] || n, { line } = lineOf[n.id], i = lineOf[shown.id].i;
  const d = document.createElement("div");
  d.className = "bx pinned" + (n.pinBy === "coach" ? " coach" : ""); d.tabIndex = 0; d.dataset.pin = n.id; d.setAttribute("role", "group");
  d.setAttribute("aria-label", `Pinned board after ${label(shown)}`);
  d.innerHTML = `${boardHTML(shown, { size: 176 })}<div class="meta"><span class="by">${n.pinBy === "coach" ? "Pinned by the coach" : "Pinned by you"}</span><b>After ${label(shown)}</b>
    <span class="pnav"><button type="button" class="ib" data-a="prev" title="Previous move (←)" aria-label="Previous move">${ic("chevron-left", 14)}</button><button type="button" class="ib" data-a="next" title="Next move (→)" aria-label="Next move">${ic("chevron-right", 14)}</button><span class="step">${i + 1} of ${line.length}</span></span>
    <span class="acts"><button type="button" class="ib" data-a="show" title="Show on board" aria-label="Show on board">${ic("maximize-2", 14)}</button><button type="button" class="ib" data-a="unpin" title="Unpin (P)" aria-label="Unpin">${ic("pin-off", 14)}</button></span></div>`;
  d.querySelector(".bd").addEventListener("click", () => select(shown.id));
  d.querySelectorAll(".ib").forEach((b) => (b.onclick = () => { const a = b.dataset.a; if (a === "prev") stepPin(n, -1); if (a === "next") stepPin(n, 1); if (a === "show") select(shown.id); if (a === "unpin") unpin(n); }));
  return d;
}
function undoRow(n) {
  const d = document.createElement("div");
  d.className = "bx unpinned" + (n.unpinned.pinBy === "coach" ? " coach" : "");
  d.innerHTML = `<span>${n.unpinned.pinBy === "coach" ? "Unpinned the coach’s board." : "Board unpinned."}</span><button type="button" class="ib" title="Undo (⌘Z)" aria-label="Undo">${ic("undo", 14)}</button>`;
  d.querySelector(".ib").onclick = () => undoUnpin(n);
  return d;
}
function peekBox(n) { const d = document.createElement("div"); d.className = "bx peek"; d.innerHTML = `${boardHTML(n, { size: 176 })}<div class="meta"><b>After ${label(n)}</b><span>Let go to close.</span><span>P pins it.</span></div>`; return d; }
function stepPin(n, dir) { const { line } = lineOf[n.id], shown = byId[n.pinStep] || n, j = lineOf[shown.id].i + dir; if (j < 0 || j >= line.length) return; n.pinStep = line[j].id; renderMoves(); main.querySelector(`.bx[data-pin="${n.id}"]`)?.focus(); }
const clearNotes = () => ALL.forEach((x) => delete x.unpinned);
function unpin(n) { clearNotes(); n.unpinned = { pinBy: n.pinBy, pinStep: n.pinStep }; n.pin = false; renderMoves(); }
function undoUnpin(n) { if (!n?.unpinned) return; Object.assign(n, { pin: true, pinBy: n.unpinned.pinBy, pinStep: n.unpinned.pinStep }); delete n.unpinned; renderMoves(); say("Board back."); }
function togglePin(id) { const n = byId[id]; if (n.pin) unpin(n); else { clearNotes(); Object.assign(n, { pin: true, pinBy: "you", pinStep: n.id }); } closePeek(); const f = document.activeElement?.dataset?.id; renderMoves(); if (f) main.querySelector(`.mv[data-id="${f}"]`)?.focus(); }
const wrap = (b) => { const s = document.createElement("span"); s.append(b); return s; };
const ell = (x) => { const s = document.createElement("span"); s.className = "ell"; s.textContent = x ? "…" : ""; return s; };
function renderMoves() {
  const L = main.querySelector("#list");
  if (!L) return;
  if (!on("game")) {
    L.innerHTML = `<div class="nt-empty"><b>No moves yet</b>Open one of your games, or set up a position to analyse.<div class="acts2"><button type="button" class="btn" data-act2="open">${ic("database", 14)}Open a game</button><button type="button" class="btn" data-act2="setup">${ic("layout-grid", 14)}Set up a position</button></div></div>`;
    return;
  }
  const sc = L.scrollTop; L.innerHTML = "";
  const brk = (n) => n.comment || n.vars.length || n.pin || n.unpinned;
  let i = 0;
  while (i < TREE.length) {
    const n = TREE[i], row = document.createElement("div");
    row.className = "row"; row.innerHTML = `<span class="num">${Math.ceil(n.ply / 2)}.</span>`;
    if (n.ply % 2) {
      row.append(wrap(mvBtn(n)));
      if (brk(n) || !TREE[i + 1]) { row.append(ell(TREE[i + 1])); L.append(row); extras(n, L); i++; continue; }
      const b = TREE[i + 1]; row.append(wrap(mvBtn(b))); L.append(row); extras(b, L); i += 2;
    } else { row.append(ell(n)); row.append(wrap(mvBtn(n))); L.append(row); extras(n, L); i++; }
  }
  // fold buttons say whether their variation is open (some fold on their own at depth)
  L.querySelectorAll(".var").forEach((v) => v.querySelector(":scope > .vline > .fold")?.setAttribute("aria-expanded", !v.classList.contains("folded")));
  L.scrollTop = sc; markSel();
}
function markSel() {
  main.querySelectorAll(".nt .mv").forEach((b) => b.classList.toggle("sel", b.dataset.id === st.sel));
  const s = main.querySelector(".nt .mv.sel"), L = main.querySelector("#list");
  if (s && L) { const r = s.getBoundingClientRect(), lr = L.getBoundingClientRect(); if (r.top < lr.top || r.bottom > lr.bottom) s.scrollIntoView({ block: "nearest" }); }
}

/* ---------- select / paint ---------- */
function select(id) {
  const from = st.sel;
  st.sel = id; paintMove();
  // one move forward on the board: the background lab's move ripple (theme-bridge) starts from its square
  const n = byId[id];
  const at = lineOf[id], prev = at ? (at.i ? at.line[at.i - 1].id : parent[id]) : undefined;
  const side = n?.ply % 2 ? "w" : "b";
  if (n?.lm && prev === from) dispatchEvent(new CustomEvent("ash:move", { detail: { sq: n.lm.slice(2, 4), side, mine: !!PLAYERS[side]?.me } }));
}
function paintMove() {
  paintBoard();
  const host = st.layout === "A" ? $(".eng-host") : main.querySelector(".engsec");
  // engine, annotation bar and book follow the move; the notation keeps its scroll and folds
  const eng = engineHTML();
  if (st.layout === "A") { host.classList.toggle("folded", st.fold.eng); host.innerHTML = hostHTML(eng); }
  else if (host) host.innerHTML = typeof eng === "string" ? eng : secHead("eng", "Engines", eng.seg) + eng.body;
  main.querySelector(".annot")?.replaceWith(...(() => { const t = document.createElement("template"); t.innerHTML = annotHTML(); return t.content.childNodes; })());
  const bk = main.querySelector(".sec.book"); if (bk) bk.outerHTML = bookHTML();
  const tg = main.querySelector(".sec.top"); if (tg) tg.outerHTML = topHTML();
  roomy(); markSel(); fit(); countUp();
}
function paint() {
  main.dataset.layout = st.layout;
  const rwDef = st.layout === "A" ? 380 : 420;
  if (!main.style.getPropertyValue("--rw")) main.style.setProperty("--rw", rwDef + "px");
  if (!on("game")) st.sel = null; else if (st.sel === null && !paint.started) st.sel = TREE.find((n) => n.ply === 24).id;
  paint.started = true;
  paintTabs(); paintSide(); paintBoard(); paintProto(); fit(); countUp();
  const chat = document.querySelector(".coachcol [data-chat]");
  const op = on("game") ? { text: "This is your game against pawnstorm. It turned on move 12: I left a note on <span class=\"mv\">12…cxd4</span> and a line to compare.", acts: ["Why was 12…cxd4 a mistake?", "What should Black play here?"] }
    : { text: "A fresh board. Open one of your games or set up a position, and ask me about it.", acts: ["How do I set up a position?", "What can you do?"] };
  if (chat?.setOpener && paint.op !== op.text) { chat.setOpener(op); paint.op = op.text; }
}

/* ---------- board size ---------- */
/* A short side panel keeps the move list usable: when Moves would drop under MOVES_MIN, Top games and
   then Book fold to their headers. They open again when the room comes back. A section the user opened
   or folded themselves is left alone. */
const MOVES_MIN = 176, AUTO = { folded: new Set(), keepOpen: new Set() };
function setFold(k, folded) {
  const b = main.querySelector(`.side [data-fold="${k}"]`), sec = b?.closest(".sec"); if (!sec) return;
  const title = sec.getAttribute("aria-label");
  sec.classList.toggle("fold", folded); b.setAttribute("aria-expanded", !folded); b.setAttribute("aria-label", `${folded ? "Show" : "Hide"} ${title}`);
}
function roomy() {
  const nt = main.querySelector(".side .moves:not(.fold) .nt"), gh = main.querySelector(".ghead");
  AUTO.folded.forEach((k) => setFold(k, false)); AUTO.folded.clear(); gh?.classList.remove("compact");
  if (!nt) return;
  for (const k of ["top", "book"]) {
    if (nt.clientHeight >= MOVES_MIN) break;
    if (st.fold[k] || AUTO.keepOpen.has(k)) continue;
    setFold(k, true); AUTO.folded.add(k);
  }
  // last resort: the game header keeps only the players and result
  if (nt.clientHeight < MOVES_MIN) gh?.classList.add("compact");
}
/* Layout A: the board column is two regions. The engine panel is docked along its bottom edge, full width;
   the board is centred in what is left. Folded, the panel is its header. Open, it is as tall as its
   content, or the height the user dragged it to; it never pushes the board under BOARD_MIN. */
const BOARD_MIN = 240;
let engH = (() => { const v = +store.get("an-engh", 0); return v > 0 ? v : null; })();
function engNatural(E) { return [...E.children].reduce((h, c) => h + c.offsetHeight, 0); }
function fit() {
  const b = $(".bcol"), E = $(".eng-host"), rz = $(".eh-rz");
  const W = b.clientWidth - 40 - 28, total = b.clientHeight - 24;
  let H = total;
  const docked = st.layout === "A" && !!E.innerHTML;
  rz.hidden = !docked || st.fold.eng;
  if (docked) {
    E.querySelector(".engs")?.classList.toggle("cols", on("eng2") && b.clientWidth >= 640);
    const head = E.firstElementChild?.offsetHeight || 40, natural = engNatural(E);
    const max = Math.max(head, total - BOARD_MIN);
    const want = st.fold.eng ? head : Math.min(engH ?? natural, max);
    const h = Math.max(head, Math.round(want));
    E.style.height = h + "px";
    rz.setAttribute("aria-valuenow", h); rz.setAttribute("aria-valuemin", 80); rz.setAttribute("aria-valuemax", Math.round(max));
    H -= h;
  } else E.style.height = "";
  const bs = Math.max(200, Math.floor(Math.min(W, H) / 8) * 8);
  main.style.setProperty("--bs", bs + "px");
}
// opening or folding the panel moves the board with it, once; window resizes stay instant
function morph() { main.classList.add("morph"); clearTimeout(morph.t); morph.t = setTimeout(() => main.classList.remove("morph"), 320); }
{
  const rz = $(".eh-rz");
  const set = (h) => { engH = Math.max(80, Math.round(h)); store.set("an-engh", engH); fit(); };
  rz.addEventListener("pointerdown", (e) => {
    const y0 = e.clientY, h0 = $(".eng-host").offsetHeight; rz.setPointerCapture(e.pointerId); rz.classList.add("drag");
    const mv = (ev) => set(h0 - (ev.clientY - y0));
    rz.addEventListener("pointermove", mv);
    rz.addEventListener("pointerup", () => { rz.removeEventListener("pointermove", mv); rz.classList.remove("drag"); }, { once: true });
  });
  rz.addEventListener("dblclick", () => { engH = null; store.set("an-engh", 0); morph(); fit(); });
  rz.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 48 : 16, cur = $(".eng-host").offsetHeight;
    if (e.key === "ArrowUp") set(cur + step); else if (e.key === "ArrowDown") set(cur - step);
    else if (e.key === "Enter") { engH = null; store.set("an-engh", 0); morph(); fit(); } else return;
    e.preventDefault();
  });
}
new ResizeObserver(() => requestAnimationFrame(fit)).observe($(".bcol"));
new ResizeObserver(() => requestAnimationFrame(roomy)).observe($(".side"));
// the shell animates its columns; size the board again once they settle
document.querySelector(".app").addEventListener("transitionend", (e) => { if (e.propertyName === "grid-template-columns") fit(); });

/* ---------- prototype controls ---------- */
const proto = document.querySelector(".proto");
function paintProto() {
  proto.querySelectorAll("[data-layout]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.layout === st.layout));
  const key = [...st.on].sort().join();
  proto.querySelectorAll("[data-data]").forEach((b) => b.setAttribute("aria-pressed", [...PRESETS[b.dataset.data]].sort().join() === key));
  const C = proto.querySelector("#conds");
  C.hidden = !st.conds;
  proto.querySelector('[data-act="conds"]').setAttribute("aria-expanded", st.conds);
  C.innerHTML = CONDS.map(([k, t]) => `<label><input type="checkbox" data-cond="${k}"${on(k) ? " checked" : ""}>${t}</label>`).join("");
}

/* ---------- menus ---------- */
let menu = null;
function openMenu(anchor, items, onPick) {
  closeMenu();
  menu = document.createElement("div"); menu.className = "cmenu"; menu.setAttribute("role", "menu");
  menu.innerHTML = items.map(([v, t, checked]) => `<button type="button" role="menuitemradio" aria-checked="${!!checked}" data-v="${v}">${t}</button>`).join("");
  const r = anchor.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(r.left, innerWidth - 200)) + "px"; menu.style.top = r.bottom + 4 + "px";
  document.body.append(menu);
  // open upward when it would run past the window's bottom; scroll inside if neither side fits
  const h = menu.offsetHeight, below = innerHeight - 8 - (r.bottom + 4), above = r.top - 4 - 8;
  if (h > below && above > below) { menu.style.top = Math.max(8, r.top - 4 - Math.min(h, above)) + "px"; menu.style.maxHeight = above + "px"; }
  else menu.style.maxHeight = below + "px";
  menu.querySelector("button").focus();
  menu.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; onPick(b.dataset.v); closeMenu(); anchor.isConnected && anchor.focus(); };
  menu.onkeydown = (e) => { const bs = [...menu.querySelectorAll("button")], i = bs.indexOf(document.activeElement); if (e.key === "ArrowDown") { e.preventDefault(); bs[(i + 1) % bs.length].focus(); } if (e.key === "ArrowUp") { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); } if (e.key === "Escape") { e.stopPropagation(); closeMenu(); anchor.focus(); } };
}
function closeMenu() { menu?.remove(); menu = null; }

/* ---------- events ---------- */
const go = (where) => {
  if (!on("game")) return;
  const n = byId[st.sel];
  if (where === "start") return select(null);
  if (where === "end") { const line = n ? lineOf[n.id].line : TREE; return select(line[line.length - 1].id); }
  if (where === "next") { if (!n) return select(TREE[0].id); const { line, i } = lineOf[n.id]; if (i + 1 < line.length) select(line[i + 1].id); return; }
  if (where === "prev") { if (!n) return; const { line, i } = lineOf[n.id]; select(i > 0 ? line[i - 1].id : parent[n.id] || null); }
};
const toggle = (k, v = !on(k)) => { v ? st.on.add(k) : st.on.delete(k); };
// Lock keeps the engine on a move's position; with no move shown there is nothing to lock, so say that
function toggleLock() {
  if (!st.lock && !st.sel) return say("Go to a move first. Lock keeps the engine on that move's position.");
  st.lock = st.lock ? null : st.sel; paintMove(); say(st.lock ? `Engine locked at ${label(byId[st.lock])}.` : "Engine follows the board again.");
}
document.addEventListener("click", (e) => {
  if (menu && e.target.isConnected && !menu.contains(e.target)) closeMenu();
  const t = e.target.closest("button,[data-tab],tr[data-bookmv]");
  if (!t) return;
  const d = t.dataset;
  if (d.layout) return setLayout(d.layout);
  if (d.data) { st.on = new Set(PRESETS[d.data]); return paint(); }
  if (t.dataset.act === "conds") { st.conds = !st.conds; return paintProto(); }
  if (d.go) return go(d.go);
  if (d.fold) {
    const k = d.fold;
    if (k === "eng" && st.layout === "A") morph();
    // opening a section the panel folded for room is the user's call: it stays open from then on
    if (AUTO.folded.has(k)) { AUTO.folded.delete(k); AUTO.keepOpen.add(k); st.fold[k] = true; }
    else if (!st.fold[k]) AUTO.keepOpen.delete(k);
    st.fold[k] = !st.fold[k]; paintSide(); if (st.layout === "A" && d.fold === "eng") paintMove(); fit(); return main.querySelector(`[data-fold="${d.fold}"]`)?.focus(); }
  if (d.hide) { main.classList.toggle("hide-" + d.hide); t.setAttribute("aria-pressed", !main.classList.contains("hide-" + d.hide)); return; }
  if (d.lines) { st.lines = Math.max(1, Math.min(5, st.lines + +d.lines)); paintMove(); return main.querySelector(`[data-lines="${d.lines}"]:not([disabled])`)?.focus() || main.querySelector("[data-lines]:not([disabled])")?.focus(); }
  if (d.cmp) { st.compare = d.cmp === "1"; paintMove(); return main.querySelector(`[data-cmp="${d.cmp}"]`)?.focus(); }
  if (d.nag) { const n = byId[st.sel]; if (!n) return; n.nag = n.nag === d.nag ? undefined : d.nag; renderMoves(); paintMove(); return main.querySelector(`[data-nag="${d.nag}"]`)?.focus(); }
  if (d.rm) {
    const keep = st.engines.find((x) => x !== d.rm);
    st.engines = [keep, d.rm];          // the removed one stays second, so Add brings it back
    st.compare = false;
    toggle("eng2", false); paint(); say(`${ENG[d.rm].name} removed.`);
    return main.querySelector('[data-act2="add-eng"]')?.focus();
  }
  if (d.pick !== undefined) return openMenu(t, Object.entries(ENG).map(([id, x]) => [id, x.name, st.engines[+d.pick] === id]).concat([["maia", "Maia 3 (1500)"], ["add", "Add an engine…"]]), (v) => { if (ENG[v]) { const other = st.engines.indexOf(v); if (other >= 0 && other !== +d.pick) st.engines[other] = st.engines[+d.pick]; st.engines[+d.pick] = v; paintMove(); } else say(v === "add" ? "Opens Settings › Engines." : "Maia plays like people; it lives in Play."); });
  if (d.book !== undefined) return openMenu(t, ["Lichess", "Masters", "My games"].map((s) => [s, s, st.book === s]), (v) => { st.book = v; paintMove(); main.querySelector("[data-book]")?.focus(); });
  if (d.bookmv) { const n = byId[st.sel], next = n ? lineOf[n.id].line[lineOf[n.id].i + 1] : TREE[0]; if (next && next.san === d.bookmv) return select(next.id); return say(`${d.bookmv} would start a new variation here.`); }
  if (d.tab) { if (e.target.closest(".x")) return; st.tab = d.tab; const tb = st.tabs.find((x) => x.id === d.tab); toggle("game", tb.game); paint(); return tabBar.querySelector(`[data-tab="${d.tab}"]`)?.focus(); }
  if (d.topf !== undefined) return openTopFilters(t);
  if (d.topsrc) { st.top.src = d.topsrc; paintSide(); fit(); return main.querySelector("[data-topf]")?.focus(); }
  if (d.topg !== undefined) {
    const g = topGames(byId[st.sel])[+d.topg], id = "t" + Date.now(), title = `${g.w.split(",")[0]} – ${g.b.split(",")[0]}, ${g.year}`;
    if (!on("tabs")) { st.tabs = st.tabs.filter((x) => x.id === st.tab); toggle("tabs", true); }
    st.tabs.push({ id, title, game: true }); st.tab = id; paint(); say(`${title} opens at this position.`);
    return tabBar.querySelector(`[data-tab="${id}"]`)?.focus();
  }
  if (d.tmore !== undefined) return openMenu(t, d.ids.split(",").map((id) => [id, st.tabs.find((x) => x.id === id).title, false]), (id) => { st.tab = id; toggle("game", st.tabs.find((x) => x.id === id).game); paint(); tabBar.querySelector(`[data-tab="${id}"]`)?.focus(); });
  if (d.tabclose) { const gone = st.tabs.find((x) => x.id === d.tabclose)?.title; st.tabs = st.tabs.filter((x) => x.id !== d.tabclose); if (st.tab === d.tabclose) { st.tab = st.tabs[0].id; toggle("game", st.tabs[0].game); } paint(); say(`Closed ${gone}.`); return tabBar.querySelector(`[data-tab="${st.tab}"]`)?.focus(); }
  if (d.tadd !== undefined) { const id = "t" + Date.now(); if (!on("tabs")) { st.tabs = st.tabs.filter((x) => x.id === st.tab); toggle("tabs", true); } st.tabs.push({ id, title: "New board", game: false }); st.tab = id; toggle("game", false); paint(); return tabBar.querySelector(`[data-tab="${id}"]`)?.focus(); }
  const a = d.act2;
  if (!a) return;
  if (a === "flip") { st.flip = !st.flip; return paintBoard(); }
  if (a === "threat") { toggle("threat"); paintMove(); paintProto(); return main.querySelector('[data-act2="threat"]')?.focus(); }
  if (a === "lock") { toggleLock(); return main.querySelector('[data-act2="lock"]')?.focus(); }
  if (a === "pause") { toggle("paused"); paintMove(); paintProto(); return main.querySelector('[data-act2="pause"]')?.focus(); }
  if (a === "add-eng") { toggle("eng2", true); paint(); return main.querySelector("[data-rm]")?.focus(); }
  if (a === "place") { const L = st.layout === "A" ? "B" : "A"; setLayout(L); say(L === "A" ? "Engines moved under the board." : "Engines moved to the side panel."); return main.querySelector('[data-act2="place"]')?.focus(); }
  if (a === "game-edit") return say("Opens the game's details: players, ratings, event, site, date, result.");
  if (a === "eng-settings") return say("Engine settings: threads, hash, lines, and the analysis arrows.");
  if (a === "comment") return say("A comment box opens under this move.");
  if (a === "open" || a === "setup") return say(a === "open" ? "Opens your games and databases." : "Opens the position editor.");
});
document.addEventListener("change", (e) => {
  const k = e.target.dataset.cond;
  if (!k) return;
  toggle(k, e.target.checked);
  if (k === "game") { const tb = st.tabs.find((x) => x.id === st.tab); tb.game = e.target.checked; }
  paint();
  proto.querySelector(`[data-cond=${k}]`).focus();
});
const typing = (el) => el && el.closest?.("textarea,input,select,[contenteditable],[role=separator],.cmenu,[role=menu],[role=dialog],.npop,.toasts,.coachcol");
document.addEventListener("keydown", (e) => {
  // tabs follow the ARIA tabs pattern: arrows move between them and open the one focused
  const tabEl = e.target.closest?.(".dtab-t");
  if (tabEl && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
    const all = [...tabBar.querySelectorAll(".dtab:not([hidden]) .dtab-t")], i = all.indexOf(tabEl);
    const n = all[e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + all.length) % all.length];
    e.preventDefault(); n.click(); return;
  }
  const tabX = tabEl?.parentElement.querySelector(".x");
  if (tabX && e.key === "Delete") { e.preventDefault(); return tabX.click(); }
  if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !typing(e.target)) { const n = ALL.find((x) => x.unpinned); if (n) { e.preventDefault(); undoUnpin(n); } }
    return;
  }
  const box = document.activeElement?.closest?.(".bx.pinned"), f = document.activeElement?.closest?.(".nt .mv");
  if (box && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); return stepPin(byId[box.dataset.pin], e.key === "ArrowRight" ? 1 : -1); }
  if (e.code === "Space" && f) { e.preventDefault(); if (!e.repeat) peek(f); return; }
  if (e.key === "ArrowRight") { e.preventDefault(); go("next"); }
  if (e.key === "ArrowLeft") { e.preventDefault(); go("prev"); }
  if (e.key === "Home" && !e.target.closest("button")) { e.preventDefault(); go("start"); }
  if (e.key === "End" && !e.target.closest("button")) { e.preventDefault(); go("end"); }
  const k = e.key.toLowerCase();
  if (k === "t") { toggle("threat"); paintMove(); paintProto(); }
  if (k === "f") { st.flip = !st.flip; paintBoard(); }
  if (k === "l") toggleLock();
  if (k === "p") { const id = f ? f.dataset.id : box?.dataset.pin; if (id) togglePin(id); }
  if (e.key === "Enter" && f) select(f.dataset.id);
});
document.addEventListener("keyup", (e) => { if (e.code === "Space") closePeek(); });

// moves list: click selects, press and hold peeks, right-click opens the menu
let peekEl = null, peekBtn = null, pressT = null, suppress = false;
function peek(btn) { closePeek(); const n = byId[btn.dataset.id]; if (n.pin) return; peekBtn = btn; btn.classList.add("peeking"); peekEl = peekBox(n); btn.closest(".row,.vline").after(peekEl); }
function closePeek() { if (peekEl) { peekEl.remove(); peekEl = null; } if (peekBtn) { peekBtn.classList.remove("peeking"); peekBtn = null; } }
main.addEventListener("pointerdown", (e) => { const b = e.target.closest(".nt .mv"); if (!b || e.button !== 0) return; pressT = setTimeout(() => { peek(b); suppress = true; }, 350); });
addEventListener("pointerup", () => { clearTimeout(pressT); if (peekEl && suppress) closePeek(); });
main.addEventListener("click", (e) => { const g = e.target.closest(".egraph .eg"); if (g) { const i = SHELL.patterns.indexAt(g, e.clientX); if (i >= 0) select(i ? TREE[i - 1].id : null); return; } const b = e.target.closest(".nt .mv"); if (!b) return; if (suppress) { suppress = false; return; } select(b.dataset.id); });
main.addEventListener("contextmenu", (e) => {
  if (e.target.closest(".bd")) return e.preventDefault();
  const b = e.target.closest(".nt .mv"); if (!b) return;
  e.preventDefault(); const n = byId[b.dataset.id];
  openMenu(b, [["go", "Go to move"], ["pin", n.pin ? "Unpin board" : "Pin board here"]], (v) => { if (v === "go") select(n.id); if (v === "pin") togglePin(n.id); });
  menu.style.left = e.clientX + "px"; menu.style.top = e.clientY + "px";
});
// right-drag on a board draws an arrow (same square: a circle); saved with the move shown.
// Keyboard: the boards here are pictures of a position (role=img on the eval bar, no focusable squares;
// moves are chosen in the move list), so there is no focused square to draw from. When the board takes
// moves it gets a roving-focus grid, and arrows come with it (start on the focused square, finish on
// another). Until then drawing is pointer-only, a known WCAG 2.1.1 gap noted in DESIGN_AUDIT.md (W29).
let draw = null;
addEventListener("pointerdown", (e) => { if (e.button !== 2) return; const q = e.target.closest(".q"), bd = e.target.closest(".bd"); if (!q || !bd || !bd.dataset.node) return; draw = { node: bd.dataset.node, from: q.dataset.sq, board: bd }; }, true);
addEventListener("pointerup", (e) => {
  if (e.button !== 2 || !draw) return;
  const q = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".q"), d = draw; draw = null;
  if (!q || !d.board.contains(q)) return;
  const n = byId[d.node], to = q.dataset.sq;
  if (d.from === to) { n.circles = n.circles || []; const k = n.circles.findIndex((c) => c[0] === to); k >= 0 ? n.circles.splice(k, 1) : n.circles.push([to, "you"]); }
  else { n.arrows = n.arrows || []; const k = n.arrows.findIndex((a) => a[0] === d.from && a[1] === to); k >= 0 ? n.arrows.splice(k, 1) : n.arrows.push([d.from, to, "you"]); }
  renderMoves(); paintBoard();
}, true);

/* ---------- right column resize ---------- */
const rz = $(".rz.wk"), RW = { min: 340, max: 560 };
const rwMax = () => Math.max(RW.min, Math.min(RW.max, main.clientWidth - 560));
const rwGet = () => parseFloat(main.style.getPropertyValue("--rw")) || 380;
function rwSet(w) { const v = Math.round(Math.max(RW.min, Math.min(rwMax(), w))); main.style.setProperty("--rw", v + "px"); rz.setAttribute("aria-valuemin", RW.min); rz.setAttribute("aria-valuemax", rwMax()); rz.setAttribute("aria-valuenow", v); }
rz.addEventListener("pointerdown", (e) => {
  e.preventDefault(); rz.setPointerCapture(e.pointerId);
  const x0 = e.clientX, w0 = rwGet(); rz.classList.add("on"); document.body.classList.add("resizing");
  const move = (ev) => rwSet(w0 - (ev.clientX - x0));
  const end = () => { rz.classList.remove("on"); document.body.classList.remove("resizing"); rz.removeEventListener("pointermove", move); rz.removeEventListener("pointerup", end); };
  rz.addEventListener("pointermove", move); rz.addEventListener("pointerup", end);
});
rz.addEventListener("dblclick", () => rwSet(st.layout === "A" ? 380 : 420));
rz.addEventListener("keydown", (e) => { const s = e.shiftKey ? 48 : 16, to = { ArrowLeft: rwGet() + s, ArrowRight: rwGet() - s, Home: RW.min, End: rwMax(), Enter: st.layout === "A" ? 380 : 420 }[e.key]; if (to === undefined) return; e.preventDefault(); e.stopPropagation(); rwSet(to); });

/* Arriving from another screen: ?line=e4.e5.Nf3 (SAN path), ?fen=<FEN>, ?game=<id>&title=<name>.
   The prototype has one sample game, so a line or position in it opens there; anything else opens on a new tab. */
(function arrive() {
  const q = new URLSearchParams(location.search);
  const prev = (n) => { const { line, i } = lineOf[n.id]; return i ? line[i - 1] : byId[parent[n.id]] || null; };
  const pathOf = (n) => { const out = []; for (let x = n; x; x = prev(x)) out.unshift(x.san); return out; };
  const posKey = (f) => (f || "").split(" ").slice(0, 4).join(" ");
  /* titles come from the URL and are painted as HTML: escape them; a FEN may only hold FEN characters */
  const esc = (t) => String(t).slice(0, 80).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const newTab = (title, game, fen) => { const id = "t" + Date.now(); st.tabs.push({ id, title: esc(title), game, fen: fen && /^[\w\/ -]{1,100}$/.test(fen) ? fen : null }); st.tab = id; toggle("tabs", true); toggle("game", game); };
  const line = (q.get("line") || "").split(/[.\s]+/).filter(Boolean), fen = q.get("fen"), game = q.get("game"), title = q.get("title");
  let hit = null;
  if (line.length) hit = ALL.find((n) => { const p = pathOf(n); return p.length === line.length && p.every((m, i) => m === line[i]); });
  else if (fen) hit = ALL.find((n) => posKey(n.fen) === posKey(fen));
  if (game && !hit) newTab(title || "Game", true);
  else if (!hit && (line.length || fen)) newTab(title || (line.length ? line.slice(0, 6).join(" ") : "Position"), false, line.length ? null : fen);
  if (hit) { st.sel = hit.id; }
  if (game || line.length || fen) setTimeout(() => say(hit ? `Opened at ${Math.ceil(hit.ply / 2)}${hit.ply % 2 ? "." : "…"}${hit.san}` : "Opened on a new board"), 300);
})();
/* two engines side by side under the board: the border between them can be dragged */
SHELL.split({ host: $(".eng-host"), before: () => $(".eng-host .engs.cols > .eng"), prop: "--eng1", side: "left", key: "an-eng1", min: 260, max: (W) => W - 260, label: "Engine column width" });
paint();
rwSet(rwGet());
addEventListener("resize", () => rwSet(rwGet()));
})();
