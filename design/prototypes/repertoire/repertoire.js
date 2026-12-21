// Repertoire prototype: the list (your repertoires by colour), Study (board, chapter tree, choices,
// explorer with your games, Maia and the health check, notes, staged new moves) and Practice (sets,
// progress, and a session on the board). Data: data.js; chess rules: chess.js.
// Query params:
//   view=list|study|practice|session
//   Study: rep=white|london|caro · ch=<chapter id> · line=e4.c6.d4 (moves from the start) or pos=<FEN>
//          (any repertoire position) · stage=<SAN> (staged at that position) · from=prep|forgot|unprepared
//          (the From your games banner) · panel=moves|chapters|explorer
//   Practice: mode=review|learn|rehearse|weak|early starts that session (pos=<FEN> narrows weak spots to
//          that position; line=<moves> rehearses) · session=… is the same as mode
//   new=blank|fen|game|import (also create=start|fen|game|pgn) opens New repertoire or Import PGN
(() => {
const { ic } = SHELL;
const C = window.CHESS, D = window.REP_DATA;
Object.assign(SHELL.ICONS, {
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  "triangle-alert": '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>',
  "arrow-up-down": '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
  "chevrons-left": '<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>',
  "chevrons-right": '<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  "trash-2": '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
  archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  "skip-forward": '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/>',
  "rotate-ccw": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  crosshair: '<circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/>',
  "file-up": '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 12v6"/><path d="m15 15-3-3-3 3"/>',
  "folder-open": '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
  "layout-grid": '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  "circle-x": '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  "list-tree": '<path d="M21 12h-8"/><path d="M21 6H8"/><path d="M21 18h-8"/><path d="M3 6v4c0 1.1.9 2 2 2h3"/><path d="M3 10v6c0 1.1.9 2 2 2h3"/>',
});
const P = "../home/pieces/";
const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const hash = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const fmt = (n) => n.toLocaleString("en");
// a position: placement, side to move and castling (en passant squares differ between FEN writers)
const key = (fen) => fen.split(" ").slice(0, 3).join(" ");
const fig = (c) => `<img class="fig" src="${P}w${c}.svg" alt="${{ K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight" }[c]} ">`;
const sanHTML = (san) => { let s = san, lead = ""; if (/^[KQRBN]/.test(s)) { lead = fig(s[0]); s = s.slice(1); } return lead + s.replace(/=([QRBN])/, (_, p) => "=" + fig(p)); };
// "4…e6" / "5.Be2": a move with its number
const mvTxt = (n) => `${Math.ceil(n.ply / 2)}${n.ply % 2 ? "." : "…"}${n.san}`;
const mvHTML = (n) => `${Math.ceil(n.ply / 2)}${n.ply % 2 ? "." : "…"}${sanHTML(n.san)}`;

/* ---------- repertoire trees ---------- */
let seq = 0;
const allReps = () => [...D.reps, ...D.archived];
const repById = (id) => allReps().find((r) => r.id === id);
function build(rep) {
  rep.chapters.forEach((ch) => {
    ch.kind = ch.kind || "opening"; ch.enabled = ch.enabled !== false;
    ch.root = { id: "n" + seq++, san: null, fen: ch.fen || C.START, ply: 0, kids: [], parent: null, ch };
    if (ch.pgn) C.parsePGN(ch.pgn, ch.root);
    (function walk(n) { n.kids.forEach((k) => { k.id = "n" + seq++; k.ch = ch; k.parent = n; k.mine = (k.ply % 2 ? "w" : "b") === rep.color; walk(k); }); })(ch.root);
  });
  (rep.flags || []).forEach((f) => { const n = nodeAt(rep.chapters.find((c) => c.id === f.ch), f.path); if (n) { f.node = n; n.flag = f; } });
}
function nodeAt(ch, path) {
  let n = ch.root;
  for (const s of (path || "").split(/[ .]/).filter(Boolean)) { const k = n.kids.find((x) => C.bare(x.san) === C.bare(s)); if (!k) return n; n = k; }
  return n;
}
const pathOf = (n) => { const out = []; for (let x = n; x && x.san; x = x.parent) out.unshift(x); return out; };
// the first repertoire position with this FEN (Prep links by position); a repertoire of colour pref first
function nodeByFen(fen, pref) {
  const k = key(fen);
  for (const r of [...D.reps].sort((a, b) => (b.color === pref) - (a.color === pref))) for (const c of r.chapters) { let hit = null; (function w(n) { if (hit) return; if (key(n.fen) === k) hit = n; n.kids.forEach(w); })(c.root); if (hit) return { rep: r, ch: c, node: hit }; }
  return null;
}
allReps().forEach(build);
// every move of a repertoire from a position, across its chapters (decisions are per position)
function movesAt(rep, fen) {
  const out = new Map(), k = key(fen);
  rep.chapters.forEach((ch) => (function walk(n) { if (key(n.fen) === k) n.kids.filter((x) => !x.staged).forEach((x) => { const m = out.get(C.bare(x.san)) || { san: x.san, node: x, chs: [], pref: false, so: !!x.so, flag: x.flag }; m.chs.push(ch.title); if (n.kids[0] === x) m.pref = true; out.set(C.bare(x.san), m); }); n.kids.forEach(walk); })(ch.root));
  return [...out.values()];
}

/* ---------- state ---------- */
const CONDS = [
  ["reps", "Has repertoires"], ["due", "Positions due"], ["gaps", "Health flags (gaps)"], ["weak", "Weak spots from your games"],
  ["games", "Your games reach these positions"], ["maia", "Maia 3 installed"], ["archived", "Some archived"], ["limit", "Daily new limit reached"],
  ["staged", "Unsaved new moves (Study)"], ["banner", "Opened from Prep (Study)"], ["loading", "Loading"], ["error", "Couldn't load"], ["offline", "Offline"],
];
const PRESETS = {
  all: ["reps", "due", "gaps", "weak", "games", "maia", "archived"],
  quiet: ["reps", "games", "maia"],
  gaps: ["reps", "gaps", "games", "maia"],
  first: ["maia"],
  offline: ["reps", "due", "games", "maia", "offline"],
};
// URL parameters are untrusted: keep only known ids, FEN-shaped positions and legal SAN moves
const Q0 = new URLSearchParams(location.search), Q = new URLSearchParams();
{
  const one = (k, ok) => { const v = Q0.get(k); if (v != null && ok(v)) Q.set(k, v); };
  const among = (...xs) => (v) => xs.includes(v);
  one("view", among("list", "study", "practice", "session"));
  one("rep", (v) => allReps().some((r) => r.id === v));
  one("ch", (v) => allReps().some((r) => r.chapters.some((c) => c.id === v)));
  one("panel", among("moves", "chapters", "explorer"));
  one("from", among("prep", "forgot", "unprepared"));
  one("mode", among("review", "learn", "early", "rehearse", "weak"));
  one("session", among("review", "learn", "early", "rehearse", "weak"));
  one("new", among("blank", "start", "fen", "game", "import", "pgn"));
  one("create", among("blank", "start", "fen", "game", "import", "pgn"));
  one("stage", (v) => /^([a-h][1-8][a-h][1-8][qrbn]?|[KQRBNa-h1-8xO=+#-]{2,7})$/.test(v));
  one("pos", (v) => /^[pnbrqkPNBRQK1-8]+(\/[pnbrqkPNBRQK1-8]+){7} [wb] (-|[KQkq]{1,4}) (-|[a-h][36])( \d{1,3} \d{1,4})?$/.test(v.trim()));
  // a line: SAN moves played legally from the start, cut at the first one that isn't
  const ln = Q0.get("line");
  if (ln) {
    let pos = C.parse(C.START); const ok = [];
    for (const t of ln.split(/[ .]/).map((x) => x.replace(/^\d+\.*/, "")).filter(Boolean)) {
      if (!/^[KQRBNa-h1-8xO=+#-]{2,7}$/.test(t)) break;
      const mv = C.resolve(pos, t); if (!mv) break;
      ok.push(C.san(pos, mv[0], mv[1])); pos = C.apply(pos, mv[0], mv[1]);
    }
    if (ok.length) Q.set("line", ok.join(" "));
  }
}
const st = {
  view: ["list", "study", "practice", "session"].includes(Q.get("view")) ? Q.get("view") : "list",
  on: new Set(PRESETS.all), conds: false,
  exp: new Set(["white"]), q: "", showArch: false,
  study: null,        // { rep, ch, node, panel, from }
  staged: [], undo: [], redo: [],
  flip: false, fold: { choices: false, note: false, games: false, maia: false, health: false },
  healthAll: false, maiaR: "1600–1800", arrows: store.get("rep-arrows", "1") === "1",
  sess: null,
  settings: { perDay: "10", show: true, sounds: true },
  bsel: null, cursor: null, kb: false,
};
const on = (k) => st.on.has(k);
const reps = () => on("reps") ? D.reps : D.reps.filter((r) => r.created);
const dueOf = (r) => (on("due") ? r.due : 0);
const chDue = (c) => (on("due") ? c.due : 0);
const totalDue = () => reps().reduce((s, r) => s + dueOf(r), 0);
const flagsOf = (r) => (on("gaps") ? (r.flags || []).filter((f) => f.node) : []);

/* ---------- page ---------- */
const main = document.querySelector("main.rep");
main.innerHTML = `<div class="hbar"><div class="tabs" role="tablist" aria-label="Repertoire"></div><div class="tools"></div></div><div class="offl" hidden>${ic("cloud-off", 14)}<span class="tx"><b>Offline.</b> Changes are saved on this device and sync when you're back. Weak spots are from your last sync.</span><span data-loader="sweep" data-size="xs" data-label="Waiting for a connection" data-key="rep-offline"></span></div><div class="body" id="rep-body" role="tabpanel"></div><div class="rmsg" role="status" aria-live="polite"></div><div class="sr" aria-live="polite" id="rep-live"></div><span class="sr" id="tab-close-hint">Press Delete to close.</span>`;
const $ = (s) => main.querySelector(s);
const body = $(".body");
// the shell's sample background job isn't Repertoire's
document.querySelector(".tb .job")?.setAttribute("hidden", "");
let msgT;
const say = (t) => { const m = $(".rmsg"); m.textContent = t; m.classList.add("on"); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove("on"), 2600); };
const live = (t) => { $("#rep-live").textContent = t; };
const missing = (title, icon = "settings", sub = "Not in the prototype yet.") => SHELL.toast({ id: "m" + Date.now(), icon, title, sub, acts: [] });
// repaints replace the controls: put focus back on the same logical control (by its data key), or on a fallback
const FKEYS = ["goto", "act2", "fold", "panel2", "stage", "flag", "flagfix", "cmenu", "sibs", "chopen", "chmenu", "hint", "drop", "nav", "start", "exp", "study", "more", "pmore", "view", "q"];
const SCOPES = ".strip,.tree,.chc,.nmv,.xp,.chl,.ptabs,.chrow,.tools,.tabs,.bbar,.hints,.sfoot,.fb,.notice";
function focusKey() {
  const a = document.activeElement;
  if (!a || a === document.body || !main.contains(a)) return null;
  if (a.id) return { sel: "#" + CSS.escape(a.id) };
  if (a.matches("[data-board]")) return { sel: "[data-board]" };
  const k = FKEYS.find((x) => a.dataset?.[x] !== undefined); if (!k) return null;
  const sc = a.closest(SCOPES);
  return { sel: `[data-${k}="${CSS.escape(a.dataset[k])}"]`, scope: sc ? "." + sc.classList[0] : null };
}
function keepFocus(fn, fallback) {
  const k = focusKey(); fn();
  if (!k) return;
  const a = document.activeElement; if (a && a !== document.body && a.isConnected) return;
  const el = ((k.scope && main.querySelector(k.scope)) || main).querySelector(k.sel) || main.querySelector(k.sel);
  (el && !el.disabled ? el : fallback?.())?.focus();
}

/* ---------- tab bar ---------- */
function paintBar() { keepFocus(paintBar0); }
function paintBar0() {
  const tabs = [["list", "Repertoires", reps().length || ""], ["practice", "Practice", totalDue() || ""]];
  let h = tabs.map(([v, t, n]) => `<button type="button" class="tab" role="tab" id="tab-${v}" aria-controls="rep-body" aria-selected="${st.view === v}" tabindex="${st.view === v ? 0 : -1}" data-view="${v}">${t}${n !== "" && !on("loading") ? `<span class="ct">${n}${v === "practice" ? `<span class="sr"> due</span>` : ""}</span>` : ""}</button>`).join("");
  if (st.study || st.sess) h += `<span class="tsep" aria-hidden="true"></span>`;
  // open documents are real tabs (Enter/Space open them); the × is a pointer target, Delete closes from the keyboard
  if (st.study) { const r = st.study.rep; h += `<button type="button" class="tab doc" role="tab" id="tab-study" aria-controls="rep-body" aria-selected="${st.view === "study"}" tabindex="${st.view === "study" ? 0 : -1}" data-view="study" data-closable="study" aria-keyshortcuts="Delete" aria-describedby="tab-close-hint" title="Study ${esc(r.name)}"><span class="dotc ${r.color}" aria-hidden="true"></span><span>${esc(r.name)}</span><span class="x" data-close="study" aria-hidden="true" title="Close">${ic("x", 14)}</span></button>`; }
  if (st.sess) { const s = st.sess; h += `<button type="button" class="tab doc" role="tab" id="tab-session" aria-controls="rep-body" aria-selected="${st.view === "session"}" tabindex="${st.view === "session" ? 0 : -1}" data-view="session" data-closable="session" aria-keyshortcuts="Delete" aria-describedby="tab-close-hint">${ic("graduation-cap", 14)}<span>${s.def.title}</span><span class="x" data-close="session" aria-hidden="true" title="End session">${ic("x", 14)}</span></button>`; }
  $(".tabs").innerHTML = h;
  body.setAttribute("aria-labelledby", "tab-" + st.view);
  const T = $(".tools");
  const cog = (label) => `<button type="button" class="ib" data-act2="${label === "Practice settings" ? "psettings" : "rsettings"}" aria-label="${label}" title="${label}">${ic("settings")}</button>`;
  if (st.view === "list") {
    T.innerHTML = !reps().length || on("loading") || on("error") ? "" :
      `<label class="search">${ic("search", 14)}<span class="sr">Search repertoires</span><input type="search" data-q placeholder="Search repertoires" value="${esc(st.q)}"></label>`
      + (on("archived") || st.showArch ? `<button type="button" class="btn ghost tgb" data-act2="arch" aria-pressed="${st.showArch}">${ic("archive", 14)}Archived</button>` : "")
      + `<button type="button" class="btn" data-act2="new" aria-haspopup="menu">${ic("plus", 14)}New${ic("chevron-down", 14)}</button>`;
  } else if (st.view === "practice") {
    T.innerHTML = `<button type="button" class="ib" data-act2="how" aria-label="How it works" title="How it works">${ic("circle-help")}</button>${cog("Practice settings")}`;
  } else if (st.view === "study") {
    T.innerHTML = `<button type="button" class="ib" data-act2="undo" aria-label="Undo" title="Undo ⌘Z"${st.undo.length ? "" : " disabled"}>${ic("undo")}</button><button type="button" class="ib" data-act2="redo" aria-label="Redo" title="Redo ⇧⌘Z"${st.redo.length ? "" : " disabled"}>${ic("redo")}</button><button type="button" class="ib" data-act2="export" aria-label="Export PGN" title="Export PGN">${ic("download")}</button><button type="button" class="btn" data-act2="practise-ch" title="Due positions first, then new ones">${ic("graduation-cap", 14)}Practise</button>${cog("Repertoire settings")}`;
  } else {
    T.innerHTML = cog("Practice settings");
  }
}

/* ---------- list ---------- */
function learnedCell(r) {
  const L = r.mastered + r.learning, pct = r.total ? Math.round((L / r.total) * 100) : 0;
  return `<div class="lrn" role="cell"><span class="bar1" aria-hidden="true"><i style="width:${Math.max(pct, L ? 2 : 0)}%"></i></span><span class="t">${fmt(L)} of ${fmt(r.total)}</span></div>`;
}
function families(chs) {
  const g = new Map();
  chs.forEach((c) => { const f = c.opening.split(":")[0]; if (!g.has(f)) g.set(f, []); g.get(f).push(c); });
  return [...g.entries()];
}
const sessFor = (r, d) => (d ? "review" : r.id === "caro" ? "learn" : "rehearse");
function chapterRows(r) {
  return `<div class="chs" role="row"><div role="cell" aria-label="${esc(r.name)} chapters">${families(r.chapters).map(([f, cs]) => `<div class="fam">${esc(f)} · ${cs.length} chapter${cs.length > 1 ? "s" : ""}</div>` + cs.map((c) => {
    const v = c.opening.split(":")[1]?.trim() || "";
    const d = chDue(c);
    return `<div class="cr"><span class="ct1"><button type="button" class="ctl" data-study="${r.id}" data-ch="${c.id}" title="Open ${esc(c.title)} in Study">${esc(c.title)}</button><span class="bdg eco" title="${esc(c.opening)}">${c.eco}</span>${v && !v.toLowerCase().startsWith(c.title.toLowerCase()) ? `<span class="var">${esc(v)}</span>` : ""}${c.kind === "reference" ? `<span class="bdg">Reference</span>` : ""}</span><span class="cnt">${c.moves} moves${d ? ` · <b>${d} due</b>` : ""}</span><span class="ra">${c.kind === "reference" ? "" : `<button type="button" class="btn sm" data-start="${sessFor(r, d)}" data-rep="${r.id}" data-ch="${c.id}" aria-label="Practise ${esc(c.title)}">Practise</button>`}</span></div>`;
  }).join("")).join("")}</div></div>`;
}
function repRow(r) {
  const open = st.exp.has(r.id), due = dueOf(r), flags = flagsOf(r).length;
  return `<div class="tr${r.archived ? " arch" : ""}" role="row">
    <span role="cell"><button type="button" class="fold-b" data-exp="${r.id}" aria-expanded="${open}" aria-label="${open ? "Hide" : "Show"} chapters of ${esc(r.name)}">${ic("chevron-down")}</button></span>
    <span class="nmc" role="cell"><button type="button" class="nm" data-study="${r.id}" title="Open ${esc(r.name)} in Study">${esc(r.name)}</button>${r.archived ? `<span class="bdg">Archived</span>` : ""}${flags ? `<button type="button" class="bdg warn" data-study="${r.id}" data-panel="explorer" title="Open the health check">${ic("triangle-alert", 12)}${flags} to fix</button>` : ""}</span>
    <span class="num c-ch" role="cell">${r.chapters.length}</span>
    ${learnedCell(r)}
    <span class="when c-when" role="cell">${r.last}</span>
    <span class="ra" role="cell">${r.archived ? `<button type="button" class="btn sm" data-act2="unarchive" data-rep="${r.id}">Restore</button>` : `<button type="button" class="btn${due ? "" : " ghost"}" data-start="${sessFor(r, due)}" data-rep="${r.id}" aria-label="Practise ${esc(r.name)}${due ? `, ${due} due` : ""}">${ic("graduation-cap", 14)}Practise${due ? `<span class="pill">${due}</span>` : ""}</button>`}<button type="button" class="ib" data-more="${r.id}" aria-haspopup="menu" aria-label="More for ${esc(r.name)}">${ic("ellipsis")}</button></span>
  </div>${open ? chapterRows(r) : ""}`;
}
function paintList() {
  if (on("loading")) {
    body.innerHTML = `<div class="scroll ldg" aria-busy="true"><span role="status" data-loader="sweep" data-label="Loading your repertoires" data-key="rep-load"></span></div>`;
    return;
  }
  if (on("error")) {
    body.innerHTML = `<div class="scroll"><div class="notice warn">${ic("triangle-alert")}<div class="tx"><p><b>Couldn't load your repertoires.</b> The local database didn't answer. Your repertoires are still on this device.</p><div class="ra"><button type="button" class="btn" data-act2="retry">${ic("refresh-cw", 14)}Try again</button></div></div></div></div>`;
    return;
  }
  const list = reps();
  if (!list.length) {
    body.innerHTML = `<div class="scroll"><div class="fr" data-pattern="backdrop"><div class="card"><h2>No repertoires yet</h2><p>A repertoire is the moves you play and the replies you prepare for, one colour at a time. Build one on the board, or import a PGN such as a Lichess study.</p><div class="ra"><button type="button" class="btn pri" data-create="start">${ic("plus", 14)}New repertoire</button><button type="button" class="btn" data-create="pgn">${ic("file-up", 14)}Import PGN</button><button type="button" class="btn" data-create="game">${ic("swords", 14)}From a game</button></div></div></div></div>`;
    return;
  }
  const q = st.q.trim().toLowerCase();
  const pool = [...list, ...(st.showArch ? D.archived : [])].filter((r) => !q || r.name.toLowerCase().includes(q) || r.chapters.some((c) => (c.title + " " + c.opening).toLowerCase().includes(q)));
  const grp = (c, label) => { const rs = pool.filter((r) => r.color === c); return rs.length ? `<div class="grp-r" role="row"><span class="dotc ${c}" aria-hidden="true"></span><span role="rowheader">${label}<span class="sr">, ${rs.length}</span></span><span class="n" aria-hidden="true">${rs.length}</span></div>${rs.map(repRow).join("")}` : ""; };
  body.innerHTML = `<div class="scroll"><div class="tbl" role="table" aria-label="Your repertoires">
    <div class="tr th" role="row"><span></span><span role="columnheader">Repertoire</span><span class="num c-ch" role="columnheader">Chapters</span><span role="columnheader">Learned</span><span class="c-when" role="columnheader">Last studied</span><span></span></div>
    ${grp("w", "White")}${grp("b", "Black")}${pool.length ? "" : `<div class="nomatch">No repertoire or chapter matches “${esc(st.q)}”.</div>`}</div></div>`;
}

/* ---------- practice home ---------- */
function setRow(s) {
  const lim = on("limit");
  let primary;
  if (s.due) primary = `<button type="button" class="btn${s.top ? " pri" : ""}" data-start="review" data-rep="${s.rep}">Review<span class="pill">${s.due}</span></button>`;
  else if (s.learning) primary = `<button type="button" class="btn" data-start="early" data-rep="${s.rep}" title="Today's learning moves without waiting for them to fall due." aria-label="Practise early, ${s.learning} learning">Practise early<span class="pill">${s.learning}</span></button>`;
  else primary = `<span class="quiet">Nothing due. Next review tomorrow</span>`;
  const learn = s.fresh ? `<button type="button" class="btn" data-start="learn" data-rep="${s.rep}" title="${lim ? "Daily limit reached, 10 of 10" : "Moves of yours you haven't practised yet."}"${lim ? " disabled" : ""}>Learn new</button>` : "";
  const more = s.id ? `<button type="button" class="ib" data-pmore="${s.id}" aria-haspopup="menu" aria-label="More for ${esc(s.name)}">${ic("ellipsis")}</button>` : `<span style="width:28px;flex:none"></span>`;
  return `<div class="tr" role="row"><span class="sn" role="cell">${s.dot ? `<span class="dotc ${s.dot}" aria-hidden="true"></span>` : ""}<span class="tx"><b>${esc(s.name)}</b><span>${s.sub}</span></span></span><span class="num${s.due ? "" : " zero"}" role="cell">${fmt(s.due)}</span><span class="num${s.fresh ? "" : " zero"}" role="cell">${fmt(s.fresh)}</span><span class="num${s.learning ? "" : " zero"}" role="cell">${fmt(s.learning)}</span><span class="ra" role="cell">${primary}${learn}${more}</span></div>`;
}
function paintPractice() {
  const list = reps();
  if (on("loading")) { body.innerHTML = `<div class="scroll ldg" aria-busy="true"><span role="status" data-loader="sweep" data-label="Loading your practice" data-key="rep-load"></span></div>`; return; }
  if (on("error")) { body.innerHTML = `<div class="scroll"><div class="notice warn">${ic("triangle-alert")}<div class="tx"><p><b>Couldn't load your practice.</b> The local database didn't answer.</p><div class="ra"><button type="button" class="btn" data-act2="retry">${ic("refresh-cw", 14)}Try again</button></div></div></div></div>`; return; }
  if (!list.length) { body.innerHTML = `<div class="scroll"><div class="fr" data-pattern="backdrop"><div class="card"><h2>Nothing to practise yet</h2><p>Practice asks the moves of your repertoires, each on its own schedule. Make a repertoire first.</p><div class="ra"><button type="button" class="btn pri" data-create="start">${ic("plus", 14)}New repertoire</button><button type="button" class="btn" data-create="pgn">${ic("file-up", 14)}Import PGN</button></div></div></div></div>`; return; }
  const fresh = (r) => r.total - r.mastered - r.learning;
  const sum = (rs, f) => rs.reduce((s, r) => s + f(r), 0);
  const W = list.filter((r) => r.color === "w"), B = list.filter((r) => r.color === "b");
  const n = (k) => `${k} repertoire${k > 1 ? "s" : ""}`;
  const set = (name, rs, extra) => ({ name, rep: rs[0]?.id, due: sum(rs, dueOf), fresh: sum(rs, fresh), learning: sum(rs, (r) => r.learning), ...extra });
  const sets = [set("Everything", list, { sub: `${n(list.length)} · ${fmt(sum(list, (r) => r.total))} moves`, top: true })];
  if (W.length) sets.push(set("All White", W, { sub: `${n(W.length)} · ${fmt(sum(W, (r) => r.total))} moves`, dot: "w" }));
  if (B.length) sets.push(set("All Black", B, { sub: `${n(B.length)} · ${fmt(sum(B, (r) => r.total))} moves`, dot: "b" }));
  list.forEach((r) => sets.push(set(r.name, [r], { id: r.id, sub: `${r.chapters.length} chapters · ${fmt(r.total)} moves`, dot: r.color })));
  const mrow = (label, rs, dot) => { if (!rs.length) return ""; const T = sum(rs, (r) => r.total) || 1, M = sum(rs, (r) => r.mastered), L = sum(rs, (r) => r.learning), N = sum(rs, (r) => r.total) - M - L;
    return `<dt><span class="dotc ${dot}" aria-hidden="true"></span>${label}</dt><dd><span class="bar3" role="img" aria-label="${label}: ${M} mastered, ${L} learning, ${N} new"><i class="m" style="width:${(M / T) * 100}%"></i><i class="l" style="width:${(L / T) * 100}%"></i></span><span class="mlg"><b>${fmt(M + L)} of ${fmt(sum(rs, (r) => r.total))} learned</b> · ${fmt(M)} mastered · ${fmt(L)} learning · ${fmt(N)} new</span></dd>`; };
  // nothing due anywhere: the engraved knight says so before the sets
  const clear = totalDue() ? "" : `<div class="clear"><span data-pattern="engraving" aria-hidden="true"></span><div class="tx"><h2>Nothing due today</h2><p>Next review tomorrow. Learn new moves, or practise today's learning moves early.</p></div></div>`;
  body.innerHTML = `<div class="scroll">
    ${clear}${on("weak") ? `<div class="notice warn weak">${ic("crosshair")}<div class="tx"><p><b>Weak spots from your games:</b> 12 positions where you left your repertoire. Each session asks the 3 you meet most.</p><div class="ra"><button type="button" class="btn pri" data-start="weak" data-rep="caro">Practise weak spots</button><a class="btn" href="../prep/">See the report</a></div></div></div>` : ""}
    <section class="psec" aria-labelledby="h-sets"><div class="sh flat"><h2 id="h-sets">Practice sets</h2></div>
      <div class="tbl sets" role="table" aria-labelledby="h-sets"><div class="tr th" role="row"><span role="columnheader">Set</span><span class="num" role="columnheader">Due</span><span class="num" role="columnheader">New</span><span class="num" role="columnheader">Learning</span><span></span></div>${sets.map(setRow).join("")}</div>
    </section>
    <section class="psec" aria-labelledby="h-prog"><div class="sh flat"><h2 id="h-prog">Progress</h2></div>
      <dl class="mast">${mrow("White", W, "w")}${mrow("Black", B, "b")}</dl>
      <div class="legend" aria-hidden="true"><span><i class="m"></i>Mastered: next review 21 or more days away</span><span><i class="l"></i>Learning</span><span><i class="n"></i>New</span></div>
      <div class="sh flat"><h2 id="h-perf" style="font-size:var(--text-sm)">Perfect lines</h2></div>
      <div class="perf" role="list" aria-labelledby="h-perf">${list.map((r) => `<span class="pn" role="listitem"><span class="dotc ${r.color}" aria-hidden="true"></span>${esc(r.name)}<span class="sr">: ${r.perfect[0]} of ${r.perfect[1]} lines</span></span><span class="bar1" aria-hidden="true"><i style="width:${r.perfect[1] ? (r.perfect[0] / r.perfect[1]) * 100 : 0}%"></i></span><span class="pc" aria-hidden="true">${r.perfect[0]} of ${r.perfect[1]} lines</span>`).join("")}</div>
    </section></div>`;
}

/* ---------- board ---------- */
const FILES = "abcdefgh";
const xy = (s, flip) => { const x = FILES.indexOf(s[0]) + 0.5, y = 8 - +s[1] + 0.5; return flip ? [8 - x, 8 - y] : [x, y]; };
function arrow(a, b, col, flip, dash) {
  const [x1, y1] = xy(a, flip), [x2, y2] = xy(b, flip), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  const tx = x2 - ux * 0.1, ty = y2 - uy * 0.1, hl = 0.42, hw = 0.23, bx = tx - ux * hl, by = ty - uy * hl, px = -uy, py = ux;
  return `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${col}" stroke-width=".17" stroke-linecap="round"${dash ? ' stroke-dasharray=".3 .22"' : ""}/><polygon points="${tx},${ty} ${bx + px * hw},${by + py * hw} ${bx - px * hw},${by - py * hw}" fill="${col}"/>`;
}
const PN = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
// ctx: { fen, flip, lm:[from,to], arrows:[[from,to,colour,dashed]], hint:square, side: the colour that may move, locked }
function boardHTML(ctx) {
  const pos = C.parse(ctx.fen), tg = st.bsel ? C.legal(pos, C.idx(st.bsel)).map(C.sqn) : [];
  let cells = "";
  for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
    const r = ctx.flip ? 7 - vr : vr, f = ctx.flip ? 7 - vf : vf, s = FILES[f] + (8 - r), p = pos.b[r * 8 + f];
    const cls = ["q", (r + f) % 2 ? "d" : "l"];
    if (ctx.lm && ctx.lm.includes(s)) cls.push("lm");
    if (st.bsel === s) cls.push("sel");
    if (ctx.hint === s) cls.push("hint");
    if (tg.includes(s)) cls.push("tg", p ? "cap" : "");
    if (st.cursor === s) cls.push("cur");
    cells += `<div class="${cls.join(" ")}" data-sq="${s}">${p ? `<img src="${P}${p === p.toUpperCase() ? "w" : "b"}${p.toUpperCase()}.svg" alt="">` : ""}${vf === 0 ? `<span class="cr0">${8 - r}</span>` : ""}${vr === 7 ? `<span class="cf0">${FILES[f]}</span>` : ""}</div>`;
  }
  const svg = (ctx.arrows || []).map(([a, b, c, d]) => arrow(a, b, c, ctx.flip, d)).join("");
  const turn = pos.turn === "w" ? "White" : "Black";
  return `<div class="bd${st.kb ? " kb" : ""}" tabindex="0" data-board role="application" aria-roledescription="chess board" aria-label="Board, ${turn} to move. Arrow keys move between squares, Enter picks up and drops a piece, F flips the board.">${cells}<svg viewBox="0 0 8 8" aria-hidden="true">${svg}</svg></div>`;
}
let boardCtx = null;
function paintBoard() {
  const host = $(".bdhost"); if (!host) return;
  boardCtx = st.view === "study" ? studyBoard() : sessBoard();
  const had = document.activeElement?.closest?.("[data-board]");
  host.innerHTML = boardHTML(boardCtx);
  if (had) host.querySelector("[data-board]").focus();
}
function tryMove(from, to) {
  const pos = C.parse(boardCtx.fen);
  if (!C.legal(pos, C.idx(from)).map(C.sqn).includes(to)) return false;
  st.bsel = null;
  const san = C.san(pos, C.idx(from), C.idx(to));
  if (st.view === "study") studyMove(from, to, san); else sessMove(from, to, san);
  return true;
}
function pick(sq) {
  if (!boardCtx || boardCtx.locked) return;
  const pos = C.parse(boardCtx.fen), p = pos.b[C.idx(sq)];
  if (st.bsel && st.bsel !== sq && tryMove(st.bsel, sq)) return;
  if (p && C.colOf(p) === pos.turn && (!boardCtx.side || boardCtx.side === pos.turn)) { st.bsel = st.bsel === sq ? null : sq; live(st.bsel ? `${sq}, ${C.colOf(p) === "w" ? "white" : "black"} ${PN[p.toLowerCase()]} picked up` : "Put back"); }
  else st.bsel = null;
  paintBoard();
}
let dragFrom = null;
main.addEventListener("pointerdown", (e) => {
  const q = e.target.closest("[data-board] .q"); if (!q || e.button !== 0) return;
  st.kb = false;
  const had = st.bsel; dragFrom = null;
  pick(q.dataset.sq);
  // the square was repainted under the pointer: keep the board focused so the arrow keys work after a click
  main.querySelector("[data-board]")?.focus({ preventScroll: true });
  if (st.bsel && st.bsel !== had) dragFrom = q.dataset.sq;
});
addEventListener("pointerup", (e) => {
  if (!dragFrom) return;
  const q = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("[data-board] .q"), from = dragFrom; dragFrom = null;
  if (q && q.dataset.sq !== from && st.bsel === from) tryMove(from, q.dataset.sq);
});
main.addEventListener("keydown", (e) => {
  const b = e.target.closest?.("[data-board]"); if (!b || !boardCtx) return;
  const dirs = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  if (dirs[e.key]) {
    e.preventDefault(); e.stopPropagation(); st.kb = true;
    const flip = boardCtx.flip, cur = st.cursor || (flip ? "e7" : "e2");
    let [df, dr] = dirs[e.key]; if (flip) { df = -df; dr = -dr; }
    const f = Math.max(0, Math.min(7, FILES.indexOf(cur[0]) + df)), r = Math.max(1, Math.min(8, +cur[1] + dr));
    st.cursor = FILES[f] + r;
    const p = C.parse(boardCtx.fen).b[C.idx(st.cursor)];
    live(`${st.cursor}${p ? `, ${C.colOf(p) === "w" ? "white" : "black"} ${PN[p.toLowerCase()]}` : ""}`);
    return paintBoard();
  }
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); st.kb = true; if (!st.cursor) st.cursor = boardCtx.flip ? "e7" : "e2"; return pick(st.cursor); }
  if (e.key === "Escape" && st.bsel) { e.stopPropagation(); st.bsel = null; paintBoard(); }
});

/* ---------- board size: the board column never scrolls ---------- */
function fit() {
  const col = $(".bcol"); if (!col) return;
  const W = col.clientWidth - 40, H = col.clientHeight - 24 - 40;
  const bs = Math.max(200, Math.floor(Math.min(W, H) / 8) * 8);
  main.style.setProperty("--bs", bs + "px");
}
const ro = new ResizeObserver(() => requestAnimationFrame(fit)); ro.observe(body); ro.observe(main);
document.querySelector(".app").addEventListener("transitionend", (e) => { if (e.propertyName === "grid-template-columns") fit(); });

/* ---------- study ---------- */
function landing(rep, ch) { let n = ch.root; const to = rep.color === "w" ? 4 : 5; while (n.kids[0] && n.ply < to) n = n.kids[0]; return n; }
// opts: line (moves from the start) or node, panel, from (forgot | unprepared), stage (a SAN to stage)
function openStudy(repId, chId, opts = {}) {
  const rep = repById(repId); if (!rep) return;
  const go = () => {
    clearStaged();
    const ch = opts.node?.ch || rep.chapters.find((c) => c.id === chId) || rep.chapters[0];
    st.study = { rep, ch, node: opts.node || (opts.line ? nodeAt(ch, opts.line) : landing(rep, ch)), panel: opts.panel || "moves", from: opts.from || (on("banner") ? "forgot" : null) };
    if (opts.from === "unprepared") stageReply(opts.stage);
    st.study.fromNode = st.study.node;
    st.flip = rep.color === "b"; st.bsel = null;
    setView("study");
  };
  if (st.study && st.staged.length) return confirmDiscard(go);
  go();
}
function addStaged(parent, san, from, to) {
  const pos = C.parse(parent.fen), mv = from ? [C.idx(from), C.idx(to)] : C.resolve(pos, san);
  if (!mv) return parent;
  const k = { id: "s" + seq++, san: C.san(pos, mv[0], mv[1]), from: C.sqn(mv[0]), to: C.sqn(mv[1]), fen: C.fen(C.apply(pos, mv[0], mv[1])), ply: parent.ply + 1, kids: [], parent, ch: parent.ch, staged: true };
  k.mine = (k.ply % 2 ? "w" : "b") === st.study.rep.color;
  parent.kids.push(k); st.staged.push(k);
  return k;
}
function clearStaged() { st.staged.forEach((k) => { const p = k.parent; if (p) p.kids = p.kids.filter((x) => x !== k); }); st.staged = []; if (st.study) st.study.unprepared = null; }
function dropStaged(k) {
  // drops the move and what follows it
  const gone = new Set(); (function w(n) { gone.add(n); n.kids.forEach(w); })(k);
  k.parent.kids = k.parent.kids.filter((x) => x !== k);
  st.staged = st.staged.filter((x) => !gone.has(x));
  if (gone.has(st.study.node)) st.study.node = k.parent;
  if (gone.has(st.study.unprepared)) st.study.unprepared = null;
}
const unusedMoves = (n) => { const pos = C.parse(n.fen); return C.allMoves(pos).map(([f, t]) => C.san(pos, f, t)).filter((s) => !n.kids.some((k) => C.bare(k.san) === C.bare(s))); };
// Prep's unprepared reply: the opponent's move is staged at the position, and you play your answer
function stageReply(san) {
  const S = st.study, cands = unusedMoves(S.node);
  const have = /^[a-h][1-8][a-h][1-8]/.test(san || "") && S.node.kids.find((k) => k.from === san.slice(0, 2) && k.to === san.slice(2, 4));
  if (have) { S.node = have; S.from = null; return; }
  if (/^[a-h][1-8][a-h][1-8]/.test(san || "") && C.legal(C.parse(S.node.fen), C.idx(san.slice(0, 2))).map(C.sqn).includes(san.slice(2, 4))) { S.unprepared = addStaged(S.node, null, san.slice(0, 2), san.slice(2, 4)); S.node = S.unprepared; return; }
  const pick = (san && cands.find((s) => C.bare(s) === C.bare(san))) || ["Be3", "c4", "Nc3", "Bd3", "h4", "a3"].find((s) => cands.includes(s)) || cands[0];
  if (pick) { S.unprepared = addStaged(S.node, pick); S.node = S.unprepared; }
}
function stageSample() {
  const S = st.study; if (!S || st.staged.length) return;
  const cands = unusedMoves(S.node), pick = ["c5", "e6", "Nf6", "Nc3", "c4", "Nf3", "d4"].find((s) => cands.includes(s)) || cands[0];
  if (pick) S.node = addStaged(S.node, pick);
}
function studyMove(from, to, san) {
  const S = st.study, k = S.node.kids.find((x) => C.bare(x.san) === C.bare(san));
  S.node = k || addStaged(S.node, san, from, to);
  if (!k) live(`${mvTxt(S.node)} isn't in the chapter. Staged as a new move.`);
  paintStudy();
}
function studyBoard() {
  const S = st.study, n = S.node, arrows = [];
  if (st.arrows) n.kids.filter((k) => !k.staged && !k.so).forEach((k, i) => arrows.push([k.from, k.to, k.mine ? "var(--arrow-mine)" : "var(--arrow-theirs)", k.mine && i > 0]));
  return { fen: n.fen, flip: st.flip, lm: n.san ? [n.from, n.to] : null, arrows };
}
function goNode(n) { st.study.node = n; st.bsel = null; paintStudy(); }
function studyNav(where) {
  const S = st.study, n = S.node;
  if (where === "start") return goNode(S.ch.root);
  if (where === "prev") return n.parent && goNode(n.parent);
  if (where === "next") return n.kids[0] && goNode(n.kids[0]);
  if (where === "end") { let x = n; while (x.kids[0]) x = x.kids[0]; return goNode(x); }
}
function sentence(k) {
  const rep = st.study.rep, sibs = k.parent.kids.filter((x) => x !== k && !x.staged);
  if (k.mine) return sibs.length ? `${mvHTML(k)} becomes another move of yours here (you also play ${sibs.map(mvHTML).join(", ")}).` : `${mvHTML(k)} becomes your move here.`;
  const other = movesAt(rep, k.parent.fen).filter((m) => C.bare(m.san) === C.bare(k.san));
  if (other.length) return `Already in ${esc(other[0].chs[0])}: sidelines by transposition.`;
  return `${mvHTML(k)} is a reply you'll cover; play your answer to practise it.`;
}
function newMovesHTML() {
  if (!st.staged.length) return "";
  const first = st.staged[0], n = st.staged.length, prac = st.staged.filter((k) => k.mine).length;
  return `<section class="nmv" aria-label="New moves"><h3>${ic("plus", 14)}New moves</h3>
    <div class="chips">${st.staged.map((k) => `<span class="sc">${mvHTML(k)}<button type="button" class="ib" data-drop="${k.id}" aria-label="Drop ${mvTxt(k)} and what follows" title="Drop it and what follows">${ic("x", 14)}</button></span>`).join("")}</div>
    <p>${sentence(first)} ${prac ? `${prac} new practice move${prac > 1 ? "s" : ""}.` : "No new practice moves."}</p>
    <div class="ra"><button type="button" class="btn pri" data-act2="add" aria-haspopup="menu">Add ${n} move${n > 1 ? "s" : ""}${ic("chevron-down", 14)}</button>${prac ? `<button type="button" class="btn" data-act2="add-so">Add as study-only</button>` : ""}<button type="button" class="btn ghost" data-act2="discard">Discard</button></div></section>`;
}
function fromGamesHTML() {
  const S = st.study; if (!S.from) return "";
  // the banner belongs to the position Prep opened (or the staged reply)
  if (!S.unprepared && (S.node !== S.fromNode || C.parse(S.node.fen).turn !== S.rep.color)) return "";
  let text, acts;
  if (S.unprepared) { text = `From your games: opponents played <span class="mvx">${mvHTML(S.unprepared)}</span> here in 12 games. Your repertoire doesn't cover it yet; play your answer and add it.`; acts = `<a class="btn sm" href="../review/">Review a game</a>`; }
  else {
    const n = S.node, nx = n.kids.find((k) => !k.staged), num = `${Math.ceil((n.ply + 1) / 2)}${n.ply % 2 ? "…" : "."}`;
    const [a, b] = unusedMoves(n).filter((s) => !s.includes("x")).sort((x, y) => hash(n.fen + x) % 13 - hash(n.fen + y) % 13);
    text = `From your games: you played <span class="mvx">${num}${sanHTML(a || "?")}</span> here in 38 games${b ? `, <span class="mvx">${num}${sanHTML(b)}</span> in 6` : ""}. Your repertoire move: <span class="mvx">${nx ? mvHTML(nx) : "none yet"}</span>.`;
    acts = `<button type="button" class="btn sm" data-start="weak" data-rep="${S.rep.id}">Practise this position</button><a class="btn sm ghost" href="../review/">Review a game</a>`;
    S.forgotMoves = [a, b];
  }
  return `<div class="notice fromg">${ic("crosshair")}<div class="tx"><p>${text}</p><div class="ra">${acts}</div></div><button type="button" class="ib" data-act2="nobanner" aria-label="Dismiss">${ic("x")}</button></div>`;
}
function choicesHTML() {
  const S = st.study, n = S.node, rep = S.rep, mine = C.parse(n.fen).turn === rep.color;
  const ms = movesAt(rep, n.fen);
  const chip = (m) => `<span class="cc${m.so ? " so" : ""}"><button type="button" data-goto="${m.node.id}" title="${m.so ? "Study-only · " : ""}${esc(m.chs.join(", "))}">${m.pref && mine ? `<span class="star" role="img" aria-label="Preferred">${ic("star", 12)}</span>` : ""}${sanHTML(m.san)}${m.flag && on("gaps") ? `<span class="fl" role="img" aria-label="Flagged: ${esc(m.flag.detail)}" title="${esc(m.flag.detail)}">${ic("triangle-alert", 12)}</span>` : ""}${m.chs.length > 1 || m.node.ch !== S.ch ? `<span class="chn">${esc(m.chs[0])}${m.chs.length > 1 ? ` +${m.chs.length - 1}` : ""}</span>` : ""}</button><button type="button" class="ib" data-cmenu="${m.node.id}" aria-haspopup="menu" aria-label="${m.san}: more">${ic("ellipsis", 14)}</button></span>`;
  const fold = st.fold.choices;
  return `<section class="sec${fold ? " fold" : ""}" aria-label="Choices"><div class="sh"><button type="button" class="fold-b" data-fold="choices" aria-expanded="${!fold}" aria-label="${fold ? "Show" : "Hide"} choices">${ic("chevron-down")}</button><h2>Choices</h2></div>
    ${ms.length ? `<dl class="chc"><dt>${mine ? "Your move" : "Their replies"}</dt><dd>${ms.map(chip).join("")}</dd></dl>` : `<p class="xempty">${mine ? "No move of yours here yet. Play it on the board." : "No replies prepared here yet. Play one on the board."}</p>`}</section>`;
}
function treeHTML() {
  const S = st.study, root = S.ch.root;
  if (!root.kids.length) return `<div class="tree-empty"><b>No moves yet — play the first move on the board.</b>Your moves are practised; the replies you add are the ones you prepare for.</div>`;
  const mv = (n, force) => `<button type="button" class="mv${n === S.node ? " sel" : ""}${n.staged ? " stg" : ""}${n.so ? " so" : ""}" data-goto="${n.id}" aria-label="${mvTxt(n)}${n.staged ? ", not saved" : ""}${n.so ? ", study-only" : ""}${n.flag && on("gaps") ? ", flagged" : ""}">${n.ply % 2 || force ? `<span class="no">${Math.ceil(n.ply / 2)}${n.ply % 2 ? "." : "…"}</span>` : ""}${sanHTML(n.san)}${n.flag && on("gaps") ? `<span class="fl" title="${esc(n.flag.detail)}">${ic("triangle-alert", 12)}</span>` : ""}</button>`;
  // a line from n's first child on; side lines go in indented blocks, after which the line goes on
  function line(n, force) {
    let h = "", x = n, f = force;
    while (x.kids.length) {
      const [first, ...alts] = x.kids;
      h += mv(first, f) + " "; f = false;
      if (alts.length) { h += alts.map((a) => `<div class="vb">${mv(a, true)} ${line(a, false)}</div>`).join(""); f = true; }
      x = first;
    }
    return h;
  }
  return `<div class="tree" role="group" aria-label="Moves of ${esc(S.ch.title)}"><button type="button" class="mv start${S.node === root ? " sel" : ""}" data-goto="${root.id}">Starting position</button> ${line(root, true)}</div>`;
}
function stripHTML() {
  const S = st.study, path = pathOf(S.node), turn = C.parse(S.node.fen).turn;
  const chips = path.map((n, i) => {
    const sibs = n.parent.kids.filter((x) => x !== n);
    return `<button type="button" class="chip${n === S.node ? " cur" : ""}${n.staged ? " stg" : ""}" data-goto="${n.id}" aria-label="${mvTxt(n)}${n.staged ? ", not saved" : ""}">${n.ply % 2 || i === 0 ? `<span class="no">${Math.ceil(n.ply / 2)}${n.ply % 2 ? "." : "…"}</span>` : ""}${sanHTML(n.san)}</button>${sibs.length ? `<button type="button" class="chip more" data-sibs="${n.id}" aria-haspopup="menu" aria-label="Also in this chapter: ${sibs.map(mvTxt).join(", ")}">+${sibs.length}</button>` : ""}`;
  }).join("");
  return `<div class="strip" role="group" aria-label="Line">${chips || `<span class="quiet">Starting position</span>`}<span class="stm"><span class="dotc ${turn}" aria-hidden="true"></span>${turn === "w" ? "White" : "Black"} to move</span></div>`;
}
function noteHTML() {
  const S = st.study, k = key(S.node.fen), fold = st.fold.note;
  const pathKey = pathOf(S.node).map((n) => C.bare(n.san)).join(" ");
  const t = D.notes[k] ?? D.notes[pathKey] ?? "";
  return `<section class="sec${fold ? " fold" : ""}" aria-label="Note"><div class="sh"><button type="button" class="fold-b" data-fold="note" aria-expanded="${!fold}" aria-label="${fold ? "Show" : "Hide"} note">${ic("chevron-down")}</button><h2 id="h-note">Note</h2><span class="sub">This position, whatever move order reaches it</span></div>
    <div class="note"><textarea data-note="${esc(k)}" aria-labelledby="h-note" placeholder="Plans, ideas, typical mistakes…" rows="2">${esc(t)}</textarea><span class="quiet">Saved as you type</span></div></section>`;
}
// every move in a chapter as UCI, for its fingerprint (where the chapter's pieces go)
function chapterUci(ch) {
  if (ch.uci) return ch.uci;
  const out = [];
  (function w(n) { n.kids.filter((k) => !k.staged).forEach((k) => { const mv = C.resolve(C.parse(n.fen), k.san); if (mv) out.push(C.sqn(mv[0]) + C.sqn(mv[1])); w(k); }); })(ch.root);
  return (ch.uci = out.join(" "));
}
function chaptersHTML() {
  const S = st.study;
  return `<div class="chl">${families(S.rep.chapters).map(([f, cs]) => `<div class="fam">${esc(f)} · ${cs.length} chapter${cs.length > 1 ? "s" : ""}</div>` + cs.map((c) => `<div class="chi${c === S.ch ? " cur" : ""}"><button type="button" class="open" data-chopen="${c.id}"${c === S.ch ? ' aria-current="true"' : ""}><span class="fp" data-pattern="fingerprint" data-moves="${chapterUci(c)}" aria-hidden="true"></span><span class="ctx"><b>${esc(c.title)}</b><span>${c.moves} moves${chDue(c) ? ` · ${chDue(c)} due` : ""}${c.kind === "reference" ? " · Reference" : ""}${c.enabled ? "" : " · Disabled for practice"}</span></span></button><span class="bdg eco" title="${esc(c.opening)}">${c.eco}</span><button type="button" class="ib" data-chmenu="${c.id}" aria-haspopup="menu" aria-label="More for ${esc(c.title)}">${ic("ellipsis")}</button></div>`).join("")).join("")}
    <div style="padding:8px 16px"><button type="button" class="btn" data-act2="newch">${ic("plus", 14)}New chapter</button></div></div>`;
}
/* explorer data: deterministic from the position, so it stays put while you move around */
function candidates(n, count) {
  const own = n.kids.filter((k) => !k.staged).map((k) => k.san), legal = unusedMoves(n);
  const pref = ["Nf3", "Nc3", "Nf6", "Nc6", "Nd7", "e6", "c5", "Be2", "Bd3", "c4", "d4", "e5", "d5", "c3", "h3", "g3", "a3", "Be3", "Bg5", "Qb3", "Qb6", "Bf5", "Bg4", "a6", "h6", "g6", "O-O"];
  const rank = (s) => { const i = pref.indexOf(C.bare(s)); return i < 0 ? 99 : i; };
  legal.sort((a, b) => rank(a) - rank(b) || (hash(n.fen + a) % 97) - (hash(n.fen + b) % 97));
  return [...own, ...legal].slice(0, count);
}
function yourGames(n) {
  if (!on("games")) return [];
  const base = Math.round(420 * Math.pow(0.66, n.ply));
  if (base < 3) return [];
  const S = st.study, forgot = S.from && !S.unprepared && n === S.node && S.forgotMoves?.[0];
  let ms = candidates(n, 3), counts = null;
  if (forgot) { const nx = n.kids.find((k) => !k.staged); ms = [S.forgotMoves[0], nx?.san, S.forgotMoves[1]].filter(Boolean); counts = [38, 14, 6]; }
  return ms.map((s, i) => {
    const g = counts ? counts[i] : Math.max(1, Math.round(base * [0.62, 0.27, 0.11][i])), h = hash(n.fen + s);
    const w = 30 + (h % 30), d = 8 + (h % 17), l = 100 - w - d;
    return { s, g, w, d, l, inRep: n.kids.some((k) => !k.staged && C.bare(k.san) === C.bare(s)) };
  });
}
function maia(n) {
  return candidates(n, 5).map((s, i) => ({ s, p: Math.round([41, 23, 16, 11, 6][i] + (hash(n.fen + s + st.maiaR) % 5) - 2), inRep: n.kids.some((k) => !k.staged && C.bare(k.san) === C.bare(s)) }));
}
const sanAt = (n, s) => `${Math.ceil((n.ply + 1) / 2)}${n.ply % 2 ? "…" : "."}${sanHTML(s)}`;
function explorerHTML() {
  const S = st.study, n = S.node, rep = S.rep, mine = C.parse(n.fen).turn === rep.color;
  const sec = (k, title, tools, inner) => `<section class="sec${st.fold[k] ? " fold" : ""}" aria-label="${title}"><div class="sh"><button type="button" class="fold-b" data-fold="${k}" aria-expanded="${!st.fold[k]}" aria-label="${st.fold[k] ? "Show" : "Hide"} ${title}">${ic("chevron-down")}</button><h2>${title}</h2><span class="grow"></span>${tools}</div>${inner}</section>`;
  const add = (s, label = "Add") => `<button type="button" class="btn sm" data-stage="${esc(s)}" aria-label="${label} ${esc(s)}">${label}</button>`;
  const inRep = `<span class="ir" title="In repertoire" role="img" aria-label="In repertoire">${ic("check", 14)}</span>`;
  const yg = yourGames(n);
  const games = sec("games", "Your games", "", yg.length ? `<p class="xline">Last 12 months · all time controls (<a class="lk" href="../prep/">set in Prep</a>)</p><table class="xt"><colgroup><col style="width:76px"><col style="width:60px"><col><col style="width:64px"></colgroup><thead><tr><th>Move</th><th class="g">Games</th><th>Your score</th><th><span class="sr">Actions</span></th></tr></thead><tbody>${yg.map((r) => `<tr><td class="m">${sanAt(n, r.s)}${r.inRep ? inRep : ""}</td><td class="g">${r.g}</td><td><span class="shr"><span class="wdl" style="flex:1" role="img" aria-label="Won ${r.w}%, drawn ${r.d}%, lost ${r.l}%"><i class="w" style="width:${r.w}%"></i><i class="d" style="width:${r.d}%"></i><i class="l" style="width:${r.l}%"></i></span><span class="pct">${Math.round(r.w + r.d / 2)}%</span></span></td><td>${r.inRep ? "" : add(r.s)}</td></tr>`).join("")}</tbody></table>` : `<p class="xempty">None of your games reached this position.</p>`);
  const ratingSel = `<button type="button" class="sel-b" data-act2="maiar" aria-haspopup="menu" aria-label="Rating: ${st.maiaR}">${st.maiaR}${ic("chevron-down", 14)}</button>`;
  const mai = sec("maia", mine ? "Likely moves (Maia 3)" : "Likely replies (Maia 3)", on("maia") ? ratingSel : "", on("maia")
    ? `<p class="xline">Players rated ${st.maiaR} play:</p><table class="xt"><colgroup><col style="width:76px"><col><col style="width:84px"></colgroup><thead><tr><th>Move</th><th>Share</th><th><span class="sr">Actions</span></th></tr></thead><tbody>${maia(n).map((r) => `<tr><td class="m">${sanAt(n, r.s)}${r.inRep ? inRep : ""}</td><td><span class="shr"><span class="b" style="width:${r.p * 1.4}px"></span><span class="pct">${r.p}%</span></span></td><td>${r.inRep ? "" : !mine && r.p >= 10 ? add(r.s, "Prepare") : add(r.s)}</td></tr>`).join("")}</tbody></table>`
    : `<div class="xempty">Maia 3 isn't installed.<div class="ra"><button type="button" class="btn sm" data-act2="settings-eng">Open Settings</button></div></div>`);
  const all = flagsOf(rep), here = all.filter((f) => f.node === n || f.node.parent === n);
  const list = st.healthAll ? all : here;
  const KIND = { weak: "Weak move", answer: "No answer", trap: "Trap" };
  const hrow = (f) => `<div class="hrow"><div class="h1"><span class="bdg warn">${ic("triangle-alert", 12)}${KIND[f.kind]}</span><span class="ln">${esc(f.line)}</span>${st.healthAll ? `<span class="quiet">${esc(rep.chapters.find((c) => c.id === f.ch).title)}</span>` : ""}</div><p>${esc(f.detail)}</p><div class="ra"><button type="button" class="btn sm" data-flag="${f.node.id}">Open</button>${f.kind === "answer" ? `<button type="button" class="btn sm" data-flagfix="${f.node.id}">Add an answer</button>` : f.kind === "weak" ? `<button type="button" class="btn sm" data-flagfix="${f.node.id}">Add the engine's move</button>` : ""}</div></div>`;
  const hsw = `<button type="button" class="swl" data-act2="hall" role="switch" aria-checked="${st.healthAll}"><span class="sw" aria-checked="${st.healthAll}" aria-hidden="true"></span>Whole repertoire</button>`;
  const health = sec("health", "Health", hsw, `${list.length ? list.map(hrow).join("") : `<p class="xempty">${st.healthAll ? "No flags in this repertoire." : "No flags at this position."}${!st.healthAll && all.length ? ` <button type="button" class="lk" data-act2="hall">${all.length} in the whole repertoire</button>` : ""}</p>`}${checkHTML(rep)}`);
  return `<div class="xp">${games}${mai}${health}</div>`;
}
// the health check: a known-length dot bar while Stockfish goes through the repertoire's positions
const CHECK = { k: 0, n: 0, at: "2 h ago", timer: null };
function checkHTML(rep) {
  if (CHECK.timer) return `<div class="hq"><span role="status" class="grow" data-loader="bar" data-size="sm" data-value="${CHECK.k}" data-max="${CHECK.n}" data-label="Checking ${CHECK.k} of ${CHECK.n} positions" data-key="rep-check"></span></div>`;
  return `<div class="hq">${ic("circle-check", 14)}<span class="grow">Checked ${CHECK.at} · Stockfish 17, depth 18</span><button type="button" class="btn sm" data-act2="runcheck">Run check</button></div>`;
}
function runCheck() {
  if (CHECK.timer || !st.study) return;
  CHECK.n = st.study.rep.total || 40; CHECK.k = 0;
  const step = Math.ceil(CHECK.n / 12);
  const paintHQ = () => { const hq = body.querySelector(".hq"); if (hq) hq.outerHTML = checkHTML(st.study.rep); };
  CHECK.timer = setInterval(() => {
    CHECK.k = Math.min(CHECK.n, CHECK.k + step);
    const bar = body.querySelector('.hq [data-loader]');
    if (bar) { bar.dataset.value = CHECK.k; bar.dataset.label = `Checking ${CHECK.k} of ${CHECK.n} positions`; }
    if (CHECK.k < CHECK.n) return;
    clearInterval(CHECK.timer);
    const done = () => { CHECK.timer = null; CHECK.at = "just now"; if (st.view === "study") { paintHQ(); live("Health check done."); } };
    bar ? SHELL.patterns.finish(bar).then(done) : done();
  }, 250);
  paintHQ();
}
function paintStudy() { keepFocus(paintStudy0, () => main.querySelector(".tree .mv.sel") || main.querySelector("[data-board]")); }
function paintStudy0() {
  const S = st.study;
  if (!S) { body.innerHTML = ""; return; }
  const scroll = body.querySelector(".tree")?.scrollTop;
  const pane = S.panel === "chapters" ? chaptersHTML() : S.panel === "explorer" ? explorerHTML()
    : `<div class="pane"><div class="chrow"><button type="button" class="chpick" data-act2="chpick" aria-haspopup="menu" aria-label="Chapter: ${esc(S.ch.title)}"><span>${esc(S.ch.title)}</span>${ic("chevron-down", 14)}</button><span class="bdg eco" title="${esc(S.ch.opening)}">${S.ch.eco}</span><span class="grow"></span></div>${stripHTML()}${fromGamesHTML()}${newMovesHTML()}${choicesHTML()}<section class="sec grow" aria-label="Moves">${treeHTML()}</section>${noteHTML()}</div>`;
  const nflags = flagsOf(S.rep).length;
  if (!body.querySelector(".bw.study")) {
    body.innerHTML = `<div class="bw study"><section class="bcol" aria-label="Board"><div class="stage"><div class="bdhost"></div><div class="bbar" role="toolbar" aria-label="Board">
      <button type="button" class="ib" data-nav="start" aria-label="Starting position" title="Start (Home)">${ic("chevrons-left")}</button><button type="button" class="ib" data-nav="prev" aria-label="Previous move" title="Previous (←)">${ic("chevron-left")}</button><button type="button" class="ib" data-nav="next" aria-label="Next move" title="Next (→)">${ic("chevron-right")}</button><button type="button" class="ib" data-nav="end" aria-label="End of line" title="End (End)">${ic("chevrons-right")}</button><button type="button" class="ib" data-act2="flip" aria-label="Flip board" title="Flip board (F)">${ic("arrow-up-down")}</button>
      <span class="grow"></span><a class="lnk" data-open="analysis" href="../analysis/">${ic("microscope", 14)}Open in Analysis</a><a class="lnk" data-open="openings" href="../openings/">${ic("compass", 14)}Opening explorer</a></div></div></section>
      <aside class="side" aria-label="Study panels"><div class="ptabs" role="tablist" aria-label="Study panels"></div><div class="pbody pane" role="tabpanel"></div></aside>
      <div class="rz wk" role="separator" aria-orientation="vertical" aria-label="Panel width" tabindex="0"></div></div>`;
    wireRz();
  }
  body.querySelector(".ptabs").innerHTML = [["moves", "Moves"], ["chapters", "Chapters"], ["explorer", "Explorer"]].map(([k, t]) => `<button type="button" class="ptab" role="tab" id="pt-${k}" aria-selected="${S.panel === k}" tabindex="${S.panel === k ? 0 : -1}" data-panel2="${k}">${t}${k === "explorer" && nflags ? `<span class="ct">${ic("triangle-alert", 12)}${nflags}<span class="sr"> health flags</span></span>` : ""}</button>`).join("");
  const pb = body.querySelector(".pbody");
  pb.setAttribute("aria-labelledby", "pt-" + S.panel);
  pb.innerHTML = pane;
  const tr = body.querySelector(".tree"); if (tr && scroll != null) tr.scrollTop = scroll;
  tr?.querySelector(".mv.sel")?.scrollIntoView({ block: "nearest" });
  // the links carry the position on the board
  const fen = encodeURIComponent(S.node.fen);
  body.querySelector('[data-open="analysis"]').href = `../analysis/?fen=${fen}`;
  body.querySelector('[data-open="openings"]').href = `../openings/?fen=${fen}`;
  paintBoard(); fit(); paintBar();
}

/* ---------- practice session ---------- */
// mode: review | learn | early | rehearse | weak. opts.fen narrows weak spots to one position; opts.line rehearses it
function startSession(mode, repId, chId, opts = {}) {
  const k = mode === "early" ? "learn" : D.sessions[mode] ? mode : "review";
  const def = D.sessions[k];
  let rep = repById(def.rep), ch = rep.chapters.find((c) => c.id === def.ch), cards;
  const mainline = (c) => { const out = []; for (let n = c.root.kids[0]; n; n = n.kids[0]) out.push(n); return out; };
  const linePos = (ms) => ms.map((s, i) => ({ lead: ms.slice(0, i).join(" "), answer: s, wrong: def.wrong?.[i] }));
  if (opts.line) {
    // a line from Prep: the repertoire whose side made its last move
    const ms = opts.line.split(/[ .]/).filter(Boolean).map((s) => s.replace(/^\d+\.+/, "")).filter(Boolean);
    const at = nodeByFen(lineFen(ms), ms.length % 2 ? "w" : "b");
    if (at) { rep = at.rep; ch = at.ch; }
    cards = linePos(ms).filter((c, i) => ((i + 1) % 2 ? "w" : "b") === rep.color).map((c) => ({ ...c, wrong: undefined }));
  } else if (repId && (repId !== def.rep || (chId && chId !== def.ch)) && k !== "weak") {
    // another repertoire or chapter: its main line
    rep = repById(repId); ch = rep.chapters.find((c) => c.id === chId) || rep.chapters.find((c) => c.kind !== "reference");
    const ms = mainline(ch).map((n) => n.san), all = linePos(ms).filter((c, i) => ((i + 1) % 2 ? "w" : "b") === rep.color);
    cards = k === "rehearse" ? all : all.slice(1, 5).map((c) => ({ ...c, first: k === "learn" && st.settings.show }));
  } else if (def.line) cards = linePos(def.line.split(" ")).filter((c, i) => ((i + 1) % 2 ? "w" : "b") === rep.color);
  else cards = def.cards.map((c) => ({ ...c, first: c.first && st.settings.show }));
  if (opts.fen) {
    const hit = cards.filter((c) => key(lineFen(c.lead.split(" "))) === key(opts.fen));
    const at = hit.length ? null : nodeByFen(opts.fen, opts.fen.split(" ")[1]);
    if (hit.length) cards = hit;
    else if (at && at.node.kids[0]) { rep = at.rep; ch = at.ch; cards = [{ lead: pathOf(at.node).map((n) => n.san).join(" "), answer: at.node.kids[0].san, ch: at.ch.id }]; }
  }
  if (!cards.length) return say(`Nothing to practise in ${ch.title} yet.`);
  const title = mode === "early" ? "Practice early" : def.title;
  st.sess = { def: { ...def, title }, mode: k, rep, ch, cards, i: 0, phase: "turn", res: [], hint: 0, wrong: null, fen: null, lm: null };
  cardSetup();
  st.bsel = null; st.flip = rep.color === "b";
  setView("session");
  announceCard();
}
function lineFen(ms) { let pos = C.parse(C.START); ms.filter(Boolean).forEach((m) => { const mv = C.resolve(pos, m); if (mv) pos = C.apply(pos, mv[0], mv[1]); }); return C.fen(pos); }
function cardSetup() {
  const s = st.sess, c = s.cards[s.i];
  let pos = C.parse(C.START), lm = null;
  (c.lead ? c.lead.split(" ") : []).forEach((m) => { const mv = C.resolve(pos, m); lm = [C.sqn(mv[0]), C.sqn(mv[1])]; pos = C.apply(pos, mv[0], mv[1]); });
  s.fen = C.fen(pos); s.lm = lm; s.hint = 0; s.wrong = null; s.after = null;
  s.phase = c.first ? "first" : "turn";
}
const cardOf = () => st.sess.cards[st.sess.i];
function answerSq() { const s = st.sess, mv = C.resolve(C.parse(s.fen), cardOf().answer); return [C.sqn(mv[0]), C.sqn(mv[1])]; }
function sessBoard() {
  const s = st.sess;
  if (s.phase === "summary") return { fen: s.after || s.fen, flip: st.flip, lm: s.lm, arrows: [], locked: true };
  const [af, at] = answerSq(), arrows = [];
  if (s.phase === "wrong" || s.phase === "first" || s.hint >= 2) arrows.push([af, at, "var(--arrow-mine)"]);
  if (s.after) return { fen: s.after, flip: st.flip, lm: s.afterLm, arrows: [], locked: true };
  return { fen: s.fen, flip: st.flip, lm: s.lm, arrows, hint: s.hint === 1 ? af : null, side: s.rep.color };
}
function grade(r) { const s = st.sess; if (s.res[s.i] === undefined) s.res[s.i] = r; }
let flash = false;
function sessMove(from, to, san) {
  const s = st.sess, c = cardOf();
  if (C.bare(san) === C.bare(c.answer)) {
    grade(s.phase === "wrong" || s.hint >= 2 ? "missed" : s.hint === 1 ? "assisted" : s.phase === "first" ? "seen" : "right");
    s.after = C.fen(C.apply(C.parse(s.fen), C.idx(from), C.idx(to))); s.afterLm = [from, to];
    s.phase = "right";
    live(`Correct: ${c.answer}.`);
  } else {
    grade("missed"); s.wrong = san; s.phase = "wrong"; flash = true;
    live(`Not ${san}. Your move here is ${c.answer}. Play it to continue.`);
  }
  paintSession();
}
function nextCard() {
  const s = st.sess;
  if (s.i + 1 >= s.cards.length) { s.phase = "summary"; paintSession(); return live(`${s.mode === "rehearse" ? "Rehearsal" : "Session"} complete.`); }
  s.i++; cardSetup(); paintSession(); announceCard();
}
function announceCard() {
  const s = st.sess, a = cardOf().answer, turn = C.parse(s.fen).turn === "w" ? "White" : "Black";
  live(`Card ${s.i + 1} of ${s.cards.length}. ${s.phase === "first" ? `New position: your move is ${a}. Play it to continue.` : `${turn} to move. Play your move on the board.`}`);
}
function sessCounts() {
  const s = st.sess, done = s.res.filter((x) => x).length, right = s.res.filter((x) => x === "right").length, graded = s.res.filter((x) => x && x !== "seen" && x !== "skipped").length;
  const pct = graded ? Math.round((right / graded) * 100) + "%" : "—";
  if (s.mode === "rehearse") return [["Move", `${Math.min(s.i + 1, s.cards.length)} of ${s.cards.length}`], ["Missed", s.res.filter((x) => x === "missed").length], ["Lines started", 1], ["Right", pct]];
  if (s.mode === "weak") return [["Left", s.cards.length - done], ["Done", done], ["Right", pct]];
  if (s.mode === "learn") return [["New", s.cards.length - done], ["Done", done], ["Right", pct], ["Today", `${Math.min(10, 6 + done)} of 10`]];
  return [["Due", s.cards.length - done], ["New", 0], ["Done", done], ["Right", pct]];
}
const plyMv = (pos, san) => ({ ply: (pos.fm - 1) * 2 + (pos.turn === "w" ? 1 : 2), san });
function feedbackHTML() {
  const s = st.sess, c = cardOf(), pos = C.parse(s.fen), a = plyMv(pos, c.answer);
  const hints = s.phase === "right" ? "" : `<div class="hints">${s.phase === "turn" ? `<button type="button" class="btn sm" data-hint="1"${s.hint >= 1 ? " disabled" : ""}>${ic("eye", 14)}Show piece</button><button type="button" class="btn sm" data-hint="2"${s.hint >= 2 ? " disabled" : ""}>${ic("lightbulb", 14)}Show move</button>` : ""}<button type="button" class="btn sm ghost" data-act2="skip">${ic("skip-forward", 14)}${s.mode === "rehearse" ? "Skip this line" : "Skip"}</button></div>`;
  if (s.phase === "right") {
    const g = s.res[s.i];
    const nextTxt = s.mode === "rehearse" ? "Extra practice, not scheduled." : g === "right" ? "Next review in 3 days." : g === "seen" ? "Learning: it comes back within 20 minutes." : g === "assisted" ? "Answered with a hint (assisted)." : "Missed: it comes back within 20 minutes.";
    const note = D.notes[key(s.fen)] || D.notes[c.lead];
    return `<div class="fbm ok">${ic("circle-check", 20)}<div class="tx"><b>Correct: ${mvHTML(a)}</b><p>${nextTxt}</p>${note ? `<p class="auth">${esc(note)}</p>` : ""}</div></div>`;
  }
  if (s.phase === "wrong") return `<div class="fbm no">${ic("circle-x", 20)}<div class="tx"><b>Not ${mvHTML(plyMv(pos, s.wrong))}.</b><p>Your move here is ${mvHTML(a)}. Play it to continue.</p></div></div>${hints}`;
  if (s.phase === "first") return `<div class="fbm new">${ic("circle-dot", 20)}<div class="tx"><b>New position: your move is ${mvHTML(a)}.</b><p>Play it to continue. It comes back within 20 minutes.</p></div></div>${hints}`;
  return `<div class="fbm turn">${ic("circle-play", 20)}<div class="tx"><b>Play your move on the board</b><p>${pos.turn === "w" ? "White" : "Black"} to move.${s.hint === 1 ? " The piece to move is marked." : s.hint >= 2 ? " Revealed — counts as missed." : ""}</p></div></div>${hints}`;
}
function summaryHTML() {
  const s = st.sess, r = s.res, n = (k) => r.filter((x) => x === k).length;
  const missed = s.cards.map((c, i) => [c, r[i]]).filter(([, x]) => x === "missed");
  const reh = s.mode === "rehearse";
  const stats = reh ? [["Lines started", 1], ["Lines completed", r.includes("skipped") ? 0 : 1], ["Missed", n("missed")], ["Other-line answers", 0]] : [["Unaided", n("right") + n("seen")], ["With a hint", n("assisted")], ["Missed", n("missed")], ["Skipped", n("skipped")]];
  const lineTxt = (c) => { const ms = c.lead ? c.lead.split(" ") : []; return ms.map((m, i) => (i % 2 ? "" : `${i / 2 + 1}.`) + m).join(" ") || "Start"; };
  return `<div class="sum"><h2>${reh ? "Rehearsal complete" : "Session complete"}</h2>
    <dl class="sumg">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    ${missed.length ? `<div class="missed"><h3>Missed</h3><ul>${missed.map(([c]) => `<li><span>${esc(lineTxt(c))}: ${esc(c.answer)}</span><button type="button" class="btn sm" data-study="${s.rep.id}" data-ch="${c.ch || s.ch.id}" data-line="${esc(c.lead)}">Open in Study</button></li>`).join("")}</ul></div>` : ""}</div>`;
}
function paintSession() { keepFocus(paintSession0, () => main.querySelector('[data-act2="next"]') || main.querySelector("[data-board]")); }
function paintSession0() {
  const s = st.sess;
  if (!s) { body.innerHTML = ""; return; }
  if (!body.querySelector(".bw.sess")) {
    body.innerHTML = `<div class="bw sess"><section class="bcol" aria-label="Board"><div class="stage"><div class="bdhost"></div><div class="bbar"><button type="button" class="ib" data-act2="flip" aria-label="Flip board" title="Flip board (F)">${ic("arrow-up-down")}</button><span class="grow"></span></div></div></section>
      <aside class="side" aria-label="Practice"><div class="sbody pane"></div></aside><div class="rz wk" role="separator" aria-orientation="vertical" aria-label="Panel width" tabindex="0"></div></div>`;
    wireRz();
  }
  const c = cardOf(), chT = (c.ch ? s.rep.chapters.find((x) => x.id === c.ch) : s.ch).title;
  const sub = s.mode === "weak" ? `Weak spot ${s.i + 1} of ${s.cards.length}${c.seen ? ` · seen in ${c.seen} games` : ""} · ${esc(chT)}` : `${esc(s.rep.name)}${/White|Black/.test(s.rep.name) ? "" : ` (${s.rep.color === "w" ? "White" : "Black"})`} · ${esc(chT)}`;
  const lead = c.lead ? c.lead.split(" ") : [];
  const leadHTML = s.phase === "summary" ? "" : `<div class="lead" role="group" aria-label="Moves so far"><span class="lbl">Line</span>${lead.map((m, i) => `<span class="chip">${i % 2 === 0 ? `<span class="no">${i / 2 + 1}.</span>` : ""}${sanHTML(m)}</span>`).join("") || `<span class="quiet">Starting position</span>`}</div>`;
  const foot = s.phase === "summary"
    ? `${s.res.includes("missed") && s.mode !== "rehearse" ? `<button type="button" class="btn" data-act2="retry-missed">${ic("rotate-ccw", 14)}Retry missed</button>` : ""}${s.mode === "rehearse" ? `<button type="button" class="btn" data-start="rehearse" data-rep="${s.rep.id}" data-ch="${s.ch.id}">${ic("rotate-ccw", 14)}Rehearse again</button>` : ""}${s.mode === "weak" ? `<a class="btn" href="../prep/">See the report</a>` : ""}<span class="grow"></span><button type="button" class="btn pri" data-act2="back-practice">Back to Practice</button>`
    : `<span class="prg grow"><span data-loader="bar" data-still data-size="xs" data-value="${s.res.filter((x) => x).length}" data-max="${s.cards.length}" aria-hidden="true"></span><span class="quiet">${s.mode === "rehearse" ? `Move ${s.i + 1} of ${s.cards.length} · extra practice, not scheduled` : `Card ${s.i + 1} of ${s.cards.length}`}</span></span>${s.phase === "right" ? `<button type="button" class="btn pri" data-act2="next">${s.i + 1 >= s.cards.length ? "Finish" : "Next"}${ic("chevron-right", 14)}</button>` : ""}`;
  body.querySelector(".sbody").innerHTML = `<header class="shd"><h2>${s.def.title}</h2><p>${sub}</p></header>
    <dl class="cnts" role="group" aria-label="Session">${sessCounts().map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    ${leadHTML}<div class="fb">${s.phase === "summary" ? summaryHTML() : feedbackHTML()}</div><div class="sfoot">${foot}</div>`;
  paintBoard(); fit(); paintBar();
  if (flash) { flash = false; body.querySelector("[data-board]")?.classList.add("wrongflash"); }
  if (s.phase === "right") body.querySelector('[data-act2="next"]')?.focus();
  paintProto();
}
function setSessState(k) {
  if (!st.sess) { startSession("review"); }
  const s = st.sess;
  if (k === "summary") { s.cards.forEach((_, i) => { if (s.res[i] === undefined) s.res[i] = i === 1 ? "missed" : "right"; }); s.phase = "summary"; s.after = null; st.view = "session"; return paint(); }
  if (s.phase === "summary") { s.i = 0; s.res = []; }
  if (k === "first" && !s.cards.some((c) => c.first)) { startSession("learn"); return; }
  cardSetup(); s.res[s.i] = undefined;
  if (k === "first") s.phase = "first";
  if (k === "turn" && s.phase === "first") s.phase = "turn";
  if (k === "right") { const [f, t] = answerSq(); s.phase = "turn"; st.view = "session"; return sessMove(f, t, cardOf().answer); }
  if (k === "wrong") { const pos = C.parse(s.fen), w = cardOf().wrong || C.san(pos, ...C.allMoves(pos)[0]); grade("missed"); s.wrong = w; s.phase = "wrong"; }
  st.view = "session"; paint();
}

/* ---------- right panel resize ---------- */
function wireRz() {
  const rz = body.querySelector(".rz.wk"), RW = { min: 340, max: 520 };
  const max = () => Math.max(RW.min, Math.min(RW.max, main.clientWidth - 520));
  const get = () => parseFloat(main.style.getPropertyValue("--rw")) || 400;
  const set = (w, keep = true) => { const v = Math.round(Math.max(RW.min, Math.min(max(), w))); main.style.setProperty("--rw", v + "px"); rz.setAttribute("aria-valuemin", RW.min); rz.setAttribute("aria-valuemax", max()); rz.setAttribute("aria-valuenow", v); if (keep) store.set("rep-rw", v); fit(); };
  set(+store.get("rep-rw", 0) || 400, false);
  rz.addEventListener("pointerdown", (e) => {
    e.preventDefault(); rz.setPointerCapture(e.pointerId);
    const x0 = e.clientX, w0 = get(); rz.classList.add("on"); document.body.classList.add("resizing");
    const move = (ev) => set(w0 - (ev.clientX - x0));
    const end = () => { rz.classList.remove("on"); document.body.classList.remove("resizing"); rz.removeEventListener("pointermove", move); rz.removeEventListener("pointerup", end); };
    rz.addEventListener("pointermove", move); rz.addEventListener("pointerup", end);
  });
  rz.addEventListener("dblclick", () => set(400));
  rz.addEventListener("keydown", (e) => { const s = e.shiftKey ? 48 : 16, to = { ArrowLeft: get() + s, ArrowRight: get() - s, Home: RW.min, End: max(), Enter: 400 }[e.key]; if (to === undefined) return; e.preventDefault(); e.stopPropagation(); set(to); });
}
addEventListener("resize", () => { const w = parseFloat(main.style.getPropertyValue("--rw")); if (w) main.style.setProperty("--rw", Math.max(340, Math.min(w, Math.max(340, main.clientWidth - 520))) + "px"); fit(); clearTimeout(fitT); fitT = setTimeout(fit, 300); });
let fitT;

/* ---------- menus ---------- */
let menu = null;
function openMenu(anchor, items, onPick, head) {
  closeMenu();
  menu = document.createElement("div"); menu.className = "rmenu"; menu.setAttribute("role", "menu");
  if (head) menu.setAttribute("aria-label", head.replace(/<[^>]+>/g, ""));
  menu.innerHTML = (head ? `<div class="mh" aria-hidden="true">${head}</div>` : "") + items.map((it) => it === "-" ? `<hr role="separator">` : `<button type="button" role="${it.checked !== undefined ? "menuitemradio" : "menuitem"}"${it.checked !== undefined ? ` aria-checked="${it.checked}"` : ""} class="${it.danger ? "danger" : ""}" data-v="${esc(it.v)}"${it.disabled ? " disabled" : ""}>${it.icon ? ic(it.icon, 14) : ""}<span>${it.html || esc(it.t)}</span></button>`).join("");
  document.body.append(menu);
  const r = anchor.getBoundingClientRect(), w = menu.offsetWidth;
  menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
  // open upward when it would run past the window's bottom; scroll inside if neither side fits
  const h = menu.offsetHeight, below = innerHeight - 8 - (r.bottom + 4), above = r.top - 12;
  if (h > below && above > below) { menu.style.top = Math.max(8, r.top - 4 - Math.min(h, above)) + "px"; menu.style.maxHeight = above + "px"; }
  else { menu.style.top = r.bottom + 4 + "px"; menu.style.maxHeight = below + "px"; }
  menu.querySelector("button:not([disabled])")?.focus();
  menu.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; closeMenu(); anchor.isConnected && anchor.focus(); onPick(b.dataset.v); };
  menu.onkeydown = (e) => { const bs = [...menu.querySelectorAll("button:not([disabled])")], i = bs.indexOf(document.activeElement); if (e.key === "ArrowDown") { e.preventDefault(); bs[(i + 1) % bs.length].focus(); } if (e.key === "ArrowUp") { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); } if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(); anchor.focus(); } if (e.key === "Tab") { closeMenu(); anchor.focus(); } };
}
function closeMenu() { menu?.remove(); menu = null; }

/* ---------- dialogs ---------- */
const dlg = document.createElement("dialog");
dlg.className = "rdlg";
document.body.append(dlg);
let dlgBack = null;
function openDlg(title, inner, foot, { wide = false, onOpen } = {}) {
  if (!dlg.open) dlgBack = document.activeElement;
  dlg.classList.toggle("wide", wide);
  dlg.setAttribute("aria-labelledby", "dlg-h");
  dlg.innerHTML = `<div class="dh"><h2 id="dlg-h">${title}</h2><button type="button" class="ib" data-dclose aria-label="Close">${ic("x")}</button></div><div class="db">${inner}</div>${foot ? `<div class="df">${foot}</div>` : ""}`;
  if (!dlg.open) dlg.showModal();
  onOpen?.(dlg);
}
function closeDlg() { if (dlg.open) dlg.close(); }
dlg.addEventListener("close", () => { if (dlgBack?.isConnected) dlgBack.focus(); });
dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-dclose]")) closeDlg(); });
const seg = (name, opts, cur) => `<span class="seg" role="radiogroup" aria-label="${name}">${opts.map(([v, t, dot]) => `<button type="button" role="radio" aria-checked="${cur === v}" aria-pressed="${cur === v}" data-seg="${v}">${dot ? `<span class="dotc ${dot}" aria-hidden="true"></span>` : ""}${t}</button>`).join("")}</span>`;
function setSeg(root, v) { root.querySelectorAll("[data-seg]").forEach((x) => { x.setAttribute("aria-pressed", x.dataset.seg === v); x.setAttribute("aria-checked", x.dataset.seg === v); }); }
function wireSeg(root, onPick) { root.querySelectorAll(".seg").forEach((g) => g.querySelectorAll("[data-seg]").forEach((b) => (b.onclick = () => { setSeg(g, b.dataset.seg); onPick?.(b.dataset.seg); }))); }
const swRow = (id, title, hint, v) => `<div class="srow"><span class="st"><b id="${id}-l">${title}</b>${hint ? `<span class="hint">${hint}</span>` : ""}</span><button type="button" class="sw" role="switch" aria-checked="${v}" aria-labelledby="${id}-l" data-sw="${id}"></button></div>`;
function wireSw(root, onChange) { root.querySelectorAll("[data-sw]").forEach((b) => (b.onclick = () => { const v = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", v); onChange?.(b.dataset.sw, v); })); }
const GAMES = [
  { id: "g1", t: "ayush – knightowl_22, 1–0", sub: "Sicilian Defense: Alapin Variation · Rapid · Today", side: "w", pgn: "1.e4 c5 2.c3 Nf6 3.e5 Nd5 4.d4 cxd4" },
  { id: "g2", t: "pawnstorm – ayush, 0–1", sub: "Ruy Lopez: Closed, Chigorin · Rapid · 19 Dec", side: "b", pgn: "1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Be7" },
  { id: "g3", t: "lucasfisch – ayush, 1–0", sub: "French Defense: Exchange Variation · Blitz · Yesterday", side: "b", pgn: "1.e4 e6 2.d4 d5 3.exd5 exd5" },
];
function newRepDialog(start = "start") {
  let color = "w", from = start === "fen" || start === "game" ? start : "start";
  if (from === "game") color = GAMES[0].side;
  openDlg("New repertoire", `
    <label class="f"><span>Name</span><input type="text" id="nr-name" placeholder="My 1.e4 repertoire" autocomplete="off"></label>
    <div class="f"><span>Repertoire colour</span>${seg("Repertoire colour", [["w", "White", "w"], ["b", "Black", "b"]], color)}</div>
    <div class="f"><span id="nr-from">Start from</span><div class="opts" role="radiogroup" aria-labelledby="nr-from">
      <label class="opt"><input type="radio" name="nr-from" value="start"${from === "start" ? " checked" : ""}><span class="ot"><b>Initial position</b><span>Play the first move on the board.</span></span></label>
      <label class="opt"><input type="radio" name="nr-from" value="fen"${from === "fen" ? " checked" : ""}><span class="ot"><b>From FEN</b><span>A position you set up or copied.</span><input type="text" id="nr-fen" placeholder="rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2" aria-label="FEN" spellcheck="false"></span></label>
      <label class="opt"><input type="radio" name="nr-from" value="game"${from === "game" ? " checked" : ""}><span class="ot"><b>From a game</b><span>Its opening moves become the first chapter.</span></span></label>
    </div></div>
    <div class="f games" id="nr-games"${from === "game" ? "" : " hidden"}><span id="nr-gl">Game</span><div class="opts" role="radiogroup" aria-labelledby="nr-gl">${GAMES.map((g, i) => `<label class="opt"><input type="radio" name="nr-game" value="${g.id}"${i === 0 ? " checked" : ""}><span class="ot"><b>${esc(g.t)}</b><span>${esc(g.sub)}</span></span></label>`).join("")}</div></div>
    <p class="err" id="nr-err" role="alert" hidden></p>`,
    `<button type="button" class="btn ghost" data-dclose>Cancel</button><button type="button" class="btn pri" id="nr-go">Create repertoire</button>`, {
    onOpen(d) {
      const game = () => GAMES.find((x) => x.id === d.querySelector('[name="nr-game"]:checked').value);
      const setCol = (c) => { color = c; setSeg(d, c); };
      wireSeg(d, (v) => { color = v; });
      d.querySelectorAll('[name="nr-from"]').forEach((r) => (r.onchange = () => { from = r.value; d.querySelector("#nr-games").hidden = from !== "game"; if (from === "game") setCol(game().side); }));
      d.querySelectorAll('[name="nr-game"]').forEach((r) => (r.onchange = () => setCol(game().side)));
      d.querySelector("#nr-fen").onfocus = () => { d.querySelector('[name="nr-from"][value="fen"]').checked = true; from = "fen"; d.querySelector("#nr-games").hidden = true; };
      d.querySelector("#nr-name").focus();
      d.querySelector("#nr-go").onclick = () => {
        const err = d.querySelector("#nr-err"), name = d.querySelector("#nr-name").value.trim() || (color === "w" ? "New White repertoire" : "New Black repertoire");
        let fen = C.START, pgn = "", title = "Chapter 1", opening = "Starting position";
        if (from === "fen") {
          fen = d.querySelector("#nr-fen").value.trim();
          if (fen.split(" ")[0].split("/").length !== 8) { err.hidden = false; err.textContent = "That isn't a FEN: it needs 8 ranks separated by /. Paste it again, or set the position up in the position editor."; d.querySelector("#nr-fen").focus(); return; }
          if (fen.split(" ").length < 4) fen += " w - - 0 1";
          opening = "From a position";
        }
        if (from === "game") { const g = game(); pgn = g.pgn; title = "From your game"; opening = g.sub.split(" · ")[0]; }
        const rep = { id: "r" + seq++, name, color, total: 0, mastered: 0, learning: 0, due: 0, last: "Just now", perfect: [0, 0], created: true, flags: [],
          chapters: [{ id: "c1", title, opening, eco: "—", moves: pgn ? pgn.split(" ").length : 0, due: 0, fen, pgn }] };
        build(rep); D.reps.push(rep);
        closeDlg(); openStudy(rep.id, "c1"); say(`Created ${name}.`);
      };
    },
  });
}
const IMPORT = [
  { t: "Advance Variation", o: "Caro-Kann Defense: Advance Variation", e: "B12", m: "1. e4 c6 2. d4 d5 3. e5 Bf5 … · 4 lines · 65 moves" },
  { t: "Exchange Variation", o: "Caro-Kann Defense: Exchange Variation", e: "B13", m: "1. e4 c6 2. d4 d5 3. exd5 cxd5 … · 3 lines · 38 moves" },
  { t: "Panov Attack", o: "Caro-Kann Defense: Panov Attack", e: "B14", m: "1. e4 c6 2. d4 d5 3. exd5 cxd5 4. c4 … · 2 lines · 27 moves" },
  { t: "Classical", o: "Caro-Kann Defense: Classical Variation", e: "B18", m: "1. e4 c6 2. d4 d5 3. Nc3 dxe4 … · 5 lines · 61 moves" },
  { t: "Two Knights", o: "Caro-Kann Defense: Two Knights Attack", e: "B11", m: "1. e4 c6 2. Nc3 d5 3. Nf3 … · 2 lines · 24 moves" },
  { t: "Fantasy", o: "Caro-Kann Defense: Maróczy Variation", e: "B12", m: "1. e4 c6 2. d4 d5 3. f3 … · 1 line · 11 moves" },
];
const SAMPLE_PGN = `[Event "Caro-Kann: Advance Variation"]\n[Orientation "black"]\n\n1. e4 c6 2. d4 d5 3. e5 Bf5 4. Nf3 e6 5. Be2 c5 *`;
function importDialog(into) {
  const target = into ? repById(into) : null;
  openDlg(target ? `Import PGN into ${esc(target.name)}` : "Import PGN", `
    <label class="f"><span>PGN</span><textarea id="ip-pgn" spellcheck="false" placeholder="Paste PGN: one game per chapter. A Lichess study export works."></textarea></label>
    <div><button type="button" class="btn" id="ip-file">${ic("folder-open", 14)}Open a PGN file…</button></div>`,
    `<button type="button" class="btn ghost" data-dclose>Cancel</button><button type="button" class="btn pri" id="ip-prev">Preview</button>`, {
    onOpen(d) {
      const ta = d.querySelector("#ip-pgn");
      d.querySelector("#ip-file").onclick = () => { ta.value = SAMPLE_PGN; ta.focus(); };
      ta.focus();
      d.querySelector("#ip-prev").onclick = () => { if (!ta.value.trim()) ta.value = SAMPLE_PGN; importPreview(target); };
    },
  });
}
function importPreview(target) {
  let color = "b";
  openDlg(target ? `Import PGN into ${esc(target.name)}` : "Import PGN", `
    ${target ? "" : `<div class="f"><span>New repertoire</span><input type="text" id="ip-name" value="Caro-Kann" aria-label="Repertoire name">${seg("Repertoire colour", [["w", "White", "w"], ["b", "Black", "b"]], color)}<span class="hint">Suggested from the PGN. Chapters are grouped by the part of the opening before the colon.</span></div>`}
    <dl class="stats"><div><dt>New moves</dt><dd>238</dd></div><div><dt>Your moves to practise</dt><dd>118</dd></div><div><dt>Positions with several of your moves</dt><dd class="warn">1</dd></div></dl>
    <div class="opts">${IMPORT.map((r, i) => `<div class="irow"><input type="checkbox" checked id="ip-${i}" aria-label="Include ${esc(r.t)}"><div class="ic"><input type="text" value="${esc(r.t)}" aria-label="Chapter name"><input type="text" value="${esc(r.o)}" aria-label="Opening"><span class="bdg">${r.e}</span></div><span class="mono">${esc(r.m)}</span></div>`).join("")}</div>`,
    `<button type="button" class="btn ghost" id="ip-back">Back</button><span class="grow"></span><button type="button" class="btn ghost" data-dclose>Cancel</button><button type="button" class="btn pri" id="ip-go">Import 6 chapters</button>`, {
    wide: true,
    onOpen(d) {
      wireSeg(d, (v) => (color = v));
      d.querySelector("#ip-back").onclick = () => importDialog(target?.id);
      const checked = () => d.querySelectorAll(".irow input[type=checkbox]:checked").length;
      d.querySelectorAll(".irow input[type=checkbox]").forEach((c) => (c.onchange = () => { const n = checked(), b = d.querySelector("#ip-go"); b.textContent = `Import ${n} chapter${n === 1 ? "" : "s"}`; b.disabled = !n; }));
      (d.querySelector("#ip-name") || d.querySelector(".irow input"))?.focus();
      d.querySelector("#ip-go").onclick = () => {
        const n = checked(), name = target ? target.name : d.querySelector("#ip-name").value.trim() || "Imported repertoire";
        if (target) { closeDlg(); return missing(`Import into ${target.name}`, "file-up", "Importing into an existing repertoire isn't in the prototype yet. Nothing was added."); }
        // known length: one column of dots per chapter read; Done holds, then the dialog closes
        const foot = d.querySelector(".df");
        d.querySelector(".db").inert = true; d.querySelector("[data-dclose]").disabled = true;
        foot.innerHTML = `<span role="status" class="ipg" data-loader="bar" data-value="0" data-max="${n}" data-label="Importing 0 of ${n} chapters" data-key="rep-import"></span>`;
        const bar = foot.firstElementChild;
        let k = 0;
        const tick = setInterval(() => {
          if (!dlg.open) return clearInterval(tick);
          k++; bar.dataset.value = k; bar.dataset.label = `Importing ${k} of ${n} chapters`;
          if (k < n) return;
          clearInterval(tick);
          SHELL.patterns.finish(bar).then(() => { if (dlg.open) finishImport(n, name); });
        }, 220);
      };
      function finishImport(n, name) {
        const src = D.reps.find((r) => r.id === "caro");
        const rep = { ...src, id: "r" + seq++, name, color, due: 0, mastered: 0, learning: 0, last: "Just now", perfect: [0, 9], created: true, flags: [], chapters: src.chapters.slice(0, n).map((c) => ({ id: c.id, title: c.title, opening: c.opening, eco: c.eco, moves: c.moves, due: 0, pgn: c.pgn, kind: c.kind })) };
        build(rep); D.reps.push(rep);
        closeDlg(); say(`Imported ${n} chapter${n === 1 ? "" : "s"} into ${name}.`); paint();
      }
    },
  });
}
function practiceSettingsDialog() {
  const S = st.settings;
  openDlg("Practice settings", `
    <label class="f"><span>New moves per day</span><span class="hint">The prototype keeps the limit at 10 whatever you pick.</span><select id="ps-day">${[["0", "No limit"], ["5", "5"], ["10", "10"], ["20", "20"], ["50", "50"]].map(([v, t]) => `<option value="${v}"${S.perDay === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>
    ${swRow("ps-show", "Show the move on new positions", "The first time a position comes up, its move is shown; play it to continue.", S.show)}
    ${swRow("ps-snd", "Right and wrong sounds", "", S.sounds)}`,
    `<button type="button" class="btn pri" data-dclose>Done</button>`, {
    onOpen(d) { d.querySelector("#ps-day").onchange = (e) => (S.perDay = e.target.value); wireSw(d, (k, v) => { if (k === "ps-show") S.show = v; else S.sounds = v; }); d.querySelector("#ps-day").focus(); },
  });
}
function howDialog() {
  openDlg("How practice works", `<p>Every move of yours is practised on its own. Right answers push its next review further out (1, 3, 7, 14, 30, 60 days); a miss, in practice or in a recent game, brings it back to the start.</p>
    <dl class="how"><dt>Due</dt><dd>Scheduled for today or earlier.</dd><dt>Learning</dt><dd>New or missed recently; it comes back within 20 minutes.</dd><dt>Mastered</dt><dd>Next review 21 or more days away.</dd><dt>Learn new</dt><dd>Moves you haven't practised, nearest the start of each line first, up to the daily limit.</dd><dt>Practise early</dt><dd>Today's learning moves without waiting for them to fall due.</dd><dt>Rehearse lines</dt><dd>A chapter's lines from the start; you play your moves. Nothing is scheduled.</dd><dt>Weak spots</dt><dd>Positions where you left your repertoire in real games, then the replies you meet most.</dd><dt>Perfect line</dt><dd>A line from its chapter's start to its end where your latest answer to every move of yours was right.</dd></dl>`,
    `<button type="button" class="btn pri" data-dclose>Done</button>`, { onOpen(d) { d.querySelector(".df .btn.pri").focus(); } });
}
function repSettingsDialog(repId) {
  const rep = repId ? repById(repId) : st.study?.rep || repById("caro");
  openDlg(`${esc(rep.name)} settings`, `
    <div class="f"><span>Practice</span>${seg("Practice", [["positions", "Positions"], ["lines", "Lines"]], "positions")}<span class="hint">Positions reviews what's due first, then new ones. Lines rehearses a chapter's lines from the start.</span></div>
    <label class="f"><span>Max depth</span><select><option>No limit</option><option>Move 10</option><option selected>Move 15</option><option>Move 20</option></select></label>
    <label class="f"><span>Next card</span><select><option selected>When I press Next</option><option>After 0.6 s</option><option>After 1.5 s</option><option>After 3 s</option></select></label>
    ${st.view === "study" ? swRow("rs-arrows", "Repertoire arrows", "Off: quiz yourself while studying.", st.arrows) : ""}`,
    `<button type="button" class="btn ghost" data-dclose>Cancel</button><button type="button" class="btn pri" id="rs-save">Save</button>`, {
    onOpen(d) {
      wireSeg(d); let arrows = st.arrows; wireSw(d, (k, v) => (arrows = v));
      d.querySelector(".seg button").focus();
      d.querySelector("#rs-save").onclick = () => { st.arrows = arrows; store.set("rep-arrows", arrows ? "1" : "0"); closeDlg(); if (st.view === "study") paintBoard(); };
    },
  });
}
function confirmDiscard(go, stay) {
  const n = st.staged.length;
  openDlg(`Discard ${n} unsaved move${n > 1 ? "s" : ""}?`, `<p>${st.staged.map(mvHTML).join(", ")} ${n > 1 ? "aren't" : "isn't"} in the repertoire yet. Add ${n > 1 ? "them" : "it"} from the New moves card to keep ${n > 1 ? "them" : "it"}.</p>`,
    `<button type="button" class="btn ghost" id="cd-stay">Keep editing</button><button type="button" class="btn pri" id="cd-go">Discard</button>`, {
    onOpen(d) { d.querySelector("#cd-stay").focus(); d.querySelector("#cd-stay").onclick = () => { closeDlg(); stay?.(); }; d.querySelector("#cd-go").onclick = () => { clearStaged(); st.on.delete("staged"); closeDlg(); go(); }; },
  });
}
function confirmDelete(r) {
  openDlg(`Delete ${esc(r.name)}?`, `<p>Its ${r.chapters.length} chapters and practice history go to the trash for 30 days, then they're gone.</p>`,
    `<button type="button" class="btn ghost" data-dclose>Cancel</button><button type="button" class="btn pri" id="dl-go">Delete</button>`, {
    onOpen(d) { d.querySelector("[data-dclose]").focus(); d.querySelector("#dl-go").onclick = () => { D.reps.splice(D.reps.indexOf(r), 1); if (st.study?.rep === r) st.study = null; closeDlg(); say(`${r.name} is in the trash for 30 days.`); paint(); }; },
  });
}
function renameDialog(r) {
  openDlg("Edit repertoire", `<label class="f"><span>Name</span><input type="text" id="rn" value="${esc(r.name)}"></label><div class="f"><span>Repertoire colour</span>${seg("Repertoire colour", [["w", "White", "w"], ["b", "Black", "b"]], r.color)}</div>`,
    `<button type="button" class="btn ghost" data-dclose>Cancel</button><button type="button" class="btn pri" id="rn-go">Save</button>`, {
    onOpen(d) { let c = r.color; wireSeg(d, (v) => (c = v)); const i = d.querySelector("#rn"); i.focus(); i.select(); d.querySelector("#rn-go").onclick = () => { r.name = i.value.trim() || r.name; r.color = c; closeDlg(); paint(); }; },
  });
}

/* ---------- adding staged moves, undo ---------- */
function commit(chId, studyOnly) {
  const S = st.study, moved = [...st.staged];
  moved.forEach((k) => { k.staged = false; if (studyOnly && k.mine) k.so = true; });
  if (S.unprepared) S.from = null;
  st.staged = []; S.unprepared = null; st.on.delete("staged");
  st.undo.push({ type: "add", nodes: moved }); st.redo = [];
  const n = moved.length, elsewhere = chId !== S.ch.id;
  say(`Added ${n} move${n > 1 ? "s" : ""} to ${S.ch.title}${studyOnly ? " as study-only" : ""}.`);
  if (elsewhere) missing(chId === "new" ? "Add to a new chapter" : "Add to another chapter", "plus", `Not in the prototype yet: the moves were added to ${S.ch.title}.`);
  paintStudy(); paintProto();
}
function undo() {
  const a = st.undo.pop(); if (!a || !st.study) return;
  if (a.type === "add") { a.nodes.forEach((k) => { k.parent.kids = k.parent.kids.filter((x) => x !== k); }); if (a.nodes.some((k) => k === st.study.node || pathOf(st.study.node).includes(k))) st.study.node = a.nodes[0].parent; }
  if (a.type === "remove") a.parent.kids.splice(a.at, 0, a.node);
  st.redo.push(a); say("Undone."); paintStudy();
}
function redo() {
  const a = st.redo.pop(); if (!a || !st.study) return;
  if (a.type === "add") a.nodes.forEach((k) => { if (!k.parent.kids.includes(k)) k.parent.kids.push(k); });
  if (a.type === "remove") a.parent.kids = a.parent.kids.filter((x) => x !== a.node);
  st.undo.push(a); paintStudy();
}
function choiceMenu(btn, node) {
  const S = st.study, items = [];
  if (node.mine) items.push({ v: "pref", t: "Make preferred", icon: "star", disabled: node.parent.kids[0] === node }, { v: "so", t: node.so ? "Practise it" : "Make study-only", icon: node.so ? "graduation-cap" : "eye" });
  items.push({ v: "go", t: "Go to move", icon: "chevron-right" }, "-", { v: "rm", t: "Remove", icon: "trash-2", danger: true });
  openMenu(btn, items, (v) => {
    if (v === "go") return goNode(node);
    if (v === "pref") { const p = node.parent; p.kids = [node, ...p.kids.filter((x) => x !== node)]; say(`${mvTxt(node)} is your preferred move here.`); }
    if (v === "so") { node.so = !node.so; say(node.so ? `${mvTxt(node)} is study-only: it isn't practised.` : `${mvTxt(node)} is practised again.`); }
    if (v === "rm") { const p = node.parent, at = p.kids.indexOf(node); p.kids.splice(at, 1); st.undo.push({ type: "remove", parent: p, node, at }); st.redo = []; if (pathOf(S.node).includes(node)) S.node = p; say(`Removed ${mvTxt(node)} and what follows. Undo with ⌘Z.`); }
    paintStudy();
  }, `${mvHTML(node)} · ${esc(node.ch.title)}`);
}

/* ---------- views ---------- */
function setView(v, push = true) {
  if (v === "study" && !st.study) return openStudy("caro", "adv");
  if (v === "session" && !st.sess) return startSession("review");
  if (st.view === "study" && v !== "study" && st.staged.length) return confirmDiscard(() => setView(v, push));
  st.view = v; st.bsel = null;
  if (push) {
    const p = new URLSearchParams({ view: v });
    if (v === "study") { p.set("rep", st.study.rep.id); p.set("ch", st.study.ch.id); }
    if (v === "session") p.set("session", st.sess.mode);
    if (location.search !== "?" + p) history.pushState({ v }, "", "?" + p);
  }
  paint();
}
addEventListener("popstate", () => { const v = new URLSearchParams(location.search).get("view") || "list"; clearStaged(); st.view = v === "study" && !st.study ? "list" : v === "session" && !st.sess ? "practice" : ["list", "study", "practice", "session"].includes(v) ? v : "list"; paint(); });
let opened = "";
function coachOpener() {
  const S = st.study;
  if (st.view === "study" && S) {
    const f = flagsOf(S.rep).find((x) => x.kind === "answer");
    return f ? { text: `This is ${esc(S.rep.name)}. One gap to close: ${esc(f.detail.charAt(0).toLowerCase() + f.detail.slice(1))}. Want to look at it together?`, acts: ["What should I play there?", "Explain this position"] }
      : { text: `This is ${esc(S.rep.name)}, ${esc(S.ch.title)}. Ask me why a move is played, or what players at your level try here.`, acts: ["Explain this position", "What do people play here?"] };
  }
  if (st.view === "session") return { text: "I stay quiet while you practise. Ask me after a card why the move is played.", acts: ["Why is this the move?"] };
  if (!reps().length) return { text: "No repertoire yet. Tell me what you play and I'll help you start one, or import a PGN.", acts: ["Help me pick a Black defence", "What can you do?"] };
  return totalDue() ? { text: `${totalDue()} positions are due in 1.e4 for White. Want to run through them?`, acts: [`Review ${totalDue()} positions`, "What should I add next?"] }
    : { text: "Nothing is due today. Learn a few new moves, or ask me which gaps matter most.", acts: ["Which gaps matter most?", "What should I add next?"] };
}
function paint() { keepFocus(paint0); }
function paint0() {
  closeMenu();
  $(".offl").hidden = !on("offline");
  if (st.view === "list") paintList();
  else if (st.view === "practice") paintPractice();
  else if (st.view === "study") paintStudy();
  else paintSession();
  if (st.view === "list" || st.view === "practice") paintBar();
  main.dataset.view = st.view;
  paintProto();
  // the sidebar's Repertoire count is what is due; the account line says when you're offline
  document.querySelectorAll(".ni .n").forEach((n) => { if (n.closest(".ni").textContent.includes("Repertoire")) { const d = totalDue(); n.hidden = !d; n.textContent = d; } });
  const acct = document.querySelector(".acct .an span"); if (acct) acct.textContent = on("offline") ? "Offline · saved here" : "Synced just now";
  const chat = document.querySelector(".coachcol [data-chat]"), op = coachOpener();
  if (chat?.setOpener && op.text !== opened) { chat.setOpener(op); opened = op.text; }
}

/* ---------- prototype controls ---------- */
const proto = document.querySelector(".proto");
function paintProto() {
  proto.querySelectorAll("[data-pview]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.pview === st.view));
  const k = [...st.on].sort().join();
  proto.querySelectorAll("[data-data]").forEach((b) => b.setAttribute("aria-pressed", [...PRESETS[b.dataset.data]].sort().join() === k));
  proto.querySelector('[data-pgrp="data"]').hidden = st.view === "session";
  proto.querySelector('[data-pgrp="sess"]').hidden = st.view !== "session";
  const ph = st.sess?.phase || "";
  proto.querySelectorAll("[data-pstate]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.pstate === ph));
  const Cn = proto.querySelector("#conds");
  Cn.hidden = !st.conds;
  proto.querySelector('[data-act="conds"]').setAttribute("aria-expanded", st.conds);
  Cn.innerHTML = CONDS.map(([c, t]) => `<label><input type="checkbox" data-cond="${c}"${on(c) ? " checked" : ""}>${t}</label>`).join("");
}
function applyConds(prev) {
  if (st.study) {
    if (on("staged") && !prev.has("staged")) stageSample();
    if (!on("staged") && prev.has("staged")) { clearStaged(); if (!findNode(st.study.node.id)) st.study.node = landing(st.study.rep, st.study.ch); }
    if (on("banner") !== prev.has("banner")) { st.study.from = on("banner") ? "forgot" : null; st.study.fromNode = st.study.node; }
  }
  if (!on("archived")) st.showArch = false;
}

/* ---------- events ---------- */
document.addEventListener("click", (e) => {
  if (menu && !menu.contains(e.target)) closeMenu();
  if (dlg.contains(e.target)) return;
  const t = e.target.closest("button,[data-view]");
  if (!t) return;
  const d = t.dataset;
  if (d.pview) return setView(d.pview);
  if (d.data) { const prev = new Set(st.on); st.on = new Set(PRESETS[d.data]); applyConds(prev); return paint(); }
  if (d.act === "conds") { st.conds = !st.conds; return paintProto(); }
  if (d.pstate) return setSessState(d.pstate);
  if (!main.contains(t)) return;
  const cx = e.target.closest("[data-close]"); if (cx) return closeDoc(cx.dataset.close);
  if (d.view) return setView(d.view);
  if (d.exp) { st.exp.has(d.exp) ? st.exp.delete(d.exp) : st.exp.add(d.exp); paintList(); return main.querySelector(`[data-exp="${d.exp}"]`)?.focus(); }
  if (d.study) return openStudy(d.study, d.ch, { panel: d.panel, line: d.line });
  if (d.start) return startSession(d.start, d.rep, d.ch);
  if (d.create) return d.create === "pgn" ? importDialog() : newRepDialog(d.create);
  if (d.more) {
    const r = repById(d.more);
    return openMenu(t, [{ v: "study", t: "Open in Study", icon: "book-marked" }, { v: "edit", t: "Edit…", icon: "pencil" }, { v: "imp", t: "Import PGN…", icon: "file-up" }, { v: "exp", t: "Export PGN", icon: "download" }, { v: "dup", t: "Duplicate", icon: "copy" }, { v: "check", t: "Check health", icon: "circle-check" }, "-", { v: "arch", t: r.archived ? "Restore" : "Archive", icon: "archive" }, { v: "del", t: "Delete…", icon: "trash-2", danger: true }], (v) => {
      if (v === "study") return openStudy(r.id);
      if (v === "edit") return renameDialog(r);
      if (v === "imp") return importDialog(r.id);
      if (v === "exp") return missing("Export PGN", "download");
      if (v === "dup") { const c = { ...r, id: "r" + seq++, name: r.name + " (copy)", created: true, last: "Just now", flags: [], chapters: r.chapters.map((x) => ({ ...x, root: undefined })) }; build(c); D.reps.splice(D.reps.indexOf(r) + 1, 0, c); say(`Duplicated as ${c.name}.`); return paint(); }
      if (v === "check") return missing("Check health", "circle-check");
      if (v === "arch") { if (r.archived) return unarchive(r); D.reps.splice(D.reps.indexOf(r), 1); r.archived = true; D.archived.push(r); st.on.add("archived"); if (st.study?.rep === r) st.study = null; say(`${r.name} archived. Show it with Archived.`); return paint(); }
      if (v === "del") return confirmDelete(r);
    });
  }
  if (d.pmore) {
    const r = repById(d.pmore);
    return openMenu(t, [{ v: "reh", t: "Rehearse lines", icon: "list-tree" }, ...r.chapters.filter((c) => c.kind !== "reference").map((c) => ({ v: "ch:" + c.id, t: `Practise ${c.title}`, icon: "graduation-cap" })), "-", { v: "set", t: "Repertoire settings…", icon: "settings" }], (v) => {
      if (v === "reh") return startSession("rehearse", r.id);
      if (v === "set") return repSettingsDialog(r.id);
      return startSession(sessFor(r, dueOf(r)), r.id, v.slice(3));
    });
  }
  if (d.goto) { const n = findNode(d.goto); if (n) goNode(n); return; }
  if (d.sibs) { const n = findNode(d.sibs), sibs = n.parent.kids.filter((x) => x !== n); return openMenu(t, sibs.map((x) => ({ v: x.id, html: mvHTML(x) + (x.staged ? " · not saved" : "") })), (v) => goNode(findNode(v)), "Also in this chapter"); }
  if (d.cmenu) return choiceMenu(t, findNode(d.cmenu));
  if (d.drop) { dropStaged(findNode(d.drop)); if (!st.staged.length) st.on.delete("staged"); paintStudy(); paintProto(); return main.querySelector(".nmv .ib, [data-board]")?.focus(); }
  if (d.fold) { st.fold[d.fold] = !st.fold[d.fold]; if (st.view === "study") paintStudy(); return main.querySelector(`[data-fold="${d.fold}"]`)?.focus(); }
  if (d.panel2) { st.study.panel = d.panel2; paintStudy(); return main.querySelector(`[data-panel2="${d.panel2}"]`)?.focus(); }
  if (d.chopen) { const go = () => { st.study.ch = st.study.rep.chapters.find((c) => c.id === d.chopen); st.study.node = landing(st.study.rep, st.study.ch); st.study.panel = "moves"; paintStudy(); }; return st.staged.length ? confirmDiscard(go) : go(); }
  if (d.chmenu) {
    const c = st.study.rep.chapters.find((x) => x.id === d.chmenu);
    return openMenu(t, [{ v: "rn", t: "Rename", icon: "pencil" }, { v: "op", t: "Edit opening…", icon: "book-marked" }, { v: "en", t: c.enabled ? "Disable for practice" : "Enable for practice", icon: "graduation-cap" }, { v: "kind", t: c.kind === "reference" ? "Make opening chapter" : "Make reference chapter", icon: "list-tree" }, "-", { v: "rm", t: "Remove chapter", icon: "trash-2", danger: true }], (v) => {
      if (v === "en") { c.enabled = !c.enabled; missing(`${c.title}: ${c.enabled ? "enabled" : "disabled"} for practice`, "graduation-cap", "Marked on the chapter only. Sessions don't skip disabled chapters in the prototype yet."); }
      else if (v === "kind") { c.kind = c.kind === "reference" ? "opening" : "reference"; say(c.kind === "reference" ? `${c.title} is a reference chapter: it isn't practised.` : `${c.title} is an opening chapter.`); }
      else if (v === "rm") return missing("Remove chapter", "trash-2");
      else return missing(v === "rn" ? "Rename chapter" : "Edit opening", v === "rn" ? "pencil" : "book-marked");
      paintStudy();
    });
  }
  if (d.stage) { const S = st.study; S.node = addStaged(S.node, d.stage); S.panel = "moves"; return paintStudy(); }
  if (d.flag || d.flagfix) {
    const n = findNode(d.flag || d.flagfix), S = st.study;
    S.ch = n.ch; S.panel = "moves";
    S.node = d.flagfix && n.flag?.kind === "weak" ? n.parent : n;
    if (d.flagfix) { const cands = unusedMoves(S.node), pk = (n.flag?.kind === "weak" ? ["e6"] : ["Nc6", "O-O", "h6", "e6", "Nbd7", "Nf6"]).find((s) => cands.includes(s)) || cands[0]; S.node = addStaged(S.node, pk); }
    return paintStudy();
  }
  if (d.nav) return studyNav(d.nav);
  if (d.hint) { const s = st.sess; s.hint = Math.max(s.hint, +d.hint); grade(s.hint >= 2 ? "missed" : "assisted"); return paintSession(); }
  const a = d.act2;
  if (!a) return;
  if (a === "arch") { st.showArch = !st.showArch; paintBar(); paintList(); return main.querySelector('[data-act2="arch"]')?.focus(); }
  if (a === "unarchive") return unarchive(repById(d.rep));
  if (a === "new") return openMenu(t, [{ v: "start", t: "Blank repertoire…", icon: "plus" }, { v: "fen", t: "From FEN…", icon: "layout-grid" }, { v: "game", t: "From a game…", icon: "swords" }, { v: "pgn", t: "Import PGN…", icon: "file-up" }], (v) => (v === "pgn" ? importDialog() : newRepDialog(v)));
  if (a === "retry") { st.on.delete("error"); return paint(); }
  if (a === "how") return howDialog();
  if (a === "psettings") return practiceSettingsDialog();
  if (a === "rsettings") return repSettingsDialog();
  if (a === "flip") { st.flip = !st.flip; return paintBoard(); }
  if (a === "undo") return undo();
  if (a === "redo") return redo();
  if (a === "export") return missing("Export PGN", "download");
  if (a === "practise-ch") return startSession(sessFor(st.study.rep, dueOf(st.study.rep)), st.study.rep.id, st.study.ch.id);
  if (a === "chpick") return openMenu(t, st.study.rep.chapters.map((c) => ({ v: c.id, t: `${c.title} · ${c.eco}`, checked: c === st.study.ch })), (v) => { const go = () => { st.study.ch = st.study.rep.chapters.find((c) => c.id === v); st.study.node = landing(st.study.rep, st.study.ch); paintStudy(); }; st.staged.length ? confirmDiscard(go) : go(); }, "Chapter");
  if (a === "newch") return missing("New chapter", "plus");
  if (a === "add") { const S = st.study, cur = S.ch; return openMenu(t, [cur, ...S.rep.chapters.filter((c) => c !== cur)].map((c) => ({ v: c.id, t: c.title + (c === cur ? " (this chapter)" : "") })).concat(["-", { v: "new", t: `New chapter — ${S.ch.opening}`, icon: "plus" }]), (v) => commit(v, false), "Add to"); }
  if (a === "add-so") return commit(st.study.ch.id, true);
  if (a === "discard") { clearStaged(); if (!findNode(st.study.node.id)) st.study.node = landing(st.study.rep, st.study.ch); st.on.delete("staged"); return paint(); }
  if (a === "nobanner") { st.study.from = null; st.on.delete("banner"); return paint(); }
  if (a === "hall") { st.healthAll = !st.healthAll; paintStudy(); return main.querySelector('[data-act2="hall"]')?.focus(); }
  if (a === "maiar") return openMenu(t, ["1200–1400", "1400–1600", "1600–1800", "1800–2000", "2000–2200"].map((r) => ({ v: r, t: r, checked: r === st.maiaR })), (v) => { st.maiaR = v; paintStudy(); main.querySelector('[data-act2="maiar"]')?.focus(); }, "Rating");
  if (a === "runcheck") return runCheck();
  if (a === "settings-eng") return missing("Settings › Engines");
  if (a === "next") return nextCard();
  if (a === "skip") { const s = st.sess; if (s.res[s.i] === undefined) s.res[s.i] = "skipped"; return nextCard(); }
  if (a === "retry-missed") { const s = st.sess, miss = s.cards.filter((_, i) => s.res[i] === "missed"); Object.assign(s, { cards: miss, i: 0, res: [], def: { ...s.def, title: "Retry missed" } }); cardSetup(); return paint(); }
  if (a === "back-practice") { st.sess = null; return setView("practice"); }
});
function closeDoc(which) {
  const close = () => { if (which === "study") { clearStaged(); st.study = null; if (st.view === "study") setView("list"); else paint(); } else { st.sess = null; if (st.view === "session") setView("practice"); else paint(); } main.querySelector("#tab-" + st.view)?.focus(); };
  if (which === "study" && st.staged.length) return confirmDiscard(close);
  close();
}
function unarchive(r) { D.archived.splice(D.archived.indexOf(r), 1); r.archived = false; D.reps.push(r); say(`${r.name} restored.`); paint(); }
function findNode(id) {
  let hit = null;
  allReps().forEach((r) => r.chapters.forEach((c) => (function w(n) { if (hit) return; if (n.id === id) hit = n; n.kids.forEach(w); })(c.root)));
  return hit;
}
document.addEventListener("change", (e) => {
  const k = e.target.dataset.cond;
  if (!k) return;
  const prev = new Set(st.on);
  e.target.checked ? st.on.add(k) : st.on.delete(k);
  applyConds(prev); paint();
  proto.querySelector(`[data-cond=${k}]`).focus();
});
main.addEventListener("input", (e) => {
  if (e.target.matches("[data-q]")) { st.q = e.target.value; paintList(); }
  if (e.target.matches("[data-note]")) D.notes[e.target.dataset.note] = e.target.value;
});
const typing = (el) => el && el.closest("textarea,input,select,[contenteditable],[role=separator],.rmenu,dialog,.coachcol");
document.addEventListener("keydown", (e) => {
  // tabs follow the ARIA tabs pattern: arrows move between them and open the one focused
  const tab = e.target.closest?.(".tab,.ptab");
  if (tab?.dataset.closable && e.key === "Delete") { e.preventDefault(); return closeDoc(tab.dataset.closable); }
  if (tab && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
    const sel = tab.classList.contains("tab") ? ".tab" : ".ptab", all = [...tab.parentElement.querySelectorAll(sel)], i = all.indexOf(tab);
    const n = all[e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + all.length) % all.length];
    e.preventDefault(); const id = n.id; n.click(); main.querySelector(`#${id}`)?.focus(); return;
  }
  if (typing(e.target) || e.altKey) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && st.view === "study") { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
  if (e.metaKey || e.ctrlKey) return;
  if (e.target.closest?.("[data-board]") && (e.key.startsWith("Arrow") || e.key === "Enter" || e.key === " ")) return;
  if (st.view === "study" && st.study) {
    if (e.key === "ArrowRight") { e.preventDefault(); studyNav("next"); }
    if (e.key === "ArrowLeft") { e.preventDefault(); studyNav("prev"); }
    if (e.key === "Home" && !e.target.closest("button")) { e.preventDefault(); studyNav("start"); }
    if (e.key === "End" && !e.target.closest("button")) { e.preventDefault(); studyNav("end"); }
  }
  if ((st.view === "study" || st.view === "session") && e.key.toLowerCase() === "f") { st.flip = !st.flip; paintBoard(); }
});

/* ---------- start: land where the link asked ---------- */
const mode = Q.get("mode") || Q.get("session");
const fenQ = Q.get("pos"), from = Q.get("from");
history.replaceState({ v: st.view }, "", location.search || "?view=list");
if (st.view === "study") {
  const fromKind = from === "prep" ? (Q.get("stage") ? "unprepared" : "forgot") : from;
  // you forgot a move: it's your turn there; an unprepared reply: it's theirs
  const turn = fenQ?.split(" ")[1], hit = fenQ ? nodeByFen(fenQ, fromKind === "unprepared" ? (turn === "w" ? "b" : "w") : turn) : null;
  if (fromKind === "forgot") st.on.add("banner");
  const rep = hit?.rep.id || (repById(Q.get("rep")) ? Q.get("rep") : "caro");
  openStudy(rep, hit ? hit.ch.id : Q.get("ch") || (Q.get("rep") ? null : "adv"), { node: hit?.node, line: Q.get("line"), from: fromKind, stage: Q.get("stage"), panel: Q.get("panel") });
  if (fenQ && !hit) say("That position isn't in your repertoires yet. Showing Caro-Kann.");
} else if ((st.view === "practice" || st.view === "session") && (mode || Q.get("line"))) {
  startSession(Q.get("line") && !mode ? "rehearse" : mode, null, null, { fen: fenQ, line: Q.get("line") });
} else if (st.view === "session") startSession("review");
else paint();
const nw = Q.get("new") || Q.get("create");
if (nw) nw === "import" || nw === "pgn" ? importDialog() : newRepDialog(nw === "blank" ? "start" : nw);
})();
