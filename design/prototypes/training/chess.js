// A small legal-move generator for the Training prototype: FEN in, legal moves, SAN out.
// Squares are 0–63 with a1 = 0 and h8 = 63. Promotions are to a queen (board clicks only).
window.CHESS = (() => {
const FILES = "abcdefgh";
const name = (s) => FILES[s & 7] + ((s >> 3) + 1);
const sq = (n) => FILES.indexOf(n[0]) + (+n[1] - 1) * 8;
const white = (p) => p && p === p.toUpperCase();
const colorOf = (p) => (p ? (white(p) ? "w" : "b") : null);
const N = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const K = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]], BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const at = (s, df, dr) => { const f = (s & 7) + df, r = (s >> 3) + dr; return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f; };

function parse(fen) {
  const [place, turn = "w", castle = "-", ep = "-"] = fen.split(" ");
  const b = Array(64).fill("");
  place.split("/").forEach((row, i) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += +ch; else b[(7 - i) * 8 + f++] = ch; } });
  return { b, turn, castle: castle === "-" ? "" : castle, ep: ep === "-" ? -1 : sq(ep) };
}
function placement(pos) {
  let out = "";
  for (let r = 7; r >= 0; r--) {
    let e = 0;
    for (let f = 0; f < 8; f++) { const p = pos.b[r * 8 + f]; if (!p) e++; else { if (e) out += e; e = 0; out += p; } }
    if (e) out += e;
    if (r) out += "/";
  }
  return out;
}
const fen = (pos) => `${placement(pos)} ${pos.turn} ${pos.castle || "-"} ${pos.ep < 0 ? "-" : name(pos.ep)}`;

function attacked(pos, s, by) {
  const B = pos.b, up = by === "w" ? -1 : 1; // a pawn of `by` attacks s from one rank behind it
  for (const df of [-1, 1]) { const t = at(s, df, up); if (t >= 0 && B[t] === (by === "w" ? "P" : "p")) return true; }
  for (const [df, dr] of N) { const t = at(s, df, dr); if (t >= 0 && B[t] === (by === "w" ? "N" : "n")) return true; }
  for (const [df, dr] of K) { const t = at(s, df, dr); if (t >= 0 && B[t] === (by === "w" ? "K" : "k")) return true; }
  const slide = (dirs, kinds) => dirs.some(([df, dr]) => { let t = s; for (;;) { t = at(t, df, dr); if (t < 0) return false; const p = B[t]; if (!p) continue; return colorOf(p) === by && kinds.includes(p.toUpperCase()); } });
  return slide(ROOK, "RQ") || slide(BISHOP, "BQ");
}
const kingSq = (pos, c) => pos.b.indexOf(c === "w" ? "K" : "k");
const inCheck = (pos, c = pos.turn) => attacked(pos, kingSq(pos, c), c === "w" ? "b" : "w");

function pseudo(pos) {
  const B = pos.b, me = pos.turn, them = me === "w" ? "b" : "w", out = [];
  const add = (from, to, extra = {}) => out.push({ from, to, ...extra });
  for (let s = 0; s < 64; s++) {
    const p = B[s]; if (!p || colorOf(p) !== me) continue;
    const k = p.toUpperCase();
    if (k === "P") {
      const dir = me === "w" ? 1 : -1, start = me === "w" ? 1 : 6, last = me === "w" ? 7 : 0;
      const one = at(s, 0, dir);
      if (one >= 0 && !B[one]) {
        add(s, one, (one >> 3) === last ? { promo: "Q" } : {});
        const two = at(s, 0, 2 * dir);
        if ((s >> 3) === start && !B[two]) add(s, two);
      }
      for (const df of [-1, 1]) {
        const t = at(s, df, dir); if (t < 0) continue;
        if (B[t] && colorOf(B[t]) === them) add(s, t, (t >> 3) === last ? { promo: "Q" } : {});
        else if (t === pos.ep) add(s, t, { ep: true });
      }
    } else if (k === "N" || k === "K") {
      for (const [df, dr] of k === "N" ? N : K) { const t = at(s, df, dr); if (t >= 0 && colorOf(B[t]) !== me) add(s, t); }
      if (k === "K") {
        const r = me === "w" ? 0 : 7, rights = pos.castle, ks = me === "w" ? "K" : "k", qs = me === "w" ? "Q" : "q";
        if (s === r * 8 + 4 && !inCheck(pos, me)) {
          if (rights.includes(ks) && !B[r * 8 + 5] && !B[r * 8 + 6] && !attacked(pos, r * 8 + 5, them) && !attacked(pos, r * 8 + 6, them)) add(s, r * 8 + 6, { castle: "K" });
          if (rights.includes(qs) && !B[r * 8 + 3] && !B[r * 8 + 2] && !B[r * 8 + 1] && !attacked(pos, r * 8 + 3, them) && !attacked(pos, r * 8 + 2, them)) add(s, r * 8 + 2, { castle: "Q" });
        }
      }
    } else {
      const dirs = k === "R" ? ROOK : k === "B" ? BISHOP : [...ROOK, ...BISHOP];
      for (const [df, dr] of dirs) { let t = s; for (;;) { t = at(t, df, dr); if (t < 0) break; if (!B[t]) { add(s, t); continue; } if (colorOf(B[t]) === them) add(s, t); break; } }
    }
  }
  return out;
}
function play(pos, m) {
  const b = pos.b.slice(), p = b[m.from], me = pos.turn;
  b[m.to] = m.promo ? (me === "w" ? m.promo : m.promo.toLowerCase()) : p;
  b[m.from] = "";
  if (m.ep) b[m.to + (me === "w" ? -8 : 8)] = "";
  if (m.castle) { const r = me === "w" ? 0 : 7; if (m.castle === "K") { b[r * 8 + 5] = b[r * 8 + 7]; b[r * 8 + 7] = ""; } else { b[r * 8 + 3] = b[r * 8]; b[r * 8] = ""; } }
  let castle = pos.castle;
  const drop = (chars) => { for (const c of chars) castle = castle.replace(c, ""); };
  if (p === "K") drop("KQ"); if (p === "k") drop("kq");
  for (const s of [m.from, m.to]) { if (s === 0) drop("Q"); if (s === 7) drop("K"); if (s === 56) drop("q"); if (s === 63) drop("k"); }
  const ep = p.toUpperCase() === "P" && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1;
  return { b, turn: me === "w" ? "b" : "w", castle, ep };
}
const legal = (pos) => pseudo(pos).filter((m) => !inCheck(play(pos, m), pos.turn));
const uci = (m) => name(m.from) + name(m.to) + (m.promo ? m.promo.toLowerCase() : "");

function san(pos, m) {
  const p = pos.b[m.from].toUpperCase();
  let s;
  if (m.castle) s = m.castle === "K" ? "O-O" : "O-O-O";
  else {
    const cap = !!pos.b[m.to] || m.ep;
    if (p === "P") s = (cap ? FILES[m.from & 7] + "x" : "") + name(m.to) + (m.promo ? "=" + m.promo : "");
    else {
      const rivals = legal(pos).filter((o) => o.to === m.to && o.from !== m.from && pos.b[o.from].toUpperCase() === p);
      let dis = "";
      if (rivals.length) {
        const sameFile = rivals.some((o) => (o.from & 7) === (m.from & 7)), sameRank = rivals.some((o) => (o.from >> 3) === (m.from >> 3));
        dis = !sameFile ? FILES[m.from & 7] : !sameRank ? String((m.from >> 3) + 1) : name(m.from);
      }
      s = p + dis + (cap ? "x" : "") + name(m.to);
    }
  }
  const next = play(pos, m);
  if (inCheck(next)) s += legal(next).length ? "+" : "#";
  return s;
}
return { parse, fen, placement, legal, play, san, uci, name, sq, inCheck, colorOf };
})();
