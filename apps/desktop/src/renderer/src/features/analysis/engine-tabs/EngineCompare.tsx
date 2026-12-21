/**
 * The Compare tab: do the engines agree? A banner saying whether their best moves match (each
 * engine's choice as a chip when they don't, and the move Maia expects), then one row per engine
 * with its score, depth (or nodes) and best line. Picking a row selects that engine's tab; picking
 * a move of a line goes there, as in the engines' lines.
 */
import type { ReactNode } from "react";
import type { EngineConfig, MaiaMoveProb } from "@chaturanga/shared/types/engine";
import { isGpuEngine } from "@chaturanga/shared/engine/engine-shares";
import { cn } from "@/lib/utils";
import { EngineAvatar } from "../EngineAvatar";
import { FigurineSan, ScorePill, usePieceSetClass } from "../EngineLines";
import type { EnginePanelPosition } from "../EngineStatusPanel";
import {
  agreement,
  bestMoveOf,
  isMaiaTab,
  nodesLabel,
  percent,
  principalLine,
  tabName,
  whiteScore,
  type BestPick,
  type Verdict
} from "./engine-tabs";
import { useEngineTabsStore, type EngineLane, type EngineLanes } from "./engine-tabs-store";
import { LikelyMoves, LineMoves, type LineStart } from "./LineMoves";

/** Unlayered `.cg-wrap` rules (board.css inline-size containment) would size a figurine block. */
const FIGURINE_BLOCK_STYLE = { display: "block", containerType: "normal" } as const;

/** The engines' best moves on `fen` (lanes still on another position left out), and Maia's. */
function bestMoves(
  tabs: readonly EngineConfig[],
  lanes: EngineLanes,
  fen: string,
  maiaRating: number
): { picks: BestPick[]; maia: { id: string; name: string; move: MaiaMoveProb } | null } {
  const picks: BestPick[] = [];
  let maia: { id: string; name: string; move: MaiaMoveProb } | null = null;
  for (const engine of tabs) {
    const lane = lanes[engine.id];
    if (lane?.position?.fen !== fen) continue;
    const top = lane.maia?.at(0);
    const best = bestMoveOf(lane);
    if (isMaiaTab(engine) && top)
      maia = { id: engine.id, name: tabName(engine, maiaRating), move: top };
    else if (best) picks.push({ id: engine.id, name: tabName(engine, null), uci: best });
  }
  return { picks, maia };
}

export default function EngineCompare({
  tabs,
  lanes,
  maiaRating,
  board
}: {
  tabs: readonly EngineConfig[];
  lanes: EngineLanes;
  maiaRating: number;
  board: EnginePanelPosition;
}) {
  const select = useEngineTabsStore((state) => state.select);
  const pieceSet = usePieceSetClass();
  const { picks, maia } = bestMoves(tabs, lanes, board.fen, maiaRating);
  const verdict = agreement(board.fen, picks, maia);
  return (
    // The board's piece set, so the moves' figurines are the board's pieces.
    <div className={cn(pieceSet, "grid gap-1.5")} style={FIGURINE_BLOCK_STYLE}>
      <Banner verdict={verdict} tabs={tabs} />
      <ul className="grid divide-y divide-line-subtle">
        {tabs.map((engine) => (
          <CompareRow
            key={engine.id}
            engine={engine}
            lane={lanes[engine.id]}
            board={board}
            name={tabName(engine, maiaRating)}
            onSelect={() => select(engine.id, !isMaiaTab(engine))}
          />
        ))}
      </ul>
    </div>
  );
}

/** A move in the banner: whose (its picture, named for assistive tech) and the move. */
function MoveChip({
  engine,
  name,
  children
}: {
  engine: EngineConfig | undefined;
  name: string;
  children: ReactNode;
}) {
  return (
    <span
      title={name}
      className="inline-flex h-5.5 items-center gap-1 rounded-md bg-control pr-1.5 pl-0.5 font-medium whitespace-nowrap text-fg-secondary"
    >
      <EngineAvatar engine={engine} size="xs" label={name} />
      {children}
    </span>
  );
}

/**
 * The verdict: "Engines agree on e4" (one line, a quiet tone), or "Engines disagree" in the warning
 * tone with each engine's move as a chip; Maia's likeliest move as a chip after them. Chips wrap
 * onto a second line when they don't fit.
 */
function Banner({ verdict, tabs }: { verdict: Verdict | null; tabs: readonly EngineConfig[] }) {
  const engineOf = (id: string) => tabs.find((engine) => engine.id === id);
  const agree = !verdict || verdict.agree;
  const consensus = verdict?.agree ? verdict.picks[0] : undefined;
  return (
    <div
      role="status"
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border px-2.5 py-1.5 text-xs leading-5",
        agree
          ? "border-line-subtle bg-surface-sunken text-fg-muted"
          : "border-transparent bg-warn-soft text-warn"
      )}
    >
      <span className="inline-flex items-center gap-1.5 font-medium">
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            !verdict ? "bg-fg-subtle" : agree ? "bg-success-solid" : "bg-warn-solid"
          )}
        />
        {!verdict ? (
          "Waiting for the engines' first lines…"
        ) : !consensus ? (
          "Engines disagree"
        ) : (
          <span>
            {verdict.picks.length > 1 ? "Engines agree on " : `${consensus.name} plays `}
            <span className="font-semibold text-fg">
              <FigurineSan san={consensus.san} />
            </span>
          </span>
        )}
      </span>
      {verdict && !consensus
        ? verdict.picks.map((pick) => (
            <MoveChip key={pick.id} engine={engineOf(pick.id)} name={pick.name}>
              <FigurineSan san={pick.san} />
            </MoveChip>
          ))
        : null}
      {verdict?.maia ? (
        <MoveChip engine={engineOf(verdict.maia.id)} name={verdict.maia.name}>
          <span className="font-normal text-fg-subtle">likely</span>
          <FigurineSan san={verdict.maia.san} />
          <span className="font-mono text-[0.6875rem] text-fg-subtle tabular-nums">
            {percent(verdict.maia.prob)}
          </span>
        </MoveChip>
      ) : null}
    </div>
  );
}

/** How deep an engine's line is (on a GPU, how many nodes); Maia's "most likely". */
function rowMeta(engine: EngineConfig, lane: EngineLane | undefined): string {
  if (isMaiaTab(engine)) return lane?.maia?.length ? "most likely" : "";
  const line = lane ? principalLine(lane.topLines) : undefined;
  if (!line) return "";
  return isGpuEngine(engine) && line.nodes ? nodesLabel(line.nodes) : `depth ${line.depth ?? "–"}`;
}

/** The row's pill: the engine's score (White's side), or Maia's likeliest move's chance. */
function RowPill({ engine, lane }: { engine: EngineConfig; lane: EngineLane | undefined }) {
  const fen = lane?.position?.fen;
  if (isMaiaTab(engine)) {
    const top = lane?.maia?.at(0);
    return (
      <span className="inline-flex h-6 min-w-14 items-center justify-center rounded-md bg-control-hover px-2 font-mono text-[0.78125rem] font-semibold text-fg-secondary tabular-nums">
        {top ? percent(top.prob) : "–"}
      </span>
    );
  }
  const line = lane ? principalLine(lane.topLines) : undefined;
  return <ScorePill score={line?.score && fen ? whiteScore(line.score, fen) : null} />;
}

/**
 * One engine's row: its pill, picture, name and depth, and its best line (Maia: its likely moves).
 * The whole row selects the engine's tab; the line's moves, above it, go to their positions.
 */
function CompareRow({
  engine,
  lane,
  board,
  name,
  onSelect
}: {
  engine: EngineConfig;
  lane: EngineLane | undefined;
  board: EnginePanelPosition;
  name: string;
  onSelect: () => void;
}) {
  const position = lane?.position;
  const meta = rowMeta(engine, lane);
  const start: LineStart | null = position
    ? { fen: position.fen, nodeId: position.nodeId, onGoToLine: board.onGoToLine }
    : null;
  const pv = lane ? (principalLine(lane.topLines)?.pv ?? []) : [];
  return (
    <li className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 rounded-lg px-1 py-1.5 transition-colors duration-micro hover:bg-control">
      <button
        type="button"
        aria-label={`Show ${name}'s lines`}
        className="absolute inset-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent"
        onClick={onSelect}
      />
      <RowPill engine={engine} lane={lane} />
      <span className="grid min-w-0 gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5 text-xs">
          <EngineAvatar engine={engine} size="xs" />
          <span className="truncate font-semibold text-fg">{name}</span>
          {meta ? <span className="shrink-0 text-fg-subtle tabular-nums">{meta}</span> : null}
        </span>
        {/* Above the row's button: its moves are links of their own. */}
        <span className="relative min-w-0 w-fit max-w-full overflow-hidden text-[0.8125rem] leading-6">
          {!start ? (
            <span className="text-fg-subtle">–</span>
          ) : isMaiaTab(engine) ? (
            <LikelyMoves start={start} moves={lane?.maia?.slice(0, 3) ?? []} />
          ) : (
            <LineMoves start={start} ucis={pv} />
          )}
        </span>
      </span>
    </li>
  );
}
