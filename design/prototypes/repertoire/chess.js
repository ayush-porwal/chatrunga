// A small chess core for the Repertoire prototype: FEN in and out, legal moves, SAN out and in,
// so lines can be written as PGN and moves played on the board. Not a full engine: no repetition,
// no fifty-move rule, mate is not marked.
window.CHESS = (() => {
const F = "abcdefgh";
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const idx = (s) => (8 - +s[1]) * 8 + F.indexOf(s[0]);
const sqn = (i) => F[i % 8] + (8 - (i >> 3));
const colOf = (p) => (p ? (p === p.toUpperCase() ? "w" : "b") : null);
function parse(fen) {
  const [pl, turn = "w", cas = "-", ep = "-", , fm = "1"] = fen.split(" ");
  const b = [];
  pl.split("/").forEach((r) => { for (const c of r) { if (/\d/.test(c)) for (let k = 0; k < +c; k++) b.push(null); else b.push(c); } });
  return { b, turn, cas, ep, fm: +fm };
}
function fen(pos) {
  let out = "";
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let f = 0; f < 8; f++) { const p = pos.b[r * 8 + f]; if (!p) e++; else { if (e) out += e; e = 0; out += p; } }
    if (e) out += e;
    if (r < 7) out += "/";
  }
  return `${out} ${pos.turn} ${pos.cas || "-"} ${pos.ep} 0 ${pos.fm}`;
}
const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KG = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const RD = [[1, 0], [-1, 0], [0, 1], [0, -1]], BD = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const at = (f, r) => (f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f);
// squares the piece on i attacks (pawns: their capture squares)
function attacks(pos, i) {
  const p = pos.b[i], t = p.toLowerCase(), c = colOf(p), f = i % 8, r = i >> 3, out = [];
  if (t === "p") { const dr = c === "w" ? -1 : 1; [-1, 1].forEach((df) => { const j = at(f + df, r + dr); if (j >= 0) out.push(j); }); return out; }
  if (t === "n" || t === "k") { (t === "n" ? KN : KG).forEach(([df, dr]) => { const j = at(f + df, r + dr); if (j >= 0) out.push(j); }); return out; }
  const dirs = t === "r" ? RD : t === "b" ? BD : RD.concat(BD);
  dirs.forEach(([df, dr]) => { let ff = f + df, rr = r + dr; while (at(ff, rr) >= 0) { const j = at(ff, rr); out.push(j); if (pos.b[j]) break; ff += df; rr += dr; } });
  return out;
}
const attacked = (pos, sq, by) => pos.b.some((p, i) => p && colOf(p) === by && attacks(pos, i).includes(sq));
function pseudo(pos, i) {
  const p = pos.b[i], c = colOf(p), t = p.toLowerCase(), f = i % 8, r = i >> 3, out = [];
  if (t === "p") {
    const dr = c === "w" ? -1 : 1, one = at(f, r + dr);
    if (one >= 0 && !pos.b[one]) { out.push(one); const two = at(f, r + 2 * dr); if ((c === "w" ? r === 6 : r === 1) && !pos.b[two]) out.push(two); }
    attacks(pos, i).forEach((j) => { if ((pos.b[j] && colOf(pos.b[j]) !== c) || sqn(j) === pos.ep) out.push(j); });
    return out;
  }
  attacks(pos, i).forEach((j) => { if (!pos.b[j] || colOf(pos.b[j]) !== c) out.push(j); });
  if (t === "k") {
    const home = c === "w" ? 60 : 4, opp = c === "w" ? "b" : "w", K = c === "w" ? "K" : "k", Q = c === "w" ? "Q" : "q";
    if (i === home && !attacked(pos, home, opp)) {
      if (pos.cas.includes(K) && !pos.b[home + 1] && !pos.b[home + 2] && !attacked(pos, home + 1, opp)) out.push(home + 2);
      if (pos.cas.includes(Q) && !pos.b[home - 1] && !pos.b[home - 2] && !pos.b[home - 3] && !attacked(pos, home - 1, opp)) out.push(home - 2);
    }
  }
  return out;
}
function apply(pos, from, to, promo = "q") {
  const b = pos.b.slice(), p = b[from], t = p.toLowerCase(), c = colOf(p);
  let ep = "-", cas = pos.cas;
  if (t === "p" && sqn(to) === pos.ep && !b[to]) b[to + (c === "w" ? 8 : -8)] = null;
  b[to] = p; b[from] = null;
  if (t === "p" && Math.abs(to - from) === 16) ep = sqn((to + from) / 2);
  if (t === "p" && (to >> 3 === 0 || to >> 3 === 7)) b[to] = c === "w" ? promo.toUpperCase() : promo.toLowerCase();
  if (t === "k" && Math.abs(to - from) === 2) { const rf = to > from ? from + 3 : from - 4, rt = to > from ? from + 1 : from - 1; b[rt] = b[rf]; b[rf] = null; }
  const strip = (s) => { cas = cas.replace(s, ""); };
  if (t === "k") c === "w" ? (strip("K"), strip("Q")) : (strip("k"), strip("q"));
  [[63, "K"], [56, "Q"], [7, "k"], [0, "q"]].forEach(([s, k]) => { if (from === s || to === s) strip(k); });
  return { b, turn: c === "w" ? "b" : "w", cas: cas || "-", ep, fm: pos.fm + (c === "b" ? 1 : 0) };
}
const kingSq = (pos, c) => pos.b.indexOf(c === "w" ? "K" : "k");
const inCheck = (pos, c) => attacked(pos, kingSq(pos, c), c === "w" ? "b" : "w");
// legal destinations of the piece on i
function legal(pos, i) {
  const p = pos.b[i];
  if (!p || colOf(p) !== pos.turn) return [];
  return pseudo(pos, i).filter((j) => !inCheck(apply(pos, i, j), pos.turn));
}
function allMoves(pos) {
  const out = [];
  pos.b.forEach((p, i) => { if (p && colOf(p) === pos.turn) legal(pos, i).forEach((j) => out.push([i, j])); });
  return out;
}
function san(pos, from, to) {
  const p = pos.b[from], t = p.toLowerCase();
  if (t === "k" && Math.abs(to - from) === 2) return (to > from ? "O-O" : "O-O-O") + check(pos, from, to);
  const cap = !!pos.b[to] || (t === "p" && sqn(to) === pos.ep);
  let s = "";
  if (t === "p") s = (cap ? F[from % 8] + "x" : "") + sqn(to) + ((to >> 3 === 0 || to >> 3 === 7) ? "=Q" : "");
  else {
    const rivals = pos.b.map((q, i) => (q === p && i !== from && legal(pos, i).includes(to) ? i : -1)).filter((i) => i >= 0);
    let dis = "";
    if (rivals.length) {
      if (!rivals.some((i) => i % 8 === from % 8)) dis = F[from % 8];
      else if (!rivals.some((i) => i >> 3 === from >> 3)) dis = String(8 - (from >> 3));
      else dis = sqn(from);
    }
    s = t.toUpperCase() + dis + (cap ? "x" : "") + sqn(to);
  }
  return s + check(pos, from, to);
}
function check(pos, from, to) { const n = apply(pos, from, to); return inCheck(n, n.turn) ? (allMoves(n).length ? "+" : "#") : ""; }
const bare = (s) => s.replace(/[+#!?]/g, "");
// a SAN move in this position, as [from, to], or null
function resolve(pos, s) {
  const want = bare(s);
  for (const [f, t] of allMoves(pos)) if (bare(san(pos, f, t)) === want) return [f, t];
  return null;
}
// PGN movetext with variations -> a tree of { san, fen, ply, kids }
function parsePGN(text, root) {
  const toks = text.replace(/\{[^}]*\}/g, " ").match(/\(|\)|[^\s()]+/g) || [];
  const stack = [];
  let prev = root, cur = root;
  for (const tk of toks) {
    if (tk === "(") { stack.push([prev, cur]); cur = prev; continue; }
    if (tk === ")") { [prev, cur] = stack.pop(); continue; }
    const m = tk.replace(/^\d+\.(\.\.)?/, "").replace(/^\.\.\./, "");
    if (!m || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(m)) continue;
    const pos = parse(cur.fen), mv = resolve(pos, m);
    if (!mv) throw new Error(`Illegal move ${m} after ${cur.fen}`);
    const s = san(pos, mv[0], mv[1]);
    let kid = cur.kids.find((k) => bare(k.san) === bare(s));
    if (!kid) { kid = { san: s, from: sqn(mv[0]), to: sqn(mv[1]), fen: fen(apply(pos, mv[0], mv[1])), ply: cur.ply + 1, kids: [], parent: cur }; cur.kids.push(kid); }
    prev = cur; cur = kid;
  }
  return root;
}
return { START, parse, fen, legal, allMoves, apply, san, resolve, parsePGN, idx, sqn, colOf, bare };
})();
