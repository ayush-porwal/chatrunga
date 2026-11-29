import type { EngineInfo, MaiaMoveProb } from "@chaturanga/shared/types/engine";
import { MoveLink } from "../../game-review/MoveLinks";
import { FigurineSan, usePieceSetClass, type LinesPosition } from "../EngineLines";
import { moveNumberBefore, percent, sanOf, scoreForMove } from "./engine-tabs";

/** Unlayered `.cg-wrap` rules (board.css inline-size containment) would size a figurine block. */
const FIGURINE_BLOCK_STYLE = { display: "block", containerType: "normal" } as const;

/**
 * Maia's tab: the moves strong players at its rating would play here and how likely each is (the
 * pill), one row each as the engines' lines are, with another engine's score for the move when it
 * has searched it. Picking a move goes there.
 */
export function MaiaLines({
  position,
  moves,
  reserved,
  engines
}: {
  position: LinesPosition;
  moves: readonly MaiaMoveProb[];
  reserved: number;
  /** The engines whose lines (this position's) may score Maia's moves, first asked first. */
  engines: readonly { name: string; lines: readonly EngineInfo[] }[];
}) {
  const pieceSet = usePieceSetClass();
  const { fen, nodeId, onGoToLine } = position;
  const rows: Array<MaiaMoveProb | null> = moves.slice(0, Math.max(reserved, 1));
  while (rows.length < reserved) rows.push(null);
  return (
    <ol className={pieceSet} style={FIGURINE_BLOCK_STYLE}>
      {rows.map((move, index) => {
        const san = move ? sanOf(fen, move.uci) : null;
        const score = move ? scoreForMove(move.uci, fen, engines) : null;
        return (
          <li
            key={move?.uci ?? `empty-${index}`}
            className="grid min-h-8.5 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 rounded-lg py-1 pr-1 pl-1.5 text-[0.8125rem] leading-6 transition-colors duration-micro hover:bg-control"
          >
            <span className="inline-flex h-6 min-w-14 items-center justify-center rounded-md bg-control-hover px-2 font-mono text-[0.78125rem] font-semibold text-fg-secondary tabular-nums">
              {move ? percent(move.prob) : "–"}
            </span>
            <span className="min-w-0 truncate text-fg-secondary">
              {san ? (
                <>
                  <span className="text-fg-subtle tabular-nums">{moveNumberBefore(fen, 0)} </span>
                  {onGoToLine ? (
                    <MoveLink
                      san={san}
                      nativeTitle={false}
                      className="font-semibold text-fg hover:text-accent"
                      onActivate={() => onGoToLine({ startNodeId: nodeId, moves: [san] })}
                    >
                      <FigurineSan san={san} />
                    </MoveLink>
                  ) : (
                    <span className="font-semibold text-fg">
                      <FigurineSan san={san} />
                    </span>
                  )}
                  {score ? (
                    <span className="text-fg-subtle">
                      {" "}
                      · {score.name} <span className="font-mono tabular-nums">{score.score}</span>
                    </span>
                  ) : null}
                </>
              ) : (
                "–"
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
