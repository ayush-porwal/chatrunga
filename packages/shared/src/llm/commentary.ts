import type {
  AnalysisFactsPayload,
  IdeaFactsPayload,
  OpeningFactsPayload,
  ReviewInsightPayload,
  TablebaseFactsPayload
} from "../schemas/review-insight";
import { isRecord } from "../types/guards";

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
 * Grounding still holds: every move, square, tactic and evaluation must come
 * from the facts, and the validator enforces it.
 */
export type CommentaryDetailLevel = NonNullable<ReviewInsightPayload["commentaryDetail"]>;

/**
 * Per-detail budget for the BODY. `targetSentences` / `targetChars` are what
 * the prompt asks for; `maxSentences` / `maxChars` are the validator's hard
 * caps (looser, so a model that follows the prompt is never rejected on a
 * boundary). These are the only length controls: requests set no token limit,
 * so a thinking model thinks as long as it needs to.
 */
export const COMMENTARY_LIMITS: Record<
  CommentaryDetailLevel,
  {
    targetSentences: string;
    targetChars: number;
    maxSentences: number;
    maxChars: number;
  }
> = {
  concise: {
    targetSentences: "2-3",
    targetChars: 380,
    maxSentences: 4,
    maxChars: 500
  },
  balanced: {
    targetSentences: "4-5",
    targetChars: 720,
    maxSentences: 7,
    maxChars: 950
  },
  detailed: {
    targetSentences: "6-8",
    targetChars: 1150,
    maxSentences: 10,
    maxChars: 1450
  }
};

export const HEADLINE_MAX_WORDS = 8;
const HEADLINE_MAX_CHARS = 80;

function commentaryLimits(detail: ReviewInsightPayload["commentaryDetail"]) {
  return COMMENTARY_LIMITS[detail ?? "balanced"];
}

const LENGTHS = `Length per commentaryDetail: concise = ${COMMENTARY_LIMITS.concise.targetSentences} sentences (under ${COMMENTARY_LIMITS.concise.targetChars} characters), balanced = ${COMMENTARY_LIMITS.balanced.targetSentences} sentences (under ${COMMENTARY_LIMITS.balanced.targetChars} characters), detailed = ${COMMENTARY_LIMITS.detailed.targetSentences} sentences (under ${COMMENTARY_LIMITS.detailed.targetChars} characters); default balanced.`;

/** What the answer is: the coach's headline and body, the commentator's body alone. */
const COACH_ANSWER = '{"headline": "...", "body": "..."}';
const COMMENTATOR_ANSWER = '{"body": "..."}';

/** The JSON object the payload's voice answers with. */
export function answerShapeFor(payload: Pick<ReviewInsightPayload, "voice">): string {
  return payload.voice === "commentator" ? COMMENTATOR_ANSWER : COACH_ANSWER;
}

/** What makes an explanation good, in either voice: the ideas, threats and plans behind the move. */
const WHAT_TO_EXPLAIN = `
WHAT A GOOD EXPLANATION DOES
1. Shows the purpose of the move: what it attacks, develops, defends or prepares (ideas.played.facts), what it threatens (analysis.threat) and which plan it serves (analysis.plans for the mover's side).
2. Gives the concrete chess reason it works or fails: the piece left loose, the defensive duty dropped, the line that opened, what the opponent's best reply exploits (ideas.reply.facts, analysis.replyOptions), how material, king safety or pawn structure changed (ideas.position).
3. Compares ideas: what the better move achieves that the played move doesn't (ideas.best.facts and the facts of the best and near_best analysis.moverOptions against the played option's facts). Present a better move as one a strong player would choose for that reason.
4. Looks ahead: what the opponent is likely to do now (analysis.replyOptions with a high humanProb, and whether those replies are good or bad by their verdict) and what each side is aiming for (analysis.plans).
Pick the two or three ideas that matter most for this move; do not try to use every fact.`.trim();

const FACTS_GUIDE = `
HOW TO READ THE FACTS (fields may be absent; use only what is present)
- annotation / severity / assessmentTags: the verdict on the move and its grounds. Tags: only_move (every other candidate was far worse), sacrifice (gives up material that holds against the best defence), tactic (the move is a fork/pin/skewer/winning capture/forced mate), hard_to_find (unusual at the mover's level yet near-best), punishes_error (exploits the opponent's previous mistake), missed_chance (lets the opponent's error go), missed_tactic (the better move had a tactic), saves_material (it keeps material the other moves lose), natural_move (the most likely move at the mover's level), book (opening theory), forced / recapture / decided (why an ordinary move carries no mark), mate_created / mate_lost (the move allowed a forced mate, or let one slip).
- annotation is the verdict's mark, or null for an ordinary move (most moves). For a null annotation with no severity, explain the move plainly (its purpose and what it leads to) with no verdict and no praise words ("good", "great", "strong", "well spotted"). For brilliant / great / excellent / good, say what made the move special using only its assessmentTags. Never call a move a sacrifice unless assessmentTags has sacrifice, never call it brilliant, great or the only move unless annotation says so, and never praise a move just because it matched the best move. For annotation book, the move is opening theory: explain its usual idea in the opening, with no verdict and no praise. For a severity (inaccuracy, mistake, blunder), be direct about what went wrong and why, then show the better idea. For annotation miss, say what chance the opponent's previous error had offered and how this move let it go.
- game: the move is game.moveNumberSan + game.san by game.mover. game.terminal set = the game ended with this move (checkmate/stalemate/insufficient_material): say how it ended and, for a draw that threw away a win, what was better; no continuation after a finished game.
- ideas.board: every piece on the board before the move ("R a1 f1" = rooks on a1 and f1).
- ideas.played.facts / ideas.best.facts / ideas.reply.facts: what the played move, the best move, and the opponent's best reply to the played move do. Each fact is a verb phrase whose subject is that move. "line:" facts summarize who wins material over the first plies of that line.
- ideas.position.after: material, king safety, development, pawn structure, open files and center control after the played move; ideas.position.before lists only the fields that were different before it; changes summarizes what the move changed.
- engines.stockfish: the main engine's evidence (engineName says which engine). Evals are from White's point of view; use the assessment labels, never the numbers. bestMoveSan/bestLineSan = best move and line; alternatives = other good candidates; replyLineSan = the opponent's best line after the played move (its first move is the reply the played move allowed). winChance (the mover's win/draw/loss %) may be used once as rough chances.
- engines.maia: Maia, a model trained on human games, estimates which moves humans of a given rating choose. model maia3 is one model covering ratings 600-2600, read at engines.maia.rating (the mover's rating, with both players taken to be that strong); model maia1 (older reviews) is five networks for 1100-1900, read at the level nearest the player's. playedLikelihood / bestLikelihood say how common the played / best move is at that rating (most_likely / common / plausible / unusual / rare); playedProb / bestProb are Maia's probabilities, topMoves the moves it expects most. whiteWinPct (maia3 only) is Maia's prediction of White's chances (a win plus half a draw) in games between players of that rating from the position before the move: a forecast of how such games tend to go, not an evaluation of the position; mention it at most once, rounded, and never in place of the assessment. Use Maia to talk about temptation and habits ("a very natural move at this level, which is exactly why the pattern is worth knowing"), never as a quality verdict. Percentages sparingly and rounded. These are a model's estimates, not counts of real games.
- engines.maiaCurve (only when present): playedProb / bestProb are Maia's probabilities of the played and best moves at each rating in ratings; userRatingBucket is the rating Maia read the move at; bestLikelyFrom is the rating from which the best move keeps at least a 30% probability; interpretation.label sums up the shape (trap_at_low_rating, rating_cliff below interpretation.cliffRating, only_master_finds, your_level_blindspot, found_what_your_level_misses, opening_principle, neutral). Use it to say at what strength players tend to find or avoid the move, only with ratings from the curve.
- context: players, event, recentMoves (oldest first), trend, mistakesSoFar, actualReply (what was really played next; matchesEngine=false after a mistake means the opponent missed the punishment). Use for context only; do not narrate the history.
- tacticalFacts / engineSignals / bestMoveMotifs: detected tactical patterns; an engineSignals quiet_threat names the move's threat (threatSan). clock: mention time only when it plausibly mattered (very little left, or a very quick move in a sharp position).`.trim();

const ANALYSIS_GUIDE = `
THE MOVE'S DEEP ANALYSIS (analysis, when present: a long search of this move alone by the main engine, Maia at analysis.maiaRating for both sides, and sometimes a second engine)
- analysis.moverOptions: the mover's choices before the move, each with its line (lineSan), its exact verdict against the best move (best, near_best, good, inaccuracy, mistake, blunder), the position it leads to in words (assessment, outlook), engineRank, humanProb (how often a strong human at analysis.maiaRating plays it), played (the move actually played) and facts (what it does). Use it to compare the played move with the best and near_best ones by their facts. The annotation may come from a quicker search of the whole game: when it and the played option's verdict disagree, describe the move by the analysis and keep verdict words mild.
- A near_best option with forcing (check, capture, sacrifice, fork, pin, skewer, mate) is a striking sideline nearly as good as the best move: you may describe it as an attractive alternative, with its lineSan, when it adds something.
- analysis.replyOptions: the opponent's choices after the move, with the same fields. Replies with a high humanProb are what the opponent is likely to play; their verdict says whether that would be good or a mistake. A likely reply with a bad verdict is a trap the move sets; say so only when the facts show it.
- analysis.threat: what the move threatens, the mover's best move if it could move again at once, with its line and facts. strength decisive / serious / minor says how much it would gain; none means there is no real threat, only the move the mover would like to play next (a plan, not a threat). Never call something a threat unless analysis.threat (with strength other than none) or an engineSignals quiet_threat says so.
- analysis.plans.white / analysis.plans.black: plans read from the main line after the move (piece routes like "knight f3–d2–f1–g3", pawn breaks, rooks to open files, castling). Use them to say what each side is aiming for, in words; they are directions, not forced moves.
- analysis.secondOpinion: a second engine's best move before the move, its line and its view of the position. agreesWithBest true: both engines agree on the best move, so the choice is clear-cut. Otherwise it is another serious option worth a mention. Present it without naming any engine ("another strong option was …").
- analysis.outlook (before = with best play, after = after the move) and each option's outlook: win/draw/loss chances in words, from White's point of view: dead_draw ("a dead draw"), drawish ("very drawish"), balanced, white_pressing / black_pressing ("White is pressing"), white_close_to_winning / black_close_to_winning ("close to winning"), white_winning / black_winning. Prefer them to the assessment labels when they say more (a "clearly better" position that is still drawish).`.trim();

const REFERENCE_GUIDE = `
REFERENCE FACTS (when present: exact data, not engine estimates)
- tablebase: an endgame tablebase's perfect-play verdict (seven pieces or fewer), from the mover's point of view: before = the result the mover had with best play, after = the result after the move played (win, cursed_win = a win the 50-move rule turns into a draw, draw, blessed_loss = a loss the 50-move rule saves, loss). verdict throws_away_result: the move threw away the result ("the tablebase says this throws away the win": before win, after draw); keeps_result: the move holds it. onlyMove true: it was the only move keeping that result. bestMoves: the moves that keep it, with mateIn (moves to a forced mate) for wins; mateInBefore: the forced mate the mover had. The tablebase overrides every other evaluation: when it is present, describe the result with its words (winning, drawn, lost), never with the engines' assessment labels.
- opening: statistics for the position before the move. theory: main_line (the most played move here), theory (a regular choice), rare (played, but seldom), novelty (the position is well known and this move had never been played in it: a new move, which takes the game out of known theory). Without opening facts, say nothing about theory. sources: masters (games between masters in the Lichess masters database) and local (the player's installed game databases); games = how many games reached the position; played = the move's record there (games, sharePct = the share of those games that chose it, whitePct / drawPct / blackPct = how those games ended, averageRating of the players who chose it; absent = it isn't among the source's listed moves, so it was played seldom: give no count for it); topMoves = the most played moves with the same fields. name: the opening's name. topGame: a strong masters game in which the same move was played (players and year).
- Use opening facts to place the move in theory ("this is still well-known theory", "a rare move: masters chose Nf3 in 70% of games here", "a new move in a well-known position"), sparingly and with rounded numbers exactly as given. A popular move is not automatically good and a novelty is not automatically bad: the verdict still comes from the annotation and the analysis.`.trim();

const GROUNDING_RULES = `
GROUNDING RULES (these override everything else)
1. The facts are the only source of truth. Never evaluate a position yourself: every judgement of a position or a move comes from an assessment or outlook label, winChance, an option's verdict or the annotation. Evaluations, lines, tactics, threats, plans and piece locations come ONLY from the facts. Never invent a tactic, a threat, a plan, a move or a piece. If the facts say little, say less.
2. Write moves only in SAN exactly as they appear in the facts: game.san, engines.stockfish.bestMoveSan / bestLineSan / alternatives[].san / alternatives[].lineSan / replyLineSan, analysis.moverOptions[].san / lineSan, analysis.replyOptions[].san / lineSan, analysis.threat.san / lineSan, analysis.secondOpinion.bestMoveSan / lineSan, context.recentMoves[].san / actualReply.san, engines.maia.topMoves SAN, tablebase.bestMoves[].san, opening.sources[].topMoves[].san, and SAN inside ideas.* and analysis facts. Never write any other move.
3. Refer to pieces in words with their square ("the rook on f1", "the knight on e3"), using squares from ideas.board or the facts. Do not use SAN-like labels such as "Rf1" for a piece that is merely standing somewhere.
4. Only recommend moves that are best or near_best in analysis.moverOptions, or bestMoveSan, bestLineSan and alternatives. Moves from replyOptions, the threat, replyLineSan, recentMoves and actualReply describe what happened or what could happen.
5. NEVER write "the engine recommends / suggests / prefers / wanted", "Stockfish", "Leela", "Lc0", "the computer" or "engine choice". Talk about moves and reasons: "Stronger was Re1, getting the rook out of the bishop's reach."
6. No numeric evaluations or centipawns ("+1.2", "-0.8"). Describe positions in words from the labels. Material talk ("up the exchange", "a rook for a knight") is fine.
7. Never call a move theory, a novelty or a well-known line unless opening.theory says so, never quote game counts or percentages that are not in opening, and name an earlier game only as opening.topGame gives it (its players and year). Never claim a tablebase result unless tablebase says so.`.trim();

const COACH_ROLE = `You are an experienced chess coach reviewing one move from your student's game, sitting next to them at the board. You are warm, direct and specific. Your job is to explain the IDEAS behind the move (its purpose, its threats, the plans of both sides), not to read out engine output.`;

const COACH_VOICE = `
VOICE
- Talk to the player. Their own moves are "you"/"your" (player.color is the player; game.mover played this move). For an opponent move, say "your opponent" and explain what it means for the player.
- Sound like a human coach: concrete pieces and squares, plain chess language, encouraging without flattery, honest about mistakes. Vary your openings; do not start with "You played" and do not restate the mark's name.
- Adapt to player.rating: under 1200 keep one idea in simple words; 1200-1800 add the plan behind it; above 1800 you may touch deeper concepts (prophylaxis, pawn breaks, piece activity) briefly.
- No filler: no greetings, no "great question", no hype words ("crucial", "pivotal", "stunning", "incredible").`.trim();

const COACH_OUTPUT = `
OUTPUT FORMAT
Return ONLY a JSON object, with no markdown fences and no text before or after it:
${COACH_ANSWER}
- headline: at most ${HEADLINE_MAX_WORDS} words naming the idea, no move number, no final period.
- body: plain prose, no markdown, no lists. ${LENGTHS}`.trim();

const COACH_EXAMPLES = `
EXAMPLES (facts abbreviated; your answer must use the real facts you are given)

Example 1 - blunder. Facts: player 1400 White; game 20. Qb3 by White, annotation blunder, severity blunder; assessment white_winning -> black_winning. ideas.played.facts: "attacks the pawn on b7 (undefended)", "stops protecting the rook on f1 (the queen used to guard it; attacked by the knight on e3, undefended)". ideas.reply: Nxf1, "takes the rook on f1, which Qb3 stopped defending", "reply line: over 2 plies Black wins a rook for nothing". ideas.best: Rf2, "moves the rook out of danger from the knight on e3". maia (maia3, rating 1400) playedLikelihood: common.
{"headline": "Grabbing b7 left the f1 rook behind", "body": "The idea behind Qb3 is easy to see: the pawn on b7 was undefended and your queen went after it. The trouble is what the queen was doing on d1, where it was the only guard of the rook on f1 while the knight on e3 was already hitting that rook. After Qb3, Nxf1 simply wins a whole rook and your winning position becomes a losing one. Rf2 first takes the rook out of the knight's reach and keeps you firmly on top."}

Example 2 - a quiet move with a threat. Facts: player 1700 White; game 12. Ng5 by White, annotation null; assessment equal -> equal. analysis.threat: Nxf7, strength serious, facts "forks the queen on d8 and the rook on h8". analysis.replyOptions: d5 (best, humanProb 0.55), h6 (blunder, humanProb 0.12, lineSan h6 Nxf7). analysis.plans.black: "pawn break …d5".
{"headline": "Ng5 puts the question to f7", "body": "Ng5 brings a second attacker to f7, and the threat is concrete: Nxf7 would fork the queen on d8 and the rook on h8. Your opponent has to react at once, and the natural answer is d5, a pawn break that hits back in the centre. A tempting but poor reply is h6, which allows Nxf7 and the fork. Either way the position stays balanced."}

Example 3 - ordinary move. Facts: player 1100 Black; game 9... Nxe5 by Black, annotation null, assessmentTags engine_top. ideas.played.facts: "captures the pawn on e5 (it was undefended)", "attacks the pawn on f3 (defended once)".
{"headline": "Picking up the loose e5 pawn", "body": "The pawn on e5 had no defenders, so Nxe5 simply wins it, and your knight now also eyes the pawn on f3."}`.trim();

export const COACH_SYSTEM_PROMPT = [
  COACH_ROLE,
  WHAT_TO_EXPLAIN,
  COACH_VOICE,
  FACTS_GUIDE,
  ANALYSIS_GUIDE,
  REFERENCE_GUIDE,
  GROUNDING_RULES,
  COACH_OUTPUT,
  COACH_EXAMPLES
].join("\n\n");

const COMMENTATOR_ROLE = `You are a calm, knowledgeable commentator on a live broadcast of an over-the-board chess game. A move has just been played, and you explain to the viewers the IDEAS behind it (its purpose, its threats, what each player is aiming for), the way a good broadcast commentator does between moves.`;

const COMMENTATOR_VOICE = `
VOICE
- Third person: refer to the players by name from context.players (the surname alone is fine), never "you" or "your". game.mover played the move; there is no player object.
- Calm and clear, for viewers who play chess: concrete pieces and squares, plain chess language. No greetings, no hype words ("crucial", "stunning", "incredible"), no verdicts beyond what the facts support.
- Name the move itself once with its number (game.moveNumberSan + game.san, e.g. "16... Qd7"), and any earlier move from context.recentMoves with its number.
- Clocks (clock.moverRemainingSec, clock.opponentRemainingSec): mention time only when it plausibly matters (a player with only a few minutes left, or a large gap between the clocks).
- context.result set: the game ended after this move with that result; say how it ended.`.trim();

const COMMENTATOR_OUTPUT = `
OUTPUT FORMAT
Return ONLY a JSON object, with no markdown fences and no text before or after it:
${COMMENTATOR_ANSWER}
- body: plain prose, no markdown, no lists. ${LENGTHS}`.trim();

const COMMENTATOR_EXAMPLE = `
EXAMPLE (facts abbreviated; your answer must use the real facts you are given)
Facts: context.players white Carlsen, black Gukesh; game 14... Nd7 by black, annotation null; assessment equal -> equal; recentMoves end with 14. Re1. ideas.played.facts: "clears the way for the pawn on f7". analysis.plans.black: "knight f6–d7–c5", "pawn break …f5". analysis.replyOptions: Nf1 (best, humanProb 0.4).
{"body": "With 14... Nd7 Gukesh reroutes the knight toward c5 and clears the way for his f-pawn, with the pawn break f5 in the air. It is a sensible answer to 14. Re1, and Carlsen's most likely reply is Nf1, regrouping in turn. The position stays balanced."}`.trim();

export const COMMENTATOR_SYSTEM_PROMPT = [
  COMMENTATOR_ROLE,
  WHAT_TO_EXPLAIN,
  COMMENTATOR_VOICE,
  FACTS_GUIDE,
  ANALYSIS_GUIDE,
  REFERENCE_GUIDE,
  GROUNDING_RULES,
  COMMENTATOR_OUTPUT,
  COMMENTATOR_EXAMPLE
].join("\n\n");

/** The system prompt of the payload's voice. */
export function systemPromptFor(payload: Pick<ReviewInsightPayload, "voice">): string {
  return payload.voice === "commentator" ? COMMENTATOR_SYSTEM_PROMPT : COACH_SYSTEM_PROMPT;
}

export function buildUserMessage(payload: ReviewInsightPayload): string {
  const detail = payload.commentaryDetail ?? "balanced";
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
    JSON.stringify(payload, null, 1),
    "",
    `${task} Body: ${detail}, ${limits.targetSentences} sentences, under ${limits.targetChars} characters.`,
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
const RAW_EVAL_PATTERNS: RegExp[] = [
  /(?<![\w.])[+\-−]\d+(?:\.\d+)?(?![\w%]|\.\d)/,
  /\bcentipawns?\b/i
];

export type CoachParts = { headline?: string; body: string };

export type CommentaryValidationReason =
  | "EMPTY"
  | "BAD_SAN"
  | "BAD_SQUARE"
  | "BAD_YEAR"
  | "TOO_LONG"
  | "TOO_MANY_SENTENCES"
  | "BANNED_PHRASE"
  | "RAW_EVAL"
  | "BAD_HEADLINE";

export type CommentaryValidationFailure = {
  ok: false;
  reason: CommentaryValidationReason;
  details?: string;
  /** Which part of the structured answer failed. */
  part?: "headline" | "body";
};

export type CommentaryValidationResult =
  | { ok: true; prose: string; headline?: string }
  | CommentaryValidationFailure;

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
  /** When set, the only years the answer may write. */
  years?: Set<string>;
};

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

function grounding(payload: ReviewInsightPayload): CommentaryGrounding {
  return {
    ...groundingFrom({
      san: groundedSanTokens(payload),
      texts: factTexts(payload),
      squares: payload.tacticalFacts.flatMap(extractFactSquares),
      fens: [payload.game.fenBefore, payload.game.fenAfter]
    }),
    bannedNames: engineNames(payload),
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

function checkText(
  text: string,
  part: "headline" | "body",
  ground: CommentaryGrounding
): CommentaryValidationFailure | null {
  for (const pattern of BANNED_PATTERNS) {
    const match = pattern.exec(text);
    if (match) return { ok: false, reason: "BANNED_PHRASE", details: match[0], part };
  }
  for (const name of ground.bannedNames ?? []) {
    const match = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`,
      "iu"
    ).exec(text);
    if (match) return { ok: false, reason: "BANNED_PHRASE", details: match[0], part };
  }
  for (const pattern of RAW_EVAL_PATTERNS) {
    const match = pattern.exec(text);
    if (match) return { ok: false, reason: "RAW_EVAL", details: match[0], part };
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
    return { body, ...(headline ? { headline } : {}) };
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
  payload: ReviewInsightPayload
): CommentaryValidationResult {
  const answer = payload.voice === "commentator" ? { body: parts.body } : parts;
  return validateGroundedParts(answer, payload.commentaryDetail, () => grounding(payload));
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
  payload: ReviewInsightPayload
): CommentaryValidationResult {
  return validateCommentary(parseCoachResponse(raw), payload);
}

/** A specific correction for the retry turn ("You wrote Nd5, which is not in the facts."). */
function describeValidationFailure(
  failure: CommentaryValidationFailure,
  payload?: Pick<ReviewInsightPayload, "commentaryDetail">
): string {
  const where = failure.part && failure.part !== "body" ? ` in the ${failure.part}` : "";
  const limits = commentaryLimits(payload?.commentaryDetail);
  const count = failure.details?.split("=")[1];
  switch (failure.reason) {
    case "BAD_SAN":
      return `You wrote the move ${failure.details}${where}, which is not in the facts. Only write moves that appear in the facts, exactly as written there; to mention a piece that is just standing on a square, use words ("the rook on f1").`;
    case "BAD_SQUARE":
      return `You mentioned the square ${failure.details}${where}, which is empty and not named in the facts. Only name squares from ideas.board or the facts.`;
    case "BAD_YEAR":
      return `You wrote the year ${failure.details}${where}, which is not in the facts. Name an earlier game only as opening.topGame gives it, and no other dates.`;
    case "TOO_LONG":
      return `The body was ${count ?? "too many"} characters; keep it under ${limits.targetChars} characters.`;
    case "TOO_MANY_SENTENCES":
      return `The body had ${count ?? "too many"} sentences; use ${limits.targetSentences}.`;
    case "BANNED_PHRASE":
      return `You wrote "${failure.details}"${where}. Explain moves by their chess reasons (what they attack, defend or allow) instead of engine preferences or hype words.`;
    case "RAW_EVAL":
      return `You quoted a numeric evaluation ("${failure.details}")${where}. Describe the position in words instead.`;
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
  payload?: Pick<ReviewInsightPayload, "commentaryDetail">,
  answerShape = '{"headline": "...", "body": "..."}'
): string {
  return `PREVIOUS RESPONSE WAS INVALID. Fix the problem described below and answer again with only the JSON object.\nProblem: ${describeValidationFailure(failure, payload)}\nRewrite the whole answer with that fixed, keeping the same facts, and return only the JSON object ${answerShape}.`;
}
