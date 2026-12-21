// Opening explorer prototype. The board takes moves (click or drag); the explorer lists what was
// played from the board's position in the chosen source. Move data is real chess (a small move
// generator below); game counts and scores are plausible, generated from real move popularity.
// Positions along the sample game use the real Stockfish lines in ../analysis/engine-lines.js.
(() => {
const { ic } = SHELL;
Object.assign(SHELL.ICONS, {
  "sliders-horizontal": '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  "chevrons-left": '<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>',
  "chevrons-right": '<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>',
  "arrow-up-down": '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
  "book-plus": '<path d="M12 7v6"/><path d="M15 10H9"/><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/>',
  "user-search": '<circle cx="10" cy="7" r="4"/><path d="M10.3 15H7a4 4 0 0 0-4 4v2"/><circle cx="17" cy="17" r="3"/><path d="m21 21-1.9-1.9"/>',
  "wifi-off": '<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>',
  "rotate-ccw": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
});
const P = "../home/pieces/";
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const FILES = "abcdefgh";
const hashStr = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/* ---------- chess: just enough to play legal moves and write SAN ---------- */
const sqi = (s) => (8 - +s[1]) * 8 + FILES.indexOf(s[0]);
const sqn = (i) => FILES[i & 7] + (8 - (i >> 3));
const side = (p) => (p ? (p === p.toUpperCase() ? "w" : "b") : null);
function parseFen(fen) {
  const [b, t, c, e, h, f] = fen.split(" "), bd = [];
  for (const r of b.split("/")) for (const ch of r) { if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) bd.push(null); else bd.push(ch); }
  return { bd, t, c: c === "-" ? "" : c, ep: e === "-" ? -1 : sqi(e), h: +h || 0, f: +f || 1 };
}
function toFen(p) {
  const rows = [];
  for (let r = 0; r < 8; r++) { let s = "", n = 0; for (let f = 0; f < 8; f++) { const x = p.bd[r * 8 + f]; if (!x) n++; else { if (n) s += n; n = 0; s += x; } } if (n) s += n; rows.push(s); }
  return `${rows.join("/")} ${p.t} ${p.c || "-"} ${p.ep < 0 ? "-" : sqn(p.ep)} ${p.h} ${p.f}`;
}
const fenKey = (fen) => fen.split(" ").slice(0, 4).join(" ");
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]], ALLD = DIAG.concat(ORTH);
const at = (bd, r, f) => (r < 0 || r > 7 || f < 0 || f > 7 ? undefined : bd[r * 8 + f]);
function attacked(bd, i, by) {
  const r = i >> 3, f = i & 7, W = by === "w", own = (x) => x && side(x) === by;
  const pr = W ? r + 1 : r - 1;
  for (const df of [-1, 1]) if (at(bd, pr, f + df) === (W ? "P" : "p")) return true;
  for (const [dr, df] of KN) { const x = at(bd, r + dr, f + df); if (own(x) && x.toUpperCase() === "N") return true; }
  for (const [dr, df] of ALLD) { const x = at(bd, r + dr, f + df); if (own(x) && x.toUpperCase() === "K") return true; }
  for (const [dirs, kinds] of [[DIAG, "BQ"], [ORTH, "RQ"]]) for (const [dr, df] of dirs) {
    for (let k = 1; k < 8; k++) { const x = at(bd, r + dr * k, f + df * k); if (x === undefined) break; if (x) { if (own(x) && kinds.includes(x.toUpperCase())) return true; break; } }
  }
  return false;
}
function pseudo(p) {
  const out = [], me = p.t, opp = me === "w" ? "b" : "w";
  for (let i = 0; i < 64; i++) {
    const x = p.bd[i]; if (!x || side(x) !== me) continue;
    const r = i >> 3, f = i & 7, T = x.toUpperCase();
    const add = (to, o = {}) => out.push({ from: i, to, ...o });
    if (T === "P") {
      const d = me === "w" ? -1 : 1, start = me === "w" ? 6 : 1, last = me === "w" ? 0 : 7, r1 = r + d;
      const push = (to, o) => r1 === last ? ["Q", "R", "B", "N"].forEach((q) => add(to, { ...o, promo: q })) : add(to, o);
      if (at(p.bd, r1, f) === null) { push(r1 * 8 + f, {}); if (r === start && at(p.bd, r + 2 * d, f) === null) add((r + 2 * d) * 8 + f, { dbl: true }); }
      for (const df of [-1, 1]) { const q = at(p.bd, r1, f + df); if (q === undefined) continue; const to = r1 * 8 + f + df; if (q && side(q) === opp) push(to, { cap: true }); else if (to === p.ep) add(to, { ep: true, cap: true }); }
    } else if (T === "N" || T === "K") {
      for (const [dr, df] of T === "N" ? KN : ALLD) { const q = at(p.bd, r + dr, f + df); if (q === undefined || (q && side(q) === me)) continue; add((r + dr) * 8 + f + df, { cap: !!q }); }
      if (T === "K") {
        const base = me === "w" ? 56 : 0, K = me === "w" ? "K" : "k", Q = me === "w" ? "Q" : "q", R = me === "w" ? "R" : "r";
        if (i === base + 4 && !attacked(p.bd, i, opp)) {
          if (p.c.includes(K) && !p.bd[base + 5] && !p.bd[base + 6] && p.bd[base + 7] === R && !attacked(p.bd, base + 5, opp) && !attacked(p.bd, base + 6, opp)) add(base + 6, { castle: "K" });
          if (p.c.includes(Q) && !p.bd[base + 3] && !p.bd[base + 2] && !p.bd[base + 1] && p.bd[base] === R && !attacked(p.bd, base + 3, opp) && !attacked(p.bd, base + 2, opp)) add(base + 2, { castle: "Q" });
        }
      }
    } else {
      for (const [dr, df] of T === "B" ? DIAG : T === "R" ? ORTH : ALLD) for (let k = 1; k < 8; k++) {
        const q = at(p.bd, r + dr * k, f + df * k); if (q === undefined) break;
        if (q) { if (side(q) !== me) add((r + dr * k) * 8 + f + df * k, { cap: true }); break; }
        add((r + dr * k) * 8 + f + df * k);
      }
    }
  }
  return out;
}
function apply(p, m) {
  const bd = p.bd.slice(), x = bd[m.from], me = p.t, W = me === "w";
  bd[m.to] = m.promo ? (W ? m.promo : m.promo.toLowerCase()) : x; bd[m.from] = null;
  if (m.ep) bd[m.to + (W ? 8 : -8)] = null;
  if (m.castle) { const base = W ? 56 : 0; if (m.castle === "K") { bd[base + 5] = bd[base + 7]; bd[base + 7] = null; } else { bd[base + 3] = bd[base]; bd[base] = null; } }
  let c = p.c;
  const drop = (s) => (c = c.replace(s, ""));
  if (x === "K") { drop("K"); drop("Q"); } if (x === "k") { drop("k"); drop("q"); }
  for (const [s, k] of [[63, "K"], [56, "Q"], [7, "k"], [0, "q"]]) if (m.from === s || m.to === s) drop(k);
  let ep = -1;
  if (m.dbl) { const mid = (m.from + m.to) / 2, r = m.to >> 3, f = m.to & 7, foe = W ? "p" : "P"; if (at(bd, r, f - 1) === foe || at(bd, r, f + 1) === foe) ep = mid; }
  return { bd, t: W ? "b" : "w", c, ep, h: x.toUpperCase() === "P" || m.cap ? 0 : p.h + 1, f: p.f + (W ? 0 : 1) };
}
const kingAt = (bd, s) => bd.indexOf(s === "w" ? "K" : "k");
function legal(p) { return pseudo(p).filter((m) => { const n = apply(p, m); return !attacked(n.bd, kingAt(n.bd, p.t), n.t); }); }
function san(p, m, all = legal(p)) {
  const x = p.bd[m.from], T = x.toUpperCase();
  let s;
  if (m.castle) s = m.castle === "K" ? "O-O" : "O-O-O";
  else if (T === "P") s = (m.cap ? FILES[m.from & 7] + "x" : "") + sqn(m.to) + (m.promo ? "=" + m.promo : "");
  else {
    const rivals = all.filter((o) => o.to === m.to && o.from !== m.from && p.bd[o.from] === x);
    let dis = "";
    if (rivals.length) { const f = sqn(m.from); dis = !rivals.some((o) => (o.from & 7) === (m.from & 7)) ? f[0] : !rivals.some((o) => o.from >> 3 === m.from >> 3) ? f[1] : f; }
    s = T + dis + (m.cap ? "x" : "") + sqn(m.to);
  }
  const n = apply(p, m);
  if (attacked(n.bd, kingAt(n.bd, n.t), p.t)) s += legal(n).length ? "+" : "#";
  return s;
}
const bare = (s) => s.replace(/[+#!?]/g, "");
// a SAN line as UCI moves (what the fingerprints read)
function uciOf(line) { let p = parseFen(START); const out = []; for (const x of line.split(" ")) { const m = findSan(p, x); if (!m) break; out.push(sqn(m.from) + sqn(m.to)); p = apply(p, m); } return out.join(" "); }
const oppGames = () => OPP_GAMES[st.opp.color].map(uciOf);
function findSan(p, s) { const all = legal(p); return all.find((m) => bare(san(p, m, all)) === bare(s)); }

/* ---------- openings: names, popularity, your repertoires ---------- */
// ECO code and name by move sequence; a position takes the longest matching prefix
const ECO = {
  "e4": ["B00", "King's Pawn Opening"], "e4 e5": ["C20", "King's Pawn Game"], "e4 e5 Nf3": ["C40", "King's Knight Opening"],
  "e4 e5 Nf3 Nc6": ["C44", "King's Knight Opening: Normal Variation"], "e4 e5 Nf3 Nc6 Bb5": ["C60", "Ruy Lopez"],
  "e4 e5 Nf3 Nc6 Bb5 Nf6": ["C65", "Ruy Lopez: Berlin Defense"], "e4 e5 Nf3 Nc6 Bb5 a6": ["C68", "Ruy Lopez: Morphy Defense"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Bxc6": ["C68", "Ruy Lopez: Exchange Variation"], "e4 e5 Nf3 Nc6 Bb5 a6 Ba4": ["C70", "Ruy Lopez: Morphy Defense"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6": ["C71", "Ruy Lopez: Steinitz Defense Deferred"], "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6": ["C77", "Ruy Lopez: Morphy Defense"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O": ["C78", "Ruy Lopez: Morphy Defense, Normal Variation"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4": ["C80", "Ruy Lopez: Open"], "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7": ["C84", "Ruy Lopez: Closed"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3": ["C88", "Ruy Lopez: Closed"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3": ["C92", "Ruy Lopez: Closed"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Bb7": ["C92", "Ruy Lopez: Closed, Zaitsev System"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8": ["C95", "Ruy Lopez: Closed, Breyer Defense"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5": ["C96", "Ruy Lopez: Closed"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7": ["C97", "Ruy Lopez: Closed, Chigorin Defense"],
  "e4 e5 Nf3 Nc6 Bc4": ["C50", "Italian Game"], "e4 e5 Nf3 Nc6 Bc4 Bc5": ["C50", "Italian Game: Giuoco Piano"], "e4 e5 Nf3 Nc6 Bc4 Nf6": ["C55", "Italian Game: Two Knights Defense"],
  "e4 e5 Nf3 Nc6 d4": ["C44", "Scotch Game"], "e4 e5 Nf3 Nc6 Nc3": ["C46", "Three Knights Opening"], "e4 e5 Nf3 Nf6": ["C42", "Petrov's Defense"],
  "e4 e5 Nf3 d6": ["C41", "Philidor Defense"], "e4 e5 f4": ["C30", "King's Gambit"], "e4 e5 Nc3": ["C25", "Vienna Game"], "e4 e5 Bc4": ["C23", "Bishop's Opening"],
  "e4 c5": ["B20", "Sicilian Defense"], "e4 c5 Nf3": ["B27", "Sicilian Defense"], "e4 c5 Nf3 d6": ["B50", "Sicilian Defense"], "e4 c5 Nf3 Nc6": ["B30", "Sicilian Defense: Old Sicilian"],
  "e4 c5 Nf3 e6": ["B40", "Sicilian Defense: French Variation"], "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3": ["B56", "Sicilian Defense: Classical Variation"],
  "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6": ["B90", "Sicilian Defense: Najdorf Variation"], "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6": ["B70", "Sicilian Defense: Dragon Variation"],
  "e4 c5 Nc3": ["B23", "Sicilian Defense: Closed"], "e4 c5 c3": ["B22", "Sicilian Defense: Alapin Variation"],
  "e4 e6": ["C00", "French Defense"], "e4 c6": ["B10", "Caro-Kann Defense"], "e4 d6": ["B07", "Pirc Defense"], "e4 g6": ["B06", "Modern Defense"], "e4 d5": ["B01", "Scandinavian Defense"],
  "d4": ["A40", "Queen's Pawn Game"], "d4 d5": ["D00", "Queen's Pawn Game"], "d4 d5 c4": ["D06", "Queen's Gambit"], "d4 d5 c4 e6": ["D30", "Queen's Gambit Declined"],
  "d4 d5 c4 c6": ["D10", "Slav Defense"], "d4 d5 c4 dxc4": ["D20", "Queen's Gambit Accepted"], "d4 Nf6": ["A45", "Indian Defense"], "d4 Nf6 c4": ["A50", "Indian Defense"],
  "d4 Nf6 c4 e6": ["E00", "Indian Defense: East Indian Defense"], "d4 Nf6 c4 g6": ["E60", "King's Indian Defense"], "d4 Nf6 c4 c5": ["A56", "Benoni Defense"],
  "Nf3": ["A04", "Zukertort Opening"], "Nf3 Nf6": ["A05", "Zukertort Opening"], "Nf3 d5": ["A06", "Zukertort Opening"], "c4": ["A10", "English Opening"],
  "c4 e5": ["A20", "English Opening: King's English Variation"], "c4 c5": ["A30", "English Opening: Symmetrical Variation"], "g3": ["A00", "Hungarian Opening"], "b3": ["A01", "Nimzo-Larsen Attack"],
};
function opening(line) { for (let k = line.length; k > 0; k--) { const e = ECO[line.slice(0, k).join(" ")]; if (e) return e; } return null; }
// how often each move is played (share of the position's games), with White's and the draw rate in master play
const POP = {
  "": [["e4", .45, 38, 34], ["d4", .36, 39, 37], ["Nf3", .1, 38, 38], ["c4", .07, 39, 36], ["g3", .01, 37, 37], ["b3", .005, 36, 32]],
  "e4": [["c5", .38, 36, 32], ["e5", .26, 37, 37], ["e6", .13, 38, 33], ["c6", .09, 36, 38], ["d6", .04, 40, 30], ["g6", .03, 41, 29], ["d5", .03, 41, 30]],
  "e4 c5": [["Nf3", .72, 38, 33], ["Nc3", .14, 36, 32], ["c3", .08, 35, 36], ["d4", .02, 37, 30]],
  "e4 c5 Nf3": [["d6", .45, 39, 31], ["Nc6", .3, 37, 34], ["e6", .2, 37, 33], ["g6", .03, 40, 30]],
  "e4 c5 Nf3 d6": [["d4", .85, 39, 31], ["Bb5+", .12, 36, 38]], "e4 c5 Nf3 d6 d4": [["cxd4", .98, 39, 31]],
  "e4 c5 Nf3 d6 d4 cxd4": [["Nxd4", .98, 39, 31]], "e4 c5 Nf3 d6 d4 cxd4 Nxd4": [["Nf6", .92, 39, 31], ["a6", .03, 40, 30]],
  "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6": [["Nc3", .95, 39, 31], ["f3", .03, 41, 28]],
  "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3": [["a6", .55, 38, 32], ["Nc6", .18, 40, 31], ["g6", .14, 41, 28], ["e6", .1, 39, 33]],
  "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6": [["Be3", .34, 39, 31], ["Bg5", .22, 38, 30], ["h3", .12, 38, 33], ["Be2", .12, 34, 40], ["f3", .06, 37, 32]],
  "e4 e5": [["Nf3", .8, 37, 37], ["Nc3", .08, 36, 37], ["Bc4", .05, 37, 36], ["f4", .04, 38, 28], ["d4", .02, 36, 33]],
  "e4 e5 Nf3": [["Nc6", .82, 37, 38], ["Nf6", .12, 33, 47], ["d6", .05, 42, 31]],
  "e4 e5 Nf3 Nc6": [["Bb5", .6, 37, 40], ["Bc4", .2, 36, 37], ["d4", .12, 38, 33], ["Nc3", .06, 33, 43]],
  "e4 e5 Nf3 Nc6 Bb5": [["a6", .72, 37, 40], ["Nf6", .2, 32, 50], ["Bc5", .04, 39, 34], ["Nd4", .02, 42, 30]],
  "e4 e5 Nf3 Nc6 Bb5 a6": [["Ba4", .86, 37, 40], ["Bxc6", .13, 33, 42]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4": [["Nf6", .82, 37, 40], ["d6", .08, 40, 34], ["b5", .05, 38, 36], ["Bc5", .03, 37, 37]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6": [["O-O", .82, 37, 41], ["d3", .1, 34, 41], ["Qe2", .03, 38, 36], ["Nc3", .03, 36, 36]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O": [["Be7", .66, 37, 42], ["Nxe4", .18, 38, 38], ["b5", .1, 38, 38], ["Bc5", .04, 40, 33]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7": [["Re1", .82, 37, 42], ["d3", .06, 34, 44], ["Qe2", .05, 39, 37], ["Bxc6", .04, 33, 45]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1": [["b5", .92, 37, 42], ["d6", .05, 41, 37]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5": [["Bb3", .99, 37, 42]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3": [["d6", .52, 37, 43], ["O-O", .44, 36, 45]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6": [["c3", .82, 37, 43], ["a4", .1, 38, 39], ["h3", .05, 36, 40]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3": [["O-O", .88, 37, 43], ["Na5", .07, 41, 35], ["Bg4", .03, 39, 36]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O": [["h3", .82, 37, 44], ["d4", .08, 37, 40], ["d3", .05, 33, 47], ["a4", .04, 36, 44]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3": [["Na5", .3, 38, 42], ["Bb7", .25, 36, 46], ["Nb8", .2, 35, 47], ["Re8", .1, 36, 45], ["Be6", .06, 40, 38], ["Nd7", .05, 37, 42]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5": [["Bc2", .97, 38, 42]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2": [["c5", .92, 38, 42], ["c6", .04, 39, 38]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5": [["d4", .95, 38, 42], ["d3", .03, 34, 46]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4": [["Qc7", .45, 39, 41], ["Nc6", .2, 37, 42], ["Bd7", .15, 38, 41], ["cxd4", .1, 39, 39], ["Nd7", .07, 37, 43]],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7": [["Nbd2", .7, 39, 41], ["d5", .2, 40, 38], ["a4", .05, 37, 40]],
  "e4 e5 Nf3 Nf6": [["Nxe5", .72, 35, 48], ["d4", .14, 36, 44], ["Nc3", .1, 34, 46]],
  "e4 e5 Nf3 Nc6 Bc4": [["Bc5", .55, 37, 40], ["Nf6", .4, 38, 35]], "e4 e5 Nf3 Nc6 d4": [["exd4", .97, 38, 35]],
  "e4 e5 Nf3 Nc6 d4 exd4": [["Nxd4", .9, 38, 35], ["Bc4", .07, 37, 34]], "e4 e5 Nf3 Nc6 d4 exd4 Nxd4": [["Nf6", .45, 37, 36], ["Bc5", .4, 38, 35], ["Qh4", .04, 42, 28]],
  "e4 e6": [["d4", .9, 38, 35], ["d3", .05, 37, 33]], "e4 c6": [["d4", .82, 37, 38], ["Nc3", .1, 36, 38], ["d3", .03, 35, 37]],
  "d4": [["Nf6", .52, 39, 37], ["d5", .32, 38, 39], ["e6", .06, 40, 35], ["d6", .03, 41, 33], ["g6", .03, 41, 32], ["f5", .02, 42, 30]],
  "d4 Nf6": [["c4", .78, 39, 37], ["Nf3", .17, 37, 38], ["Bg5", .03, 39, 33]], "d4 Nf6 c4": [["e6", .48, 38, 40], ["g6", .3, 40, 33], ["c5", .08, 42, 30]],
  "d4 d5": [["c4", .78, 38, 40], ["Nf3", .14, 37, 39], ["Bf4", .05, 36, 37]], "d4 d5 c4": [["e6", .42, 38, 42], ["c6", .38, 37, 41], ["dxc4", .1, 36, 41], ["Nc6", .01, 43, 30]],
  "Nf3": [["Nf6", .48, 37, 40], ["d5", .3, 37, 40], ["c5", .07, 37, 36], ["g6", .05, 38, 37]],
  "c4": [["Nf6", .38, 38, 39], ["e5", .22, 37, 38], ["c5", .18, 37, 41], ["e6", .1, 38, 38], ["g6", .05, 39, 35]],
};
// your games lean on what you play: 1.e4 as White, 1…e5 against it as Black
const MINE = { "": [["e4", .72], ["d4", .16], ["Nf3", .05], ["c4", .04]], "e4": [["e5", .44], ["c5", .2], ["e6", .1], ["c6", .08], ["d5", .05]] };
const OPPO = { w: { "": [["e4", .95], ["Nf3", .05]] }, b: { "": [["e4", .55], ["d4", .3], ["Nf3", .08], ["c4", .05]], "e4": [["c5", .9], ["e5", .06]], "d4": [["Nf6", .85], ["d5", .12]] } };
const REPS = [
  { id: "blk", name: "e4 e5 as Black", side: "b", lines: ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7", "e4 e5 Nf3 Nc6 Bc4 Bc5", "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6", "e4 e5 Nc3 Nf6", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O"] },
  { id: "sic", name: "Sicilian as White", side: "w", lines: ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3", "e4 c5 Nf3 Nc6 Bb5", "e4 c5 Nf3 e6 d4 cxd4 Nxd4"] },
];
const GAME = window.TREE.map((n) => n.san);
// a few of the opponent's games by colour (SAN), for their fingerprint and the "Reading their games" loader
const OPP_GAMES = {
  b: ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5", "e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6"],
  w: ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3", "e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3 bxc3"],
};

/* ---------- sources and filters ---------- */
const SOURCES = [["masters", "Masters"], ["lichess", "Lichess"], ["mine", "My games"], ["opp", "Opponent"]];
const ONLINE = new Set(["masters", "lichess", "opp"]);
const SPEEDS = ["Bullet", "Blitz", "Rapid", "Classical"];
const DEF_F = () => ({ min: 2000, since: 2010, sort: "rating", speeds: ["Blitz", "Rapid", "Classical"] });
const CONDS = [["synced", "My games synced"], ["reps", "You have repertoires"], ["oppLoaded", "Opponent's games loaded"], ["loading", "Loading"], ["offline", "Offline"], ["fetch", "Reading an opponent's games"]];
const BASE = ["synced", "reps", "oppLoaded"];
const RUY = "e4 e5 Nf3 Nc6 Bb5 a6".split(" ");
const PRESETS = {
  normal: { on: BASE, line: RUY, at: 6, src: "masters" },
  outbook: { on: BASE, line: GAME, at: GAME.length, src: "masters" },
  mineEmpty: { on: ["reps", "oppLoaded"], line: RUY, at: 6, src: "mine" },
  loading: { on: [...BASE, "loading"], line: RUY, at: 6, src: "masters" },
  offline: { on: [...BASE, "offline"], line: RUY, at: 6, src: "masters" },
};
const st = { line: RUY.slice(), at: 6, src: "masters", f: DEF_F(), on: new Set(BASE), flip: false, preset: "normal", conds: false, fold: false, opp: { name: "rao_k", site: "Lichess", color: "b" }, sel: -1, hover: null, oppBusy: false };
const on = (k) => st.on.has(k);

const SPEED_SHARE = { lichess: { Bullet: .3, Blitz: .45, Rapid: .18, Classical: .07 }, mine: { Bullet: .05, Blitz: .35, Rapid: .5, Classical: .1 }, opp: { Bullet: .2, Blitz: .55, Rapid: .2, Classical: .05 } };
const speedFrac = (s) => st.f.speeds.reduce((a, x) => a + SPEED_SHARE[s][x], 0);
function root(s) {
  const F = st.f;
  if (s === "masters") return 2.86e6 * ({ 0: 1, 2000: 1, 2200: .97, 2400: .7, 2500: .45, 2600: .2, 2700: .05 }[F.min]) * ({ 1950: 1, 1990: .9, 2000: .78, 2010: .55, 2020: .25 }[F.since]);
  if (s === "lichess") return 5.2e9 * speedFrac(s) * ({ 0: 1, 2000: .12, 2200: .04, 2400: .01, 2500: .004, 2600: .0015, 2700: .0004 }[F.min]) * (F.since >= 2020 ? .82 : 1);
  if (s === "mine") return on("synced") ? 1284 * speedFrac(s) * (F.since >= 2020 ? .9 : 1) : 0;
  return on("oppLoaded") ? 312 * speedFrac(s) * .5 : 0;
}

/* positions along the line: P[k] is the position after k moves */
let POS = [];
function rebuild() {
  POS = [parseFen(START)];
  for (let k = 0; k < st.line.length; k++) { const m = findSan(POS[k], st.line[k]); if (!m) { st.line.length = k; break; } POS.push(apply(POS[k], m)); }
  st.at = Math.min(st.at, st.line.length);
}
// candidate moves at position k of the line, with their share of its games
const candCache = new Map();
function cands(k, s) {
  const path = st.line.slice(0, k).join(" "), ck = s + "|" + st.opp.color + "|" + path;
  if (candCache.has(ck)) return candCache.get(ck);
  const p = POS[k], ply = k;
  let out;
  const over = s === "mine" ? MINE[path] : s === "opp" ? OPPO[st.opp.color][path] : null;
  const pop = POP[path];
  if (over) out = over.map(([m, sh]) => { const b = pop?.find((x) => x[0] === m); return [m, sh, b ? b[2] : 37, b ? b[3] : 34]; });
  else if (pop) out = pop.map((x) => x.slice());
  else {
    const d = window.SF[fenKey(toFen(p))];
    if (d) {
      const best = p.t === "w" ? Math.max(...d.lines.map((l) => l.cp)) : Math.min(...d.lines.map((l) => l.cp));
      const ranked = d.lines.map((l) => ({ m: l.san[0], loss: p.t === "w" ? best - l.cp : l.cp - best, cp: l.cp })).sort((a, b) => a.loss - b.loss);
      const g = GAME.slice(0, k).join(" ") === path ? GAME[k] : null;
      if (g && !ranked.some((r) => r.m === g)) ranked.splice(1, 0, { m: g, loss: 20, cp: 30 });
      const share = [.5, .26, .12, .06];
      out = ranked.map((r, i) => [r.m, r.loss > 150 ? .002 : share[i] || .03, Math.round(Math.max(26, Math.min(58, 37 + r.cp / 25))), 34]);
    } else if (ply <= 16) {
      // somewhere no list covers: the natural developing moves, so shallow side lines still have games
      const all = legal(p);
      const score = (m) => { const x = p.bd[m.from].toUpperCase(), f = m.to & 7; let v = (hashStr(sqn(m.from) + sqn(m.to) + ply) % 7) / 10;
        if (m.castle) v += 4; if (m.cap) v += 2; if (x === "P") v += f >= 2 && f <= 5 ? 3 : -1; if (x === "N") v += f >= 2 && f <= 5 ? 3 : 1; if (x === "B") v += 2; if (x === "Q" && ply < 12) v -= 2; if (x === "K" && !m.castle) v -= 5; if (x === "R") v -= 1; return v; };
      out = all.map((m) => [m, score(m)]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m], i) => [san(p, m, all), [.42, .22, .12, .07][i], 36 + (hashStr(sqn(m.to)) % 7), 30]);
    } else out = [];
  }
  candCache.set(ck, out);
  return out;
}
function shareOf(k, m, s) {
  const c = cands(k, s).find((x) => bare(x[0]) === bare(m));
  if (c) return c[1];
  if (s === "lichess") return k < 14 ? .004 : 0;
  if (s === "masters") return k < 8 ? .0008 : 0;
  return 0;
}
function total(k, s) { let t = root(s); for (let i = 0; i < k && t >= 1; i++) t *= shareOf(i, st.line[i], s); return t >= 1 ? t : 0; }
const MONTHS = ["Dec 2026", "Nov 2026", "Oct 2026", "Aug 2026", "May 2026", "Jan 2026", "Sep 2025"];
const AVG = { 0: 1720, 2000: 2150, 2200: 2310, 2400: 2460, 2500: 2550, 2600: 2640, 2700: 2730 };
// what was played here: games, share, results, average rating, performance and when it was last played
function rowsAt(k, s) {
  const T = total(k, s); if (!T) return [];
  const p = POS[k], all = legal(p);
  return cands(k, s).map(([m, sh, w0, d0]) => {
    const mv = findSan(p, m); if (!mv) return null;
    const g = Math.round(T * sh); if (g < 1) return null;
    const h = hashStr(s + st.line.slice(0, k).join(" ") + m);
    let w = w0, d = d0;
    if (s !== "masters") { const dd = Math.max(3, Math.round(d0 * (s === "lichess" ? .22 : .14))); w = Math.round(w0 + (d0 - dd) * .55 + (h % 7) - 3); d = dd; }
    w = Math.max(5, Math.min(90, w)); const b = Math.max(0, 100 - w - d);
    const avg = s === "masters" ? Math.max(st.f.min, 2380) + (h % 120) : s === "lichess" ? AVG[st.f.min] + (h % 70) : s === "mine" ? 1520 + (h % 90) : 1610 + (h % 110);
    const sc = Math.max(.03, Math.min(.97, ((p.t === "w" ? w : b) + d / 2) / 100));
    const perf = Math.round(avg - 400 * Math.log10(1 / sc - 1));
    const last = s === "mine" || s === "opp" ? MONTHS[h % (g > 20 ? 3 : 7)] : String(2026 - (h % (g > 500 ? 2 : g > 20 ? 6 : 14)));
    return { m: san(p, mv, all), mv, g, w, d, b, avg, perf, last };
  }).filter(Boolean).sort((a, b) => b.g - a.g);
}
const fmtG = (g) => g >= 1e6 ? (g / 1e6).toFixed(1) + "M" : g >= 1e4 ? Math.round(g / 1e3) + "k" : g >= 1e3 ? (g / 1e3).toFixed(1) + "k" : String(g);
const lastBook = (s) => { for (let k = st.at; k >= 0; k--) if (rowsAt(k, s).length) return k; return -1; };
const srcName = (s) => s === "opp" ? `${st.opp.name}'s games` : s === "mine" ? "your games" : s === "masters" ? "Masters games" : "Lichess games";

/* repertoires: the move you play here, or the reply you don't have yet */
function repAt(k) {
  if (!on("reps")) return { moves: new Map(), gap: null };
  const p = POS[k], path = st.line.slice(0, k), moves = new Map();
  let gap = null;
  for (const r of REPS) {
    if (r.side !== p.t) continue;
    const ls = r.lines.map((l) => l.split(" "));
    const pre = (n) => ls.filter((l) => l.length >= n && path.slice(0, n).every((x, i) => l[i] === x));
    const here = pre(k);
    here.forEach((l) => l[k] && moves.set(l[k], r.name));
    if (!here.length && k > 0 && pre(k - 1).length) gap = { rep: r, move: plyLabel(k - 1) };
  }
  return { moves, gap };
}

/* ---------- formatting ---------- */
const fig = (c) => `<img class="fig" src="${P}w${c}.svg" alt="${{ K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight" }[c]} ">`;
const sanHTML = (s) => { let lead = ""; if (/^[KQRBN]/.test(s)) { lead = fig(s[0]); s = s.slice(1); } return lead + s.replace(/=([QRBN])/, (_, q) => "=" + fig(q)); };
const plyLabel = (i) => `${Math.floor(i / 2) + 1}${i % 2 ? "…" : "."}${st.line[i]}`;

/* ---------- the page ---------- */
const main = document.querySelector("main.opx");
main.innerHTML = `<div class="work">
  <section class="bcol" aria-label="Board"><div class="bwrap"><div class="bd" role="img"></div></div></section>
  <section class="xcol" aria-label="Explorer">
    <header class="xhead">
      <div class="xname"><span class="eco"></span><h2></h2><span class="grow"></span>
        <a class="btn" data-go="analysis" href="../analysis/" title="Open in Analysis">${ic("microscope", 14)}<span class="lbl">Open in Analysis</span></a>
        <button type="button" class="btn" data-addrep aria-haspopup="menu" aria-expanded="false" aria-controls="ox-rep">${ic("book-plus", 14)}<span class="lbl">Add to repertoire</span>${ic("chevron-down", 14)}</button>
      </div>
      <div class="xnav">
        <span class="navb" role="group" aria-label="Move through the line">
          <button type="button" class="ib" data-nav="start" aria-label="Start position" title="Start (Home)">${ic("chevrons-left")}</button><button type="button" class="ib" data-nav="prev" aria-label="Back one move" title="Back (←)">${ic("chevron-left")}</button><button type="button" class="ib" data-nav="next" aria-label="Forward one move" title="Forward (→)">${ic("chevron-right")}</button><button type="button" class="ib" data-nav="end" aria-label="End of the line" title="End (End)">${ic("chevrons-right")}</button>
        </span>
        <ol class="path" aria-label="Moves played"></ol>
        <button type="button" class="ib" data-flip aria-label="Flip board" title="Flip board (F)">${ic("arrow-up-down")}</button>
      </div>
      <p class="gapb" hidden></p>
    </header>
    <div class="srcbar"><div class="tabs" role="tablist" aria-label="Games from"></div><button type="button" class="ib fbtn" data-filters aria-haspopup="dialog" aria-expanded="false" aria-controls="ox-filters" aria-label="Filters" title="Filters">${ic("sliders-horizontal")}<i class="fdot" hidden></i></button></div>
    <div class="xbody" id="xpanel" role="tabpanel"></div>
    <section class="tops" aria-label="Top games"></section>
  </section>
</div>
<div class="ox-msg" role="status" aria-live="polite"></div>`;
const $ = (s) => main.querySelector(s);
// no background work belongs to this screen, so the top bar's job indicator stays hidden
const job = document.querySelector(".tb .job"); if (job) job.hidden = true;
let msgT;
// the screen's one status region (outside every repainted part): say() also shows it, announce() only speaks
const say = (t) => { const m = $(".ox-msg"); m.textContent = t; m.classList.add("on"); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove("on"), 2400); };
const announce = (t) => { const m = $(".ox-msg"); if (!m.classList.contains("on")) m.textContent = t; };
const lineParam = (k = st.at) => st.line.slice(0, k).join(".");

/* ---------- board ---------- */
function paintBoard() {
  const p = POS[st.at], el = $(".bd");
  const lm = st.at ? findSan(POS[st.at - 1], st.line[st.at - 1]) : null;
  const sel = st.sel, targets = sel >= 0 ? legal(p).filter((m) => m.from === sel) : [];
  let idx = [...Array(64).keys()]; if (st.flip) idx = idx.reverse();
  el.innerHTML = idx.map((i, n) => {
    const r = i >> 3, f = i & 7, x = p.bd[i], s = sqn(i);
    const t = targets.find((m) => m.to === i);
    const cls = `q ${(r + f) % 2 ? "d" : "l"}${lm && (lm.from === i || lm.to === i) ? " lm" : ""}${i === sel ? " sel" : ""}${t ? (x || t.ep ? " cap" : " dot") : ""}`;
    return `<div class="${cls}" data-sq="${i}">${x ? `<img src="${P}${side(x)}${x.toUpperCase()}.svg" alt="" draggable="false">` : ""}${n % 8 === 0 ? `<span class="cr">${s[1]}</span>` : ""}${n >= 56 ? `<span class="cf">${s[0]}</span>` : ""}</div>`;
  }).join("") + `<svg viewBox="0 0 8 8" aria-hidden="true">${st.hover ? arrow(st.hover.from, st.hover.to) : ""}</svg>`;
  el.setAttribute("aria-label", `Board after ${st.at ? plyLabel(st.at - 1) : "no moves"}, ${p.t === "w" ? "White" : "Black"} to move. Play a move on the board, or pick one from the explorer.`);
}
function arrow(a, b) {
  const xy = (i) => { let x = (i & 7) + .5, y = (i >> 3) + .5; return st.flip ? [8 - x, 8 - y] : [x, y]; };
  const [x1, y1] = xy(a), [x2, y2] = xy(b), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  const tx = x2 - ux * .1, ty = y2 - uy * .1, bx = tx - ux * .42, by = ty - uy * .42, px = -uy, py = ux;
  return `<g class="arr"><line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke-width=".17" stroke-linecap="round"/><polygon points="${tx},${ty} ${bx + px * .23},${by + py * .23} ${bx - px * .23},${by - py * .23}"/></g>`;
}
function play(m) {
  const p = POS[st.at], s = san(p, m);
  st.sel = -1; st.hover = null;
  if (st.line[st.at] && bare(st.line[st.at]) === bare(s)) st.at++;
  else { st.line = st.line.slice(0, st.at).concat(s); POS = POS.slice(0, st.at + 1); POS.push(apply(p, m)); st.at++; candCache.clear(); }
  paint();
}
function goTo(k) { st.at = Math.max(0, Math.min(st.line.length, k)); st.sel = -1; st.hover = null; paint(); }

// click a piece then a square, or drag it
let drag = null;
const sqAt = (x, y) => document.elementFromPoint(x, y)?.closest?.(".bd .q");
main.addEventListener("pointerdown", (e) => {
  const q = e.target.closest(".bd .q"); if (!q || e.button !== 0) return;
  const i = +q.dataset.sq, p = POS[st.at], x = p.bd[i];
  if (st.sel >= 0 && i !== st.sel) { const m = legal(p).find((mm) => mm.from === st.sel && mm.to === i && (!mm.promo || mm.promo === "Q")); if (m) { e.preventDefault(); return play(m); } }
  if (!x || side(x) !== p.t) { st.sel = -1; return paintBoard(); }
  e.preventDefault();
  const was = st.sel; st.sel = i; paintBoard();
  const img = main.querySelector(`.bd .q[data-sq="${i}"] img`), size = q.offsetWidth;
  const ghost = img.cloneNode(); ghost.className = "ghost"; ghost.style.width = ghost.style.height = size + "px";
  document.body.append(ghost);
  const move = (ev) => { ghost.style.transform = `translate(${ev.clientX - size / 2}px,${ev.clientY - size / 2}px)`; };
  move(e); img.style.opacity = ".35";
  drag = { from: i, was, ghost, move };
  addEventListener("pointermove", move);
});
addEventListener("pointercancel", () => {
  if (!drag) return;
  const { ghost, move } = drag; drag = null;
  removeEventListener("pointermove", move); ghost.remove(); paintBoard();
});
addEventListener("pointerup", (e) => {
  if (!drag) return;
  const { from, was, ghost, move } = drag; drag = null;
  removeEventListener("pointermove", move); ghost.remove();
  const q = sqAt(e.clientX, e.clientY), to = q ? +q.dataset.sq : -1;
  const m = legal(POS[st.at]).find((mm) => mm.from === from && mm.to === to && (!mm.promo || mm.promo === "Q"));
  if (m) return play(m);
  if (to === from && was === from) st.sel = -1;   // second click on the same piece lets go of it
  paintBoard();
});

/* ---------- explorer header ---------- */
function paintHead() {
  const o = opening(st.line.slice(0, st.at));
  $(".eco").textContent = o ? o[0] : ""; $(".eco").hidden = !o;
  $(".xname h2").textContent = o ? o[1] : "Starting position";
  $(".xname h2").title = o ? o[1] : "";
  const a = $('[data-go="analysis"]'); a.href = `../analysis/${st.at ? `?line=${lineParam()}` : ""}`;
  $("[data-addrep]").disabled = !st.at;
  $("[data-addrep]").title = st.at ? "Add this line to a repertoire" : "Play a move first";
  $(".path").innerHTML = `<li><button type="button" data-ply="0"${st.at === 0 ? ' aria-current="step"' : ' tabindex="-1"'}>Start</button></li>` + st.line.map((m, i) => {
    const num = i % 2 === 0 ? `<span class="no">${i / 2 + 1}.</span>` : "";
    return `<li class="${i >= st.at ? "fut" : ""}"><button type="button" data-ply="${i + 1}"${i + 1 === st.at ? ' aria-current="step"' : ' tabindex="-1"'} aria-label="${plyLabel(i)}">${num}${sanHTML(m)}</button></li>`;
  }).join("");
  main.querySelectorAll("[data-nav=start],[data-nav=prev]").forEach((b) => (b.disabled = st.at === 0));
  main.querySelectorAll("[data-nav=next],[data-nav=end]").forEach((b) => (b.disabled = st.at === st.line.length));
  const { gap } = repAt(st.at), g = $(".gapb");
  g.hidden = !gap;
  if (gap) g.innerHTML = `${ic("book-marked", 14)}<span><b>${gap.rep.name}</b> has no answer to ${sanHTML(gap.move)} yet.</span>`;
  const gapText = gap ? g.textContent : "";
  if (gapText && gapText !== paintHead.gap) announce(gapText);
  paintHead.gap = gapText;
}

/* ---------- sources ---------- */
function paintTabs() {
  const off = on("offline"), busy = on("loading");
  $(".tabs").innerHTML = SOURCES.map(([k, t]) => {
    const n = total(st.at, k);
    const pill = busy ? "" : off && ONLINE.has(k) ? `<span class="pill off">${ic("wifi-off", 12)}<span class="sr">, offline</span></span>` : (k === "opp" && !on("oppLoaded")) || (k === "mine" && !on("synced")) ? "" : `<span class="pill">${n ? fmtG(Math.round(n)) : "0"}</span>`;
    return `<button type="button" role="tab" id="tab-${k}" aria-controls="xpanel" aria-selected="${st.src === k}" tabindex="${st.src === k ? 0 : -1}" data-src="${k}"><span>${t}</span>${pill}</button>`;
  }).join("");
  $(".xbody").setAttribute("aria-labelledby", "tab-" + st.src);
  const F = st.f, d = DEF_F();
  $(".fdot").hidden = F.min === d.min && F.since === d.since && F.sort === d.sort && F.speeds.join() === d.speeds.join();
}
function summary() {
  const F = st.f, s = st.src;
  return [s === "mine" || s === "opp" ? "" : F.min ? `${F.min}+` : "any rating", s === "masters" ? "" : F.speeds.length === 4 ? "all speeds" : F.speeds.join(", ") || "no speeds", `since ${F.since}`].filter(Boolean).join(" · ");
}

/* ---------- the move table ---------- */
const bar = (r) => { const seg = (v, c) => `<i class="${c}" style="width:${v}%">${v >= 14 ? v + "%" : ""}</i>`; return `<span class="bar" aria-hidden="true">${seg(r.w, "w")}${seg(r.d, "dr")}${seg(r.b, "b")}</span>`; };
function oppBar() {
  if (st.src !== "opp" || !on("oppLoaded")) return "";
  const n = Math.round(root("opp"));
  // their games as one fingerprint: where the games they play in this colour are fought
  return `<div class="oppb"><span class="ofp" data-pattern="fingerprint" data-moves="${oppGames().join(" ")}" aria-hidden="true" title="Where ${st.opp.name}'s games as ${st.opp.color === "w" ? "White" : "Black"} are fought"></span><span class="who"><b>${st.opp.name}</b><span>${st.opp.site} · ${n} games as ${st.opp.color === "w" ? "White" : "Black"}</span></span>
    <span class="seg" role="group" aria-label="Their games"><button type="button" data-ocol="w" aria-pressed="${st.opp.color === "w"}">As White</button><button type="button" data-ocol="b" aria-pressed="${st.opp.color === "b"}">As Black</button></span>
    <span class="grow"></span><button type="button" class="lnk" data-ochange>Change</button><a class="btn" href="../prep/?opponent=${encodeURIComponent(st.opp.name)}&site=${st.opp.site === "Lichess" ? "lichess" : "chesscom"}">Prepare against ${st.opp.name}</a></div>`;
}
function oppForm() {
  const busy = st.oppBusy || on("fetch");
  return `<form class="oform" data-oform aria-label="Load an opponent's games">
    <p class="ot"><b>Look up an opponent</b>Their games from Lichess or Chess.com, as a move tree.</p>
    <div class="orow"><label><span>Site</span><select name="site"><option${st.opp.site === "Lichess" ? " selected" : ""}>Lichess</option><option${st.opp.site === "Chess.com" ? " selected" : ""}>Chess.com</option></select></label>
    <label class="u"><span>Username</span><input name="user" autocomplete="off" spellcheck="false" value="${busy ? st.opp.name : ""}" placeholder="rao_k"${busy ? " disabled" : ""}></label></div>
    <div class="orow"><fieldset class="seg" aria-label="Their games"><button type="button" data-ocol="w" aria-pressed="${st.opp.color === "w"}">As White</button><button type="button" data-ocol="b" aria-pressed="${st.opp.color === "b"}">As Black</button></fieldset><span class="grow"></span>
    ${busy ? "" : `<button type="submit" class="btn pri">Load games</button>`}</div>
    ${busy ? `<div class="oload" role="status"><span data-loader="fingerprint" data-key="opp-fetch" data-moves="${oppGames().join("|")}" aria-hidden="true"></span><span><b>Reading ${st.opp.name}'s games</b><span>From ${st.opp.site}, as ${st.opp.color === "w" ? "White" : "Black"}. They show up as a move tree.</span></span></div>` : ""}
    ${on("offline") ? `<p class="onote">${ic("wifi-off", 14)}Needs a connection. You're offline.</p>` : ""}</form>`;
}
function paintBody() {
  const B = $(".xbody"), s = st.src, k = st.at;
  const head = `<p class="tsum">${summary()}</p>`;
  if (s === "opp" && !on("oppLoaded")) { B.innerHTML = oppForm(); return; }
  if (on("offline") && ONLINE.has(s)) {
    B.innerHTML = oppBar() + `<div class="fr" data-pattern="backdrop"><div class="empty card">${ic("wifi-off", 20)}<b>You're offline</b><span>${SOURCES.find((x) => x[0] === s)[1]} games load from the internet. Your own games are on this device.</span><div class="acts"><button type="button" class="btn" data-src="mine">Show my games</button></div></div></div>`;
    return;
  }
  if (on("loading")) {
    // the dot bar sweep (unknown length) under skeleton rows; the status region says it
    announce(`Loading ${srcName(s)}`);
    B.innerHTML = oppBar() + head + `<div class="xt" aria-busy="true"><div class="xth" aria-hidden="true"><span>Move</span><span class="r">Games</span><span class="r">%</span><span>White · Draw · Black</span><span class="r">Avg</span><span class="r">Perf</span><span class="r c-last">Last</span></div>${[86, 64, 48, 30].map((w) => `<div class="xr sk"><span><i style="width:36px"></i></span><span class="r"><i style="width:40px"></i></span><span></span><span><i style="width:${w}%"></i></span><span></span><span></span><span class="c-last"></span></div>`).join("")}<p class="loadl"><span data-loader="sweep" data-key="ox-load" aria-hidden="true"></span>Loading ${srcName(s)}</p></div>`;
    return;
  }
  if (s === "mine" && !on("synced")) {
    B.innerHTML = `<div class="fr" data-pattern="backdrop"><div class="empty card">${ic("database", 20)}<b>No games yet</b><span>Connect Lichess or Chess.com, or import a PGN. Your games show up here as a move tree.</span><div class="acts"><button type="button" class="btn" data-say="Opens Settings › Connected accounts.">Connect an account</button><button type="button" class="btn" data-say="Opens a PGN file picker.">${ic("upload", 14)}Import PGN</button></div></div></div>`;
    return;
  }
  const rows = rowsAt(k, s);
  if (!rows.length) {
    const lb = lastBook(s), alt = SOURCES.filter(([x]) => x !== s && x !== "opp" && !(x === "mine" && !on("synced")) && rowsAt(k, x).length);
    B.innerHTML = oppBar() + head + `<div class="empty" data-halftone="empty">${ic("compass", 20)}<b>Out of book</b><span>${s === "mine" ? "None of your games" : s === "opp" ? `None of ${srcName(s)}` : `No ${srcName(s)}`} reach this position${st.f.min || s !== "masters" ? " with these filters" : ""}.${lb >= 0 && lb < k ? ` The last position with games is after ${sanHTML(lb ? plyLabel(lb - 1) : "the start")}.` : ""}</span>
      <div class="acts">${lb >= 0 && lb < k ? `<button type="button" class="btn" data-ply="${lb}">${ic("rotate-ccw", 14)}Go back there</button>` : ""}${alt.map(([x, t]) => `<button type="button" class="btn" data-src="${x}">Search ${t === "My games" ? "my games" : t + " games"}</button>`).join("")}</div></div>`;
    return;
  }
  const rep = repAt(k).moves, p = POS[k], T = total(k, s);
  const sum = rows.reduce((a, r) => a + r.g, 0), W = (f) => Math.round(rows.reduce((a, r) => a + r[f] * r.g, 0) / sum);
  const tot = { w: W("w"), d: W("d") }; tot.b = 100 - tot.w - tot.d;
  const totAvg = W("avg"), sc = Math.max(.03, Math.min(.97, ((p.t === "w" ? tot.w : tot.b) + tot.d / 2) / 100)), totPerf = Math.round(totAvg - 400 * Math.log10(1 / sc - 1));
  const mover = p.t === "w" ? "White" : "Black";
  B.innerHTML = oppBar() + head + `<div class="xt" role="group" aria-label="Moves from this position, ${mover} to move">
    <div class="xth" aria-hidden="true"><span>Move</span><span class="r">Games</span><span class="r">%</span><span>White · Draw · Black</span><span class="r" title="Average rating">Avg</span><span class="r" title="Performance of the players who chose the move">Perf</span><span class="r c-last" title="Last played">Last</span></div>
    <div class="xrows" role="list">${rows.map((r, i) => { const inRep = rep.get(bare(r.m)) || rep.get(r.m); const pct = Math.round((r.g / T) * 100);
      return `<div role="listitem"><button type="button" class="xr" data-row="${i}" aria-label="${r.m}: ${r.g.toLocaleString("en")} games, ${pct}%. White wins ${r.w}%, draws ${r.d}%, Black wins ${r.b}%. Average rating ${r.avg}, performance ${r.perf}, last played ${r.last}.${inRep ? ` In repertoire: ${inRep}.` : ""} Plays the move."><span class="mvc"><span class="san">${sanHTML(r.m)}</span>${inRep ? `<span class="inrep" title="In repertoire: ${inRep}">${ic("book-marked", 14)}</span>` : ""}</span><span class="r num">${fmtG(r.g)}</span><span class="r pct">${pct < 1 ? "<1" : pct}%</span>${bar(r)}<span class="r num">${r.avg}</span><span class="r num">${r.perf}</span><span class="r num c-last">${r.last}</span></button></div>`; }).join("")}</div>
    <div class="xr tot"><span class="mvc">All moves<span class="sr">: White wins ${tot.w}%, draws ${tot.d}%, Black wins ${tot.b}%, average rating ${totAvg}, performance ${totPerf}</span></span><span></span><span></span>${bar(tot)}<span class="r num" aria-hidden="true">${totAvg}</span><span class="r num" aria-hidden="true">${totPerf}</span><span class="c-last"></span></div></div>`;
}

/* ---------- top games: the strongest games that reach this position ---------- */
const PEOPLE = {
  masters: ["Novak, P.", "Ferreira, L.", "Okafor, T.", "Lindqvist, A.", "Haddad, S.", "Moreau, J.", "Takeda, R.", "Petrov, I.", "Silva, M.", "Kowalski, D.", "Brandt, E.", "Ruiz, C."],
  lichess: ["zugzwang_77", "fianchetto_fox", "tempo_thief", "rookie_no_more", "endgame_owl", "gambit_gal", "outpost", "deep_pawn", "sacrifice_sam", "the_bishop_pair", "kingwalk", "zwischenzug"],
  mine: ["pawnstorm", "knightowl_22", "rao_k", "mehta_s", "lucasfisch", "bishop_pair", "tal_fan", "e4_or_bust"],
  opp: ["sharma_v", "pawnstorm", "e4_or_bust", "rookie_no_more", "deep_pawn", "kingwalk", "tal_fan", "outpost"],
};
function topGames() {
  const rows = rowsAt(st.at, st.src); if (!rows.length) return [];
  const s = st.src, k = st.at, pool = PEOPLE[s], out = [], F = st.f, me = s === "mine" ? "ayush" : s === "opp" ? st.opp.name : null;
  const n = Math.min(10, Math.max(1, Math.round(total(k, s))));
  for (let i = 0; i < n; i++) {
    const h = (k * 31 + i * 17 + hashStr(s)) % 97, wi = (i * 5 + k) % pool.length, bi = (wi + 1 + ((i * 7 + k) % (pool.length - 1))) % pool.length;
    const meW = s === "opp" ? st.opp.color === "w" : i % 2 === 0;
    const w = me && meW ? me : pool[wi], b = me && !meW ? me : pool[bi];
    const topR = s === "masters" ? 2790 : s === "lichess" ? AVG[F.min] + 260 : 1680;
    const wr = w === "ayush" ? 1548 : topR - ((h * 7 + i * 23) % 240), br = b === "ayush" ? 1548 : topR - ((h * 5 + i * 29) % 240);
    const year = s === "mine" || s === "opp" ? 2026 - (i % 2) : Math.max(F.since, 2026 - ((h + i * 3) % 18));
    const g = rows[(h + i) % Math.min(rows.length, 3)];
    out.push({ id: `g${k}${i}`, w, b, wr, br, year, res: ["1–0", "½–½", "0–1", "½–½", "1–0"][(h + i) % 5], mv: g.m });
  }
  return out.sort((x, y) => F.sort === "new" ? y.year - x.year : (y.wr + y.br) - (x.wr + x.br)).slice(0, 8);
}
function paintTops() {
  const S = $(".tops"), s = st.src;
  const hide = on("loading") || (on("offline") && ONLINE.has(s)) || (s === "mine" && !on("synced")) || (s === "opp" && !on("oppLoaded"));
  const games = hide ? [] : topGames();
  S.hidden = !games.length;
  if (!games.length) { S.innerHTML = ""; return; }
  const title = s === "mine" ? "Your games" : s === "opp" ? `${st.opp.name}'s games` : "Top games";
  S.setAttribute("aria-label", title);
  S.classList.toggle("fold", st.fold);
  const sn = (x) => x.split(",")[0];
  S.innerHTML = `<div class="sh"><button type="button" class="fold-b" data-fold aria-expanded="${!st.fold}" aria-label="${st.fold ? "Show" : "Hide"} ${title}">${ic("chevron-down")}</button><h2>${title}</h2><span class="grow"></span><span class="cnt">${st.f.sort === "new" ? "Newest first" : "Highest rated first"}</span></div>
    <div class="tg" role="list"><div class="tgh" aria-hidden="true"><span>Result</span><span>Players</span><span class="r">Avg</span><span class="r">Year</span><span>Next</span></div>${games.map((g) => `<div role="listitem"><a class="tgr" href="../analysis/?game=${g.id}&line=${lineParam()}" aria-label="${g.w} ${g.wr} against ${g.b} ${g.br}, ${g.res}, ${g.year}. Played ${g.mv} here. Opens in Analysis at this position." title="${g.w} ${g.wr} – ${g.b} ${g.br}, ${g.year}"><span class="res">${g.res}</span><span class="who">${sn(g.w)} – ${sn(g.b)}</span><span class="r num">${Math.round((g.wr + g.br) / 2)}</span><span class="r num">${g.year}</span><span class="nx">${sanHTML(g.mv)}</span></a></div>`).join("")}</div>`;
}

/* ---------- paint ---------- */
function paint() {
  paintBoard(); paintHead(); paintTabs(); paintBody(); paintTops(); paintProto(); fit();
  main.querySelector(".path [aria-current]")?.scrollIntoView({ block: "nearest" });
}

/* ---------- board size: the board column never scrolls; the explorer keeps at least 500px ---------- */
function fit() {
  const W = main.clientWidth, H = main.clientHeight;
  // default split: the explorer takes about half (its header and seven-column table need the room) but
  // never squeezes the board under 400px, and stops at 760px so the board leads on wide windows.
  // The user's divider (--ox-rw) wins.
  const right = parseFloat(main.style.getPropertyValue("--ox-rw")) || Math.min(760, Math.max(Math.round(W * .48), Math.min(560, W - 440)));
  const bs = Math.max(200, Math.floor(Math.min(W - right - 40, H - 32) / 8) * 8);
  main.style.setProperty("--bs", bs + "px");
}
new ResizeObserver(() => requestAnimationFrame(fit)).observe(main);
SHELL.split({ host: main, before: () => main.querySelector(".bcol"), prop: "--ox-rw", key: "ox-rw", min: 380, max: (W) => W - 300, label: "Explorer width", onChange: fit });

/* ---------- filters (the same set as Analysis's Top games) ---------- */
let menu = null;
function closeMenu() { menu?.remove(); menu = null; main.querySelectorAll("[data-filters],[data-addrep]").forEach((b) => b.setAttribute("aria-expanded", "false")); }
function placeMenu(anchor, w) {
  const r = anchor.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + "px"; menu.style.top = r.bottom + 4 + "px";
  document.body.append(menu);
  const h = menu.offsetHeight;
  if (r.bottom + 4 + h > innerHeight - 8) menu.style.top = Math.max(8, r.top - 4 - h) + "px";
}
function openFilters(anchor) {
  closeMenu();
  const F = st.f, s = st.src, opt = (v, t, cur) => `<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${t}</option>`;
  menu = document.createElement("div"); menu.className = "cmenu oxf"; menu.id = "ox-filters"; menu.setAttribute("role", "dialog"); menu.setAttribute("aria-label", "Filters");
  $("[data-filters]").setAttribute("aria-expanded", "true");
  menu.innerHTML = `<h3>Filters</h3>
    <label${s === "mine" || s === "opp" ? " hidden" : ""}><span>Both players rated</span><select data-tf="min">${[[0, "Any rating"], [2000, "2000+"], [2200, "2200+"], [2400, "2400+"], [2500, "2500+"], [2600, "2600+"], [2700, "2700+"]].map(([v, t]) => opt(v, t, F.min)).join("")}</select></label>
    <fieldset${s === "masters" ? " hidden" : ""}><legend>Speeds</legend>${SPEEDS.map((v) => `<label class="ck"><input type="checkbox" data-tf="speed" value="${v}"${F.speeds.includes(v) ? " checked" : ""}>${v}</label>`).join("")}</fieldset>
    <label><span>Played since</span><select data-tf="since">${[1950, 1990, 2000, 2010, 2020].map((v) => opt(v, v, F.since)).join("")}</select></label>
    <label><span>Top games order</span><select data-tf="sort">${opt("rating", "Highest rated first", F.sort)}${opt("new", "Newest first", F.sort)}</select></label>
    <div class="oxf-f"><button type="button" class="btn" data-freset>Reset</button><button type="button" class="btn pri" data-fdone>Done</button></div>`;
  placeMenu(anchor, 280);
  menu.querySelector("select:not([hidden] select), input")?.focus();
  // the popover is rebuilt on every change: put focus back on the same control (a filter, or Reset)
  const apply = () => { const a = document.activeElement, keep = a?.dataset?.tf, kv = a?.value, reset = !!a?.closest?.("[data-freset]");
    candCache.clear(); paint(); openFilters($("[data-filters]"));
    (reset ? menu.querySelector("[data-freset]") : keep ? menu.querySelector(keep === "speed" ? `[data-tf="speed"][value="${kv}"]` : `[data-tf="${keep}"]`) : null)?.focus(); };
  menu.onchange = (e) => { const k = e.target.dataset.tf; if (k === "speed") F.speeds = [...menu.querySelectorAll('[data-tf="speed"]:checked')].map((x) => x.value); else F[k] = k === "sort" ? e.target.value : +e.target.value; apply(); };
  menu.onclick = (e) => { if (e.target.closest("[data-freset]")) { st.f = DEF_F(); apply(); say("Filters reset."); } if (e.target.closest("[data-fdone]")) { closeMenu(); $("[data-filters]").focus(); } };
  menu.onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); closeMenu(); $("[data-filters]").focus(); } };
}
function openRepMenu(anchor) {
  closeMenu();
  menu = document.createElement("div"); menu.className = "cmenu"; menu.id = "ox-rep"; menu.setAttribute("role", "menu"); menu.setAttribute("aria-label", "Add this line to");
  anchor.setAttribute("aria-expanded", "true");
  const items = (on("reps") ? REPS : []).map((r) => [r.id, r.name]).concat([["new", "New repertoire…"]]);
  menu.innerHTML = `<p class="mh">Add ${st.at > 1 ? `1.${st.line[0]} … ${plyLabel(st.at - 1)}` : plyLabel(0)} to</p>` + items.map(([v, t]) => `<button type="button" role="menuitem" data-rep="${v}">${t}</button>`).join("");
  placeMenu(anchor, 240);
  menu.querySelector("button").focus();
  menu.onclick = (e) => { const b = e.target.closest("[data-rep]"); if (!b) return; location.href = `../repertoire/?view=study&${b.dataset.rep === "new" ? "new=1" : "rep=" + b.dataset.rep}&add=${lineParam()}`; };
  menu.onkeydown = (e) => { const bs = [...menu.querySelectorAll("button")], i = bs.indexOf(document.activeElement); if (e.key === "ArrowDown") { e.preventDefault(); bs[(i + 1) % bs.length].focus(); } if (e.key === "ArrowUp") { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); } if (e.key === "Escape") { e.stopPropagation(); closeMenu(); anchor.focus(); } };
}

/* ---------- prototype controls ---------- */
const proto = document.querySelector(".proto");
function paintProto() {
  proto.querySelectorAll("[data-preset]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.preset === st.preset));
  const C = proto.querySelector("#conds"); C.hidden = !st.conds;
  proto.querySelector('[data-act="conds"]').setAttribute("aria-expanded", st.conds);
  C.innerHTML = CONDS.map(([k, t]) => `<label><input type="checkbox" data-cond="${k}"${on(k) ? " checked" : ""}>${t}</label>`).join("");
}
function usePreset(k) {
  const p = PRESETS[k]; st.preset = k; st.on = new Set(p.on); st.line = p.line.slice(); st.at = p.at; st.src = p.src; st.f = DEF_F(); st.sel = -1; st.hover = null; st.oppBusy = false;
  candCache.clear(); rebuild(); paint();
}

/* ---------- events ---------- */
document.addEventListener("click", (e) => {
  if (menu && e.target.isConnected && !menu.contains(e.target) && !e.target.closest("[data-filters],[data-addrep]")) closeMenu();
  const t = e.target.closest("button,a"); if (!t) return;
  const d = t.dataset;
  if (d.preset) return usePreset(d.preset);
  if (d.act === "conds") { st.conds = !st.conds; return paintProto(); }
  if (!main.contains(t)) return;
  if (d.nav) { e.preventDefault(); goTo({ start: 0, prev: st.at - 1, next: st.at + 1, end: st.line.length }[d.nav]); return main.querySelector(`[data-nav="${d.nav}"]:not(:disabled)`)?.focus() || main.querySelector(".path [aria-current] ") ?.focus(); }
  if (d.ply !== undefined) { goTo(+d.ply); return main.querySelector(`.path [data-ply="${d.ply}"]`)?.focus(); }
  if (d.flip !== undefined) { st.flip = !st.flip; return paintBoard(); }
  if (d.src) { st.src = d.src; st.hover = null; paint(); return $(`#tab-${d.src}`).focus(); }
  if (d.filters !== undefined) return menu?.classList.contains("oxf") ? closeMenu() : openFilters(t);
  if (d.addrep !== undefined) return menu && !menu.classList.contains("oxf") ? closeMenu() : openRepMenu(t);
  if (d.row !== undefined) { const r = rowsAt(st.at, st.src)[+d.row]; play(r.mv); return $(".xrows .xr")?.focus() || $("#tab-" + st.src).focus(); }
  if (d.fold !== undefined) { st.fold = !st.fold; paintTops(); return $("[data-fold]").focus(); }
  if (d.ocol) { st.opp.color = d.ocol; candCache.clear(); paint(); return main.querySelector(`[data-ocol="${d.ocol}"]`)?.focus(); }
  if (d.ochange !== undefined) { st.on.delete("oppLoaded"); st.preset = null; paint(); return main.querySelector("[data-oform] input")?.focus(); }
  if (d.say) return say(d.say);
});
main.addEventListener("submit", (e) => {
  const f = e.target.closest("[data-oform]"); if (!f) return;
  e.preventDefault();
  if (on("offline")) return say("You're offline. Opponent games need a connection.");
  st.opp.name = f.user.value.trim().replace(/[^\w.-]/g, "").slice(0, 30) || "rao_k"; st.opp.site = f.site.value; st.oppBusy = true; paintBody(); announce(`Fetching ${st.opp.name}'s games…`);
  setTimeout(async () => { await SHELL.patterns.finish(main.querySelector('.oload [data-loader]')); st.oppBusy = false; st.on.add("oppLoaded"); st.preset = null; candCache.clear(); paint(); $("#tab-opp").focus(); say(`Loaded ${st.opp.name}'s games.`); }, 2400);
});
// a row shows its move on the board while pointed at or focused
const hoverRow = (el) => { const r = el ? rowsAt(st.at, st.src)[+el.dataset.row] : null, h = r ? r.mv : null; if (h === st.hover) return; st.hover = h; paintBoard(); };
main.addEventListener("pointerover", (e) => hoverRow(e.target.closest?.(".xr[data-row]")));
main.addEventListener("pointerleave", () => hoverRow(null));
main.addEventListener("focusin", (e) => hoverRow(e.target.closest?.(".xr[data-row]")));
main.addEventListener("focusout", (e) => { if (!e.relatedTarget?.closest?.(".xr[data-row]")) hoverRow(null); });
document.addEventListener("change", (e) => {
  const k = e.target.dataset.cond; if (!k) return;
  e.target.checked ? st.on.add(k) : st.on.delete(k);
  st.preset = null; candCache.clear(); paint();
  proto.querySelector(`[data-cond=${k}]`).focus();
});
document.addEventListener("keydown", (e) => {
  const tab = e.target.closest?.('[role="tab"]');
  if (tab && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
    const all = [...main.querySelectorAll('[role="tab"]')], i = all.indexOf(tab);
    const n = all[e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + all.length) % all.length];
    e.preventDefault(); return n.click();
  }
  if (e.target.closest?.("input,select,textarea,[contenteditable],.cmenu,[role=menu],[role=dialog],.npop,.toasts,.coachcol,[role=separator]") || e.metaKey || e.ctrlKey || e.altKey) return;
  const rowEl = e.target.closest?.(".xr[data-row]");
  if (rowEl && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); const rs = [...main.querySelectorAll(".xr[data-row]")], i = rs.indexOf(rowEl); return rs[Math.max(0, Math.min(rs.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))].focus(); }
  // the line is one tab stop: arrows (anywhere) move through it, Home and End jump to its ends
  const inPath = !!e.target.closest?.(".path"), refocus = () => inPath && main.querySelector(".path [aria-current]")?.focus();
  if (e.key === "ArrowLeft") { e.preventDefault(); goTo(st.at - 1); refocus(); }
  else if (e.key === "ArrowRight") { e.preventDefault(); goTo(st.at + 1); refocus(); }
  else if (e.key === "Home" && (inPath || !e.target.closest("button"))) { e.preventDefault(); goTo(0); refocus(); }
  else if (e.key === "End" && (inPath || !e.target.closest("button"))) { e.preventDefault(); goTo(st.line.length); refocus(); }
  else if (e.key.toLowerCase() === "f") { st.flip = !st.flip; paintBoard(); }
  else if (e.key === "Escape" && st.sel >= 0) { st.sel = -1; paintBoard(); }
});
main.addEventListener("contextmenu", (e) => { if (e.target.closest(".bd")) e.preventDefault(); });

/* ---------- start: ?line=e4.e5.Nf3 &source=masters|lichess|mine|opp &opponent=name &site=lichess|chesscom &color=w|b &state=normal|outbook|mineEmpty|loading|offline ---------- */
const Q = new URLSearchParams(location.search);
usePreset(PRESETS[Q.get("state")] ? Q.get("state") : "normal");
let touched = false;
if (Q.get("line")) { st.line = Q.get("line").split(".").filter((m) => /^[KQRBNa-h1-8xO=+#-]{2,7}$/.test(m)).slice(0, 60); st.at = st.line.length; touched = true; }
if (Q.get("opponent")) { st.opp.name = Q.get("opponent").replace(/[^\w.-]/g, "").slice(0, 30) || "rao_k"; st.opp.site = Q.get("site") === "chesscom" ? "Chess.com" : "Lichess"; st.on.add("oppLoaded"); st.src = "opp"; touched = true; }
if (Q.get("color") === "w" || Q.get("color") === "b") { st.opp.color = Q.get("color"); touched = true; }
if (SOURCES.some(([k]) => k === Q.get("source"))) { st.src = Q.get("source"); touched = true; }
if (touched) { st.preset = Q.get("state") || null; candCache.clear(); rebuild(); st.at = Math.min(st.at, st.line.length); paint(); }
addEventListener("DOMContentLoaded", () => {
  const chat = document.querySelector(".coachcol [data-chat]");
  chat?.setOpener?.({ text: "Ask me about any move in the explorer: the plans behind it, or why it scores the way it does.", acts: ["Why do masters play 4.Ba4 here?", "What does Black aim for in the Closed Ruy Lopez?"] });
});
document.querySelector(".app").addEventListener("transitionend", (e) => { if (e.propertyName === "grid-template-columns") fit(); });
})();
