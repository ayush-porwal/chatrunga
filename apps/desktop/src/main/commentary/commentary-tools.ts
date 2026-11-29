import type { AnalysisLine, CommentaryLines, MaiaMoveProb } from "@chaturanga/shared/types/engine";
import type { OpeningStatsSource, TablebaseCategory } from "@chaturanga/shared/types/references";
import type { ToolGrounding } from "@chaturanga/shared/llm/commentary";
import { lineStory, type Decider } from "@chaturanga/shared/chess/line-story";
import { nullMoveFen } from "@chaturanga/shared/chess/null-move";
import { statusForFen } from "@chaturanga/shared/chess/position";
import { standardCastlingUci } from "@chaturanga/shared/chess/review";
import { nearestMaia3Rating } from "@chaturanga/shared/engine/maia3";
import { TABLEBASE_MAX_PIECES, pieceCount, sanOfUci } from "@chaturanga/shared/llm/reference-facts";
import { isRecord } from "@chaturanga/shared/types/guards";
import { CommentaryCancelledError, type EngineOracle } from "./engine-oracle";
import {
  chancesOf,
  fenKey,
  isLegalFen,
  lineWin,
  materialWords,
  otherSide,
  playSans,
  resultWords,
  sanLine,
  turnOf,
  verdictFor,
  type PlayedLine
} from "./line-reading";

/**
 * The AI commentator's tools (OpenRouter function calling), run in main against the app's engines
 * and references through an {@link EngineOracle}: analyse, play_line, threats, likely_moves,
 * tablebase and opening_stats. Positions are "before" / "after" (the move's) or a FEN this
 * comment's tools reached (an earlier result's); any other FEN is refused, so neither a tool nor a
 * claim can ground the commentary in an unrelated position. Moves are SAN, checked for legality.
 *
 * Every result is compact JSON in words (verdicts, outlooks, likelihoods; no raw scores). The
 * toolbox remembers what the results named, which grounds the answer's moves and squares
 * (`grounding`), and the lines it can tie to the game's move, so their moves link on the board
 * (`lines`: from the position before the move, `top`, or after it, `reply`).
 */

type JsonSchema = Record<string, unknown>;

export type ToolDefinition = {
  type: "function";
  function: { name: string; description: string; parameters: JsonSchema };
};

const POSITION = {
  type: "string",
  description:
    '"before" (the position before the move), "after" (the position now, after the move) or a fen returned by an earlier result.'
};
const MOVES = {
  type: "array",
  items: { type: "string" },
  description: "Moves in SAN, played in order from that position."
};

function tool(name: string, description: string, properties: JsonSchema, required: string[]) {
  return {
    type: "function" as const,
    function: {
      name,
      description,
      parameters: { type: "object", properties, required, additionalProperties: false }
    }
  };
}

export const TOOL_DEFINITIONS: readonly ToolDefinition[] = [
  tool(
    "analyse",
    "The three best continuations of a position (after the optional moves): each line with its verdict, where it leads in words, the win/draw/loss chances of the side to move and what its first move does.",
    { fen: POSITION, moves: MOVES },
    ["fen"]
  ),
  tool(
    "play_line",
    "Plays a line of moves (each checked for legality) and tells where it leads: the position reached, the material, its result in words and the best way on from there.",
    { fen: POSITION, moves: MOVES },
    ["fen", "moves"]
  ),
  tool(
    "threats",
    "What the side that just moved threatens: its best move if it could move again at once, and how much that would gain.",
    { fen: POSITION, moves: MOVES },
    ["fen"]
  ),
  tool(
    "likely_moves",
    "The moves players of a rating would most likely choose for the side to move, each with its verdict and where it leads (a likely move with a bad verdict is a natural mistake; a best move few would choose is hard to find).",
    {
      fen: POSITION,
      moves: MOVES,
      rating: { type: "integer", minimum: 600, maximum: 2600, description: "Default 2600." }
    },
    ["fen"]
  ),
  tool(
    "tablebase",
    "The exact result with perfect play (seven pieces or fewer) and the moves that keep it.",
    { fen: POSITION, moves: MOVES },
    ["fen"]
  ),
  tool(
    "opening_stats",
    "How often the position was reached in masters' games and the installed game databases, and what was played there.",
    { fen: POSITION, moves: MOVES },
    ["fen"]
  )
];

type ToolName =
  | "analyse"
  | "play_line"
  | "threats"
  | "likely_moves"
  | "tablebase"
  | "opening_stats";

const TOOL_NAMES: readonly ToolName[] = [
  "analyse",
  "play_line",
  "threats",
  "likely_moves",
  "tablebase",
  "opening_stats"
];

function isToolName(name: string): name is ToolName {
  return TOOL_NAMES.some((tool) => tool === name);
}

export type ToolboxContext = {
  fenBefore: string;
  fenAfter: string;
  /** likely_moves' rating when the model gives none. */
  defaultRating: number;
};

/** Plies kept of a line saved for links, and lines saved per position. */
const LINK_PLIES = 16;
const LINK_LINES = 24;
/** Moves of a line given to the model. */
const LINE_MOVES = 10;
/** Likely moves listed, and the least likelihood listed. */
const LIKELY_MOVES = 6;
const LIKELY_MIN_PROB = 0.03;
/** Winning-chance points a free move must gain to be a threat of each strength. */
const THREAT_STRENGTH: readonly [string, number][] = [
  ["decisive", 30],
  ["serious", 12],
  ["minor", 5]
];

type ToolResult = Record<string, unknown>;

/** A tool call's position: the line it played from the FEN it started at. */
type Started = PlayedLine & { start: string };

/** A line's mechanism as the model reads it. */
export type ToolStory = { steps: string[]; decides: Decider[]; changes?: string[] };

export type Toolbox = ReturnType<typeof createToolbox>;

/** The commentator's tools for one comment. */
export function createToolbox(oracle: EngineOracle, context: ToolboxContext) {
  /** Positions tied to the game's move: the line from before or after it that reaches them. */
  const paths = new Map<string, { anchor: "top" | "reply"; ucis: string[] }>([
    [fenKey(context.fenBefore), { anchor: "top", ucis: [] }],
    [fenKey(context.fenAfter), { anchor: "reply", ucis: [] }]
  ]);
  const sans = new Set<string>();
  const texts: string[] = [];
  const fens = new Set<string>();
  const linked = { top: new Map<string, string[]>(), reply: new Map<string, string[]>() };

  /**
   * The FEN a position argument names: "before", "after", or a position the tools reached (an
   * earlier result's fen); otherwise why it names none.
   */
  function resolve(position: unknown): string | { error: string } {
    if (position === "before") return context.fenBefore;
    if (position === "after") return context.fenAfter;
    const fen = typeof position === "string" ? position.trim() : "";
    if (isLegalFen(fen) && reached(fen)) return fen;
    return {
      error:
        'fen must be "before", "after" or the fen of an earlier result in this comment (copied as given); other positions can\'t be looked at.'
    };
  }

  /** Whether the tools reached `fen` in this comment (the fens their results gave). */
  function reached(fen: string): boolean {
    const key = fenKey(fen);
    return [...fens].some((known) => fenKey(known) === key);
  }

  /**
   * Grounds a position and the SAN of a line played from it (`line`), ties the position reached to
   * the move when the start was tied to it, and saves `pv` (searched from the position reached) for
   * links.
   */
  function note(fen: string, line: PlayedLine | null, pv: readonly string[] = []): void {
    fens.add(fen);
    let end = fen;
    if (line) {
      for (const san of line.sans) sans.add(san);
      end = line.fen;
      fens.add(end);
      const from = paths.get(fenKey(fen));
      if (from && !paths.has(fenKey(end)))
        paths.set(fenKey(end), { anchor: from.anchor, ucis: [...from.ucis, ...line.ucis] });
    }
    const from = paths.get(fenKey(end));
    if (!from || !pv.length) return;
    const ucis = [...from.ucis, ...pv].slice(0, LINK_PLIES);
    const map = linked[from.anchor];
    if (map.size < LINK_LINES) map.set(ucis.join(" "), ucis);
  }

  /** The start of a tool call: its position after its moves. */
  function start(args: Record<string, unknown>): Started | { error: string } {
    const fen = resolve(args.fen);
    if (typeof fen !== "string") return fen;
    const moves = Array.isArray(args.moves)
      ? args.moves.filter((move) => typeof move === "string")
      : [];
    const played = playSans(fen, moves);
    if ("error" in played) return played;
    note(fen, played);
    return { ...played, start: fen };
  }

  /**
   * The mechanism of `ucis` from `fen` (chess/line-story.ts), grounded: its steps, what decides
   * it and how the structure changed. Undefined when nothing can be played.
   */
  function story(fen: string, ucis: readonly string[]): ToolStory | undefined {
    const told = lineStory(fen, ucis);
    if (!told) return undefined;
    for (const san of sanLine(fen, ucis, LINK_PLIES)) sans.add(san);
    texts.push(...told.steps, ...told.decides.map((item) => item.text), ...told.changes);
    return defined({
      steps: told.steps,
      decides: told.decides,
      changes: told.changes.length ? told.changes : undefined
    });
  }

  function describe(fen: string, line: AnalysisLine, bestWin: number, rank: number | null) {
    const moves = sanLine(fen, line.pv, LINE_MOVES);
    for (const san of moves) sans.add(san);
    note(fen, null, line.pv);
    return defined({
      moves,
      verdict: verdictFor(Math.max(0, bestWin - lineWin(line)), rank === 1),
      result: resultWords(line, turnOf(fen)),
      chances: chancesOf(line.wdl) ?? undefined,
      story: story(fen, line.pv)
    });
  }

  async function analyse(position: Started): Promise<ToolResult> {
    const over = gameOver(position.fen);
    if (over) return { fen: position.fen, gameOver: over };
    const lines = ranked(await oracle.lines(position.fen));
    const first = lines.at(0);
    const bestWin = first ? lineWin(first) : 0;
    return {
      fen: position.fen,
      toMove: turnOf(position.fen),
      lines: lines.map((line, index) => describe(position.fen, line, bestWin, index + 1))
    };
  }

  async function playLine(position: Started): Promise<ToolResult> {
    if (!position.sans.length) return { error: "play_line needs at least one move." };
    const status = statusForFen(position.fen);
    const base = {
      fen: position.fen,
      played: position.sans,
      toMove: status.turn,
      check: status.isCheck,
      material: materialWords(position.fen)
    };
    const over = gameOver(position.fen);
    if (over) return { ...base, gameOver: over };
    const best = ranked(await oracle.lines(position.fen)).at(0);
    const whole = story(position.start, [...position.ucis, ...(best?.pv ?? [])]);
    if (!best) return defined({ ...base, story: whole });
    const line = describe(position.fen, best, lineWin(best), 1);
    return defined({
      ...base,
      result: line.result,
      chances: line.chances,
      bestWayOn: line.moves,
      story: whole
    });
  }

  async function threats(position: PlayedLine): Promise<ToolResult> {
    const side = otherSide(turnOf(position.fen));
    const passed = nullMoveFen(position.fen);
    if (!passed) {
      return {
        fen: position.fen,
        side,
        threat: null,
        why: "No free move can be measured: the side to move is in check or the game is over."
      };
    }
    const threatLine = ranked(await oracle.lines(passed)).at(0);
    const actual = ranked(await oracle.lines(position.fen)).at(0);
    if (!threatLine || !actual)
      return { fen: position.fen, side, threat: null, why: "Nothing to play." };
    const gain = lineWin(threatLine) - (100 - lineWin(actual));
    const strength = THREAT_STRENGTH.find(([, points]) => gain >= points)?.[0] ?? "none";
    const line = describe(passed, threatLine, lineWin(threatLine), 1);
    return defined({
      fen: position.fen,
      side,
      threat: line.moves,
      strength,
      ifIgnored: line.result,
      story: line.story
    });
  }

  async function likelyMoves(position: PlayedLine, rating: number): Promise<ToolResult> {
    const over = gameOver(position.fen);
    if (over) return { fen: position.fen, gameOver: over };
    const likely = await oracle.likelyMoves(position.fen, rating);
    if (!likely)
      return { error: "Likely moves are not available (the human-move model isn't installed)." };
    const top = ranked(await oracle.lines(position.fen));
    const listed = likely.filter((move) => move.prob >= LIKELY_MIN_PROB).slice(0, LIKELY_MOVES);
    const missing = listed
      .map((move) => move.uci)
      .filter((uci) => !top.some((line) => line.pv[0] === uci));
    const checked = missing.length ? await oracle.lines(position.fen, missing) : [];
    const first = top.at(0);
    const bestWin = first ? lineWin(first) : 0;
    const lineOf = (uci: string) =>
      top.find((line) => line.pv[0] === uci) ?? checked.find((line) => line.pv[0] === uci);
    const moves = listed.flatMap((move) => {
      const line = lineOf(move.uci);
      const san = sanOfUci(position.fen, move.uci);
      if (!line || !san) return [];
      sans.add(san);
      const rank = top.indexOf(line) + 1 || null;
      return [
        {
          move: san,
          likelihood: likelihoodWords(move.prob),
          ...describe(position.fen, line, bestWin, rank)
        }
      ];
    });
    const bestUci = first?.pv[0];
    const bestSan = bestUci ? sanOfUci(position.fen, bestUci) : null;
    return defined({
      fen: position.fen,
      toMove: turnOf(position.fen),
      rating,
      moves,
      bestMove:
        bestUci && bestSan
          ? { move: bestSan, likelihood: likelihoodWords(probOf(likely, position.fen, bestUci)) }
          : undefined
    });
  }

  async function tablebase(position: PlayedLine): Promise<ToolResult> {
    const pieces = pieceCount(position.fen);
    if (pieces > TABLEBASE_MAX_PIECES)
      return { error: `Not covered: ${pieces} pieces (the tablebase covers seven or fewer).` };
    if (!oracle.tablebase) return { error: "Unavailable: online sources are off in Settings." };
    const answer = await oracle.tablebase(position.fen);
    if (!answer) return { error: "The tablebase didn't answer." };
    const toMove = turnOf(position.fen);
    const moves = answer.moves.slice(0, 5).flatMap((move) => {
      const san = sanOfUci(position.fen, move.uci);
      if (!san) return [];
      sans.add(san);
      return [
        defined({
          move: san,
          result: tablebaseWords(move.category, otherSide(toMove), toMove),
          mateIn:
            move.dtm === null || move.dtm === 0 ? undefined : Math.ceil(Math.abs(move.dtm) / 2)
        })
      ];
    });
    return {
      fen: position.fen,
      toMove,
      result: tablebaseWords(answer.category, toMove, toMove),
      moves
    };
  }

  async function openingStats(position: PlayedLine): Promise<ToolResult> {
    const sources = await oracle.openingStats(position.fen);
    const listed = sources.map((source) => sourceStats(position.fen, source, sans));
    const name = sources.find((source) => source.position.opening)?.position.opening ?? undefined;
    return defined({ fen: position.fen, name, sources: listed });
  }

  async function dispatch(name: ToolName, args: Record<string, unknown>): Promise<ToolResult> {
    const position = start(args);
    if ("error" in position) return position;
    switch (name) {
      case "analyse":
        return analyse(position);
      case "play_line":
        return playLine(position);
      case "threats":
        return threats(position);
      case "likely_moves":
        return likelyMoves(position, ratingOf(args.rating, context.defaultRating));
      case "tablebase":
        return tablebase(position);
      case "opening_stats":
        return openingStats(position);
    }
  }

  return {
    /** Runs one tool call; the result is JSON text for the model (an error too, never a throw). */
    async run(name: string, rawArgs: string): Promise<string> {
      if (!isToolName(name)) return JSON.stringify({ error: `There is no tool called ${name}.` });
      const args = parseArgs(rawArgs);
      if (!args) return JSON.stringify({ error: "The arguments must be a JSON object." });
      try {
        return JSON.stringify(await dispatch(name, args));
      } catch (error) {
        if (error instanceof CommentaryCancelledError) throw error;
        return JSON.stringify({ error: "That look at the position failed; try another question." });
      }
    },
    resolve,
    note,
    story,
    oracle,
    /** What the results named, for the answer's grounding. */
    grounding(): ToolGrounding {
      return { san: [...sans], texts: [...texts], fens: [...fens] };
    },
    /** The results' lines tied to the move (UCI from before / after it), for links. */
    lines(): Pick<CommentaryLines, "top" | "reply"> {
      const numbered = (map: Map<string, string[]>) =>
        [...map.values()].map((pv, index) => ({ multipv: index + 1, pv }));
      return { top: numbered(linked.top), reply: numbered(linked.reply) };
    }
  };
}

function parseArgs(raw: string): Record<string, unknown> | null {
  if (!raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function ratingOf(value: unknown, fallback: number): number {
  return nearestMaia3Rating(typeof value === "number" && Number.isFinite(value) ? value : fallback);
}

/** Lines in MultiPV order. */
function ranked(lines: readonly AnalysisLine[]): AnalysisLine[] {
  return [...lines].sort((a, b) => a.multipv - b.multipv);
}

function gameOver(fen: string): string | null {
  const status = statusForFen(fen);
  if (status.isCheckmate)
    return `checkmate: ${status.turn === "white" ? "Black" : "White"} has won`;
  if (status.isStalemate) return "stalemate: a draw";
  return status.isEnd ? "the game is drawn" : null;
}

/** A likelihood in words (no numbers: the prose talks about difficulty, never odds). */
export function likelihoodWords(prob: number): string {
  if (prob >= 0.4) return "the obvious move";
  if (prob >= 0.2) return "likely";
  if (prob >= 0.08) return "plausible";
  if (prob >= 0.02) return "unusual";
  return "rarely found";
}

function probOf(likely: readonly MaiaMoveProb[], fen: string, uci: string): number {
  const move = standardCastlingUci(fen, uci);
  return likely.find((item) => item.uci === move)?.prob ?? 0;
}

/** A tablebase category of `side`'s (the side to move there) in words, for `viewer`. */
function tablebaseWords(
  category: TablebaseCategory,
  side: "white" | "black",
  viewer: "white" | "black"
): string {
  const winner = (wins: boolean) => {
    const color = wins === (side === viewer) ? viewer : otherSide(viewer);
    return color === "white" ? "White" : "Black";
  };
  switch (category) {
    case "win":
      return `${winner(true)} wins with perfect play`;
    case "loss":
      return `${winner(false)} wins with perfect play`;
    case "cursed-win":
    case "blessed-loss":
      return "a win the 50-move rule turns into a draw";
    case "draw":
      return "a draw with perfect play";
    default:
      return "not exactly known";
  }
}

function percent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** One source's record of the position: games, and its most played moves. */
function sourceStats(fen: string, source: OpeningStatsSource, sans: Set<string>) {
  const { white, draws, black, moves } = source.position;
  const games = white + draws + black;
  return {
    source: source.kind,
    name: source.name,
    games,
    moves: moves.slice(0, 5).flatMap((move) => {
      const san = sanOfUci(fen, move.uci);
      if (!san) return [];
      sans.add(san);
      const played = move.white + move.draws + move.black;
      return [
        {
          move: san,
          games: played,
          sharePct: percent(played, games),
          whitePct: percent(move.white, played),
          drawPct: percent(move.draws, played),
          blackPct: percent(move.black, played)
        }
      ];
    })
  };
}

function defined<T extends Record<string, unknown>>(value: T): T {
  const copy = { ...value };
  for (const key of Object.keys(copy)) if (copy[key] === undefined) delete copy[key];
  return copy;
}
