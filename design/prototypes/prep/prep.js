// Prep (out of book). Your synced games replayed against your repertoires by position, sorted into
// forgot / unprepared reply / stayed in book / another opening and ranked by games; plus opponent prep
// from a Lichess or Chess.com username. Data: prep-data.js (positions computed with chessops).
// Query params: view=mine|opponent · state=findings|norep|nogames|sync|inbook|offline · item=<id>
//               user=<name> & site=lichess|chesscom (lands on the opponent's results) · section=forgot|new|book|other
(() => {
const { ic } = SHELL;
Object.assign(SHELL.ICONS, {
  funnel: '<path d="M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z"/>',
  square: '<rect width="18" height="18" x="3" y="3" rx="2"/>',
  "arrow-up-down": '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
  "list-video": '<path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/><path d="m16 12 5 3-5 3v-6Z"/>',
  "file-up": '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 12v6"/><path d="m15 15-3-3-3 3"/>',
});
const DATA = window.PREP_DATA;
const P = "../home/pieces/";
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

/* ---------- state ---------- */
const CONDS = [["rep", "Has a repertoire"], ["games", "Games synced"], ["finds", "Forgot / unprepared found"], ["sync", "Sync in progress"], ["offline", "Offline"], ["opp", "Opponent looked up"]];
const PRESETS = {
  findings: ["rep", "games", "finds", "opp"],
  norep: ["games"],
  nogames: ["rep"],
  sync: ["rep", "games", "finds", "sync"],
  inbook: ["rep", "games", "opp"],
  offline: ["rep", "games", "finds", "offline", "opp"],
};
const Q = new URLSearchParams(location.search);
const USER_OK = /^[A-Za-z0-9_-]{2,30}$/;
const st = {
  on: new Set(PRESETS[Q.get("state")] || PRESETS.findings),
  view: Q.get("view") === "opponent" || Q.has("user") || Q.has("opponent") ? "opp" : "mine",
  sel: { mine: Q.get("item"), opp: null },
  shown: {},            // item id → index of the played move drawn on the board
  open: new Set(),      // items whose games are listed
  fold: {},             // section → folded
  flip: false,
  conds: false,
  opp: { site: Q.get("site") === "chesscom" ? "Chess.com" : "Lichess", user: USER_OK.test(Q.get("user") || Q.get("opponent") || "") ? Q.get("user") || Q.get("opponent") : "", phase: "idle", pct: 0, err: "" },
  filt: { period: store.get("pp-period", "Last 12 months"), tcs: new Set(["Bullet", "Blitz", "Rapid", "Classical"]), rated: "Rated + casual", accts: new Set(["Lichess", "Chess.com", "Imported"]) },
};
if (st.opp.user) { st.on.add("opp"); }
const on = (k) => st.on.has(k);
if (on("opp")) Object.assign(st.opp, { phase: "done", user: st.opp.user || "rao_k" });
/* arriving with a username (e.g. from the Opening explorer): show that player straight away */
if (st.opp.user && !on("opp")) { st.on.add("opp"); Object.assign(st.opp, { phase: "done" }); }

/* ---------- formatting ---------- */
const fig = (c) => `<img class="pp-fig" src="${P}w${c}.svg" alt="${{ K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight" }[c]} ">`;
const sanHTML = (san) => { let s = san, lead = ""; if (/^[KQRBN]/.test(s)) { lead = fig(s[0]); s = s.slice(1); } return lead + s.replace(/=([QRBN])/, (_, p) => "=" + fig(p)); };
const mvLabel = (ply, san, html = true) => { const n = Math.ceil(ply / 2), s = html ? sanHTML(san) : san; return ply % 2 ? `${n}.&#8202;${s}` : `${n}…${s}`; };
const mvText = (ply, san) => (ply % 2 ? `${Math.ceil(ply / 2)}. ${san}` : `${Math.ceil(ply / 2)}…${san}`);
const num = (n) => n.toLocaleString("en-GB");
const games = (n) => `${num(n)} game${n === 1 ? "" : "s"}`;
// a line as numbered SAN; long lines keep their last 12 plies
function lineHTML(moves, key) {
  const MAX = 12, cut = moves.length > MAX, list = cut ? moves.slice(-MAX) : moves;
  const out = list.map((m, i) => {
    const no = m.ply % 2 ? `<span class="no">${Math.ceil(m.ply / 2)}.</span>` : i === 0 ? `<span class="no">${m.ply / 2}…</span>` : "";
    return `<span class="m">${no}${sanHTML(m.san)}</span>`;
  });
  if (key) {
    const { ply, san, tone } = key;
    const role = { rep: "your repertoire move", reply: "the reply", plain: "your move" }[tone];
    out.push(`<mark class="m k ${tone}">${ply % 2 ? `<span class="no">${Math.ceil(ply / 2)}.</span>` : list.length ? "" : `<span class="no">${ply / 2}…</span>`}${sanHTML(san)}<span class="sr"> (${role})</span></mark>`);
  }
  return (cut ? `<span class="no">…</span> ` : "") + out.join(" ");
}

/* ---------- boards ---------- */
const FILES = "abcdefgh";
const xy = (s, flip) => { const x = FILES.indexOf(s[0]) + 0.5, y = 8 - +s[1] + 0.5; return flip ? [8 - x, 8 - y] : [x, y]; };
function arrow(uci, col, flip, dash) {
  const [x1, y1] = xy(uci.slice(0, 2), flip), [x2, y2] = xy(uci.slice(2, 4), flip), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  const tx = x2 - ux * 0.1, ty = y2 - uy * 0.1, hl = 0.42, hw = 0.23, bx = tx - ux * hl, by = ty - uy * hl, px = -uy, py = ux;
  return `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${col}" stroke-width=".17" stroke-linecap="round"${dash ? ' stroke-dasharray=".3 .22"' : ""}/><polygon points="${tx},${ty} ${bx + px * hw},${by + py * hw} ${bx - px * hw},${by - py * hw}" fill="${col}"/>`;
}
function boardHTML(fen, { flip = false, coords = false, cls = "", extra = "" } = {}) {
  const rows = (fen || START).split(" ")[0].split("/");
  let cells = [];
  rows.forEach((r, ri) => { let f = 0; for (const ch of r) { if (/\d/.test(ch)) for (let k = 0; k < +ch; k++, f++) cells.push([ri, f, null]); else cells.push([ri, f++, ch]); } });
  if (flip) cells = cells.reverse();
  const h = cells.map(([ri, f, p], i) => {
    const c = (ri + f) % 2 ? "d" : "l";
    const cr = coords && i % 8 === 0 ? `<span class="cr">${8 - ri}</span>` : "", cf = coords && i >= 56 ? `<span class="cf">${FILES[f]}</span>` : "";
    return `<div class="q ${c}">${p ? `<img src="${P}${p === p.toUpperCase() ? "w" : "b"}${p.toUpperCase()}.svg" alt="">` : ""}${cr}${cf}</div>`;
  }).join("");
  return `<div class="pp-bd ${cls}">${h}${extra ? `<svg viewBox="0 0 8 8" aria-hidden="true">${extra}</svg>` : ""}</div>`;
}
const COL = { rep: "var(--pp-arrow-rep)", played: "var(--pp-arrow-played)", reply: "var(--pp-arrow-reply)" };

/* ---------- data per state ---------- */
const KIND_ORDER = ["forgot", "new", "book", "other"];
// No repertoire: every game is "another opening", grouped by what you play first.
const NOREP = [
  { id: "n1", kind: "norep", color: "w", line: [], fen: START, turn: "w", played: [{ san: "e4", uci: "e2e4", ply: 1, n: 344 }], games: 344, score: [161, 38, 145], last: "Today", name: "As White" },
  { id: "n2", kind: "norep", color: "b", line: [{ ply: 1, san: "e4" }], fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", turn: "b", played: [{ san: "c6", uci: "c7c6", ply: 2, n: 198 }], games: 198, score: [80, 30, 88], last: "Yesterday", name: "As Black against 1.e4" },
  { id: "n3", kind: "norep", color: "b", line: [{ ply: 1, san: "d4" }], fen: "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1", turn: "b", played: [{ san: "d5", uci: "d7d5", ply: 2, n: 156 }], games: 156, score: [66, 21, 69], last: "15 Dec", name: "As Black against 1.d4" },
];
// opening moves (UCI) behind the summary's fingerprint and the "Reading … games" loader; a line counts once per
// copy, so the common lines weigh more
const LINES = {
  caroEx: "e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 g1f3 c8f5 c2c4 g8f6 b1c3 e7e6",
  caroAdv: "e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6 f1e2 c6c5 e1g1 b8c6",
  caroTwo: "e2e4 c7c6 b1c3 d7d5 g1f3 c8g4 h2h3 g4f3 d1f3 g8f6",
  alapin: "e2e4 c7c5 c2c3 g8f6 e4e5 f6d5 d2d4 c5d4 g1f3 b8c6 c3d4 d7d6",
  alapinD5: "e2e4 c7c5 c2c3 d7d5 e4d5 d8d5 d2d4 g8f6 g1f3 e7e6 f1e2",
  ruy: "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6",
  vsD4: "d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5",
  french: "e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7 e4e5 f6d7",
};
const times = (s, n) => Array(n).fill(s).join(" ");
const FP = {
  mine: [times(LINES.caroEx, 4), times(LINES.caroAdv, 3), LINES.caroTwo, times(LINES.alapin, 2), LINES.alapinD5, times(LINES.ruy, 2), times(LINES.vsD4, 3)].join(" "),
  norep: [times(LINES.ruy, 3), times(LINES.caroEx, 2), LINES.caroTwo, times(LINES.vsD4, 2)].join(" "),
  opp: [times(LINES.caroAdv, 4), LINES.caroEx, times(LINES.alapinD5, 2), times(LINES.french, 3)].join(" "),
};
const FETCH_GAMES = [LINES.caroAdv, LINES.french, LINES.alapinD5, LINES.caroEx].join("|");
NOREP.forEach((x) => { x.list = DATA.mine[0].list.slice(0, 4).map((g) => ({ ...g, mv: x.played[0].san })); });
function items() {
  if (st.view === "opp") return st.opp.phase === "done" ? DATA.opp.filter((x) => on("finds") || x.kind !== "new") : [];
  if (!on("games")) return [];
  if (!on("rep")) return NOREP;
  return DATA.mine.filter((x) => on("finds") || (x.kind !== "forgot" && x.kind !== "new"));
}
const byId = () => Object.fromEntries(items().map((x) => [x.id, x]));
const sum = (list, k) => list.filter((x) => x.kind === k).reduce((s, x) => s + x.games, 0);

/* ---------- the page ---------- */
const main = document.querySelector("main.prep");
main.innerHTML = `
  <div class="pp-top">
    <div class="pp-tabs" role="tablist" aria-label="Prep">
      <button type="button" role="tab" id="pp-t-mine" data-view="mine" aria-controls="pp-list">Your games</button>
      <button type="button" role="tab" id="pp-t-opp" data-view="opp" aria-controls="pp-list">Opponent</button>
    </div>
    <span class="grow"></span>
    <span class="pp-status"></span>
    <button type="button" class="btn ghost pp-filters" data-act="filters" aria-haspopup="dialog" aria-expanded="false"></button>
  </div>
  <div class="pp-work">
    <section class="pp-bcol" aria-label="Position"><div class="pp-stage"></div></section>
    <section class="pp-list" id="pp-list" role="tabpanel" aria-labelledby="pp-t-mine"></section>
  </div>
  <div class="pp-msg" role="status" aria-live="polite"></div><div class="sr" role="status" aria-live="polite" id="pp-live"></div>`;
const $ = (s) => main.querySelector(s);
let msgT;
const say = (t) => { const m = $(".pp-msg"); m.textContent = t; m.classList.add("on"); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove("on"), 2400); };
const live = (t) => { const l = $("#pp-live"); l.textContent = ""; requestAnimationFrame(() => (l.textContent = t)); };
const soon = (what) => SHELL.toast({ id: "soon" + Date.now(), icon: "circle-help", title: what, sub: "That screen isn't in the prototype yet.", acts: [] });

/* ---------- top bar ---------- */
function filterSummary() {
  const f = st.filt, tc = f.tcs.size === 4 ? "all time controls" : f.tcs.size ? [...f.tcs].join(", ") : "no time controls";
  return [f.period, tc, f.rated === "Rated only" ? "rated only" : ""].filter(Boolean).join(" · ");
}
const filtersLeaveOut = () => st.filt.period !== "All time" || st.filt.tcs.size < 4 || st.filt.rated !== "Rated + casual" || st.filt.accts.size < 3;
function paintTop() {
  main.querySelectorAll("[data-view]").forEach((b) => { const s = b.dataset.view === st.view; b.setAttribute("aria-selected", s); b.tabIndex = s ? 0 : -1; });
  $(".pp-list").setAttribute("aria-labelledby", st.view === "mine" ? "pp-t-mine" : "pp-t-opp");
  const s = $(".pp-status");
  if (on("offline")) s.innerHTML = ""; // the list says it (or the lookup, on Opponent)
  else if (st.view === "mine" && on("sync")) s.innerHTML = "";
  else if (st.view === "mine" && on("games")) s.innerHTML = `<span>Lichess and Chess.com · synced 10 min ago</span><button type="button" class="btn ghost" data-act="sync">${ic("refresh-cw", 14)}Sync now</button>`;
  else s.innerHTML = "";
  const fb = $(".pp-filters"), show = (st.view === "mine" && on("games")) || (st.view === "opp" && st.opp.phase === "done");
  fb.hidden = !show;
  fb.innerHTML = `<span class="fi">${ic("funnel", 14)}${filtersLeaveOut() ? '<i aria-hidden="true"></i>' : ""}</span><span class="ft">${filterSummary()}</span>`;
  fb.setAttribute("aria-label", `Filters: ${filterSummary()}`);
}

/* ---------- list ---------- */
const SECS = {
  mine: [
    { k: "forgot", title: "Moves you forgot" },
    { k: "new", title: "Replies you haven't prepared" },
    { k: "book", title: "Stayed in book" },
    { k: "other", title: "Openings not in your repertoire" },
    { k: "norep", title: "Openings not in your repertoire" },
  ],
  opp: [
    { k: "new", title: "Where you'd leave book" },
    { k: "book", title: "Their lines in your repertoire" },
    { k: "other", title: "Their openings outside your repertoire" },
  ],
};
const SEG = {
  mine: [["forgot", "Forgot a move"], ["new", "Unprepared reply"], ["book", "Stayed in book"], ["other", "Other openings"]],
  opp: [["new", "Leaves your book"], ["book", "Stays in book"], ["other", "Another opening"]],
};
function scoreHTML(sc, label = "Your score") {
  const [w, d, l] = sc, n = w + d + l, pct = Math.round(((w + d / 2) / n) * 100);
  return `<span class="pp-score" title="${label}: ${w} won, ${d} drawn, ${l} lost"><span class="bar" aria-hidden="true"><i class="w" style="flex:${w}"></i><i class="d" style="flex:${d}"></i><i class="l" style="flex:${l}"></i></span><b>${pct}%</b><span class="sr">${label} ${pct}%: ${w} won, ${d} drawn, ${l} lost</span></span>`;
}
const enc = encodeURIComponent;
const link = (href, text, cls = "btn") => `<a class="${cls}" href="${href}">${text}</a>`;
function actions(x) {
  const pos = enc(x.fen), opp = st.view === "opp";
  const exp = `../openings/?fen=${pos}${opp ? `&player=${enc(st.opp.user)}&site=${st.opp.site === "Lichess" ? "lichess" : "chesscom"}` : ""}`;
  const gamesBtn = opp ? "" : `<button type="button" class="btn" data-games="${x.id}" aria-expanded="${st.open.has(x.id)}" aria-controls="pp-g-${x.id}">${ic("chevron-down", 14)}Games</button>`;
  const stage = x.played?.[0]?.uci || "";
  const a = [];
  if (x.kind === "forgot") a.push(link(`../repertoire/?view=practice&mode=weak&pos=${pos}`, "Practise"), link(`../repertoire/?view=study&pos=${pos}&from=prep`, "Open in Study"));
  if (x.kind === "new") a.push(`<a class="btn" href="../repertoire/?view=study&pos=${pos}&stage=${stage}&from=prep" title="Opens Repertoire with ${mvText(x.played[0].ply, x.played[0].san)} staged; play your answer and add it">${ic("plus", 14)}Prepare</a>`);
  if (x.kind === "book") a.push(link(`../repertoire/?view=practice&line=${enc(x.line.map((m) => m.san).join(" "))}`, "Practise the line"));
  if (x.kind === "other" && x.who === "them") a.push(opp ? `<a class="btn" href="../repertoire/?view=study&pos=${pos}&stage=${stage}&from=prep">${ic("plus", 14)}Prepare</a>` : link("../repertoire/?new=blank", `${ic("plus", 14)}New repertoire`));
  if (x.kind === "norep") a.push(link("../repertoire/?new=blank", `${ic("plus", 14)}New repertoire`));
  a.push(link(exp, `${ic("compass", 14)}Explorer`), gamesBtn);
  return a.join("");
}
function subHTML(x) {
  const opp = st.view === "opp", who = opp ? st.opp.user : "You";
  const pl = (x.played || []).map((p, i) => {
    const pressed = st.sel[st.view] === x.id && (st.shown[x.id] || 0) === i;
    return `<button type="button" class="pp-pm" data-show="${x.id}:${i}" aria-pressed="${pressed}" title="Show ${mvText(p.ply, p.san)} on the board"><span class="mv">${mvLabel(p.ply, p.san)}</span><span>(${num(p.n)})</span></button>`;
  });
  if (x.kind === "forgot") return `You played ${pl.join(", ")}`;
  if (x.kind === "new") return "Your repertoire has no answer to it yet";
  if (x.kind === "book") return `Your book goes to move ${Math.ceil(x.line.length / 2)}; ${opp ? "their" : "these"} games stayed in it`;
  if (x.kind === "other") return x.who === "them" ? `${x.name} · ${opp ? `${who} chose it` : "your opponents chose it"}` : `${x.name} · you chose ${pl.join(", ")}`;
  if (x.kind === "norep") return `${x.name} · no repertoire for this colour`;
  return "";
}
function keyOf(x) {
  if (x.kind === "forgot") return { ...x.expected[0], tone: "rep" };
  if (x.kind === "new") return { ...x.played[0], tone: "reply" };
  if (x.kind === "other" && x.who === "you") return { ...x.expected[0], tone: "rep" };
  if (x.kind === "other" || x.kind === "norep") return { ...x.played[0], tone: x.kind === "norep" ? "plain" : "reply" };
  return null;
}
function gamesList(x) {
  if (!st.open.has(x.id)) return "";
  const RES = { won: "Won", drawn: "Draw", lost: "Lost" };
  const ply = (x.played?.[0] || x.expected?.[0] || { ply: x.line.length })?.ply;
  return `<ul class="pp-games" id="pp-g-${x.id}" aria-label="Games for this position">${x.list.map((g) => `<li><a href="../review/?from=prep&ply=${ply}" title="Open in Game review at move ${Math.ceil(ply / 2)}">
      <span class="res ${g.res}">${RES[g.res]}</span><span class="who"><i class="sd ${x.color}" aria-hidden="true"></i>vs ${g.opp} <span class="rt">${g.r}</span></span>
      ${g.mv && x.kind !== "book" ? `<span class="mvp">${mvLabel(ply, g.mv)}</span>` : '<span class="mvp"></span>'}<span class="meta">${g.tc} · ${g.acct} · ${g.d}</span></a></li>`).join("")}
    ${x.games > x.list.length ? `<li><button type="button" class="lnk" data-act="all-games">All ${games(x.games)} ${ic("chevron-right", 14)}</button></li>` : ""}</ul>`;
}
function rowHTML(x) {
  const sel = st.sel[st.view] === x.id, k = keyOf(x), opp = st.view === "opp";
  const rep = x.rep ? `<span>${x.rep}</span>` : "";
  const at = x.line.length ? mvText(x.line.at(-1).ply, x.line.at(-1).san) : "the start";
  return `<div class="pp-it${sel ? " sel" : ""}" data-it="${x.id}" role="group" aria-label="${x.rep || x.name}, ${games(x.games)}">
    <button type="button" class="thumb" data-it="${x.id}" tabindex="${sel ? 0 : -1}" aria-pressed="${sel}" aria-label="Show on the board: position after ${at}">${boardHTML(x.fen, { flip: x.color === "b" })}</button>
    <div class="body">
      <p class="l1"><span class="line">${lineHTML(x.line, k)}</span><b class="gc">${games(x.games)}</b></p>
      <p class="l2"><span class="sub">${subHTML(x)}</span>${scoreHTML(x.score, opp ? `${st.opp.user}'s score` : "Your score")}</p>
      <div class="l3"><span class="meta">${rep}<span>Last seen ${x.last.replace(/^[A-Z]/, (c) => (/^\d/.test(x.last) ? c : c.toLowerCase()))}</span></span><span class="acts">${actions(x)}</span></div>
      ${gamesList(x)}
    </div>
  </div>`;
}
const secHead = (s, list) => {
  const n = list.reduce((a, x) => a + x.games, 0);
  return `<div class="pp-sh"><button type="button" class="fold-b" data-fold="${s.k}" aria-expanded="${!st.fold[s.k]}" aria-controls="pp-s-${s.k}" aria-label="${st.fold[s.k] ? "Show" : "Hide"} ${s.title}">${ic("chevron-down")}</button><h2>${s.title}</h2><span class="count">${games(n)}</span></div>`;
};
function summaryHTML(list) {
  const segs = SEG[st.view].map(([k, t]) => [k, t, k === "other" && !on("rep") ? sum(list, "norep") : sum(list, k)]);
  const total = segs.reduce((a, s) => a + s[2], 0);
  const forgot = list.filter((x) => x.kind === "forgot").length;
  const head = st.view === "mine"
    ? `<h2>${games(total)}</h2><span class="grow"></span>${forgot ? `<a class="btn pri" href="../repertoire/?view=practice&mode=weak">Practise weak spots <span class="pill">${forgot}<span class="sr"> positions</span></span></a>` : ""}`
    : `<h2>${st.opp.user} <span class="site">${st.opp.site}</span></h2><span class="sub2">${games(total)} · ${st.filt.period.toLowerCase()}</span>`;
  // the fingerprint: every square these games' opening moves landed on or left (yours, or the opponent's)
  const fp = `<span class="pp-fp" data-pattern="fingerprint" data-moves="${FP[st.view === "opp" ? "opp" : on("rep") ? "mine" : "norep"]}" role="img" aria-label="Fingerprint of ${st.view === "opp" ? `${st.opp.user}'s` : "your"} openings: the squares their moves use most"></span>`;
  return `<div class="pp-sum">${fp}
    <div class="hd">${head}</div>
    <div class="pp-bar" aria-hidden="true">${segs.filter((s) => s[2]).map(([k, , n]) => `<i class="${k}" style="flex:${n}"></i>`).join("")}</div>
    <div class="pp-legend">${segs.filter((s) => on("rep") || s[2]).map(([k, t, n]) => `<button type="button" class="lg" data-jump="${k === "other" && !on("rep") ? "norep" : k}"${n ? "" : " disabled"}><i class="${k}" aria-hidden="true"></i>${t} <b>${num(n)}</b></button>`).join("")}</div>
  </div>
    ${st.view === "mine" && on("rep") && !on("finds") ? calmHTML("No forgotten moves and no unprepared replies in these games.") : ""}
    ${st.view === "opp" && !on("finds") ? calmHTML(`Everything ${st.opp.user} played against your repertoire is in your book.`) : ""}`;
}
function syncHTML() {
  if (st.view !== "mine" || !on("sync") || on("offline")) return "";
  return `<div class="pp-sync"><div class="t"><b>Syncing Lichess: Apr 2026, 7 of 13 months</b><span>298 new games · the lists update as they arrive</span></div><button type="button" class="btn" data-act="stop">${ic("square", 12)}Stop</button><span class="prog" data-loader="bar" data-value="7" data-max="13" data-key="pp-sync" role="progressbar" aria-label="Sync progress" aria-valuemin="0" aria-valuemax="13" aria-valuenow="7"></span></div>`;
}
// empty states: moving contours behind a card when the whole list is empty; the engraved knight above the text otherwise
function emptyHTML(title, text, acts, art = "engraving") {
  const body = `<h2>${title}</h2><p>${text}</p><div class="acts">${acts}</div>`;
  return art === "backdrop"
    ? `<div class="pp-empty back" data-pattern="backdrop"><div class="card">${body}</div></div>`
    : `<div class="pp-empty"><span class="pp-eng" data-pattern="engraving" aria-hidden="true"></span>${body}</div>`;
}
// a quiet line with the small engraved knight: all in book, or no repertoire yet (the list still shows)
function calmHTML(text, acts = "", icon = "circle-check") {
  return `<div class="pp-calm"><span class="pp-eng sm" data-pattern="engraving" aria-hidden="true"></span><div class="tx"><p class="${icon === "circle-check" ? "ok" : ""}">${ic(icon, 14)}${text}</p>${acts ? `<div class="acts">${acts}</div>` : ""}</div></div>`;
}
function lookupHTML() {
  const o = st.opp, off = on("offline"), busy = o.phase === "fetch";
  // nothing looked up yet: the engraved knight sits above the centred lookup
  const art = o.phase === "idle" && on("rep") ? `<span class="pp-eng" data-pattern="engraving" aria-hidden="true"></span>` : "";
  return `<form class="pp-look" novalidate>${art}
    <div class="row">
      <div class="seg" role="radiogroup" aria-label="Site">${["Lichess", "Chess.com"].map((s) => `<button type="button" role="radio" data-site="${s}" aria-checked="${o.site === s}" tabindex="${o.site === s ? 0 : -1}">${s}</button>`).join("")}</div>
      <label class="sr" for="pp-user">${o.site} username</label>
      <input id="pp-user" name="user" type="text" autocomplete="off" spellcheck="false" placeholder="${o.site} username" value="${o.draft ?? o.user}"${off || busy ? " disabled" : ""}${o.err ? ' aria-invalid="true"' : ""} aria-describedby="pp-look-note">
      <button type="submit" class="btn${o.phase === "done" ? "" : " pri"}"${off || busy ? " disabled" : ""}>${ic("search", 14)}Look up</button>
    </div>
    <p class="note${o.err ? " err" : ""}" id="pp-look-note">${off ? "Looking up a player needs a connection." : o.err || (busy ? "" : o.phase === "done" ? "" : "Their games are compared with your repertoire: what they play against it and where you'd leave book.")}</p>
    ${busy ? `<div class="pp-fetch" role="progressbar" aria-label="Fetching games" aria-valuemin="0" aria-valuemax="213" aria-valuenow="${Math.round(o.pct * 2.13)}"><span data-loader="fingerprint" data-moves="${FETCH_GAMES}" data-key="pp-fetch" aria-hidden="true"></span><div class="t"><b>Reading ${o.user}'s games</b><span>${Math.round(o.pct * 2.13)} of 213 games from ${o.site}</span></div></div>` : ""}
  </form>`;
}
// repaints put focus back on the same control (by its data key or id)
const FK = ["it", "games", "show", "fold", "site", "jump", "act", "soon"];
function focusKey() {
  const a = document.activeElement;
  if (!a || !$(".pp-list").contains(a)) return null;
  if (a.id) return "#" + CSS.escape(a.id);
  const k = FK.find((x) => a.dataset?.[x] !== undefined);
  return k ? `${a.matches(".thumb") ? ".thumb" : ""}[data-${k}="${CSS.escape(a.dataset[k])}"]` : null;
}
function paintList() {
  const k = focusKey(); paintList0();
  if (k && (!document.activeElement || document.activeElement === document.body)) { const el = $(".pp-list").querySelector(k); if (el && !el.disabled) el.focus({ preventScroll: true }); }
}
function paintList0() {
  const L = $(".pp-list"), y = L.scrollTop, list = items();
  let h = "";
  if (st.view === "opp") {
    h += lookupHTML();
    if (!on("rep")) h += emptyHTML("No repertoire yet", "Opponent prep compares their games with your repertoire.", `${link("../repertoire/?new=blank", `${ic("plus", 14)}New repertoire`, "btn pri")}${link("../repertoire/?new=import", `${ic("file-up", 14)}Import PGN`)}`);
  } else {
    h += syncHTML();
    if (on("offline")) h += `<div class="pp-note">${ic("cloud-off", 14)}<span>You're offline. These are your games synced up to 10 min ago; syncing resumes when you're back.</span></div>`;
    if (!on("games")) h += emptyHTML("No games to compare yet", "Connect Lichess or Chess.com, or import your games, and they're compared with your repertoires here.", `<button type="button" class="btn pri" data-soon="Settings: connected accounts">Connect Lichess</button><button type="button" class="btn" data-soon="Settings: connected accounts">Connect Chess.com</button><button type="button" class="btn ghost" data-soon="Games library">Import games</button>`, "backdrop");
    else if (!on("rep")) h += calmHTML("No repertoire yet, so every game counts as another opening.", `${link("../repertoire/?new=blank", `${ic("plus", 14)}New repertoire`, "btn pri")}${link("../repertoire/?new=import", "Import PGN")}`, "book-marked");
  }
  if (list.length) {
    h += summaryHTML(list);
    SECS[st.view].forEach((s) => {
      const rows = list.filter((x) => x.kind === s.k).sort((a, b) => b.games - a.games);
      if (!rows.length) return;
      h += `<section class="pp-sec${st.fold[s.k] ? " fold" : ""}" data-sec="${s.k}" aria-label="${s.title}">${secHead(s, rows)}<div id="pp-s-${s.k}" class="rows">${rows.map(rowHTML).join("")}</div>
        ${s.k === "other" && st.view === "mine" ? `<p class="pp-foot">Games that left at the very first moves. Not mistakes: what to prepare next.</p>` : ""}</section>`;
    });
  }
  L.innerHTML = h;
  L.scrollTop = y;
}

/* ---------- board column ---------- */
function paintBoard() {
  const x = byId()[st.sel[st.view]], S = $(".pp-stage");
  main.classList.toggle("noboard", !x);
  if (!x) { S.innerHTML = ""; return; }
  const flip = (x.color === "b") !== st.flip, k = keyOf(x);
  const i = st.shown[x.id] || 0, pl = x.played?.[i];
  let extra = "", legend = [];
  const leg = (tone, ply, san, t) => `<span class="lg"><i class="${tone}" aria-hidden="true"></i><b>${mvLabel(ply, san)}</b>${t}</span>`;
  if (x.kind === "forgot" || (x.kind === "other" && x.who === "you")) {
    const e = x.expected[0];
    extra = arrow(pl.uci, COL.played, flip, true) + arrow(e.uci, COL.rep, flip);
    legend = [leg("rep", e.ply, e.san, "your repertoire"), leg("played", pl.ply, pl.san, `played in ${games(pl.n)}`)];
  } else if (x.kind === "new" || x.kind === "other") {
    extra = arrow(pl.uci, COL.reply, flip);
    legend = [leg("reply", pl.ply, pl.san, st.view === "opp" ? `${st.opp.user}'s move` : "your opponents' reply")];
  } else if (x.kind === "norep") {
    extra = arrow(pl.uci, COL.reply, flip, true);
    legend = [leg("reply", pl.ply, pl.san, "what you played most")];
  } else if (x.kind === "book") {
    const last = x.line[x.line.length - 1];
    legend = [`<span class="lg"><i class="end" aria-hidden="true"></i>Your book ends after <b>${mvLabel(last.ply, last.san)}</b></span>`];
  }
  const turn = x.fen.split(" ")[1] === "w" ? "White" : "Black";
  S.innerHTML = `${boardHTML(x.fen, { flip, coords: true, cls: "main", extra })}
    <div class="pp-cap"><span class="legend">${legend.join("")}</span><span class="grow"></span><span class="turn">${turn} to move</span><button type="button" class="ib" data-act="flip" aria-label="Flip board" title="Flip board">${ic("arrow-up-down")}</button></div>`;
  S.querySelector(".pp-bd").setAttribute("role", "img");
  S.querySelector(".pp-bd").setAttribute("aria-label", `${x.rep || x.name}: position after ${x.line.length ? mvText(x.line.at(-1).ply, x.line.at(-1).san) : "the start"}. ${k ? "" : ""}`);
}

/* ---------- size: the board column never scrolls ---------- */
function fit() {
  const W = main.clientWidth, H = $(".pp-work").clientHeight;
  if (main.classList.contains("noboard")) return;
  const listW = parseFloat(main.style.getPropertyValue("--pp-rw")) || Math.max(440, Math.round(W * 0.5));
  const bs = Math.max(200, Math.floor(Math.min(W - listW - 48, H - 40 - 48) / 8) * 8);
  main.style.setProperty("--pp-bs", bs + "px");
}
new ResizeObserver(() => requestAnimationFrame(fit)).observe(main);
SHELL.split({ host: main, before: () => (main.classList.contains("noboard") ? null : $(".pp-stage")), prop: "--pp-rw", key: "pp-rw", min: 400, max: (W) => W - 300, label: "List width", onChange: fit });

/* ---------- paint ---------- */
function ensureSel() {
  const list = items(), ids = list.map((x) => x.id);
  if (!ids.includes(st.sel[st.view])) {
    const first = KIND_ORDER.concat("norep").map((k) => list.filter((x) => x.kind === k).sort((a, b) => b.games - a.games)[0]).find(Boolean);
    st.sel[st.view] = first?.id || null;
  }
}
function paint() {
  ensureSel(); paintTop(); paintList(); paintBoard(); paintProto(); coachOpener(); fit();
  document.querySelector(".tb .job").hidden = true;
}
function select(id, focus) {
  if (st.sel[st.view] === id) return;
  st.sel[st.view] = id; paintList(); paintBoard();
  if (focus) $(`.thumb[data-it="${id}"]`)?.focus({ preventScroll: true });
}
let opened = "";
function coachOpener() {
  const chat = document.querySelector(".coachcol [data-chat]");
  if (!chat?.setOpener) return;
  const x = byId()[st.sel[st.view]];
  const op = !x ? { text: "Connect an account or look up an opponent, and I'll go through what comes up with you.", acts: ["What can you do?"] }
    : x.kind === "forgot" ? { text: `In your ${x.rep} you play ${mvText(x.expected[0].ply, x.expected[0].san)} here, but you went ${mvText(x.played[0].ply, x.played[0].san)} in ${x.played[0].n} games. Want to go over why the book move is there?`, acts: [`Why ${mvText(x.expected[0].ply, x.expected[0].san)}?`, "Practise it with me"] }
    : x.kind === "new" ? { text: `${mvText(x.played[0].ply, x.played[0].san)} came up in ${games(x.games)} and your repertoire has no answer yet. Shall we pick one?`, acts: ["Suggest an answer", "What's the idea of it?"] }
    : { text: "Pick a line and I'll explain the plans behind it.", acts: ["Explain this position"] };
  if (op.text !== opened) { chat.setOpener(op); opened = op.text; }
}

/* ---------- filters popover ---------- */
let pop = null;
function closePop(refocus = pop?.contains(document.activeElement)) { if (!pop) return; pop.remove(); pop = null; const b = $(".pp-filters"); b.setAttribute("aria-expanded", false); if (refocus) b.focus(); }
function openFilters(anchor) {
  if (pop) return closePop();
  const f = st.filt, TCN = { Bullet: 112, Blitz: 402, Rapid: 168, Classical: 16 }, AC = { Lichess: 431, "Chess.com": 239, Imported: 28 };
  pop = document.createElement("div");
  pop.className = "pp-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Filters");
  const chips = (name, set, counts) => Object.entries(counts).map(([k, n]) => `<button type="button" class="chip" data-chip="${name}" data-v="${k}" aria-pressed="${set.has(k)}">${k} <span>${n}</span></button>`).join("");
  const draw = () => {
    pop.innerHTML = `<h2>Filters</h2><p class="d">Saved for Prep, weak-spots practice and the Study explorer. In the prototype only the summary line changes; the lists don't filter yet.</p>
      <label class="f"><span>Period</span><select data-f="period">${["All time", "Last 3 months", "Last 6 months", "Last 12 months", "Last 2 years"].map((p) => `<option${p === f.period ? " selected" : ""}>${p}</option>`).join("")}</select></label>
      <div class="f"><span>Time controls</span><div class="chips">${chips("tcs", f.tcs, TCN)}</div></div>
      <div class="f"><span>Games</span><div class="seg" role="radiogroup" aria-label="Games">${["Rated + casual", "Rated only"].map((r) => `<button type="button" role="radio" data-rated="${r}" aria-checked="${f.rated === r}">${r}</button>`).join("")}</div></div>
      <div class="f"><span>Accounts</span><div class="chips">${chips("accts", f.accts, AC)}</div></div>
      <div class="ft"><button type="button" class="btn ghost" data-reset${filtersLeaveOut() ? "" : " disabled"}>Reset</button><span class="grow"></span><button type="button" class="btn" data-done>Done</button></div>`;
  };
  draw();
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.top = r.bottom + 6 + "px"; pop.style.right = Math.max(8, innerWidth - r.right) + "px";
  pop.style.maxHeight = innerHeight - r.bottom - 20 + "px";
  anchor.setAttribute("aria-expanded", true);
  pop.querySelector("select").focus();
  const changed = () => { store.set("pp-period", f.period); paintTop(); paintList(); };
  pop.addEventListener("change", (e) => { if (e.target.dataset.f === "period") { f.period = e.target.value; changed(); } });
  pop.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.chip) { const s = f[b.dataset.chip]; s.has(b.dataset.v) ? s.delete(b.dataset.v) : s.add(b.dataset.v); }
    else if (b.dataset.rated) f.rated = b.dataset.rated;
    else if (b.hasAttribute("data-reset")) { f.period = "All time"; f.tcs = new Set(Object.keys(TCN)); f.rated = "Rated + casual"; f.accts = new Set(Object.keys(AC)); }
    else if (b.hasAttribute("data-done")) return closePop();
    const sel = b.dataset.chip ? `[data-chip="${b.dataset.chip}"][data-v="${b.dataset.v}"]` : b.dataset.rated ? `[data-rated="${b.dataset.rated}"]` : "[data-done]";
    draw(); changed(); pop.querySelector(sel)?.focus();
  });
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); closePop(); } });
}

/* ---------- opponent lookup ---------- */
let fetchT;
function lookUp(user) {
  const o = st.opp;
  o.user = user.trim(); o.err = "";
  o.draft = o.user;
  const fail = (err) => { o.err = err; o.phase = "idle"; paint(); live(err); $("#pp-user")?.focus(); };
  if (!o.user) return fail("Enter a username.");
  if (!USER_OK.test(o.user)) { o.user = ""; return fail("Usernames use letters, numbers, hyphens and underscores."); }
  if (/^(nobody|x+)$/i.test(o.user)) { st.on.delete("opp"); return fail(`No ${o.site} player named “${o.user}”.`); }
  o.phase = "fetch"; o.pct = 0; st.on.delete("opp"); paint(); live(`Fetching ${o.user}'s games from ${o.site}.`);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  clearInterval(fetchT);
  fetchT = setInterval(() => {
    o.pct = Math.min(100, o.pct + (reduce ? 50 : 4));
    if (o.pct >= 100) {
      clearInterval(fetchT);
      // a finished lookup takes focus only if it still has it (the disabled form dropped it to the page)
      const a = document.activeElement, mine = !a || a === document.body || !!a.closest?.(".pp-look");
      o.phase = "done"; st.on.add("opp"); st.sel.opp = null; paint(); say(`${o.user}: games compared with your repertoire.`); live(`${o.user}: games compared with your repertoire.`);
      if (mine) { $(".pp-sum h2")?.setAttribute("tabindex", "-1"); $(".pp-sum h2")?.focus(); }
      return;
    }
    const p = $(".pp-fetch"); if (p) { p.setAttribute("aria-valuenow", Math.round(o.pct * 2.13)); p.querySelector(".t span").textContent = `${Math.round(o.pct * 2.13)} of 213 games from ${o.site}`; }
  }, 120);
}

/* ---------- prototype controls ---------- */
const proto = document.querySelector(".proto");
function paintProto() {
  const key = [...st.on].sort().join();
  proto.querySelectorAll("[data-preset]").forEach((b) => b.setAttribute("aria-pressed", [...PRESETS[b.dataset.preset]].sort().join() === key));
  const C = proto.querySelector("#conds");
  C.hidden = !st.conds;
  proto.querySelector('[data-act="conds"]').setAttribute("aria-expanded", st.conds);
  C.innerHTML = CONDS.map(([k, t]) => `<label><input type="checkbox" data-cond="${k}"${on(k) ? " checked" : ""}>${t}</label>`).join("");
}
function syncOpp() {
  if (st.opp.phase === "fetch") { clearInterval(fetchT); st.opp.phase = "idle"; }
  if (on("opp")) { clearInterval(fetchT); Object.assign(st.opp, { phase: "done", user: st.opp.user || "rao_k", err: "" }); }
  else if (st.opp.phase === "done") st.opp.phase = "idle";
}

/* ---------- events ---------- */
document.addEventListener("click", (e) => {
  if (pop && !pop.contains(e.target) && !e.target.closest(".pp-filters")) closePop(false);
  const pr = e.target.closest("[data-preset]");
  if (pr) { st.on = new Set(PRESETS[pr.dataset.preset]); st.sel = { mine: null, opp: null }; syncOpp(); paint(); $(".pp-list").scrollTop = 0; return; }
  const t = e.target.closest("button,a,[data-it]");
  if (!t) return;
  const d = t.dataset;
  if (d.act === "conds") { st.conds = !st.conds; return paintProto(); }
  if (!main.contains(t)) return;
  if (d.view) { st.view = d.view; paint(); return $(`[data-view="${d.view}"]`).focus(); }
  if (d.act === "filters") return openFilters(t);
  if (d.act === "sync") { st.on.add("sync"); paint(); return say("Syncing Lichess and Chess.com."); }
  if (d.act === "stop") { st.on.delete("sync"); paint(); return say("Sync stopped. Games synced so far are kept."); }
  if (d.act === "flip") { st.flip = !st.flip; paintBoard(); return $('[data-act="flip"]').focus(); }
  if (d.act === "all-games") return soon("Games library");
  if (d.soon) return soon(d.soon);
  if (d.site) { if (st.opp.phase === "fetch") { clearInterval(fetchT); st.opp.phase = "idle"; } st.opp.site = d.site; st.opp.err = ""; paintList(); return $(`[data-site="${d.site}"]`).focus(); }
  if (d.fold) { st.fold[d.fold] = !st.fold[d.fold]; paintList(); return $(`[data-fold="${d.fold}"]`).focus(); }
  if (d.jump) { st.fold[d.jump] = false; paintList(); const s = $(`[data-sec="${d.jump}"]`); s?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return s?.querySelector(".thumb")?.focus({ preventScroll: true }); }
  if (d.games) { const id = d.games; st.open.has(id) ? st.open.delete(id) : st.open.add(id); st.sel[st.view] = id; paintList(); paintBoard(); return $(`[data-games="${id}"]`).focus(); }
  if (d.show) { const [id, i] = d.show.split(":"); st.shown[id] = +i; st.sel[st.view] = id; paintList(); paintBoard(); return $(`[data-show="${d.show}"]`).focus(); }
  if (t.matches("a")) return; // real links navigate
  if (d.it) select(d.it, true);
});
main.addEventListener("input", (e) => { if (e.target.id === "pp-user") st.opp.draft = e.target.value; });
main.addEventListener("submit", (e) => { e.preventDefault(); lookUp($("#pp-user").value); });
document.addEventListener("change", (e) => {
  const k = e.target.dataset?.cond; if (!k) return;
  e.target.checked ? st.on.add(k) : st.on.delete(k);
  if (k === "opp") syncOpp();
  paint(); document.querySelector(`[data-cond=${k}]`).focus();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && st.conds && proto.contains(document.activeElement)) { st.conds = false; paintProto(); proto.querySelector('[data-act="conds"]').focus(); return; }
  const it = e.target.matches?.(".thumb[data-it]") && e.target;
  // rows: one tab stop (the selected row's thumbnail); arrows, Home and End move the selection
  if (it) {
    const rows = [...main.querySelectorAll(".pp-sec:not(.fold) .thumb[data-it]")], i = rows.indexOf(it);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]; select(n.dataset.it, true); $(`.pp-it[data-it="${n.dataset.it}"]`)?.scrollIntoView({ block: "nearest" }); }
    if (e.key === "Home" || e.key === "End") { e.preventDefault(); const n = rows[e.key === "Home" ? 0 : rows.length - 1]; select(n.dataset.it, true); }
  }
  // tabs and radio groups: arrow keys
  const grp = e.target.closest?.('[role="tablist"],[role="radiogroup"]');
  if (grp && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
    const bs = [...grp.querySelectorAll("button")], i = bs.indexOf(e.target), n = bs[(i + (e.key === "ArrowRight" ? 1 : -1) + bs.length) % bs.length];
    e.preventDefault(); n.click();
  }
});
addEventListener("resize", () => pop && closePop());

paint();
const sec = Q.get("section");
if (sec) requestAnimationFrame(() => $(`[data-sec="${CSS.escape(sec)}"]`)?.scrollIntoView({ block: "start" }));
if (Q.get("item")) requestAnimationFrame(() => $(`.pp-it[data-it="${CSS.escape(Q.get("item"))}"]`)?.scrollIntoView({ block: "nearest" }));
})();
