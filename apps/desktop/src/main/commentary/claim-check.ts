import type { AnalysisLine } from "@chaturanga/shared/types/engine";
import type { Color } from "@chaturanga/shared/types/chess";
import type { ReviewInsightPayload } from "@chaturanga/shared/schemas";
import { nullMoveFen } from "@chaturanga/shared/chess/null-move";
import { statusForFen } from "@chaturanga/shared/chess/position";
import { standardCastlingUci } from "@chaturanga/shared/chess/review";
import { SEVERITY_THRESHOLDS } from "@chaturanga/shared/chess/move-assessment";
import { nearestMaia3Rating } from "@chaturanga/shared/engine/maia3";
import { isRecord } from "@chaturanga/shared/types/guards";
import { DECISIVE_FEATURES, type DecisiveFeature } from "@chaturanga/shared/chess/line-story";
import type { Toolbox } from "./commentary-tools";
import {
  NEAR_BEST_POINTS,
  fenAfterUcis,
  fenKey,
  lineCp,
  lineWin,
  materialLead,
  playSans,
  resultWords,
  sanLine,
  turnOf
} from "./line-reading";

/**
 * Checks the AI commentator's claims against the engines (the answer's `claims`; see
 * llm/commentary-prompts.ts). Each claim names a position, a line from it and what it says about
 * the line; the check re-runs the line on the deep search (and Maia for how natural or hard a move
 * is) and says whether it holds, with the real result in words when it doesn't (sent back to the
 * model for its one revision).
 */

const CLAIM_KINDS = [
  "only_move",
  "blunder",
  "natural_blunder",
  "trap",
  "hard_to_find",
  "threat",
  "sacrifice_works",
  "sacrifice_fails",
  "winning_line",
  "drawing_line",
  "losing_line",
  "mate"
] as const;
type ClaimKind = (typeof CLAIM_KINDS)[number];

const EXPECTATIONS = [
  "win",
  "big_advantage",
  "advantage",
  "equal",
  "draw",
  "disadvantage",
  "big_disadvantage",
  "loss",
  "mate"
] as const;
export type Expectation = (typeof EXPECTATIONS)[number];

export type Claim = {
  kind: ClaimKind;
  side: Color;
  /** As the model gave it: "before", "after" or a FEN. */
  fen: string;
  line: string[];
  expected?: Expectation;
  rating?: number;
  /** What decides the line (a line story's feature); required for the kinds in NEEDS_BECAUSE. */
  because?: DecisiveFeature;
  sentence?: string;
};

/** Claims that must say what decides them, and have it checked against the line's story. */
const NEEDS_BECAUSE = new Set<ClaimKind>([
  "blunder",
  "natural_blunder",
  "trap",
  "only_move",
  "sacrifice_works",
  "sacrifice_fails"
]);

export type ClaimCheck = {
  /** The claim read from the answer (null: it couldn't be read). */
  claim: Claim | null;
  ok: boolean;
  /** Why it failed, with the real result in words (empty when it held). */
  reason: string;
};

/** Points of winning chances the second-best move must lose for a move to be the only one. */
const ONLY_MOVE_GAP = SEVERITY_THRESHOLDS.mistake;
/** Points a move must throw away to be a blunder. */
const BLUNDER_DROP = SEVERITY_THRESHOLDS.blunder;
/** Points a sacrifice that fails gives away; one that works stays within this of the best move. */
const SACRIFICE_FAILS_DROP = SEVERITY_THRESHOLDS.mistake;
const SACRIFICE_WORKS_MARGIN = NEAR_BEST_POINTS + 2;
/** A sacrifice gives up at least this much material (in pawns) within its first plies. */
const SACRIFICE_POINTS = 2;
const SACRIFICE_PLIES = 6;
/** Points a free move must gain for a threat to be real (a serious one). */
const THREAT_GAIN = 12;
/** Maia: a natural move is chosen at least this often; a hard one less often. */
const NATURAL_PROB = 0.1;
const HARD_PROB = 0.1;
/** Centipawn bounds of the expectations, for the side the claim is about. */
const WIN_CP = 250;
const BIG_ADVANTAGE_CP = 150;
const ADVANTAGE_CP = 60;
const EQUAL_CP = 80;

/** A claim as the model wrote it, or why it can't be read. */
export function parseClaim(raw: unknown): Claim | { error: string } {
  if (!isRecord(raw)) return { error: "a claim must be an object" };
  const kind = CLAIM_KINDS.find((item) => item === raw.kind);
  if (!kind) return { error: `unknown kind ${JSON.stringify(raw.kind)}` };
  const side = raw.side === "white" || raw.side === "black" ? raw.side : null;
  if (!side) return { error: 'side must be "white" or "black"' };
  if (typeof raw.fen !== "string" || !raw.fen.trim()) return { error: "fen is missing" };
  const line = Array.isArray(raw.line)
    ? raw.line.filter((move): move is string => typeof move === "string" && move.trim() !== "")
    : [];
  if (!line.length) return { error: "line needs at least one move" };
  const expected = EXPECTATIONS.find((item) => item === raw.expected);
  const because = DECISIVE_FEATURES.find((item) => item === raw.because);
  return {
    kind,
    side,
    fen: raw.fen.trim(),
    line,
    ...(expected ? { expected } : {}),
    ...(typeof raw.rating === "number" ? { rating: raw.rating } : {}),
    ...(because ? { because } : {}),
    ...(typeof raw.sentence === "string" && raw.sentence.trim()
      ? { sentence: raw.sentence.trim() }
      : {})
  };
}

/** Where a side stands: centipawns for it (mates far beyond material), and its WDL share. */
type Standing = {
  cp: number;
  /** Win and draw permille for the side (null without WDL). */
  win: number | null;
  draw: number | null;
  words: string;
};

function verdict(ok: boolean, reason = ""): { ok: boolean; reason: string } {
  return { ok, reason: ok ? "" : reason };
}

/** The checks of one comment's claims, with the toolbox's oracle and grounding. */
export function createClaimChecker(toolbox: Toolbox, defaultRating: number) {
  const { oracle } = toolbox;

  const ranked = async (fen: string) =>
    [...(await oracle.lines(fen))].sort((a, b) => a.multipv - b.multipv);

  /** The line of `uci` from `fen`: among the top lines, else searched alone. */
  async function lineOf(fen: string, uci: string, top: readonly AnalysisLine[]) {
    const move = standardCastlingUci(fen, uci);
    return (
      top.find((line) => line.pv[0] === move) ??
      (await oracle.lines(fen, [move])).find((line) => line.pv[0] === move) ??
      null
    );
  }

  /** Grounds what a check names (its real result may be written in the revision). */
  function ground(fen: string, line: AnalysisLine | null | undefined): string[] {
    if (!line) return [];
    const sans = sanLine(fen, line.pv, 8);
    toolbox.note(fen, null, line.pv);
    const played = playSans(fen, sans);
    if (!("error" in played)) toolbox.note(fen, played);
    return sans;
  }

  /** Where `side` stands in `fen` (finished positions read from the board). */
  async function standing(fen: string, side: Color): Promise<Standing | null> {
    const status = statusForFen(fen);
    if (status.isCheckmate) {
      const won = status.turn !== side;
      return { cp: won ? 100_000 : -100_000, win: won ? 1000 : 0, draw: 0, words: "checkmate" };
    }
    if (status.isEnd) return { cp: 0, win: 0, draw: 1000, words: "a draw" };
    const best = (await ranked(fen)).at(0);
    return best ? standingOf(best, fen, side) : null;
  }

  function standingOf(line: AnalysisLine, fen: string, side: Color): Standing {
    const mine = turnOf(fen) === side;
    const total = line.wdl ? line.wdl.win + line.wdl.draw + line.wdl.loss : 0;
    const share = (value: number) => (total > 0 ? (value / total) * 1000 : null);
    return {
      cp: mine ? lineCp(line) : -lineCp(line),
      win: line.wdl ? share(mine ? line.wdl.win : line.wdl.loss) : null,
      draw: line.wdl ? share(line.wdl.draw) : null,
      words: resultWords(line, turnOf(fen))
    };
  }

  async function likelihood(fen: string, uci: string, rating: number): Promise<number | null> {
    const likely = await oracle.likelyMoves(fen, rating);
    if (!likely) return null;
    const move = standardCastlingUci(fen, uci);
    return likely.find((item) => item.uci === move)?.prob ?? 0;
  }

  /** The move a claim is about and the top lines of its position. */
  async function moveContext(fen: string, uci: string) {
    const top = await ranked(fen);
    const best = top.at(0) ?? null;
    const line = await lineOf(fen, uci, top);
    return { top, best, line };
  }

  async function checkOnlyMove(claim: Claim, fen: string, uci: string, san: string) {
    const { top, best, line } = await moveContext(fen, uci);
    if (!best || !line) return verdict(false, `${san} couldn't be searched.`);
    const bestSans = ground(fen, best);
    if (lineWin(best) - lineWin(line) > NEAR_BEST_POINTS)
      return verdict(
        false,
        `${san} is not the best move there: ${bestSans.join(" ")} is (${resultWords(best, turnOf(fen))}).`
      );
    const second = top.find((other) => other.pv[0] !== line.pv[0]);
    if (second) {
      const secondSans = ground(fen, second);
      const gap = lineWin(line) - lineWin(second);
      if (gap < ONLY_MOVE_GAP)
        return verdict(
          false,
          `${san} is not the only move: ${secondSans[0]} is nearly as good (${resultWords(second, turnOf(fen))}).`
        );
    }
    return expectation(claim, standingOf(line, fen, claim.side), san);
  }

  async function checkBlunder(claim: Claim, fen: string, uci: string, san: string) {
    const { best, line } = await moveContext(fen, uci);
    if (!best || !line) return verdict(false, `${san} couldn't be searched.`);
    const drop = lineWin(best) - lineWin(line);
    const bestSans = ground(fen, best);
    ground(fen, line);
    if (drop < BLUNDER_DROP) {
      const what = drop <= NEAR_BEST_POINTS ? "a perfectly good move" : "only a small slip";
      return verdict(
        false,
        `${san} is ${what}, not a blunder: after it ${resultWords(line, turnOf(fen))}, against ${resultWords(best, turnOf(fen))} after ${bestSans[0]}.`
      );
    }
    if (claim.kind === "natural_blunder" || claim.kind === "trap") {
      const prob = await likelihood(fen, uci, nearestMaia3Rating(claim.rating ?? defaultRating));
      if (prob !== null && prob < NATURAL_PROB)
        return verdict(
          false,
          `${san} does lose, but it is not a natural move: few players would choose it, so it is no trap.`
        );
    }
    return expectation(claim, standingOf(line, fen, claim.side), san);
  }

  async function checkHardToFind(claim: Claim, fen: string, uci: string, san: string) {
    const { best, line } = await moveContext(fen, uci);
    if (!best || !line) return verdict(false, `${san} couldn't be searched.`);
    const bestSans = ground(fen, best);
    if (lineWin(best) - lineWin(line) > NEAR_BEST_POINTS)
      return verdict(
        false,
        `${san} is not the move to find: ${bestSans.join(" ")} is better (${resultWords(best, turnOf(fen))}).`
      );
    const prob = await likelihood(fen, uci, nearestMaia3Rating(claim.rating ?? defaultRating));
    if (prob === null)
      return verdict(
        false,
        "How hard the move is can't be checked here: leave out how hard it is to find."
      );
    if (prob >= HARD_PROB)
      return verdict(
        false,
        `${san} is a natural move that strong players often find, not a hard one.`
      );
    return expectation(claim, standingOf(line, fen, claim.side), san);
  }

  /** `threatFen`: the threatening side to move (after a pass when it wasn't); `origin`: the claim's. */
  async function checkThreat(
    claim: Claim,
    threatFen: string,
    move: { uci: string; san: string; origin: string }
  ) {
    const { uci, san, origin } = move;
    const { best, line } = await moveContext(threatFen, uci);
    if (!best || !line) return verdict(false, `${san} can't be played as a threat there.`);
    const bestSans = ground(threatFen, best);
    if (lineWin(best) - lineWin(line) > NEAR_BEST_POINTS)
      return verdict(
        false,
        `${san} is not the threat: given a free move, ${claim.side} would play ${bestSans[0]}.`
      );
    if (threatFen !== origin) {
      const actual = await standing(origin, claim.side);
      const gain = lineWin(line) - (actual ? winPoints(actual) : 50);
      if (gain < THREAT_GAIN)
        return verdict(
          false,
          `${san} is no real threat: it would gain little (${resultWords(line, turnOf(threatFen))} even with a free move).`
        );
    }
    return expectation(claim, standingOf(line, threatFen, claim.side), san);
  }

  async function checkSacrifice(claim: Claim, fen: string, uci: string, san: string) {
    const { best, line } = await moveContext(fen, uci);
    if (!best || !line) return verdict(false, `${san} couldn't be searched.`);
    const given = materialGiven(fen, line.pv.slice(0, SACRIFICE_PLIES), turnOf(fen));
    const defence = ground(fen, line);
    if (given < SACRIFICE_POINTS)
      return verdict(
        false,
        `${san} gives up no material against the best defence (${defence.join(" ")}): it is no sacrifice.`
      );
    const drop = lineWin(best) - lineWin(line);
    const bestSans = ground(fen, best);
    const words = resultWords(line, turnOf(fen));
    if (claim.kind === "sacrifice_fails") {
      return drop >= SACRIFICE_FAILS_DROP
        ? expectation(claim, standingOf(line, fen, claim.side), san)
        : verdict(
            false,
            `The sacrifice ${san} does not fail: after ${defence.join(" ")}, ${words}.`
          );
    }
    if (drop > SACRIFICE_WORKS_MARGIN)
      return verdict(
        false,
        `The sacrifice ${san} doesn't work: after ${defence.join(" ")}, ${words}; ${bestSans[0]} was better.`
      );
    return expectation(claim, standingOf(line, fen, claim.side), san);
  }

  /** A line's result (winning, drawing, losing lines and mates): at its end and from its first move. */
  async function checkLine(claim: Claim, fen: string, ucis: string[], sans: string[]) {
    const expected = claim.expected ?? defaultExpectation(claim.kind);
    const end = fenAfterUcis(fen, ucis);
    if (!end) return verdict(false, "The line can't be played.");
    const atEnd = await standing(end, claim.side);
    if (!atEnd) return verdict(false, "The end of the line couldn't be searched.");
    if (!meets(atEnd, expected))
      return verdict(
        false,
        `After ${sans.join(" ")}: ${atEnd.words}, not ${expectationWords(expected)} for ${claim.side}.`
      );
    const playedDown = understatement({ ...claim, expected }, atEnd, sans.join(" "));
    if (!playedDown.ok) return playedDown;
    if (statusForFen(end).isCheckmate) return verdict(true);
    // The first move's own result with the best defence: the line holds whatever the replies.
    const { line } = await moveContext(fen, ucis[0]);
    if (line && !meets(standingOf(line, fen, claim.side), expected)) {
      const defence = ground(fen, line);
      return verdict(
        false,
        `The line isn't forced: after ${defence.join(" ")}, ${resultWords(line, turnOf(fen))}.`
      );
    }
    return verdict(true);
  }

  return {
    async check(raw: unknown): Promise<ClaimCheck> {
      const parsed = parseClaim(raw);
      if ("error" in parsed)
        return { claim: null, ok: false, reason: `The claim couldn't be read: ${parsed.error}.` };
      const claim = parsed;
      const origin = toolbox.resolve(claim.fen);
      if (typeof origin !== "string") return { claim, ok: false, reason: origin.error };
      // A threat is the threatening side's move: after a pass when the other side is to move.
      const passes = claim.kind === "threat" && turnOf(origin) !== claim.side;
      const fen = passes ? nullMoveFen(origin) : origin;
      if (!fen)
        return {
          claim,
          ok: false,
          reason: "No threat can be measured there: the side to move is in check."
        };
      const played = playSans(fen, claim.line);
      if ("error" in played) return { claim, ok: false, reason: played.error };
      toolbox.note(fen, played);
      const [uci] = played.ucis;
      const [san] = played.sans;
      const result = await runCheck(claim, fen, { uci, san, played, origin });
      if (!result.ok || !NEEDS_BECAUSE.has(claim.kind)) return { claim, ...result };
      return { claim, ...(await checkBecause(claim, fen, played)) };
    }
  };

  /**
   * The claim's `because` against the stories of its critical lines: the claim's own line, the
   * move's line with the best defence, and for an only move the line of the best alternative.
   */
  async function checkBecause(
    claim: Claim,
    fen: string,
    played: { ucis: string[]; sans: string[] }
  ) {
    const top = await ranked(fen);
    const [uci] = played.ucis;
    const moveLine = await lineOf(fen, uci, top);
    const alternative =
      claim.kind === "only_move" ? top.find((line) => line.pv[0] !== uci) : undefined;
    const stories = [played.ucis, moveLine?.pv, alternative?.pv].flatMap((ucis) => {
      const told = ucis?.length ? toolbox.story(fen, ucis) : undefined;
      return told ? [told] : [];
    });
    const decides = stories.flatMap((told) => told.decides);
    const named = decides.map((item) => item.text).join("; ") || "nothing clear-cut";
    if (!claim.because)
      return verdict(
        false,
        `Say what decides it: because must be one of ${DECISIVE_FEATURES.join(", ")}. The line is decided by: ${named}.`
      );
    if (decides.some((item) => item.feature === claim.because)) return verdict(true);
    return verdict(
      false,
      `${played.sans.join(" ")} isn't decided by ${claim.because.replaceAll("_", " ")}: what decides it is ${named}.`
    );
  }

  function runCheck(
    claim: Claim,
    fen: string,
    move: { uci: string; san: string; played: { ucis: string[]; sans: string[] }; origin: string }
  ): Promise<{ ok: boolean; reason: string }> {
    switch (claim.kind) {
      case "only_move":
        return checkOnlyMove(claim, fen, move.uci, move.san);
      case "blunder":
      case "natural_blunder":
      case "trap":
        return checkBlunder(claim, fen, move.uci, move.san);
      case "hard_to_find":
        return checkHardToFind(claim, fen, move.uci, move.san);
      case "threat":
        return checkThreat(claim, fen, move);
      case "sacrifice_works":
      case "sacrifice_fails":
        return checkSacrifice(claim, fen, move.uci, move.san);
      default:
        return checkLine(claim, fen, move.played.ucis, move.played.sans);
    }
  }
}

function defaultExpectation(kind: ClaimKind): Expectation {
  if (kind === "drawing_line") return "draw";
  if (kind === "losing_line") return "loss";
  if (kind === "mate") return "mate";
  return "win";
}

/** A standing's winning chances (0–100, a draw counting half) for its side. */
function winPoints(standing: Standing): number {
  if (standing.win !== null && standing.draw !== null)
    return (standing.win + standing.draw / 2) / 10;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * standing.cp)) - 1);
}

/** Whether a standing is what the claim expected for its side. */
export function meets(standing: Standing, expected: Expectation): boolean {
  const { cp, win, draw } = standing;
  const lose = win !== null && draw !== null ? 1000 - win - draw : null;
  switch (expected) {
    case "mate":
      return cp >= 50_000;
    case "win":
      return cp >= WIN_CP || (win !== null && win >= 500);
    case "big_advantage":
      return cp >= BIG_ADVANTAGE_CP;
    case "advantage":
      return cp >= ADVANTAGE_CP;
    case "equal":
    case "draw":
      return Math.abs(cp) <= EQUAL_CP || (draw !== null && draw >= 600);
    case "disadvantage":
      return cp <= -ADVANTAGE_CP;
    case "big_disadvantage":
      return cp <= -BIG_ADVANTAGE_CP;
    case "loss":
      return cp <= -WIN_CP || (lose !== null && lose >= 500);
  }
}

const EXPECTATION_WORDS: Record<Expectation, string> = {
  win: "a win",
  big_advantage: "a big advantage",
  advantage: "an advantage",
  equal: "equality",
  draw: "a draw",
  disadvantage: "a disadvantage",
  big_disadvantage: "a big disadvantage",
  loss: "a loss",
  mate: "a forced mate"
};

function expectationWords(expected: Expectation): string {
  return EXPECTATION_WORDS[expected];
}

function expectation(
  claim: Claim,
  standing: Standing,
  san: string
): { ok: boolean; reason: string } {
  if (!claim.expected) return verdict(true);
  if (!meets(standing, claim.expected))
    return verdict(
      false,
      `After ${san}: ${standing.words}, not ${expectationWords(claim.expected)} for ${claim.side}.`
    );
  return understatement(claim, standing, san);
}

/** The result one step short of each decided one: an advantage that is a win, and so on. */
const UNDERSTATED: Partial<Record<Expectation, Expectation>> = {
  advantage: "win",
  disadvantage: "loss"
};

/**
 * A claim that holds but plays the result down: "a disadvantage" for a lost position ("gives away
 * the initiative" for a blunder that loses) is sent back to say how bad it is.
 */
function understatement(
  claim: Claim,
  standing: Standing,
  san: string
): { ok: boolean; reason: string } {
  const decided = claim.expected && UNDERSTATED[claim.expected];
  if (!decided || !meets(standing, decided)) return verdict(true);
  return verdict(
    false,
    `It is worse than ${expectationWords(claim.expected!)}: after ${san}, ${standing.words}. Say so (expected "${decided}").`
  );
}

/**
 * The most material (in pawns) `mover` is behind its starting balance along `ucis`, read after
 * each of the opponent's moves (and at the end): what a sacrifice gives up before it pays back.
 */
export function materialGiven(fen: string, ucis: readonly string[], mover: Color): number {
  const start = materialLead(fen, mover);
  if (start === null) return 0;
  let lowest = start;
  let current = fen;
  for (const [index, uci] of ucis.entries()) {
    const next = fenAfterUcis(current, [uci]);
    if (!next) break;
    current = next;
    const lead = materialLead(current, mover);
    const afterReply = index % 2 === 1 || index === ucis.length - 1;
    if (lead !== null && afterReply) lowest = Math.min(lowest, lead);
  }
  return Math.max(0, start - lowest);
}

/**
 * Phrases that state something a claim must back (a sentence saying one needs a claim of one of
 * the kinds). `line`: the phrase states a line's result, so only a sentence that also names a move
 * still to be played ({@link namesContinuation}) needs one ("White is winning" alone reads the
 * facts' verdict on the position now).
 */
const CLAIMED_PHRASES: readonly [RegExp, readonly ClaimKind[], { line?: true }?][] = [
  [/\bonly\s+(?:move|way|defen[cs]e|chance|try|path)\b/i, ["only_move"]],
  [/\b(?:is|are|was|were)\s+forced\b|\bforced\s+(?:to|reply|response|move)\b/i, ["only_move"]],
  [/\btrap(?:s|ped)?\b/i, ["trap", "natural_blunder"]],
  [/\bsacrific/i, ["sacrifice_works", "sacrifice_fails"]],
  [/\bhard\s+to\s+(?:find|see|spot)\b/i, ["hard_to_find"]],
  [/\bthreaten(?:s|ing|ed)?\b/i, ["threat"]],
  [
    /\bmate\s+in\s+(?:\d+|one|two|three|four|five)\b|\bforced\s+(?:check)?mate\b|\b(?:check)?mate\s+is\s+(?:coming|unstoppable|inevitable)\b/i,
    ["mate"]
  ],
  [
    /\b(?:is|are|was|stays?|remains?)\s+winning\b|\bwins\s+(?:the\s+game|outright|by\s+force|on\s+the\s+spot)\b|\bleads?\s+to\s+(?:a\s+)?win\b/i,
    ["winning_line", "losing_line"],
    { line: true }
  ],
  [
    /\b(?:is|ends\s+in|leads?\s+to|heads?\s+for)\s+a\s+draw\b|\bdraws\s+by\b|\bholds?\s+the\s+draw\b|\bperpetual\s+check\b/i,
    ["drawing_line"],
    { line: true }
  ],
  [
    /\b(?:is|are|was|stays?|remains?)\s+(?:losing|lost)\b|\bloses\s+(?:the\s+game|outright|by\s+force|on\s+the\s+spot)\b|\bleads?\s+to\s+(?:a\s+)?loss\b/i,
    ["losing_line", "winning_line", "blunder", "natural_blunder"],
    { line: true }
  ]
];

/** Results the tablebase's facts (perfect play) back. */
const TABLEBASE_KINDS = new Set<ClaimKind>(["mate", "winning_line", "drawing_line", "losing_line"]);

/** The payload's own facts back these phrases about the move just played. */
const FACT_TAGS: Partial<Record<ClaimKind, string>> = {
  only_move: "only_move",
  sacrifice_works: "sacrifice",
  hard_to_find: "hard_to_find",
  threat: "threat"
};

/**
 * Sentences of `prose` that state an only move (or a forced reply), a trap, a sacrifice, a hard
 * move, a threat, a forced mate or a line that wins, draws or loses with no claim of that kind
 * behind them (a claim's sentence covering it: a line's result doesn't back "forced"), unless the
 * payload's facts already say it about the move just played (its tags, the tablebase's only move,
 * the deep analysis's threat) or the tablebase gives the exact result. Every such statement of a
 * sentence needs its own backing.
 */
export function unclaimedSentences(
  prose: string,
  claims: readonly Claim[],
  payload: Pick<ReviewInsightPayload, "game" | "assessmentTags" | "tablebase" | "analysis">
): string[] {
  const threat = payload.analysis?.threat;
  const tags = new Set<string>([
    ...(payload.assessmentTags ?? []),
    ...(payload.tablebase?.onlyMove ? ["only_move"] : []),
    ...(threat && threat.strength !== "none" ? ["threat"] : [])
  ]);
  const unbacked = (sentence: string, kinds: readonly ClaimKind[]) => {
    if (claims.some((claim) => kinds.includes(claim.kind) && covers(claim, sentence))) return false;
    // With the tablebase's facts, a result or a mate is perfect play's (exact, whatever move).
    if (payload.tablebase && kinds.some((kind) => TABLEBASE_KINDS.has(kind))) return false;
    const backed = kinds.some((kind) => FACT_TAGS[kind] && tags.has(FACT_TAGS[kind]));
    return !(backed && namesMove(sentence, payload.game.san));
  };
  return splitSentences(prose).filter((sentence) =>
    CLAIMED_PHRASES.some(
      ([pattern, kinds, options]) =>
        pattern.test(sentence) &&
        (!options?.line || namesContinuation(sentence, payload.game.san)) &&
        unbacked(sentence, kinds)
    )
  );
}

/**
 * SAN in prose that is a move, not a square: a piece move, a capture, castling, a promotion, or a
 * pawn move with its move number ("18. d5"). A bare square ("the pawn on d5") isn't one.
 */
const PROSE_MOVE =
  /(?<![A-Za-z0-9])(?:O-O(?:-O)?|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][18]=[QRBN])|\b\d+\.(?:\.\.)?\s*[a-h][1-8]\b/g;

/** Whether the sentence names a move other than the one just played (a line still to come). */
function namesContinuation(sentence: string, played: string): boolean {
  const bare = (move: string) => move.replace(/^\d+\.(?:\.\.)?\s*/, "").replace(/[+#!?]+$/, "");
  return [...sentence.matchAll(PROSE_MOVE)].some((match) => bare(match[0]) !== bare(played));
}

function normalized(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "")
    .trim();
}

/** Whether the claim's sentence is this one (either contains the other). */
function covers(claim: Claim, sentence: string): boolean {
  if (!claim.sentence) return namesMove(sentence, claim.line[0] ?? "");
  const a = normalized(claim.sentence);
  const b = normalized(sentence);
  return a.length >= 12 && (b.includes(a) || a.includes(b));
}

function namesMove(sentence: string, san: string): boolean {
  const move = san.replace(/[+#]+$/, "");
  if (!move) return false;
  const escaped = move.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`).test(sentence);
}

/** "14. Nf3" / "14... Nf3": a move number, not a sentence end. */
const MOVE_NUMBER_END = /\b\d+\.(?:\.\.)?$/;

/** Claim kinds that back the verdict on an error: the move loses, and what decides it. */
const VERDICT_KINDS = new Set<ClaimKind>(["blunder", "natural_blunder"]);

/**
 * When the move played is an error, whether a verified claim says so about it (a blunder claim
 * from the position before it, starting with it, with what decides it). Without one the prose's
 * verdict and its line went unchecked: the revision is asked for it. Null when one holds.
 */
export function missingVerdictClaim(
  checks: readonly ClaimCheck[],
  payload: Pick<ReviewInsightPayload, "game">
): string | null {
  const { san, fenBefore, moveNumberSan } = payload.game;
  const bare = (move: string) => move.replace(/[+#!?]+$/, "");
  const backed = checks.some(
    ({ ok, claim }) =>
      ok &&
      claim !== null &&
      VERDICT_KINDS.has(claim.kind) &&
      (claim.fen === "before" || fenKey(claim.fen) === fenKey(fenBefore)) &&
      bare(claim.line[0] ?? "") === bare(san)
  );
  if (backed) return null;
  return `- ${moveNumberSan} ${san} is an error and no claim backs that: add a blunder claim (fen "before", the line from ${san} through its refutation, its because) for the sentence that shows why it loses.`;
}

/** Verdict words that need a mechanism behind them. */
const VERDICT_WORDS =
  /\b(?:blunder|mistake|inaccuracy)\b|\bthrows?\s+(?:\w+\s+){0,2}away\b|\bgives?\s+(?:it|this|that)\s+away\b/i;

/**
 * Sentences that label a move an error (a blunder, a mistake, "gives it away") with no blunder or
 * natural-blunder claim behind them that says what decides it (with `because`, covering the
 * sentence): another kind's `because` (a winning line's) isn't checked as an error's.
 */
export function unexplainedVerdicts(prose: string, claims: readonly Claim[]): string[] {
  return splitSentences(prose).filter(
    (sentence) =>
      VERDICT_WORDS.test(sentence) &&
      !claims.some(
        (claim) =>
          VERDICT_KINDS.has(claim.kind) &&
          claim.because &&
          claim.sentence &&
          covers(claim, sentence)
      )
  );
}

/** The prose's sentences, as written (move numbers don't end a sentence). */
export function splitSentences(prose: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  for (const match of prose.matchAll(/[.!?…]+["”’)]?(?=\s|$)/g)) {
    const end = match.index + match[0].length;
    const before = prose.slice(start, end);
    const next = prose.slice(end).trimStart();
    if (MOVE_NUMBER_END.test(before) && /^(?:O-O|[KQRBN]|[a-h])/.test(next)) continue;
    const sentence = before.trim();
    if (sentence) sentences.push(sentence);
    start = end;
  }
  const rest = prose.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences;
}

/**
 * The prose without the sentences of `claims` (a claim whose sentence isn't quoted as written:
 * those naming its first move) and without `sentences`. Null when no sentence of a claim's is found.
 */
export function dropSentences(
  prose: string,
  claims: readonly Claim[],
  sentences: readonly string[] = []
): string | null {
  const all = splitSentences(prose);
  const dropped = new Set<string>(sentences);
  for (const claim of claims) {
    const quoted = all.filter((sentence) => covers(claim, sentence));
    // A sentence quoted loosely: the ones naming the claim's move.
    const found = quoted.length
      ? quoted
      : all.filter((sentence) => namesMove(sentence, claim.line[0] ?? ""));
    if (!found.length) return null;
    for (const sentence of found) dropped.add(sentence);
  }
  return all
    .filter((sentence) => !dropped.has(sentence))
    .join(" ")
    .trim();
}

/** The checks' failures as the revision turn's text. */
export function describeFailedClaims(
  checks: readonly ClaimCheck[],
  unclaimed: readonly string[],
  unexplained: readonly string[] = []
): string {
  const lines = checks
    .filter((check) => !check.ok)
    .map((check) => {
      const what = check.claim
        ? `${check.claim.kind} (${check.claim.line.join(" ")})${check.claim.sentence ? `: "${check.claim.sentence}"` : ""}`
        : "a claim";
      return `- ${what} — ${check.reason}`;
    });
  for (const sentence of unclaimed)
    lines.push(`- "${sentence}" states something checkable but has no claim behind it.`);
  for (const sentence of unexplained)
    lines.push(
      `- "${sentence}" calls a move an error without showing why: trace its refutation and name the turning points (the moves, and what they win or create), with a claim and its because.`
    );
  return lines.join("\n");
}
