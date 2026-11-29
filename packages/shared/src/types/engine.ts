import type { ReviewRating, ReviewRatingContext } from "../chess/review-rating";
import type { Color } from "./chess";

export type EngineProtocol = "uci";
export type EngineStatus = "idle" | "starting" | "ready" | "thinking" | "error";
/**
 * How an engine runs: `custom-uci`, a native UCI process from the engines table (managed download
 * or user-added); `maia3`, Maia 3's ONNX model in a hidden host window (engine/maia3.ts).
 */
export type EngineRuntime = "custom-uci" | "maia3";

export type EngineConfig = {
  id: string;
  name: string;
  executablePath: string;
  workingDirectory: string | null;
  weightsPath: string | null;
  imagePath: string | null;
  args: string[];
  protocol: EngineProtocol;
  runtime: EngineRuntime;
  isAvailable: boolean;
  isDefault: boolean;
  isHumanPrediction?: boolean;
  createdAt: number;
  updatedAt: number;
};

export type CreateEngineInput = {
  name: string;
  executablePath: string;
  workingDirectory?: string | null;
  weightsPath?: string | null;
  imagePath?: string | null;
  args?: string[];
  isDefault?: boolean;
  isHumanPrediction?: boolean;
};

export type UpdateEngineInput = Partial<CreateEngineInput>;

export type EngineTestResult = {
  ok: boolean;
  name?: string;
  author?: string;
  isHumanPrediction?: boolean;
  error?: string;
};

export type StartEngineGameInput = {
  engineId: string;
  /** Chosen by the renderer; the search's events carry it, so late output of an older search is ignored. */
  searchId: string;
  /** The match this move belongs to: a new one resets the engine (`ucinewgame`), even from the same position. */
  gameKey?: string;
  side: Color;
  fen: string;
  moves: string[];
  moveTimeMs?: number | null;
  depth?: number | null;
  /**
   * When set, sends `go wtime … btime … winc … binc …` (milliseconds). Omit `movetime` / `depth`.
   * Standard UCI clock units are milliseconds.
   */
  clock?: EngineGoClock | null;
  /**
   * Maia's ratings, for a game against the Maia row: its move is drawn from Maia 3's policy at
   * `rating` (eloSelf) against the user's `opponentRating` (eloOppo). The renderer sends them with
   * every engine game (it needn't know the engine is Maia); a UCI engine ignores them. Null or
   * omitted against Maia: its default rating against an equal opponent.
   */
  maia?: { rating: number; opponentRating: number } | null;
};

export type StartLiveAnalysisInput = {
  engineId: string;
  /** See `StartEngineGameInput.searchId`. */
  searchId: string;
  fen: string;
  moves: string[];
  multipv?: number | null;
  /** Search to this depth, then stop (Ready). Neither this nor moveTimeMs: search until stopped. */
  depth?: number | null;
  /** Search for this long (ms), then stop. */
  moveTimeMs?: number | null;
  /** Restart from scratch: the engine forgets what it found (`ucinewgame`, its hash) before searching. */
  fresh?: boolean;
  /**
   * Analyses beside other engines (several engines at once): theirs go on. Otherwise this engine
   * has the engines to itself, as one engine analysing always had.
   */
  together?: boolean;
};

/** Maia 3's likely moves in a position, for live analysis's Maia tab. */
export type MaiaMovesInput = {
  fen: string;
  /** The side to move's rating, and its opponent's (Maia 3's grid). */
  rating: number;
  opponentRating: number;
};

/** Clock snapshot passed to UCI `go` for timed games. */
export type EngineGoClock = {
  wtime: number;
  btime: number;
  winc: number;
  binc: number;
};

export type ProbeEvalInput = {
  engineId: string;
  fen: string;
  moves: string[];
  /** Short probe — 250–500 ms typical */
  movetimeMs: number;
};

export type EngineScore = {
  type: "cp" | "mate";
  value: number;
};

/** Win/draw/loss in permille (sums to ~1000), side-to-move perspective, as UCI `wdl` reports it. */
export type Wdl = { win: number; draw: number; loss: number };

export type EngineInfo = {
  engineId: string;
  /** The search this line belongs to (live engine only; review and probes don't set it). */
  searchId?: string;
  depth?: number;
  seldepth?: number;
  multipv?: number;
  nodes?: number;
  nps?: number;
  score?: EngineScore;
  /** Present when the engine was asked for `UCI_ShowWDL`. */
  wdl?: Wdl;
  pv?: string[];
  raw: string;
  receivedAt: number;
};

export type EngineBestMove = {
  engineId: string;
  searchId?: string;
  move: string;
  ponder?: string;
};

export type EngineError = {
  engineId?: string;
  searchId?: string;
  message: string;
};

export type AnalysisLine = {
  multipv: number;
  depth: number;
  seldepth?: number;
  nodes?: number;
  /** Side-to-move perspective of the searched position. */
  score: EngineScore;
  /** Same score from White's perspective. */
  scoreWhite: EngineScore;
  /** Side-to-move perspective of the searched position. */
  wdl?: Wdl;
  /** UCI moves, starting from the searched position. */
  pv: string[];
};

/**
 * The one-label verdict reviews stored before move assessments were versioned (every move got
 * one; see {@link MoveAssessment}). Kept only so those saved reviews still type-check; nothing
 * shows it.
 */
export type LegacyMoveClassification =
  | "best"
  | "excellent"
  | "good"
  | "inaccuracy"
  | "mistake"
  | "blunder"
  | "missed_tactic"
  | "human_error";

/**
 * How damaging a move was: the mover's drop in winning chances (Lichess model; see
 * chess/move-assessment.ts). Says nothing about why the move was played.
 */
export type ErrorSeverity = "inaccuracy" | "mistake" | "blunder";

/**
 * The coaching mark a review shows on a move. Most moves carry none: an ordinary move, an engine
 * match, a forced reply or a move the analysis can't vouch for stays unmarked.
 * - `brilliant`: a sound sacrifice, verified by a deeper search;
 * - `great`: a critical find (every other candidate was far worse), verified by a deeper search;
 * - `excellent`: near-best, with a tactic found or a move that is hard to find at the player's level;
 * - `good`: punishes the opponent's preceding mistake;
 * - `miss`: passes up the chance the opponent's preceding mistake gave (its severity is kept apart);
 * - `inaccuracy` / `mistake` / `blunder`: the error's severity;
 * - `book`: opening theory (the position it reaches is in the opening book, chess/opening-book.ts),
 *   never an error and never a key moment.
 */
export type MoveAnnotation =
  | "book"
  | "brilliant"
  | "great"
  | "excellent"
  | "good"
  | "miss"
  | "inaccuracy"
  | "mistake"
  | "blunder";

/** The marks that are the mover's errors (a better move was there): their best line teaches it. */
export const ERROR_MARKS: ReadonlySet<MoveAnnotation> = new Set([
  "inaccuracy",
  "mistake",
  "blunder",
  "miss"
]);

/**
 * Evidence behind an assessment, shown with the move and given to the AI coach so it explains
 * facts rather than inventing them.
 */
export type AssessmentTag =
  /** The played move was the engine's first choice (information, never a mark by itself). */
  | "engine_top"
  /** Every other candidate the engine checked was far worse. */
  | "only_move"
  /** Material given up against the best defence, and not won straight back. */
  | "sacrifice"
  /** Played right after the opponent's mistake or blunder, keeping what it gave. */
  | "punishes_error"
  /** Gave back the advantage the opponent's preceding mistake or blunder had handed over. */
  | "missed_chance"
  /** The better move had a concrete tactic (fork, pin, winning capture, mate…). */
  | "missed_tactic"
  /**
   * The other candidates lose material this move keeps: a rescue. Without Maia to say it was hard
   * to find, that alone is not a critical find.
   */
  | "saves_material"
  /** The played move was itself that tactic. */
  | "tactic"
  /** Unlikely at the player's level (Maia), yet near-best. */
  | "hard_to_find"
  /** The most likely move at the player's level (Maia). */
  | "natural_move"
  /** The only legal move. */
  | "forced"
  /** Takes back on the square the opponent just captured on. */
  | "recapture"
  /** Opening theory: the position the move reaches is in the opening book. */
  | "book"
  /** The game was already decided before the move (conversion or a lost cause). */
  | "decided"
  /** The move allowed a forced mate. */
  | "mate_created"
  /** The move let a forced mate slip. */
  | "mate_lost"
  /** A candidate for Great or Brilliant that no deeper search confirmed. */
  | "unverified"
  /** A candidate the deeper search disagreed with. */
  | "unstable"
  /** The analysis lacks the evaluations an assessment needs. */
  | "incomplete";

/** One move's objective assessment under {@link MoveAssessment.policy}. */
export type MoveAssessment = {
  /** The policy version that produced it (MOVE_ASSESSMENT_POLICY in chess/move-assessment.ts). */
  policy: number;
  /** Mover's winning chances (0–100) with best play before the move. */
  winBefore: number | null;
  /** Mover's winning chances (0–100) after the played move. */
  winAfter: number | null;
  /** Percentage points of winning chances lost against best play (never negative). */
  winLoss: number | null;
  /**
   * How much better the played move was than the best other candidate the engine checked, in
   * percentage points (negative: a candidate was better); null when there was no other candidate.
   */
  alternativeGap: number | null;
  severity: ErrorSeverity | null;
  annotation: MoveAnnotation | null;
  tags: AssessmentTag[];
};

/**
 * Extra searches a review ran to check a move before marking it (see `verificationNeed`). They
 * use the same engine; `deeperLines` a longer search, `playedLine` the review's own budget.
 */
export type MoveVerification = {
  /** A deeper MultiPV search of `fenBefore` (candidates for Great or Brilliant). */
  deeperLines?: AnalysisLine[];
  /**
   * `fenBefore` searched with only the played move (`searchmoves`), when it was outside the
   * MultiPV window and its loss sat near a severity boundary. Mover perspective.
   */
  playedLine?: AnalysisLine | null;
};

/** One move of a Maia policy distribution. `prob` in [0, 1] is the real lc0 policy (VerboseMoveStats `P`). */
export type MaiaMoveProb = { uci: string; prob: number };

/**
 * Per-rating Maia output for a single position (the position BEFORE the move).
 * Maia 1 (reviews before schema 4): one of five Lc0 networks, from `go nodes 1` with
 * `VerboseMoveStats` and `PolicyTemperature 1`, i.e. the raw policy head over every legal move.
 * Maia 3: the model's policy at `rating` (eloSelf = eloOppo; see engine/maia3.ts).
 * `topMoves[0]` is the highest-policy move at this rating; sorted descending.
 */
export type RatingPrediction = {
  /** The rating Maia was read at: 1100–1900 in steps of 200 (Maia 1), 600–2600 (Maia 3). */
  rating: number;
  /** Top moves by policy, sorted descending (~10 for Maia 1, 5 for Maia 3). */
  topMoves: MaiaMoveProb[];
  /** Policy of the played move from the full distribution (0 if legal but negligible). */
  playedProb?: number;
  /** 1-based rank of the played move in the full policy. */
  playedRank?: number;
  /** Policy of the main engine's best move. */
  bestProb?: number;
  /** 1-based rank of the main engine's best move in the full policy. */
  bestRank?: number;
  /** Maia 1 value head (V), side to move, in [-1, 1]. */
  value?: number;
  /** Maia 3: White's winning chances (W + D/2) in [0, 1], whichever side is to move. */
  whiteWinProb?: number;
  /** Maia WDL, side to move, permille. */
  wdl?: Wdl;
  engineId?: string;
};

/**
 * A move of a saved Maia 3 analysis whose rating curve `engines.maiaCurve` returns: the game, the
 * analysis (`GameReview.reviewId`) and the move's node.
 */
export type MaiaCurveInput = { gameId: string; reviewId: string; nodeId: string };

/**
 * `engines.maiaCurve`'s refusal while the analysis isn't saved yet (a review that just finished is
 * written by the autosave moments later): the renderer asks again shortly.
 */
export const MAIA_CURVE_NOT_SAVED =
  "The rating curve is available once the review has finished and is saved.";

/** Game-ending state of a position, as far as it can be read from the FEN. */
export type TerminalState = "checkmate" | "stalemate" | "draw";

export type MoveReview = {
  nodeId: string;
  ply: number;
  san: string;
  playedMove: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: EngineScore | null;
  evalAfter: EngineScore | null;
  /** Evaluation after the engine's recommended continuation, when available. */
  bestEvalAfter?: EngineScore | null;
  evalLoss: number | null;
  /** Legacy single-label verdict of reviews saved before {@link MoveAssessment}; never shown. */
  classification?: LegacyMoveClassification;
  /** Objective assessment and coaching mark (absent only while a saved review is re-derived). */
  assessment?: MoveAssessment;
  /** Extra searches run to verify the assessment, when any were needed. */
  verification?: MoveVerification;
  bestMove: string | null;
  bestLine: string[];
  /** MultiPV lines of `fenBefore` (side to move = mover). */
  topLines: AnalysisLine[];
  /** MultiPV lines of `fenAfter`: the opponent's best replies to the played move. Empty when terminal. */
  replyLines?: AnalysisLine[];
  /** 1-based rank of the played move among `topLines`; null when it is outside the MultiPV window. */
  playedRank?: number | null;
  /** Score of the played move from the same "before" search (mover perspective) when it is in `topLines`. */
  playedLineScore?: EngineScore | null;
  /** WDL of `fenBefore` from `topLines[0]`, mover perspective. */
  wdlBefore?: Wdl | null;
  /** WDL of `fenAfter` from `replyLines[0]`, perspective of the side to move after the move (the opponent). */
  wdlAfter?: Wdl | null;
  /**
   * Game-ending state of `fenAfter`. When set, `evalAfter` is synthesized:
   * `{ type: "mate", value: 0 }` (side to move is mated) or `{ type: "cp", value: 0 }` for draws.
   */
  terminal?: TerminalState | null;
  /**
   * Single-Maia compatibility field for older saved reviews. New Game Review
   * consumers should use `humanPredictions`.
   */
  humanPrediction?: string | null;
  /**
   * Maia's prediction across ratings (real policy): Maia 1's levels that ran, or Maia 3's curve
   * read on demand (see `engines.maiaCurve`). Only trustworthy when the review's
   * `schemaVersion >= 2`.
   */
  humanPredictions?: RatingPrediction[];
  /**
   * Maia 3: the prediction at the mover's rating (`GameReview.maia`), which the move's difficulty
   * and assessment read. Absent on Maia 1 reviews, which read `humanPredictions` by level.
   */
  moverPrediction?: RatingPrediction;
  /** Real tactical motifs of the engine's best move only (fork/pin/skewer/hanging/mate...). */
  motifs: string[];
  clockRemainingMs?: number;
  /** Mover's own clock delta (previous own clock - current clock + increment). */
  timeSpentMs?: number;
};

/**
 * Counts over a review's moves. Error counts follow severity (every error counts, marked or not);
 * the positive counts follow the marks.
 */
export type GameReviewSummary = {
  totalMoves: number;
  /** Book moves (opening theory). Absent on reviews counted before the opening book. */
  book?: number;
  /** Moves that matched the engine's first choice (marked or not). */
  best: number;
  brilliant?: number;
  great?: number;
  excellent: number;
  good: number;
  /** Errors that passed up the chance the opponent's mistake gave. */
  misses?: number;
  inaccuracies: number;
  mistakes: number;
  blunders: number;
  /** Errors where the better move had a concrete tactic. */
  missedTactics: number;
  /** Errors that were the most likely move at the player's level (Maia). */
  humanErrors?: number;
  averageCentipawnLoss: number | null;
};

/** AI commentary for one reviewed move, written by the user's OpenRouter model. */
export type ReviewCommentary = {
  ply: number;
  /** The coach's explanation (the structured answer's body). */
  prose: string;
  /** Short title naming the idea (at most 8 words). Absent on older saved reviews. */
  headline?: string;
  generatedAt: number;
  providerModel: string;
  /**
   * Fingerprint of the commentary settings (model, detail, rating, side) this explanation was
   * generated with. A settings change makes it stale for future on-demand requests. Absent on
   * older saved reviews, which are treated as current.
   */
  settingsKey?: string;
  /**
   * The coach payload version it was written from (REVIEW_INSIGHT_PAYLOAD_VERSION). Absent: before
   * move marks (version 1), when every move was sent with a one-label verdict, so the text may
   * praise or judge a move its current mark doesn't.
   */
  payloadVersion?: number;
  /**
   * The lines of the move's own analysis it was written from (and of the commentator's tools that
   * start from the move), so every move it names links to the board. Absent on explanations written
   * before the analysis.
   */
  lines?: CommentaryLines;
  /**
   * The credit lines of the sources its reference facts came from (Lichess's tablebase and
   * masters database, an installed game database), shown with it. Absent without such facts.
   */
  credits?: string[];
};

/**
 * A move's analysis lines as commentary links read them (UCI; see CommentaryMoveAnalysis): the
 * mover's options from the position before the move (the engine's lines, the checked human moves
 * and the second engine's line), the opponent's from the position after it, and the threat from the
 * position after it with the mover to move again (chess/null-move.ts).
 */
export type CommentaryLines = {
  top: Pick<AnalysisLine, "multipv" | "pv">[];
  reply: Pick<AnalysisLine, "multipv" | "pv">[];
  threat?: string[];
};

/** The AI coach's explanation of a finished puzzle (kept for the session only, never saved). */
export type PuzzleExplanation = Pick<
  ReviewCommentary,
  "prose" | "headline" | "generatedAt" | "providerModel"
>;

/**
 * The AI commentator's note on one move of a followed broadcast game (kept for the session only).
 * `lines`: the lines its tools looked at that start from the move, so their moves link too.
 */
export type BroadcastMoveCommentary = Pick<
  ReviewCommentary,
  "prose" | "generatedAt" | "providerModel" | "credits" | "lines"
>;

/** One position for {@link AnalysePositionsInput}: searched with `multipv` lines (1–5). */
export type AnalysePositionInput = { fen: string; multipv: number };

/**
 * Engine lines for a few single positions (the puzzle explanation), searched with the Game review
 * engine settings: `moveTimeMs` per position, Threads / Hash from settings. `requestId` cancels it
 * through `engines.cancelReview`.
 */
export type AnalysePositionsInput = {
  requestId: string;
  engineId: string;
  moveTimeMs: number;
  positions: AnalysePositionInput[];
};

export type AnalysePositionsResult = {
  engineName: string;
  /** Per position, in order: its lines (empty for a finished position). */
  lines: AnalysisLine[][];
};

/**
 * One move analysed in depth for its AI commentary (`engines.analyseMoveForCommentary`): the
 * engines and the search bound come from Settings → AI. `requestId` cancels it through
 * `engines.cancelReview`.
 */
export type AnalyseMoveForCommentaryInput = {
  requestId: string;
  fenBefore: string;
  /** The move played from `fenBefore` (UCI). */
  playedUci: string;
  /**
   * Whose engine setting picks the evaluation engine: Game review's (the default) or Analysis's
   * (a broadcast is watched on the analysis board).
   */
  engine?: CommentaryEngineSetting;
};

export type CommentaryEngineSetting = "review" | "analysis";

/**
 * A move's commentary analysis (main/engine/move-analysis.ts), the facts the commentary payload
 * is built from. Lines are side-to-move perspective of the position they were searched in.
 */
export type CommentaryMoveAnalysis = {
  /**
   * The move analysed as a review analyses it (MultiPV before and after, evaluations, WDL, best
   * line, motifs), with Maia's prediction at `maia.rating` as `moverPrediction`, and assessed on its
   * own (no previous move; book from the opening book). `nodeId` is empty.
   */
  move: MoveReview;
  /** The evaluation engine's display name. */
  engineName: string;
  /** The bound every search had: stop at `depth` or after `moveTimeMs`, whichever comes first. */
  search: { depth: number; moveTimeMs: number };
  /** `fenBefore` searched with only the human-likely moves (and the played one) outside `move.topLines`. */
  moverCandidateLines: AnalysisLine[];
  /** `fenAfter` searched with only the opponent's human-likely replies outside `move.replyLines`. */
  replyCandidateLines: AnalysisLine[];
  /**
   * What the move threatens: the mover to move again in `fenAfter` (chess/null-move.ts) and the
   * engine's best line there. Null when that isn't possible (check, a finished game).
   */
  threat: { fen: string; line: AnalysisLine } | null;
  /** Maia 3's likely moves at `rating` (both players that strong), before and after the move. */
  maia: { rating: number; before: MaiaMoveProb[]; after: MaiaMoveProb[] } | null;
  /** The second engine's search of `fenBefore` (Settings → AI), null when none is set or it failed. */
  second: { engineName: string; lines: AnalysisLine[] } | null;
};

/**
 * Fields older builds wrote into saved reviews: a "Next time" `takeaway`, and `fallback` /
 * `source` marking explanations from the retired offline template ("local-fallback") or hosted
 * coach ("server"). Only read by {@link savedReviewCommentary}.
 */
type LegacyReviewCommentary = ReviewCommentary & {
  takeaway?: unknown;
  fallback?: unknown;
  source?: unknown;
};

/**
 * Commentary from a saved review, keeping only real AI explanations: entries from the retired
 * offline template are dropped (so the AI is asked when that move is viewed) and legacy-only
 * fields are stripped.
 */
export function savedReviewCommentary(
  items: readonly ReviewCommentary[] | undefined
): ReviewCommentary[] | undefined {
  if (!items) return items;
  return (items as readonly LegacyReviewCommentary[]).flatMap((item) => {
    if (item.fallback === true || item.source === "local-fallback") return [];
    const { takeaway, fallback, source, ...current } = item;
    void takeaway;
    void fallback;
    void source;
    return [current];
  });
}

/**
 * Current `GameReview.schemaVersion`. Reviews below 2 carry fake (uniform) Maia probabilities;
 * from 3 every move carries an assessment (and its verification searches); from 4 Maia is Maia 3
 * (`GameReview.maia`). Older versions stay readable.
 */
export const GAME_REVIEW_SCHEMA_VERSION = 4;

/**
 * The rating Maia 3 reads one side at (eloSelf = eloOppo), snapped to its 100-point grid: the
 * game's (PGN WhiteElo / BlackElo), Settings' for the game's mode, or the Review-settings override.
 */
export type ReviewSideRating = { rating: number; source: "game" | "settings" | "override" };

/**
 * The game's opening from the bundled opening book (chess/opening-book.ts): the deepest named
 * position the game reached with a book move.
 */
export type GameOpening = {
  /** ECO code, e.g. "A28". */
  eco: string;
  /** e.g. "English Opening: Four Knights System". */
  name: string;
  /** The ply that reached the named position. */
  ply: number;
  /** The last book move's ply ("book ends" after it). */
  bookEndPly: number;
  /** The move after the last book move (it left theory); null when the game ended in the book. */
  firstNonBookMove: { ply: number; san: string } | null;
};

export type GameReview = {
  /**
   * The review operation that produced it (ReviewGameInput.reviewId). Correlates usage analytics
   * for a review opened later; missing on reviews saved before it was recorded.
   */
  reviewId?: string;
  /** 2+ for reviews produced with real Maia policy; missing/<2 means Maia data is untrusted. */
  schemaVersion?: number;
  /**
   * The move-assessment policy its moves' assessments follow. A saved review from an older policy
   * (or none) is re-assessed from its stored evaluations when it loads.
   */
  assessmentPolicy?: number;
  /**
   * The assessments were re-derived from stored evaluations after the review was made (it
   * predates the current policy), so the review says so and marks nothing that needed a deeper search.
   */
  assessmentsRecomputed?: boolean;
  engineId: string;
  engineName?: string;
  engineSettings?: {
    multipv: number;
    moveTimeMs: number | null;
    depth: number | null;
    threads?: number;
    hashMb?: number;
  };
  maiaEngines?: { rating: number; engineId: string; name: string }[];
  /**
   * Maia 3 reviews: the model and the rating each side's moves were read at. Absent on Maia 1
   * reviews (`maiaEngines`) and reviews without Maia.
   */
  maia?: {
    model: "maia3";
    modelVersion: string;
    white: ReviewSideRating;
    black: ReviewSideRating;
  };
  depth: number | null;
  moveTimeMs: number | null;
  multipv?: number;
  createdAt: number;
  summary: GameReviewSummary;
  moves: MoveReview[];
  /**
   * The game's opening (null: it reached no named position). Set with the assessments: by the
   * review, and again when a saved review is re-assessed; absent on reviews from before the book.
   */
  opening?: GameOpening | null;
  /** AI commentary, keyed by ply; requested on demand as moves are viewed. */
  commentary?: ReviewCommentary[];
  /**
   * The rating the review was made for (it picks the rating Maia reads the moves at), where it came
   * from (the game, or Settings for the game's mode) and the Maia rating nearest it. Missing on
   * older reviews.
   */
  rating?: ReviewRating;
  /**
   * The side the review is for ("Review as"): it orients the board, picks the key moments and is
   * "You" in the charts and commentary. Missing on older reviews.
   */
  side?: "white" | "black";
};

export type ReviewMoveInputItem = {
  nodeId: string;
  ply: number;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  /** PGN `%clk` of the mover after this move (e.g. "0:04:58"). */
  clockAfter?: string | null;
};

export type ReviewGameInput = {
  reviewId: string;
  /** The library game being reviewed, if it has an id (usage analytics count distinct games). */
  gameId?: string | null;
  engineId: string;
  /** Run Maia 3 for the review; omitted: the `reviewUseMaia` setting decides. */
  useMaia?: boolean;
  /** PGN TimeControl tag (e.g. "600+5"); used for the increment in `timeSpentMs`. */
  timeControl?: string | null;
  /**
   * The reviewed side and the game's own ratings and Lichess speed, from which main resolves the
   * rating the review is made for (see chess/review-rating.ts). Omitted: the `reviewPlayerColor`
   * setting's side, rated from Settings for the TimeControl's mode.
   */
  rating?: ReviewRatingContext | null;
  rootFen: string;
  moves: ReviewMoveInputItem[];
  /**
   * If set (>0), sends `go nodes N`. Highest precedence — disables tree search.
   */
  nodes?: number | null;
  /** If `nodes` is unset and this is set (>0), sends `go movetime`. */
  moveTimeMs?: number | null;
  /** If `nodes` and `moveTimeMs` are unset and this is set (>0), sends `go depth`. */
  depth?: number | null;
  /** Overrides the `reviewMultiPv` setting (1-5) when set. */
  multipv?: number | null;
};

export type ReviewProgressPhase = "before" | "after";

export type ReviewProgress = {
  reviewId: string;
  moveIndex: number;
  totalMoves: number;
  nodeId: string;
  ply: number;
  san: string;
  playedUci: string;
  fenBefore: string;
  fenAfter: string;
  phase: ReviewProgressPhase;
  fen: string;
  mover: "white" | "black";
  depth: number;
  lines: AnalysisLine[];
};

export type ReviewMoveCompleted = {
  reviewId: string;
  moveIndex: number;
  totalMoves: number;
  move: MoveReview;
  /** The game's opening (GameReview.opening), known from the run's first analysed move. */
  opening: GameOpening | null;
};

export type ReviewCompleted = {
  reviewId: string;
  review: GameReview;
};

export type ReviewFailed = {
  reviewId: string;
  message: string;
};
