// Sample repertoires for the prototype. Lines are PGN and are played out by chess.js, so every
// position, arrow and move on the board is real. Counts (moves, learned, due) are the repertoire's
// stored totals, as the list and Practice show them.
window.REP_DATA = {
  reps: [
    {
      id: "white", name: "1.e4 for White", color: "w", total: 238, mastered: 31, learning: 15, due: 4, last: "Today", perfect: [3, 17],
      chapters: [
        { id: "alapin", title: "Alapin", opening: "Sicilian Defense: Alapin Variation", eco: "B22", moves: 41, due: 3,
          pgn: "1.e4 c5 2.c3 Nf6 (2...d5 3.exd5 Qxd5 4.d4 Nf6 5.Nf3 Bg4 6.Be2 e6) 3.e5 Nd5 4.d4 cxd4 5.Nf3 Nc6 6.cxd4 d6 7.Bc4" },
        { id: "french", title: "Advance", opening: "French Defense: Advance Variation", eco: "C02", moves: 38, due: 1,
          pgn: "1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.a3 c4 (6...Nh6 7.b4 cxd4 8.cxd4 Nf5) 7.Nbd2" },
        { id: "ck", title: "Advance", opening: "Caro-Kann Defense: Advance Variation", eco: "B12", moves: 35, due: 0,
          pgn: "1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6 5.Be2 c5 6.Be3" },
        { id: "italian", title: "Giuoco Piano", opening: "Italian Game: Giuoco Piano", eco: "C53", moves: 52, due: 0,
          pgn: "1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 (3...Nf6 4.d3 Be7 5.O-O O-O) 4.c3 Nf6 5.d3 d6 6.O-O O-O" },
        { id: "ruy", title: "Closed", opening: "Ruy Lopez: Closed", eco: "C92", moves: 44, due: 0,
          pgn: "1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Be7 6.Re1 b5 7.Bb3 d6 8.c3 O-O 9.h3 Na5 10.Bc2 c5 11.d4" },
        { id: "petrov", title: "Petrov", opening: "Russian Game", eco: "C42", moves: 34, due: 0,
          pgn: "1.e4 e5 2.Nf3 Nf6 3.Nxe5 d6 (3...Nxe4 4.Qe2) 4.Nf3 Nxe4 5.d4 d5 6.Bd3" },
        { id: "scandi", title: "Main line", opening: "Scandinavian Defense: Main Line", eco: "B01", moves: 38, due: 0,
          pgn: "1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5 4.d4 Nf6 5.Nf3 c6 6.Bc4" },
      ],
      flags: [
        { kind: "trap", ch: "petrov", path: "e4 e5 Nf3 Nf6 Nxe5", line: "1.e4 e5 2.Nf3 Nf6 3.Nxe5", detail: "Players at your level play 3…Nxe4 (34%), which loses to 4.Qe2" },
      ],
    },
    {
      id: "london", name: "London System", color: "w", total: 90, mastered: 52, learning: 8, due: 0, last: "3 days ago", perfect: [9, 12],
      chapters: [
        { id: "main", title: "Main line", opening: "Queen's Pawn Game: London System", eco: "D02", moves: 41, due: 0,
          pgn: "1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 c5 5.c3 Nc6 6.Nbd2 Bd6 7.Bg3 O-O 8.Bd3" },
        { id: "kid", title: "Against the King's Indian", opening: "Indian Defense: London System", eco: "A48", moves: 27, due: 0,
          pgn: "1.d4 Nf6 2.Bf4 g6 3.e3 Bg7 4.Nf3 O-O 5.Be2 d6 6.h3" },
        { id: "c5", title: "Early …c5", opening: "Queen's Pawn Game: London System", eco: "D02", moves: 22, due: 0,
          pgn: "1.d4 d5 2.Bf4 c5 3.e3 Nc6 4.c3 Qb6 5.Qb3" },
      ],
      flags: [],
    },
    {
      id: "caro", name: "Caro-Kann", color: "b", total: 118, mastered: 0, learning: 4, due: 0, last: "Yesterday", perfect: [0, 9],
      chapters: [
        { id: "adv", title: "Advance Variation", opening: "Caro-Kann Defense: Advance Variation", eco: "B12", moves: 41, due: 0,
          pgn: "1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 (4.c4) e6 5.Be2 (5.Bd3 Bxd3 6.Qxd3 c5) c5 6.Be3 (6.O-O Nc6 7.c3 cxd4 8.cxd4 Nge7) Nd7 7.O-O Ne7" },
        { id: "exch", title: "Exchange Variation", opening: "Caro-Kann Defense: Exchange Variation", eco: "B13", moves: 22, due: 0,
          pgn: "1.e4 c6 2.d4 d5 3.exd5 cxd5 4.Bd3 (4.Nf3 Nc6 5.Bb5 e6) Nc6 5.c3 Nf6 6.Bf4 (6.h3 e5) Bg4 7.Qb3 Qd7" },
        { id: "panov", title: "Panov Attack", opening: "Caro-Kann Defense: Panov Attack", eco: "B14", moves: 16, due: 0,
          pgn: "1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3 e6 6.Nf3 (6.Bg5) Be7 7.cxd5 exd5" },
        { id: "classical", title: "Classical", opening: "Caro-Kann Defense: Classical Variation", eco: "B18", moves: 20, due: 0,
          pgn: "1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.h4 h6 7.Nf3 Nd7 8.h5 Bh7 9.Bd3 Bxd3 10.Qxd3 e6" },
        { id: "two", title: "Two Knights", opening: "Caro-Kann Defense: Two Knights Attack", eco: "B11", moves: 12, due: 0,
          pgn: "1.e4 c6 2.Nc3 d5 3.Nf3 Bg4 4.h3 Bxf3 5.Qxf3 e6 6.d4 Nf6 7.Bd3 dxe4 8.Nxe4 Nxe4 9.Qxe4 Nd7" },
        { id: "fantasy", title: "Fantasy", opening: "Caro-Kann Defense: Maróczy Variation", eco: "B12", moves: 7, due: 0, kind: "reference",
          pgn: "1.e4 c6 2.d4 d5 3.f3 dxe4 4.fxe4 e5 5.Nf3 exd4 6.Bc4" },
      ],
      flags: [
        { kind: "answer", ch: "adv", path: "e4 c6 d4 d5 e5 Bf5 c4", line: "3.e5 Bf5 4.c4", detail: "After 4.c4 you have no answer" },
        { kind: "answer", ch: "panov", path: "e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Bg5", line: "4.c4 Nf6 5.Nc3 e6 6.Bg5", detail: "After 6.Bg5 you have no answer" },
        { kind: "weak", ch: "exch", path: "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 h3 e5", line: "5.c3 Nf6 6.h3 e5", detail: "6…e5: −9% win chance; engine prefers 6…e6" },
      ],
    },
  ],
  archived: [
    { id: "scotch", name: "Scotch Gambit", color: "w", total: 64, mastered: 12, learning: 0, due: 0, last: "4 months ago", perfect: [2, 8], archived: true,
      chapters: [{ id: "sg", title: "Main line", opening: "Scotch Game: Scotch Gambit", eco: "C44", moves: 64, due: 0, pgn: "1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Bc4" }], flags: [] },
  ],
  // Notes are per position: whatever move order reaches it
  notes: {
    "e4 c6 d4 d5 e5 Bf5": "The bishop comes out before …e6 locks it in. Against 4.Nf3, …e6 and …c5 hit the centre.",
    "e4 c5 c3": "Keep d4 in reserve: …Nf6 asks e5 first.",
  },
  // Practice sessions the prototype can start. A card is a position (the lead-up from the start) and
  // the move of yours there; `wrong` is the move the prototype's "Wrong answer" state plays.
  sessions: {
    review: { title: "Review", rep: "white", ch: "alapin", cards: [
      { lead: "e4 c5", answer: "c3", wrong: "Nf3" },
      { lead: "e4 c5 c3 Nf6", answer: "e5", wrong: "d3" },
      { lead: "e4 c5 c3 Nf6 e5 Nd5", answer: "d4", wrong: "Nf3" },
      { lead: "e4 c5 c3 d5 exd5 Qxd5", answer: "d4", wrong: "Nf3" },
    ] },
    learn: { title: "Learn new", rep: "caro", ch: "adv", cards: [
      { lead: "e4 c6 d4 d5 e5", answer: "Bf5", wrong: "c5", first: true },
      { lead: "e4 c6 d4 d5 e5 Bf5 Nf3", answer: "e6", wrong: "Nd7", first: true },
      { lead: "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2", answer: "c5", wrong: "Nd7", first: true },
    ] },
    rehearse: { title: "Rehearsal", rep: "caro", ch: "adv", line: "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Nd7 O-O Ne7", wrong: { 3: "c5" } },
    weak: { title: "Weak spots", rep: "caro", ch: "adv", cards: [
      { lead: "e4 c6 d4 d5 e5 Bf5 Nf3", answer: "e6", wrong: "Nd7", seen: 49 },
      { lead: "e4 c6 d4 d5 exd5 cxd5 Bd3", answer: "Nc6", wrong: "Nf6", seen: 21, ch: "exch" },
      { lead: "e4 c6 Nc3 d5 Nf3", answer: "Bg4", wrong: "dxe4", seen: 12, ch: "two" },
    ] },
  },
};
