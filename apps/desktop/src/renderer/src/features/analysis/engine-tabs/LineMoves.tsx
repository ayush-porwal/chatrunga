/**
 * An engine line on one row, as the engine lines show it (EngineLines): figurine SAN in the
 * board's piece set, faint move numbers, the first move bold, cut with an ellipsis. Each move shows
 * on the board while hovered and goes there when picked (when the position allows it).
 */
import { Fragment, useMemo } from "react";
import type { GoToLine } from "../../game-review/MoveLinks";
import { MoveLink } from "../../game-review/MoveLinks";
import { uciLineSteps } from "../../game-review/review-utils";
import { FigurineSan } from "../EngineLines";
import { moveNumberBefore } from "./engine-tabs";

/** Where the moves start, and what picking one does. */
export type LineStart = { fen: string; nodeId: string; onGoToLine?: GoToLine };

/** One move: its SAN as a figurine, hovered on the board, picked as the line up to it. */
function LineMove({
  start,
  san,
  uci,
  before,
  line,
  strong
}: {
  start: LineStart;
  san: string;
  uci: string;
  /** The position the move is played in. */
  before: string;
  /** The line up to and with this move, from `start`. */
  line: readonly string[];
  strong: boolean;
}) {
  const className = strong ? "font-semibold text-fg" : undefined;
  const { onGoToLine } = start;
  if (!onGoToLine)
    return (
      <span className={className}>
        <FigurineSan san={san} />
      </span>
    );
  return (
    <MoveLink
      san={san}
      nativeTitle={false}
      preview={{ kind: "move", fen: before, uci }}
      className={`relative hover:text-accent ${className ?? "text-current"}`}
      onActivate={() => onGoToLine({ startNodeId: start.nodeId, moves: [...line] })}
    >
      <FigurineSan san={san} />
    </MoveLink>
  );
}

/** The most moves of a line shown (it is cut to the row's width anyway). */
const LINE_MOVES = 12;

export function LineMoves({ start, ucis }: { start: LineStart; ucis: readonly string[] }) {
  const steps = useMemo(
    () => uciLineSteps(start.fen, ucis.slice(0, LINE_MOVES)),
    [start.fen, ucis]
  );
  if (!steps.length) return <span className="text-fg-subtle">–</span>;
  const sans = steps.map((step) => step.san);
  return (
    <span className="block min-w-0 truncate text-fg-secondary">
      {steps.map((step, index) => {
        const number = moveNumberBefore(start.fen, index);
        return (
          <Fragment key={`${index}-${step.san}`}>
            {index ? " " : null}
            <span className={number ? "whitespace-nowrap" : undefined}>
              {number ? <span className="text-fg-subtle tabular-nums">{number} </span> : null}
              <LineMove
                start={start}
                san={step.san}
                uci={step.uci}
                before={index ? steps[index - 1].fenAfter : start.fen}
                line={sans.slice(0, index + 1)}
                strong={index === 0}
              />
            </span>
          </Fragment>
        );
      })}
    </span>
  );
}

/** Maia's likeliest move (bold, numbered), then the next ones with their chances. */
export function LikelyMoves({
  start,
  moves
}: {
  start: LineStart;
  moves: readonly { uci: string; prob: number }[];
}) {
  const steps = moves.flatMap((move) => {
    const step = uciLineSteps(start.fen, [move.uci]).at(0);
    return step ? [{ ...step, prob: move.prob }] : [];
  });
  if (!steps.length) return <span className="text-fg-subtle">–</span>;
  return (
    <span className="block min-w-0 truncate text-fg-secondary">
      {steps.map((step, index) => (
        <Fragment key={step.uci}>
          {index ? (
            <span className="text-fg-subtle"> · {Math.round(step.prob * 100)}% </span>
          ) : null}
          {index ? null : (
            <span className="text-fg-subtle tabular-nums">{moveNumberBefore(start.fen, 0)} </span>
          )}
          <LineMove
            start={start}
            san={step.san}
            uci={step.uci}
            before={start.fen}
            line={[step.san]}
            strong={index === 0}
          />
        </Fragment>
      ))}
    </span>
  );
}
