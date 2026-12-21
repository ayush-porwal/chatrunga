// A small legal-move generator for the Play prototype (chessops isn't available here): FEN in and
// out, legal moves with castling, en passant and promotion, SAN with disambiguation, check, mate,
// stalemate and bare-kings draws. Squares are 0–63 in FEN order: 0 = a8, 63 = h1.
(() => {
const FILES = "abcdefgh";
const name = (i) => FILES[i % 8] + (8 - (i >> 3));
const idx = (s) => (8 - +s[1]) * 8 + FILES.indexOf(s[0]);
const colorOf = (p) => (p ? (p === p.toUpperCase() ? "w" : "b") : null);
const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KG = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);

function parse(fen) {
  const [rows, turn = "w", castle = "-", ep = "-", half = "0", full = "1"] = fen.trim().split(/\s+/);
  const b = [];
  for (const ch of rows.replace(/\//g, "")) /\d/.test(ch) ? b.push(...Array(+ch).fill(null)) : b.push(ch);
  return { b, turn, castle: castle === "-" ? "" : castle, ep: ep === "-" ? -1 : idx(ep), half: +half, full: +full };
}
function fen(s) {
  let out = "";
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let f = 0; f < 8; f++) { const p = s.b[r * 8 + f]; if (!p) e++; else { if (e) out += e; e = 0; out += p; } }
    if (e) out += e;
    if (r < 7) out += "/";
  }
  return `${out} ${s.turn} ${s.castle || "-"} ${s.ep < 0 ? "-" : name(s.ep)} ${s.half} ${s.full}`;
}

// is square i attacked by colour c?
function attacked(s, i, c) {
  const f = i % 8, r = i >> 3, up = c === "w" ? 1 : -1; // a white pawn attacks from the rank below (r + 1)
  const P = c === "w" ? "P" : "p", N = c === "w" ? "N" : "n", K = c === "w" ? "K" : "k";
  const BQ = c === "w" ? "BQ" : "bq", RQ = c === "w" ? "RQ" : "rq";
  for (const df of [-1, 1]) { const j = at(f + df, r + up); if (j >= 0 && s.b[j] === P) return true; }
  for (const [df, dr] of KN) { const j = at(f + df, r + dr); if (j >= 0 && s.b[j] === N) return true; }
  for (const [df, dr] of KG) { const j = at(f + df, r + dr); if (j >= 0 && s.b[j] === K) return true; }
  for (const [dirs, set] of [[DIAG, BQ], [ORTH, RQ]]) for (const [df, dr] of dirs) {
    let ff = f + df, rr = r + dr;
    while (at(ff, rr) >= 0) { const p = s.b[at(ff, rr)]; if (p) { if (set.includes(p)) return true; break; } ff += df; rr += dr; }
  }
  return false;
}
const kingSq = (s, c) => s.b.indexOf(c === "w" ? "K" : "k");
const inCheck = (s, c = s.turn) => attacked(s, kingSq(s, c), c === "w" ? "b" : "w");

function pseudo(s) {
  const c = s.turn, them = c === "w" ? "b" : "w", out = [];
  const add = (from, to, extra = {}) => out.push({ from, to, ...extra });
  s.b.forEach((p, i) => {
    if (colorOf(p) !== c) return;
    const f = i % 8, r = i >> 3, t = p.toUpperCase();
    if (t === "P") {
      const dr = c === "w" ? -1 : 1, start = c === "w" ? 6 : 1, last = c === "w" ? 0 : 7;
      const one = at(f, r + dr);
      const push = (to, x) => (to >> 3) === last ? "QRBN".split("").forEach((q) => add(i, to, { ...x, promo: q })) : add(i, to, x);
      if (one >= 0 && !s.b[one]) { push(one); const two = at(f, r + 2 * dr); if (r === start && !s.b[two]) add(i, two, { double: true }); }
      for (const df of [-1, 1]) {
        const to = at(f + df, r + dr);
        if (to < 0) continue;
        if (colorOf(s.b[to]) === them) push(to, { cap: true });
        else if (to === s.ep) add(i, to, { cap: true, ep: true });
      }
      return;
    }
    const step = (dirs, slide) => dirs.forEach(([df, dr]) => {
      let ff = f + df, rr = r + dr;
      while (at(ff, rr) >= 0) {
        const to = at(ff, rr), q = s.b[to];
        if (!q) add(i, to); else { if (colorOf(q) === them) add(i, to, { cap: true }); break; }
        if (!slide) break;
        ff += df; rr += dr;
      }
    });
    if (t === "N") step(KN, false);
    if (t === "B") step(DIAG, true);
    if (t === "R") step(ORTH, true);
    if (t === "Q") step([...DIAG, ...ORTH], true);
    if (t === "K") {
      step(KG, false);
      const home = c === "w" ? 60 : 4, [k, q] = c === "w" ? ["K", "Q"] : ["k", "q"];
      if (i === home && !attacked(s, home, them)) {
        if (s.castle.includes(k) && !s.b[home + 1] && !s.b[home + 2] && !attacked(s, home + 1, them) && !attacked(s, home + 2, them)) add(i, home + 2, { castle: "k" });
        if (s.castle.includes(q) && !s.b[home - 1] && !s.b[home - 2] && !s.b[home - 3] && !attacked(s, home - 1, them) && !attacked(s, home - 2, them)) add(i, home - 2, { castle: "q" });
      }
    }
  });
  return out;
}

function make(s, m) {
  const b = s.b.slice(), p = b[m.from], c = s.turn;
  b[m.to] = m.promo ? (c === "w" ? m.promo : m.promo.toLowerCase()) : p;
  b[m.from] = null;
  if (m.ep) b[m.to + (c === "w" ? 8 : -8)] = null;
  if (m.castle === "k") { b[m.from + 1] = b[m.from + 3]; b[m.from + 3] = null; }
  if (m.castle === "q") { b[m.from - 1] = b[m.from - 4]; b[m.from - 4] = null; }
  let castle = s.castle;
  const drop = (chars) => { for (const ch of chars) castle = castle.replace(ch, ""); };
  if (p === "K") drop("KQ"); if (p === "k") drop("kq");
  for (const sq of [m.from, m.to]) { if (sq === 63) drop("K"); if (sq === 56) drop("Q"); if (sq === 7) drop("k"); if (sq === 0) drop("q"); }
  return {
    b, turn: c === "w" ? "b" : "w", castle,
    ep: m.double ? (m.from + m.to) / 2 : -1,
    half: p.toUpperCase() === "P" || m.cap ? 0 : s.half + 1,
    full: s.full + (c === "b" ? 1 : 0),
  };
}

const legal = (s) => pseudo(s).filter((m) => !inCheck(make(s, m), s.turn));

function san(s, m, all = legal(s)) {
  const p = s.b[m.from].toUpperCase();
  let out;
  if (m.castle) out = m.castle === "k" ? "O-O" : "O-O-O";
  else if (p === "P") out = (m.cap ? FILES[m.from % 8] + "x" : "") + name(m.to) + (m.promo ? "=" + m.promo : "");
  else {
    const rivals = all.filter((o) => o.to === m.to && o.from !== m.from && s.b[o.from].toUpperCase() === p);
    let dis = "";
    if (rivals.length) {
      if (!rivals.some((o) => o.from % 8 === m.from % 8)) dis = FILES[m.from % 8];
      else if (!rivals.some((o) => o.from >> 3 === m.from >> 3)) dis = String(8 - (m.from >> 3));
      else dis = name(m.from);
    }
    out = p + dis + (m.cap ? "x" : "") + name(m.to);
  }
  const next = make(s, m);
  if (inCheck(next)) out += legal(next).length ? "+" : "#";
  return out;
}

// how the position stands: null while play goes on
function status(s) {
  const moves = legal(s);
  if (!moves.length) return inCheck(s) ? { end: "mate", winner: s.turn === "w" ? "b" : "w" } : { end: "stalemate" };
  const rest = s.b.filter((p) => p && p.toUpperCase() !== "K");
  if (!rest.length || (rest.length === 1 && "NB".includes(rest[0].toUpperCase()))) return { end: "material" };
  if (s.half >= 100) return { end: "fifty" };
  return null;
}

// The most material the side to move wins at once with one capture, counting a recapture: a
// victim worth more than the capturer, or any piece left undefended. Null when nothing can be taken.
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function threat(s) {
  let best = null;
  for (const m of legal(s)) {
    if (!m.cap) continue;
    const victim = m.ep ? 1 : VAL[s.b[m.to].toLowerCase()];
    const after = make(s, m);
    const gain = victim - (attacked(after, m.to, after.turn) ? VAL[s.b[m.from].toLowerCase()] : 0);
    if (!best || gain > best.gain) best = { m, gain, victim: m.ep ? "p" : s.b[m.to].toLowerCase() };
  }
  return best;
}

window.CHESS = { parse, fen, legal, make, san, status, inCheck, name, idx, colorOf, kingSq, threat, VAL };
})();
