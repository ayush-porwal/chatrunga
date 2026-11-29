import { nearestMaia3Rating } from "../engine/maia3";
import { isOneOf } from "./guards";
import {
  DEFAULT_PRACTICE_SETTINGS,
  normalizeRepertoirePracticeSettings,
  REPERTOIRE_HUB_TABS,
  type RepertoireHubTab,
  type RepertoirePracticeSettings
} from "./repertoire-practice";
import {
  normalizePlayerRatings,
  RATINGS_ACCOUNTS,
  uniformRatings,
  type PlayerRatings,
  type RatingsAccount
} from "./ratings";

export type BoardTheme =
  | "brown"
  | "green"
  | "blue"
  | "purple"
  | "gray"
  | "rose"
  | "newspaper"
  | "wood"
  | "walnut"
  | "slate"
  | "sapphire";

/** Cburnett is also bundled with Chessground (`chessground.cburnett.css`), which draws the first paint. */
export type PieceStyle = "cburnett" | VendoredPieceSet;

/**
 * Sets packed from our copies in `scripts/piece-svg-sources` into the committed `.css.gz`, which
 * `generated-piece-themes.ts` turns into scoped CSS at startup.
 */
export type VendoredPieceSet =
  | "merida"
  | "california"
  | "cardinal"
  | "chessnut"
  | "kosal"
  | "maestro"
  | "pirouetti"
  | "classic"
  | "anarcandy"
  | "caliente"
  | "celtic"
  | "cooke"
  | "disguised"
  | "dubrovny"
  | "fantasy"
  | "firi"
  | "fresca"
  | "gioco"
  | "horsey"
  | "icpieces"
  | "kiwen-suwi"
  | "letter"
  | "minimal-warmth"
  | "mpchess"
  | "papercut"
  | "pixel"
  | "rhosgfx"
  | "shapes"
  | "spatial"
  | "staunty"
  | "tatiana"
  | "totoy"
  | "xkcd";

/**
 * How tall pieces stand (Settings → Board → Piece sizes): `ladder` ranks them, king tallest and
 * pawn shortest; `uniform` makes every piece as tall as the king. Both are packed for every set.
 */
export type PieceSizes = "ladder" | "uniform";

export const VENDORED_PIECE_SETS: readonly VendoredPieceSet[] = [
  "merida",
  "california",
  "cardinal",
  "chessnut",
  "kosal",
  "maestro",
  "pirouetti",
  "classic",
  "anarcandy",
  "caliente",
  "celtic",
  "cooke",
  "disguised",
  "dubrovny",
  "fantasy",
  "firi",
  "fresca",
  "gioco",
  "horsey",
  "icpieces",
  "kiwen-suwi",
  "letter",
  "minimal-warmth",
  "mpchess",
  "papercut",
  "pixel",
  "rhosgfx",
  "shapes",
  "spatial",
  "staunty",
  "tatiana",
  "totoy",
  "xkcd"
] as const;

const legacyPieceStyleMap: Record<string, PieceStyle | undefined> = {
  staunton: "cburnett",
  stauntonCrisp: "cburnett",
  stauntonSoft: "cburnett",
  stauntonContrast: "cburnett",
  cburnettCrisp: "cburnett",
  cburnettSoft: "cburnett",
  cburnettContrast: "cburnett",
  /** Hyphenated ids from earlier experiments */
  "cburnett-crisp": "cburnett",
  "cburnett-soft": "cburnett",
  "cburnett-contrast": "cburnett",
  /** Common misspelling of `kosal` */
  kosalo: "kosal"
};

const ALL_PIECE_STYLES: PieceStyle[] = ["cburnett", ...VENDORED_PIECE_SETS];

const ALL_PIECE_SIZES: PieceSizes[] = ["ladder", "uniform"];

/**
 * Class applied on the Chessground mount node (`cg-wrap`) so scoped rules built by
 * `generated-piece-themes.ts` override Chessground's bundled cburnett sprites, which only show
 * until those finished drawings load (cburnett included).
 */
export function cgWrapPieceSetClass(style: PieceStyle): string {
  return `piece-set-${style}`;
}

/** Class beside the piece set's on the mount node: picks the set's uniform drawings. */
export function pieceSizesClass(sizes: PieceSizes): string {
  return sizes === "uniform" ? "piece-sizes-uniform" : "";
}

export const pieceStyleOptions: Array<{
  id: PieceStyle;
  label: string;
  /** Who drew the set; its licence is in apps/desktop/resources/credits/PIECES.md. */
  description: string;
}> = [
  {
    id: "cburnett",
    label: "Cburnett",
    description: "By Colin M.L. Burnett."
  },
  {
    id: "merida",
    label: "Merida",
    description: "By Armando Hernandez Marroquin."
  },
  {
    id: "california",
    label: "California",
    description: "By Jerry S."
  },
  {
    id: "cardinal",
    label: "Cardinal",
    description: "By sadsnake1."
  },
  {
    id: "chessnut",
    label: "Chessnut",
    description: "By Alexis Luengas."
  },
  {
    id: "kosal",
    label: "Kosal",
    description: "By Kosal Sen."
  },
  {
    id: "maestro",
    label: "Maestro",
    description: "By sadsnake1."
  },
  {
    id: "pirouetti",
    label: "Pirouetti",
    description: "By pirouetti."
  },
  {
    id: "classic",
    label: "Classic",
    description: "Cburnett by Colin M.L. Burnett, with warm gradients."
  },
  {
    id: "anarcandy",
    label: "Anarcandy",
    description: "By caderek."
  },
  {
    id: "caliente",
    label: "Caliente",
    description: "By avi."
  },
  {
    id: "celtic",
    label: "Celtic",
    description: "By Maurizio Monge."
  },
  {
    id: "cooke",
    label: "Cooke",
    description: "By fejfar."
  },
  {
    id: "disguised",
    label: "Disguised",
    description: "By danegraphics."
  },
  {
    id: "dubrovny",
    label: "Dubrovny",
    description: "By sadsnake1."
  },
  {
    id: "fantasy",
    label: "Fantasy",
    description: "By Maurizio Monge."
  },
  {
    id: "firi",
    label: "Firi",
    description: "By James Faure."
  },
  {
    id: "fresca",
    label: "Fresca",
    description: "By sadsnake1."
  },
  {
    id: "gioco",
    label: "Gioco",
    description: "By sadsnake1."
  },
  {
    id: "horsey",
    label: "Horsey",
    description: "By cham and michael1241."
  },
  {
    id: "icpieces",
    label: "IC Pieces",
    description: "By sadsnake1."
  },
  {
    id: "kiwen-suwi",
    label: "Kiwen-suwi",
    description: "By neverRare."
  },
  {
    id: "letter",
    label: "Letter",
    description: "By usolando."
  },
  {
    id: "minimal-warmth",
    label: "Minimal Warmth",
    description: "By blunder_reign."
  },
  {
    id: "mpchess",
    label: "MPChess",
    description: "By Maxime Chupin."
  },
  {
    id: "papercut",
    label: "Papercut",
    description: "By Nikolay Anzarov."
  },
  {
    id: "pixel",
    label: "Pixel",
    description: "By therealqtpi."
  },
  {
    id: "rhosgfx",
    label: "RhosGFX",
    description: "By RhosGFX."
  },
  {
    id: "shapes",
    label: "Shapes",
    description: "By flugsio."
  },
  {
    id: "spatial",
    label: "Spatial",
    description: "By Maurizio Monge."
  },
  {
    id: "staunty",
    label: "Staunty",
    description: "By sadsnake1."
  },
  {
    id: "tatiana",
    label: "Tatiana",
    description: "By sadsnake1."
  },
  {
    id: "totoy",
    label: "Totoy",
    description: "By Kosal Sen."
  },
  {
    id: "xkcd",
    label: "xkcd",
    description: "By Randall Munroe."
  }
];

export const pieceSizesOptions: Array<{ id: PieceSizes; label: string }> = [
  { id: "ladder", label: "Ladder" },
  { id: "uniform", label: "Uniform" }
];

/**
 * The board's sound set (Settings → Sound). Each is a set of recordings shipped with the app; the
 * authors and licences are in apps/desktop/resources/credits/SOUNDS.md.
 */
export const SOUND_SETS = ["sfx", "piano", "nes", "futuristic", "pychess"] as const;
export type SoundSet = (typeof SOUND_SETS)[number];

export const soundSetOptions: ReadonlyArray<{ id: SoundSet; label: string }> = [
  { id: "sfx", label: "Lichess SFX" },
  { id: "piano", label: "Lichess Piano" },
  { id: "nes", label: "Lichess NES" },
  { id: "futuristic", label: "Lichess Futuristic" },
  { id: "pychess", label: "PyChess" }
];

/** How much the AI commentary says about each move. */
export type CommentaryDetail = "concise" | "balanced" | "detailed";
export const COMMENTARY_DETAILS: readonly CommentaryDetail[] = ["concise", "balanced", "detailed"];

/** The opponent the Play card opens with (Play settings): an engine, a Lichess mode, or a free board. */
export type PlayOpponent = "engine" | "pool" | "friend" | "ai" | "board";
export const PLAY_OPPONENTS: readonly PlayOpponent[] = ["engine", "pool", "friend", "ai", "board"];

export type AppSettings = {
  /** Play settings → Open Play with; null until chosen (Quick pairing when Lichess is connected, else the engine). */
  playOpponent: PlayOpponent | null;
  /** Play settings: the engine the Play card opens with (null: the default engine). */
  playEngineId: string | null;
  /** Play: the Maia 3 rating last chosen for the Maia opponent (null: not chosen yet). */
  playMaiaRating: number | null;
  boardOrientation: "white" | "black";
  boardTheme: BoardTheme;
  /** `#RRGGBB`; when both this and `boardSquareDark` are set, they override the preset theme square colors. */
  boardSquareLight: string | null;
  boardSquareDark: string | null;
  pieceStyle: PieceStyle;
  pieceSizes: PieceSizes;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  boardAnimation: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  /** The recordings the board's sounds play (Settings → Sound). */
  soundSet: SoundSet;
  /** A check sounds like the move that gave it (Lichess's standard set has no check sound either). */
  soundSilentCheck: boolean;
  defaultEngineId: string | null;
  lastEngineMoveTimeMs: number;
  lastEngineDepth: number | null;
  /**
   * Review engine controls. `movetime` per reviewed position (ms). Default 1s: shorter searches
   * give run-to-run noisy Stockfish evals. Settings rows are only written when the user picks a
   * value, so a stored choice survives default changes.
   */
  reviewSearchTimeMs: number;
  reviewUseMaia: boolean;
  reviewCommentaryEnabled: boolean;
  /**
   * A followed broadcast game's new moves are explained by AI as they are played (the Moves tab's
   * commentary card); off, a move is explained only when asked. Its own opt-in: never on by default.
   */
  broadcastCommentaryAuto: boolean;
  /**
   * Commentary is written by OpenRouter with the user's own key; the only provider. Kept as a
   * setting so rows stored by older builds ("local", "server") read and migrate cleanly.
   */
  reviewCommentaryProvider: ReviewCommentaryProvider;
  reviewCommentaryDetail: CommentaryDetail;
  /**
   * Settings → AI: a second engine whose view of the position the commentary also gets (any
   * installed UCI engine, e.g. Lc0); null: none.
   */
  commentarySecondEngineId: string | null;
  /** Settings → AI: how deep the commentary's own analysis of a move searches each position. */
  commentaryDepth: number;
  /** Settings → AI: the most time (seconds) that analysis spends on each position. */
  commentaryTimeSec: number;
  /**
   * Settings → AI: the commentary also asks Lichess's endgame tablebase and masters database
   * (online). Off, only the installed game databases are read.
   */
  onlineReferenceSources: boolean;
  /**
   * The player's rating per Lichess mode (Settings → Ratings): typed in, or synced from the
   * connected Lichess account. A review without the game's own rating reads its mode's.
   */
  playerRatings: PlayerRatings;
  /**
   * Which connected account fills `playerRatings` while both Lichess and Chess.com are connected
   * (Settings → Ratings). With one connected, that one does.
   */
  ratingsAccount: RatingsAccount;
  reviewPlayerColor: "white" | "black";
  reviewShowTopLines: boolean;
  /** MultiPV lines per reviewed position (1-5). */
  reviewMultiPv: number;
  /**
   * Review: the one Maia 3 rating both sides' moves are read at, on the 600–2600 grid; null reads
   * each side at its own game rating (see chess/review-rating.ts `resolveReviewSideRatings`).
   */
  reviewMaiaRating: number | null;
  /** Live analysis: the engine to analyse with (null: the default engine). */
  analysisEngineId: string | null;
  /** Live analysis: how many lines (MultiPV), 1–5. */
  analysisLines: number;
  /** Live analysis: search until stopped, to a depth, or for a time per position. */
  analysisLimit: AnalysisLimit;
  /** Live analysis: the depth searched to when `analysisLimit` is "depth". */
  analysisDepth: number;
  /** Live analysis: seconds per position when `analysisLimit` is "time". */
  analysisTimeSec: number;
  /** Live analysis: engine arrows on the board at all (Analysis settings' "Engine arrows"). */
  analysisBestMoveArrow: boolean;
  /**
   * Live analysis, with engine arrows on: how many moves of the engine's top line the board draws
   * as numbered arrows (one of {@link ANALYSIS_PLAN_ARROWS}); 0 is the single best-move arrow.
   */
  analysisPlanArrows: AnalysisPlanArrows;
  /** The evaluation bar beside the board (every board: analysis, review). */
  analysisEvalBar: boolean;
  /** Which side of the board the evaluation bar sits on. */
  analysisEvalBarSide: EvalBarSide;
  /** UCI `Threads` for the evaluation engine; null = auto (cpus - 1, capped at 8). */
  engineThreads: number | null;
  /** UCI `Hash` (MB) for the evaluation engine. */
  engineHashMb: number;
  /**
   * Live analysis: the engines analysing beside the analysis engine (each a tab in the Moves tab's
   * engine strip; Maia 3 too), remembered so they start again with the next analysis.
   */
  analysisExtraEngineIds: string[];
  /** Several engines analysing: split `multiEngineSharedThreads` across them, or each its own. */
  multiEngineThreads: MultiEngineMode;
  /** The threads split across engines analysing at once (null: the Threads setting). */
  multiEngineSharedThreads: number | null;
  /** Several engines analysing: each keeps its own Hash, or `engineHashMb` is split across them. */
  multiEngineHash: MultiEngineMode;
  recentFilePaths: string[];
  /** Broadcast players followed (by name as Lichess shows it): their games lead the Broadcasts page. */
  followedBroadcastPlayers: string[];
  /** In-app updates: download new versions in the background (Windows, Linux AppImage, signed macOS). */
  updatesAutoDownload: boolean;
  /**
   * Send usage analytics (docs/telemetry.md). On unless the user turns it off; turning it off
   * deletes events not sent yet. `CHATURANGA_TELEMETRY_ENABLED=false` overrides it.
   */
  usageAnalyticsEnabled: boolean;
  /**
   * Startup may adopt an Lc0 installed outside the app (Homebrew, PATH). Turned off when
   * the user forgets Lc0's path, back on when they choose a binary; not shown in Settings.
   */
  lc0AutoDetect: boolean;
  theme: "light" | "dark";
  lastOpenedGameId: string | null;
  /** Game review's Opening tab: the repertoire last compared for White games (null: none yet). */
  repertoireCompareWhite: string | null;
  /** Game review's Opening tab: the repertoire last compared for Black games (null: none yet). */
  repertoireCompareBlack: string | null;
  /**
   * Repertoire practice: how long a correct answer stays before the next card comes by itself,
   * one of {@link PRACTICE_AUTO_ADVANCE_MS}; 0 waits for Next. An answer with authored notes
   * always waits, so they can be read.
   */
  practiceAutoAdvanceMs: PracticeAutoAdvanceMs;
  /* Repertoire practice home (docs/repertoire-games-and-practice.md §1, §4). */
  /** Practice settings (the Practice tab's cog): new positions per day, first sight, sounds. */
  repertoirePractice: RepertoirePracticeSettings;
  /** The Repertoire tab last shown (the sidebar's Repertoire returns to it). */
  repertoireHubTab: RepertoireHubTab;
  /* Repertoire study (docs/repertoire-games-and-practice.md §3). */
  /** Study's board draws the repertoire's moves as arrows (off: quiz yourself while studying). */
  studyRepertoireArrows: boolean;
  /**
   * When the first-run welcome was finished or skipped (epoch ms). `null`: not yet (the welcome
   * shows). `0`: an install that predates the welcome (set once at startup, see
   * main/onboarding-migration.ts), which never shows it on its own.
   */
  onboardingCompletedAt: number | null;
  /** One-time tips already shown (see {@link ONBOARDING_HINTS}); each appears in one review only. */
  onboardingHintsSeen: OnboardingHintId[];
};

/** The one-time Game review tips. */
export const ONBOARDING_HINTS = ["maia-curve"] as const;
export type OnboardingHintId = (typeof ONBOARDING_HINTS)[number];

export type ReviewCommentaryProvider = "openrouter";

/** Repertoire practice's auto-advance choices (ms): off, then quick to slow. */
export const PRACTICE_AUTO_ADVANCE_MS = [0, 600, 1500, 3000] as const;
export type PracticeAutoAdvanceMs = (typeof PRACTICE_AUTO_ADVANCE_MS)[number];

export const MAX_ENGINE_THREADS = 8;

/** How engines analysing at once share threads or memory: split one budget, or each its own. */
export const MULTI_ENGINE_MODES = ["split", "own"] as const;
export type MultiEngineMode = (typeof MULTI_ENGINE_MODES)[number];

/** How far live analysis searches each position: until stopped (as Lichess's infinite analysis), to a depth, or for a time. */
export const ANALYSIS_LIMITS = ["infinite", "depth", "time"] as const;
export type AnalysisLimit = (typeof ANALYSIS_LIMITS)[number];
export const ANALYSIS_LINES_RANGE = { min: 1, max: 5 } as const;
/** Plan arrows' choices: off, or that many moves of the engine's top line. */
export const ANALYSIS_PLAN_ARROWS = [0, 2, 3, 4] as const;
export type AnalysisPlanArrows = (typeof ANALYSIS_PLAN_ARROWS)[number];
export const EVAL_BAR_SIDES = ["left", "right"] as const;
export type EvalBarSide = (typeof EVAL_BAR_SIDES)[number];
export const ANALYSIS_DEPTH_RANGE = { min: 8, max: 60 } as const;
export const ANALYSIS_TIME_RANGE_SEC = { min: 1, max: 300 } as const;
export const ENGINE_HASH_MB_RANGE = { min: 16, max: 4096 } as const;
/** The commentary analysis's search bound (Settings → AI): depth, and seconds per position. */
export const COMMENTARY_DEPTH_RANGE = { min: 12, max: 60 } as const;
export const COMMENTARY_TIME_RANGE_SEC = { min: 1, max: 120 } as const;

export const boardThemeSquareColors: Record<BoardTheme, { light: string; dark: string }> = {
  brown: { light: "#f0d9b5", dark: "#b58863" },
  green: { light: "#eeeed2", dark: "#769656" },
  blue: { light: "#d7e8f7", dark: "#5f8fbf" },
  purple: { light: "#e8ddf5", dark: "#8364a2" },
  gray: { light: "#d9d9d9", dark: "#8f8f8f" },
  rose: { light: "#eaded0", dark: "#b17278" },
  newspaper: { light: "#f6f0df", dark: "#9b927d" },
  wood: { light: "#e4bf83", dark: "#9c6235" },
  walnut: { light: "#d0a56f", dark: "#6f452c" },
  slate: { light: "#c9d1d9", dark: "#59636f" },
  sapphire: { light: "#5188ca", dark: "#2a63aa" }
};

export const defaultSettings: AppSettings = {
  playOpponent: null,
  playEngineId: null,
  playMaiaRating: null,
  boardOrientation: "white",
  boardTheme: "brown",
  boardSquareLight: null,
  boardSquareDark: null,
  pieceStyle: "cburnett",
  pieceSizes: "ladder",
  showCoordinates: true,
  showLegalMoves: true,
  boardAnimation: true,
  soundEnabled: true,
  soundVolume: 0.7,
  soundSet: "sfx",
  soundSilentCheck: false,
  defaultEngineId: null,
  lastEngineMoveTimeMs: 1000,
  lastEngineDepth: null,
  reviewSearchTimeMs: 1000,
  reviewUseMaia: true,
  reviewCommentaryEnabled: true,
  broadcastCommentaryAuto: false,
  reviewCommentaryProvider: "openrouter",
  reviewCommentaryDetail: "balanced",
  commentarySecondEngineId: null,
  commentaryDepth: 30,
  commentaryTimeSec: 10,
  onlineReferenceSources: true,
  playerRatings: uniformRatings(),
  ratingsAccount: "lichess",
  reviewPlayerColor: "white",
  reviewShowTopLines: true,
  reviewMultiPv: 3,
  reviewMaiaRating: null,
  analysisEngineId: null,
  analysisLines: 3,
  analysisLimit: "infinite",
  analysisDepth: 24,
  analysisTimeSec: 10,
  analysisBestMoveArrow: true,
  analysisPlanArrows: 0,
  analysisEvalBar: true,
  analysisEvalBarSide: "left",
  engineThreads: null,
  engineHashMb: 128,
  analysisExtraEngineIds: [],
  multiEngineThreads: "split",
  multiEngineSharedThreads: null,
  multiEngineHash: "own",
  recentFilePaths: [],
  followedBroadcastPlayers: [],
  updatesAutoDownload: true,
  usageAnalyticsEnabled: true,
  lc0AutoDetect: true,
  theme: "dark",
  lastOpenedGameId: null,
  repertoireCompareWhite: null,
  repertoireCompareBlack: null,
  // The pace practice always had: a correct answer moves on after 0.6 s.
  practiceAutoAdvanceMs: 600,
  repertoirePractice: DEFAULT_PRACTICE_SETTINGS,
  repertoireHubTab: "repertoires",
  studyRepertoireArrows: true,
  onboardingCompletedAt: null,
  onboardingHintsSeen: []
};

/**
 * Settings older builds stored that are no longer settings; read once, at startup, to migrate them.
 * `reviewPlayerRating` (main/rating-migration.ts): the one rating every mode now starts from.
 * `reviewMaiaLevels` (main/maia-settings-migration.ts): Maia 1's review levels.
 */
export type LegacySettingKey = "reviewPlayerRating" | "reviewMaiaLevels";

/** Whether `key` names a setting (every setting has a default). */
export function isSettingKey(key: string): key is keyof AppSettings {
  return Object.hasOwn(defaultSettings, key);
}

/** The settings a patch sets. */
export function settingKeys(
  patch: Partial<Record<keyof AppSettings, unknown>>
): (keyof AppSettings)[] {
  return Object.keys(patch).filter(isSettingKey);
}

export function isPieceStyle(value: unknown): value is PieceStyle {
  return isOneOf(ALL_PIECE_STYLES, value);
}

export function isBoardTheme(value: unknown): value is BoardTheme {
  return typeof value === "string" && Object.hasOwn(boardThemeSquareColors, value);
}

/** Maps persisted settings from older builds onto current {@link PieceStyle} ids. */
export function normalizePieceStyle(value: unknown): PieceStyle {
  if (typeof value !== "string") return defaultSettings.pieceStyle;
  if (legacyPieceStyleMap[value]) return legacyPieceStyleMap[value];
  return isOneOf(ALL_PIECE_STYLES, value) ? value : defaultSettings.pieceStyle;
}

/** The current set for an id older builds stored (`staunton`, `cburnettSoft`, …); null for anything else. */
export function legacyPieceStyle(value: string): PieceStyle | null {
  return legacyPieceStyleMap[value] ?? null;
}

export function normalizePieceSizes(value: unknown): PieceSizes {
  return typeof value === "string" && isOneOf(ALL_PIECE_SIZES, value)
    ? value
    : defaultSettings.pieceSizes;
}

/**
 * Normalizes the piece settings (older set ids, unknown sizes) and drops `piecePresentation`,
 * the piece look older builds stored. Idempotent.
 */
export function hydratePieceSettings(settings: AppSettings): AppSettings {
  const { piecePresentation: _removed, ...rest } = settings as AppSettings & {
    piecePresentation?: unknown;
  };
  return {
    ...rest,
    pieceStyle: normalizePieceStyle(settings.pieceStyle),
    pieceSizes: normalizePieceSizes(settings.pieceSizes)
  };
}

/**
 * Drops window settings older builds stored that no longer exist (`glassEffect`: the translucent
 * window is always on now, unless the system's Reduce transparency is). Idempotent.
 */
export function normalizeAppearanceSettings(settings: AppSettings): AppSettings {
  if (!("glassEffect" in settings)) return settings;
  const rest: AppSettings & { glassEffect?: unknown } = { ...settings };
  delete rest.glassEffect;
  return rest;
}

/**
 * A stored Maia 3 rating on its 600–2600 grid (snapped to the nearest 100); null for unset or
 * anything that isn't a number.
 */
function normalizeMaia3RatingSetting(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? nearestMaia3Rating(value) : null;
}

/** Validates Play's opponent, engine and Maia rating choice (a bad value: not chosen yet). Idempotent. */
export function normalizePlaySettings(settings: AppSettings): AppSettings {
  const opponent: unknown = settings.playOpponent;
  const engineId: unknown = settings.playEngineId;
  return {
    ...settings,
    playOpponent: isOneOf(PLAY_OPPONENTS, opponent) ? opponent : null,
    playEngineId: typeof engineId === "string" && engineId.length > 0 ? engineId : null,
    playMaiaRating: normalizeMaia3RatingSetting(settings.playMaiaRating)
  };
}

/** Validates the sound settings, falling back to defaults for bad values. Idempotent. */
export function normalizeSoundSettings(settings: AppSettings): AppSettings {
  const set: unknown = settings.soundSet;
  const silentCheck: unknown = settings.soundSilentCheck;
  return {
    ...settings,
    soundSet: isOneOf(SOUND_SETS, set) ? set : defaultSettings.soundSet,
    soundSilentCheck:
      typeof silentCheck === "boolean" ? silentCheck : defaultSettings.soundSilentCheck
  };
}

/** Validates the practice settings, falling back to defaults for bad values. Idempotent. */
export function normalizePracticeSettings(settings: AppSettings): AppSettings {
  const delay: unknown = settings.practiceAutoAdvanceMs;
  const tab: unknown = settings.repertoireHubTab;
  return {
    ...settings,
    practiceAutoAdvanceMs: isOneOf(PRACTICE_AUTO_ADVANCE_MS, delay)
      ? delay
      : defaultSettings.practiceAutoAdvanceMs,
    repertoirePractice: normalizeRepertoirePracticeSettings(settings.repertoirePractice),
    repertoireHubTab: isOneOf(REPERTOIRE_HUB_TABS, tab) ? tab : defaultSettings.repertoireHubTab
  };
}

/** Validates the in-app update settings, falling back to defaults for bad values. Idempotent. */
export function normalizeUpdateSettings(settings: AppSettings): AppSettings {
  // `updatesIncludeBeta` (older builds): there are no beta releases to opt in to any more.
  const rest: AppSettings & { updatesIncludeBeta?: unknown } = { ...settings };
  delete rest.updatesIncludeBeta;
  return {
    ...rest,
    updatesAutoDownload:
      typeof settings.updatesAutoDownload === "boolean"
        ? settings.updatesAutoDownload
        : defaultSettings.updatesAutoDownload
  };
}

/**
 * Validates the first-run settings. A completion time must be a finite, non-negative number
 * (anything else reads as "not completed"); unknown or repeated tip ids are dropped. Idempotent.
 */
export function normalizeOnboardingSettings(settings: AppSettings): AppSettings {
  const completedAt = settings.onboardingCompletedAt;
  const seen: unknown = settings.onboardingHintsSeen;
  return {
    ...settings,
    onboardingCompletedAt:
      typeof completedAt === "number" && Number.isFinite(completedAt) && completedAt >= 0
        ? Math.floor(completedAt)
        : null,
    onboardingHintsSeen: Array.isArray(seen)
      ? ONBOARDING_HINTS.filter((id) => seen.includes(id))
      : []
  };
}

/**
 * Validates the per-mode ratings (a damaged mode falls back to the default) and the account picked
 * to fill them, and drops the single rating older builds stored, which startup migrated into them.
 * Idempotent.
 */
export function normalizeRatingSettings(settings: AppSettings): AppSettings {
  const rest: AppSettings & { reviewPlayerRating?: unknown } = { ...settings };
  delete rest.reviewPlayerRating;
  const account: unknown = settings.ratingsAccount;
  return {
    ...rest,
    playerRatings: normalizePlayerRatings(settings.playerRatings),
    ratingsAccount: isOneOf(RATINGS_ACCOUNTS, account) ? account : defaultSettings.ratingsAccount
  };
}

/** Returns normalized `#rrggbb` or null if invalid / empty. */
export function normalizeBoardSquareHex(input: string | null | undefined): string | null {
  if (input == null) return null;
  const m = input.trim().match(/^#?([0-9a-fA-F]{6})$/);
  return m ? `#${m[1].toLowerCase()}` : null;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n =
    typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

/** Default evaluation-engine thread count: leave one core for the UI, cap at {@link MAX_ENGINE_THREADS}. */
export function defaultEngineThreads(cpuCount: number): number {
  return Math.max(1, Math.min(MAX_ENGINE_THREADS, Math.floor(cpuCount) - 1));
}

/** Resolves `engineThreads` (null = auto) to a concrete UCI `Threads` value. */
export function resolveEngineThreads(setting: number | null | undefined, cpuCount: number): number {
  if (setting === null || setting === undefined) return defaultEngineThreads(cpuCount);
  return clampInt(setting, 1, Math.max(1, Math.floor(cpuCount)), defaultEngineThreads(cpuCount));
}

/**
 * Maps a stored commentary provider onto the supported one. Older builds offered a hosted
 * coach (`"server"`) and an offline template (`"local"`); both are retired, so every value
 * reads as OpenRouter.
 */
export function normalizeCommentaryProvider(value: unknown): ReviewCommentaryProvider {
  void value;
  return "openrouter";
}

/**
 * Ids of the engines older builds listed from inside the app bundle ("bundled-stockfish",
 * "bundled-maia…"). The app no longer ships engine binaries, so these ids can never resolve.
 */
const LEGACY_BUNDLED_ENGINE_ID = /^bundled-(stockfish|maia)/;

/**
 * A saved default engine id, or null (the app then picks the default engine) when unset or it
 * points at a retired bundled engine.
 */
export function normalizeDefaultEngineId(value: unknown): string | null {
  if (typeof value !== "string" || !value || LEGACY_BUNDLED_ENGINE_ID.test(value)) return null;
  return value;
}

/** Validates the review/engine resource settings, falling back to defaults for bad values. Idempotent. */
export function normalizeReviewEngineSettings(settings: AppSettings): AppSettings {
  // Unset is auto: null, or a key missing from settings a caller didn't merge over the defaults,
  // the same way resolveEngineThreads reads it.
  const threads = settings.engineThreads ?? null;
  return {
    ...settings,
    defaultEngineId: normalizeDefaultEngineId(settings.defaultEngineId),
    reviewMultiPv: clampInt(settings.reviewMultiPv, 1, 5, defaultSettings.reviewMultiPv),
    reviewMaiaRating: normalizeMaia3RatingSetting(settings.reviewMaiaRating),
    engineThreads: threads === null ? null : clampInt(threads, 1, 256, 1),
    engineHashMb: clampInt(
      settings.engineHashMb,
      ENGINE_HASH_MB_RANGE.min,
      ENGINE_HASH_MB_RANGE.max,
      defaultSettings.engineHashMb
    ),
    // A legacy value not yet migrated at startup (see main/index.ts) reads as OpenRouter.
    reviewCommentaryProvider: normalizeCommentaryProvider(settings.reviewCommentaryProvider)
  };
}
