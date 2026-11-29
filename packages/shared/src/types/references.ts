/**
 * What the commentary's reference sources answer about a position, read and validated by the main
 * process (main/references/*): an endgame tablebase's exact result, and opening statistics from
 * Lichess's masters database or an installed game database. llm/reference-facts.ts turns them
 * into the commentary payload's facts.
 */

/**
 * A tablebase result for the side to move, as Lichess names it. `maybe-*` (a 50-move rule
 * rounding the tablebase can't settle) and `unknown` are not exact, so no fact is built on them.
 */
export type TablebaseCategory =
  | "win"
  | "cursed-win"
  | "maybe-win"
  | "draw"
  | "maybe-loss"
  | "blessed-loss"
  | "loss"
  | "unknown";

export type TablebaseMove = {
  uci: string;
  /** The result for the side to move AFTER this move (the opponent's), as Lichess gives it. */
  category: TablebaseCategory;
  /** Depth to mate in plies, signed from that side's point of view (null when unknown). */
  dtm: number | null;
};

export type TablebasePosition = {
  category: TablebaseCategory;
  dtm: number | null;
  /** Lichess's moves, best first. */
  moves: TablebaseMove[];
};

export type OpeningMoveCounts = {
  uci: string;
  white: number;
  draws: number;
  black: number;
  /** The average rating of the players who chose it (null when unknown). */
  averageRating: number | null;
  /** The games that average covers, when only some had rated players (absent: all of them). */
  ratedGames?: number;
};

export type OpeningTopGame = {
  white: string;
  black: string;
  year: number | null;
  winner: "white" | "black" | null;
  /** The move played in this game from the position (null when unknown). */
  uci: string | null;
};

/** How often a position was reached in a set of games, and what was played from it. */
export type OpeningPosition = {
  white: number;
  draws: number;
  black: number;
  /** Most played first. */
  moves: OpeningMoveCounts[];
  topGames: OpeningTopGame[];
  /** The opening's name, when the source knows it. */
  opening: string | null;
};

/** One source's statistics: Lichess's masters database, or an installed game database. */
export type OpeningStatsSource = {
  kind: "masters" | "local";
  /** Its name for the UI ("Lichess masters", the installed database's name). */
  name: string;
  /** The credit line its statistics carry wherever they are shown. */
  attribution: string;
  position: OpeningPosition;
};
