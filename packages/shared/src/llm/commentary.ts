import type {
  AnalysisFactsPayload,
  IdeaFactsPayload,
  OpeningFactsPayload,
  ReviewInsightPayload,
  TablebaseFactsPayload
} from "../schemas/review-insight";
import { isRecord } from "../types/guards";
import {
  COMMENTARY_LIMITS,
  HEADLINE_MAX_WORDS,
  type CommentaryDetailLevel
} from "./commentary-limits";
import { COACH_ANSWER, COMMENTARY_PROMPTS, COMMENTATOR_ANSWER } from "./commentary-prompts";
import { deepVerdict, promptPayload } from "./commentary-view";

/**
 * Provider-neutral coach contract: the prompt, the response parser and the
 * grounding validator used by the desktop main process for OpenRouter calls.
 *
 * v2: the coach explains IDEAS (board-derived facts in `payload.ideas`) in a
 * coach's voice and answers with structured JSON {headline, body}.
 * v3: one contract for Game review and broadcasts: the move's own deep analysis (`analysis`:
 * options, threat, plans, second opinion) and two voices, the coach talking to the player and a
 * broadcast commentator talking to viewers about the players (body only).
 * v4: reference facts: the endgame tablebase's exact verdict (`tablebase`) and opening statistics
 * from the masters database and the installed game databases (`opening`).
 * v5: what happens next, with emotion (llm/commentary-prompts.ts), optionally with engine tools; the
 * answer is {headline?, prose, claims}, and the claims are re-checked on the engines by main.
 * Grounding still holds: every move, square, tactic and evaluation must come from the facts or a
 * tool result (`ToolGrounding`), and the validator enforces it, banning any word that names an
 * engine or an evaluation.
 */

const HEADLINE_MAX_CHARS = 80;

function commentaryLimits(detail: ReviewInsightPayload["commentaryDetail"]) {
  return COMMENTARY_LIMITS[detail ?? "balanced"];
}

const LONGER: Record<CommentaryDetailLevel, CommentaryDetailLevel> = {
  concise: "balanced",
  balanced: "detailed",
  detailed: "detailed"
};

/**
 * The length a comment gets: its detail level, one longer for a mistake or a blunder by the deep
 * search (walking the refutation move by move needs the room).
 */
function lengthDetail(
  payload: Pick<ReviewInsightPayload, "commentaryDetail" | "severity" | "analysis">
): CommentaryDetailLevel {
  const detail = payload.commentaryDetail ?? "balanced";
  const verdict = deepVerdict(payload) ?? payload.severity;
  return verdict === "mistake" || verdict === "blunder" ? LONGER[detail] : detail;
}

/** The JSON object the payload's voice answers with. */
export function answerShapeFor(payload: Pick<ReviewInsightPayload, "voice">): string {
  return payload.voice === "commentator" ? COMMENTATOR_ANSWER : COACH_ANSWER;
}

/** The system prompt of the payload's voice, with the tools' guide when the model can call them. */
export function systemPromptFor(
  payload: Pick<ReviewInsightPayload, "voice">,
  tools = false
): string {
  const voice = payload.voice === "commentator" ? "commentator" : "coach";
  return COMMENTARY_PROMPTS[voice][tools ? "tools" : "plain"];
}

/**
 * The user turn: the facts (the deep verdict, clocks in words), the lines worked out up front
 * (`lines`: the best line, the refutation, the natural moves that lose, each with its mechanism),
 * then the task. With `tools`, the model is told it may look further ahead before answering.
 */
export function buildUserMessage(
  payload: ReviewInsightPayload,
  tools = false,
  lines?: Record<string, unknown>
): string {
  const detail = lengthDetail(payload);
  const limits = commentaryLimits(detail);
  const { moveNumberSan, san, mover } = payload.game;
  const label = `${moveNumberSan}${moveNumberSan.endsWith(".") ? " " : ""}${san}`;
  const name = mover ? payload.context?.players?.[mover] : undefined;
  const task =
    payload.voice === "commentator"
      ? `Commentate ${label}${name ? ` by ${name}` : ""} now.`
      : `Write the coach commentary for ${label} now.`;
  return [
    "FACTS:",
    JSON.stringify(promptPayload(payload), null, 1),
    ...(lines ? ["", "LINES:", JSON.stringify(lines, null, 1)] : []),
    "",
    `${task}${tools ? " Look ahead with the tools first where it helps." : ""} Prose: ${detail}, ${limits.targetSentences} sentences, under ${limits.targetChars} characters.`,
    `Return only the JSON object ${answerShapeFor(payload)}.`
  ].join("\n");
}

/** SAN tokens like Nf3+ / Rxe1# / O-O / O-O-O / exd5 / e8=Q / Nbd2 / Qa1#. */
const SAN_TOKEN_REGEX =
  /\b(O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)(?![A-Za-z0-9])/g;
/** Bare squares not inside SAN tokens. */
const BARE_SQUARE_REGEX = /(?<![a-zA-Z=])[a-h][1-8](?![+#=])/g;
const SQUARE_REGEX = /[a-h][1-8]/g;
/** A year an answer might name a game by (1500-2099). */
const YEAR_REGEX = /(?<!\d)(?:1[5-9]\d\d|20\d\d)(?!\d)/g;
const SENTENCE_DELIM = /[.!?]+(?:\s|$)/g;
/** "14. Nf3" / "14... Nf3" are move numbers, not sentence ends. */
const MOVE_NUMBER_REGEX = /\b\d+\.(?:\.\.)?\s*(?=O-O|[KQRBN]|[a-h])/g;

/**
 * Phrases the coach must not use: engine-as-authority narration (the reason
 * v1 read like a line printout) and empty hype. Plain words like "good" or
 * "strong" are allowed.
 */
const BANNED_PATTERNS: RegExp[] = [
  /\b(?:the\s+)?(?:engine|stockfish|computer|lc0|leela)(?:'s)?\s+(?:recommend|suggest|prefer|want|like|say|think|propos|choos|chose|favou?r|consider)\w*/i,
  /\b(?:engine|stockfish|computer)(?:'s)?\s+(?:top\s+|first\s+|preferred\s+)?(?:choice|recommendation|suggestion|preference|pick|move)s?\b/i,
  /\b(?:crucial|pivotal|game-changing|masterful|masterclass|stunning|incredible|amazing|phenomenal|breathtaking)\b/i,
  /\b(?:key|critical)\s+moment\b/i
];
/**
 * The live voice never names where its knowledge comes from (v5): engines, Maia, computers, the
 * tools, rankings and evaluations. Review and broadcast commentary only (a puzzle has a rating).
 */
const SOURCE_PATTERNS: readonly RegExp[] = [
  /\b(?:engines?|stockfish|lc0|leela|maia|komodo|computers?|neural\s+net(?:work)?s?)\b/i,
  /\btop\s+(?:choice|pick|move)s?\b/i,
  /\b(?:rated|rates|rating\s+it)\b/i,
  /\bevaluat(?:e|es|ed|ing|ion|ions)\b/i,
  /\b(?:play_line|likely_moves|opening_stats|tool\s+(?:call|result)s?)\b/i,
  /\b(?:ply|plies|half-?moves?|evals?|depth|multi-?pv|wdl)\b/i,
  /\bthe\s+analysis\b/i
];

/**
 * Chess jargon a casual viewer doesn't know (the live voice says what it means instead): the
 * words strong players use among themselves, foreign terms and vague stand-ins for a concrete
 * consequence ("loses the initiative", "a pawn in hand").
 */
const JARGON_PATTERNS: readonly RegExp[] = [
  /\b(?:luft|zwischenzug|zugzwang|intermezzo|desperado|fianchetto(?:ed)?|windmill)\b/i,
  /\b(?:prophylaxis|prophylactic|tempo|tempi|outposts?|counterplay|initiative)\b/i,
  /\b(?:a|an|the)\s+(?:\w+\s+)?(?:pawn|piece|exchange)\s+in\s+hand\b/i
];

/**
 * Durations the way a commentator says them: never 60 seconds or more, never 120 minutes or more
 * (minutes, then hours).
 */
const RAW_DURATION_PATTERNS: readonly RegExp[] = [
  /\b(?:[6-9]\d|\d{3,})\s*(?:seconds?|secs?)\b/i,
  /\b(?:1[2-9]\d|[2-9]\d\d|\d{4,})\s*(?:minutes?|mins?)\b/i
];
const RAW_EVAL_PATTERNS: RegExp[] = [
  /(?<![\w.])[+\-−]\d+(?:\.\d+)?(?![\w%]|\.\d)/,
  /\bcentipawns?\b/i
];

/** A structured answer: the prose (`body`), the coach's headline, and the claims to re-check. */
export type CoachParts = { headline?: string; body: string; claims?: unknown[] };

export type CommentaryValidationReason =
  | "EMPTY"
  | "BAD_SAN"
  | "BAD_SQUARE"
  | "BAD_YEAR"
  | "TOO_LONG"
  | "TOO_MANY_SENTENCES"
  | "BANNED_PHRASE"
  | "RAW_EVAL"
  | "RAW_DURATION"
  | "JARGON"
  | "BAD_HEADLINE";

export type CommentaryValidationFailure = {
  ok: false;
  reason: CommentaryValidationReason;
  details?: string;
  /** Which part of the structured answer failed. */
  part?: "headline" | "body";
};

export type CommentaryValidationResult =
  /** `claims`: the answer's claims, unchecked (main re-runs them on the engines). */
  { ok: true; prose: string; headline?: string; claims?: unknown[] } | CommentaryValidationFailure;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripPunctuation(value: string): string {
  return value.replace(/[.,!?;:]+$/g, "");
}

function squaresIn(text: string): string[] {
  return text.match(SQUARE_REGEX) ?? [];
}

function extractFactSquares(fact: ReviewInsightPayload["tacticalFacts"][number]): string[] {
  switch (fact.kind) {
    case "hanging":
      return [fact.piece.square, ...fact.attackedBy, ...fact.defendedBy];
    case "fork":
      return [fact.attacker.square, ...fact.targets.map((target) => target.square)];
    case "pin":
      return [fact.pinned.square, fact.pinner.square, fact.behind.square];
    case "skewer":
      return [fact.attacker.square, fact.front.square, fact.behind.square];
    default:
      return [];
  }
}

/** All free-text idea statements (they are generated from legal positions). */
export function ideaFactTexts(ideas: IdeaFactsPayload | undefined): string[] {
  if (!ideas) return [];
  const texts: string[] = [ideas.board.white, ideas.board.black];
  for (const move of [ideas.played, ideas.best, ideas.reply]) {
    if (!move) continue;
    texts.push(move.san, ...move.facts);
  }
  const position = ideas.position;
  if (position) {
    for (const snapshot of [position.before, position.after]) {
      texts.push(
        snapshot.material ?? "",
        snapshot.white ?? "",
        snapshot.black ?? "",
        snapshot.files ?? "",
        snapshot.center ?? ""
      );
    }
    texts.push(...(position.changes ?? []));
  }
  return texts;
}

/** The deep analysis's free-text facts: its options', its threat's and the plans. */
function analysisFactTexts(analysis: AnalysisFactsPayload | undefined): string[] {
  if (!analysis) return [];
  return [
    ...[...analysis.moverOptions, ...analysis.replyOptions].flatMap((option) => option.facts),
    ...(analysis.threat?.facts ?? []),
    ...(analysis.plans?.white ?? []),
    ...(analysis.plans?.black ?? [])
  ];
}

/** The moves of the deep analysis's lines: every option's, the threat's and the second opinion's. */
function analysisSans(analysis: AnalysisFactsPayload | undefined): string[] {
  if (!analysis) return [];
  const second = analysis.secondOpinion;
  return [
    ...[...analysis.moverOptions, ...analysis.replyOptions].flatMap((option) => [
      option.san,
      ...option.lineSan
    ]),
    ...(analysis.threat ? [analysis.threat.san, ...analysis.threat.lineSan] : []),
    ...(second ? [second.bestMoveSan, ...second.lineSan] : [])
  ];
}

/** The moves the reference facts name: the tablebase's best moves and the openings' top moves. */
function referenceSans(
  tablebase: TablebaseFactsPayload | undefined,
  opening: OpeningFactsPayload | undefined
): string[] {
  return [
    ...(tablebase?.bestMoves ?? []).map((move) => move.san),
    ...(opening?.sources ?? []).flatMap((source) => source.topMoves.map((move) => move.san))
  ];
}

/**
 * Years the answer may write when it carries opening facts (so that a famous earlier game can't
 * be invented): the top game's, and any in the event's name. Undefined without opening facts.
 */
function groundedYears(payload: ReviewInsightPayload): Set<string> | undefined {
  if (!payload.opening) return undefined;
  const year = payload.opening.topGame?.year;
  return new Set<string>([
    ...(payload.context?.event?.match(YEAR_REGEX) ?? []),
    ...(year === undefined ? [] : [String(year)])
  ]);
}

/** Every free-text fact the payload carries (idea and analysis facts). */
function factTexts(payload: ReviewInsightPayload): string[] {
  return [...ideaFactTexts(payload.ideas), ...analysisFactTexts(payload.analysis)];
}

/** Every SAN token the payload grounds, i.e. that the prose may mention. */
export function groundedSanTokens(payload: ReviewInsightPayload): Set<string> {
  const context = payload.context;
  return new Set<string>([
    payload.game.san,
    ...stockfishSans(payload.engines.stockfish),
    ...(context?.recentMoves ?? []).map((recent) => recent.san),
    ...(context?.actualReply ? [context.actualReply.san] : []),
    ...humanSans(payload.engines),
    ...payload.engineSignals.flatMap((signal) =>
      signal.kind === "quiet_threat" ? [signal.threatSan] : []
    ),
    ...analysisSans(payload.analysis),
    ...referenceSans(payload.tablebase, payload.opening),
    ...sanTokensInTexts(factTexts(payload))
  ]);
}

/** The moves of Stockfish's lines: the best move and line, the alternatives' and the reply's. */
function stockfishSans(stockfish: ReviewInsightPayload["engines"]["stockfish"]): string[] {
  return [
    stockfish.bestMoveSan,
    ...stockfish.bestLineSan,
    ...(stockfish.alternatives ?? []).flatMap((alternative) => [
      alternative.san,
      ...alternative.lineSan
    ]),
    ...(stockfish.replyLineSan ?? [])
  ];
}

/** The moves the human-play evidence names: Maia's likely moves at the rating it was read at. */
function humanSans(engines: ReviewInsightPayload["engines"]): string[] {
  return (engines.maia?.topMoves ?? []).map((human) => human.san);
}

/** Unambiguous SAN moves (pieces, captures, castling, promotions) named inside fact sentences. */
export function sanTokensInTexts(texts: Iterable<string>): string[] {
  const tokens: string[] = [];
  for (const text of texts) {
    for (const match of text.matchAll(SAN_TOKEN_REGEX)) {
      const token = stripPunctuation(match[1]);
      if (/[KQRBN]|O-O|x|=/.test(token)) tokens.push(token);
    }
  }
  return tokens;
}

/** Check/mate suffixes are cosmetic for grounding: "Rd8" and "Rd8#" are the same move. */
function normalizeSan(token: string): string {
  return token.replace(/[+#]+$/, "");
}

/** square -> FEN piece char, read leniently (invalid FEN yields an empty board). */
function boardFromFen(fen: string): Map<string, string> {
  const board = new Map<string, string>();
  const placement = fen.split(" ")[0] ?? "";
  const ranks = placement.split("/");
  if (ranks.length !== 8) return board;
  ranks.forEach((rank, index) => {
    let file = 0;
    for (const char of rank) {
      if (/\d/.test(char)) {
        file += Number(char);
      } else if (/[pnbrqkPNBRQK]/.test(char) && file < 8) {
        board.set(`${"abcdefgh"[file]}${8 - index}`, char);
        file += 1;
      } else {
        return;
      }
    }
  });
  return board;
}

/**
 * What an answer may mention: these SAN moves, these squares, and pieces standing on these
 * boards (a piece may be named by its square, "Rf1" for a rook on f1).
 */
export type CommentaryGrounding = {
  san: Set<string>;
  squares: Set<string>;
  boards: Map<string, string>[];
  /** Words the answer may not use at all (the engines' names: moves are explained, not engines). */
  bannedNames?: readonly string[];
  /** Phrases the answer may not use beyond the common ones (the live voice's source words). */
  bannedPatterns?: readonly RegExp[];
  /** When set, the only years the answer may write. */
  years?: Set<string>;
};

/**
 * What the tools' results add to the grounding (main/commentary/commentary-tools.ts): the SAN
 * moves they named, their sentences, and the positions they reached (their pieces' squares).
 */
export type ToolGrounding = { san: Iterable<string>; texts: Iterable<string>; fens: string[] };

/**
 * The grounding of a set of facts: the SAN moves they list, the squares those moves, the fact
 * sentences (`texts`) and `squares` name, and every occupied square of the `fens`.
 */
export function groundingFrom(input: {
  san: Iterable<string>;
  texts?: Iterable<string>;
  squares?: Iterable<string>;
  fens: readonly string[];
}): CommentaryGrounding {
  const san = new Set(Array.from(input.san, normalizeSan));
  const squares = new Set<string>(input.squares);
  for (const token of san) for (const square of squaresIn(token)) squares.add(square);
  for (const text of input.texts ?? []) for (const square of squaresIn(text)) squares.add(square);
  const boards = input.fens.map(boardFromFen);
  for (const board of boards) for (const square of board.keys()) squares.add(square);
  return { san, squares, boards };
}

function grounding(payload: ReviewInsightPayload, tools?: ToolGrounding): CommentaryGrounding {
  return {
    ...groundingFrom({
      san: [...groundedSanTokens(payload), ...(tools?.san ?? [])],
      texts: [...factTexts(payload), ...(tools?.texts ?? [])],
      squares: payload.tacticalFacts.flatMap(extractFactSquares),
      fens: [payload.game.fenBefore, payload.game.fenAfter, ...(tools?.fens ?? [])]
    }),
    bannedNames: engineNames(payload),
    bannedPatterns: SOURCE_PATTERNS,
    years: groundedYears(payload)
  };
}

/**
 * The first word of every engine name in the payload ("Stockfish" of "Stockfish 17.1", "Lc0"),
 * which the answer may not name. Words of under three letters, or that are chess words, are skipped.
 */
function engineNames(payload: ReviewInsightPayload): string[] {
  const names = [
    payload.engines.stockfish.engineName,
    payload.analysis?.engineName,
    payload.analysis?.secondOpinion?.engineName
  ];
  const words = names.flatMap((name) => {
    const word = name
      ?.trim()
      .split(/\s+/)[0]
      ?.replace(/[^\p{L}\p{N}]/gu, "");
    return word && word.length >= 3 && !CHESS_WORDS.has(word.toLowerCase()) ? [word] : [];
  });
  return [...new Set(words)];
}

/** Words an engine may be called that the answer needs for chess itself. */
const CHESS_WORDS = new Set([
  "king",
  "queen",
  "rook",
  "bishop",
  "knight",
  "pawn",
  "white",
  "black"
]);

/** "Rf1" naming a rook that actually stands on f1 is a piece reference, not a move. */
function isPieceReference(token: string, boards: Map<string, string>[]): boolean {
  const match = /^([KQRBN])([a-h][1-8])$/.exec(token);
  if (!match) return false;
  const [, letter, square] = match;
  return boards.some((board) => board.get(square)?.toUpperCase() === letter);
}

function sentenceCount(text: string): number {
  return text
    .replace(MOVE_NUMBER_REGEX, "")
    .split(SENTENCE_DELIM)
    .filter((sentence) => sentence.trim().length > 0).length;
}

/** The first of `patterns` found in `text`, as written there. */
function firstMatch(patterns: readonly RegExp[], text: string): string | null {
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) return match[0];
  }
  return null;
}

function checkText(
  text: string,
  part: "headline" | "body",
  ground: CommentaryGrounding
): CommentaryValidationFailure | null {
  const names = (ground.bannedNames ?? []).map(
    (name) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, "iu")
  );
  const phrasing: [CommentaryValidationReason, readonly RegExp[]][] = [
    ["BANNED_PHRASE", [...BANNED_PATTERNS, ...(ground.bannedPatterns ?? []), ...names]],
    ["RAW_EVAL", RAW_EVAL_PATTERNS],
    // The live voice's durations (the puzzle coach has none to write).
    ["RAW_DURATION", ground.bannedPatterns ? RAW_DURATION_PATTERNS : []],
    ["JARGON", ground.bannedPatterns ? JARGON_PATTERNS : []]
  ];
  for (const [reason, patterns] of phrasing) {
    const match = firstMatch(patterns, text);
    if (match) return { ok: false, reason, details: match, part };
  }
  const sanMatches = Array.from(text.matchAll(SAN_TOKEN_REGEX), (match) => match[1]);
  const sanTokens = sanMatches
    .map(stripPunctuation)
    .filter((token) => /[KQRBN]|O-O|x|=/.test(token));
  for (const token of sanTokens) {
    if (ground.san.has(normalizeSan(token))) continue;
    if (isPieceReference(token, ground.boards)) continue;
    return { ok: false, reason: "BAD_SAN", details: token, part };
  }
  for (const match of text.matchAll(BARE_SQUARE_REGEX)) {
    if (!ground.squares.has(match[0]))
      return { ok: false, reason: "BAD_SQUARE", details: match[0], part };
  }
  return ground.years ? checkYears(text, part, ground.years) : null;
}

/** Every year in `text` must be one of `years`. */
function checkYears(
  text: string,
  part: "headline" | "body",
  years: Set<string>
): CommentaryValidationFailure | null {
  for (const match of text.matchAll(YEAR_REGEX)) {
    if (!years.has(match[0])) return { ok: false, reason: "BAD_YEAR", details: match[0], part };
  }
  return null;
}

function cleanText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\s+/g, " ").trim();
  return text || undefined;
}

/**
 * Parse a provider answer. Accepts the requested JSON object (optionally in a
 * ```json fence or surrounded by stray text); anything else is taken as a
 * plain-text body.
 */
/** The parts of the JSON object in `candidate` (null: none, or no body in it). */
function coachPartsFromJson(candidate: string): CoachParts | null {
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(candidate.slice(start, end + 1));
    if (!isRecord(parsed)) return null;
    const body = cleanText(parsed.body ?? parsed.prose ?? parsed.commentary ?? parsed.text);
    if (!body) return null;
    const headline = cleanText(parsed.headline ?? parsed.title)?.replace(/[.!]+$/, "");
    const claims = Array.isArray(parsed.claims) ? (parsed.claims as unknown[]) : undefined;
    return { body, ...(headline ? { headline } : {}), ...(claims ? { claims } : {}) };
  } catch {
    // Not JSON; the caller falls back to plain text.
    return null;
  }
}

export function parseCoachResponse(raw: string): CoachParts {
  const text = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidates = [fenced?.[1], text];
  for (const candidate of candidates) {
    const parts = candidate ? coachPartsFromJson(candidate) : null;
    if (parts) return parts;
  }
  const plain = (fenced?.[1] ?? text).replace(/^["']|["']$/g, "").trim();
  return { body: plain.replace(/\s+/g, " ") };
}

/**
 * Validate structured output against the grounded facts. The commentator answers with a body
 * alone: a headline it adds anyway is dropped.
 */
export function validateCommentary(
  parts: CoachParts,
  payload: ReviewInsightPayload,
  tools?: ToolGrounding
): CommentaryValidationResult {
  const answer =
    payload.voice === "commentator"
      ? { body: parts.body }
      : { body: parts.body, ...(parts.headline ? { headline: parts.headline } : {}) };
  const result = validateGroundedParts(answer, lengthDetail(payload), () =>
    grounding(payload, tools)
  );
  return result.ok && parts.claims ? { ...result, claims: parts.claims } : result;
}

/**
 * The checks behind {@link validateCommentary} for any facts: length and sentence caps for the
 * detail level, the headline's shape, banned phrasing and raw evaluations, and every move and
 * square grounded (`ground` is only built once the cheap checks pass).
 */
export function validateGroundedParts(
  parts: CoachParts,
  detail: CommentaryDetailLevel | undefined,
  ground: () => CommentaryGrounding
): CommentaryValidationResult {
  const body = parts.body.trim();
  if (!body) return { ok: false, reason: "EMPTY", part: "body" };
  const limits = commentaryLimits(detail);
  if (body.length > limits.maxChars) {
    return { ok: false, reason: "TOO_LONG", details: `len=${body.length}`, part: "body" };
  }
  const sentences = sentenceCount(body);
  if (sentences > limits.maxSentences) {
    return { ok: false, reason: "TOO_MANY_SENTENCES", details: `count=${sentences}`, part: "body" };
  }
  const headline = parts.headline?.trim();
  if (headline !== undefined) {
    const words = headline.split(/\s+/).filter(Boolean).length;
    if (
      !headline ||
      words > HEADLINE_MAX_WORDS ||
      headline.length > HEADLINE_MAX_CHARS ||
      sentenceCount(headline) > 1
    ) {
      return { ok: false, reason: "BAD_HEADLINE", details: `words=${words}`, part: "headline" };
    }
  }

  const grounded = ground();
  const checks: Array<[string | undefined, "headline" | "body"]> = [
    [headline, "headline"],
    [body, "body"]
  ];
  for (const [text, part] of checks) {
    if (!text) continue;
    const failure = checkText(text, part, grounded);
    if (failure) return failure;
  }
  return { ok: true, prose: body, ...(headline ? { headline } : {}) };
}

/**
 * Parse + validate a raw provider answer (JSON or plain text). `prose` is the
 * body; `headline` is present when the model returned one.
 */
export function validateProse(
  raw: string,
  payload: ReviewInsightPayload,
  tools?: ToolGrounding
): CommentaryValidationResult {
  return validateCommentary(parseCoachResponse(raw), payload, tools);
}

/** A specific correction for the retry turn ("You wrote Nd5, which is not in the facts."). */
function describeValidationFailure(
  failure: CommentaryValidationFailure,
  payload?: Pick<ReviewInsightPayload, "commentaryDetail" | "severity" | "analysis">
): string {
  const where = failure.part && failure.part !== "body" ? ` in the ${failure.part}` : "";
  const limits = commentaryLimits(payload ? lengthDetail(payload) : undefined);
  const count = failure.details?.split("=")[1];
  switch (failure.reason) {
    case "BAD_SAN":
      return `You wrote the move ${failure.details}${where}, which is not in the facts or a tool result. Only write moves that appear there, exactly as written; to mention a piece that is just standing on a square, use words ("the rook on f1").`;
    case "BAD_SQUARE":
      return `You mentioned the square ${failure.details}${where}, which is empty and not named in the facts or a tool result. Only name squares from ideas.board, the facts or a tool result.`;
    case "BAD_YEAR":
      return `You wrote the year ${failure.details}${where}, which is not in the facts. Name an earlier game only as opening.topGame gives it, and no other dates.`;
    case "TOO_LONG":
      return `The body was ${count ?? "too many"} characters; keep it under ${limits.targetChars} characters.`;
    case "TOO_MANY_SENTENCES":
      return `The body had ${count ?? "too many"} sentences; use ${limits.targetSentences}.`;
    case "BANNED_PHRASE":
      return `You wrote "${failure.details}"${where}. Never name where the knowledge comes from (engines, computers, tools, rankings, evaluations) and no hype words: tell what moves do to the game, as your own understanding.`;
    case "RAW_EVAL":
      return `You quoted a numeric evaluation ("${failure.details}")${where}. Describe the position in words instead.`;
    case "RAW_DURATION":
      return `You wrote "${failure.details}"${where}. Say times in the largest natural unit: seconds only under a minute, then minutes ("about 8 minutes against 21"), then hours.`;
    case "JARGON":
      return `You wrote "${failure.details}"${where}, a word a casual viewer doesn't know. Use simple everyday English: say what it means on the board ("the king has no square to escape to", "White is a pawn up").`;
    case "BAD_HEADLINE":
      return `The headline must be at most ${HEADLINE_MAX_WORDS} words and a single phrase.`;
    case "EMPTY":
      return "The answer had no body text.";
  }
}

/**
 * User-turn text for the single retry after a rejected answer. `answerShape` is the JSON object
 * the task asks for (the coach's headline and body by default).
 */
export function buildRetryMessage(
  failure: CommentaryValidationFailure,
  payload?: Pick<ReviewInsightPayload, "commentaryDetail" | "severity" | "analysis">,
  answerShape = '{"headline": "...", "body": "..."}'
): string {
  return `PREVIOUS RESPONSE WAS INVALID. Fix the problem described below and answer again with only the JSON object.\nProblem: ${describeValidationFailure(failure, payload)}\nRewrite the whole answer with that fixed, keeping the same facts, and return only the JSON object ${answerShape}.`;
}
