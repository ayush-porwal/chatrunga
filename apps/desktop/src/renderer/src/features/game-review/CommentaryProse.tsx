import { Fragment, useMemo, type ReactNode } from "react";
import type { Square } from "@chaturanga/shared/types/chess";
import { useBoardPreview, type BoardFile, type BoardPreview } from "./board-preview";
import {
  bareSquareOf,
  referencePositions,
  resolveCommentaryMoves,
  tokenizeCommentary,
  type CommentaryMoveContext,
  type CommentarySegment
} from "./commentary-moves";
import { MoveLink } from "./MoveLinks";

const NO_LINKS: ReturnType<typeof resolveCommentaryMoves> = new Map();
const NO_POSITIONS: ReadonlyMap<number, string> = new Map();

type ResolvedMoves = ReturnType<typeof resolveCommentaryMoves>;

/**
 * Resolved links per (context, prose): revisiting a move — or the panel remounting for it — reuses
 * the result instead of replaying every candidate line again.
 */
const resolvedCache = new WeakMap<CommentaryMoveContext, Map<string, ResolvedMoves>>();

function resolveCached(
  prose: string,
  segments: readonly CommentarySegment[],
  context: CommentaryMoveContext
): ResolvedMoves {
  let byProse = resolvedCache.get(context);
  if (!byProse) {
    byProse = new Map();
    resolvedCache.set(context, byProse);
  }
  let resolved = byProse.get(prose);
  if (!resolved) {
    resolved = resolveCommentaryMoves(segments, context);
    byProse.set(prose, resolved);
  }
  return resolved;
}

/** A square or file the prose names, in the square tone, showing `preview` while hovered or focused. */
function BoardRef({
  preview,
  children,
  ...data
}: {
  preview: BoardPreview;
  children: ReactNode;
  "data-square-ref"?: string;
  "data-file-ref"?: string;
}) {
  const { handlers } = useBoardPreview(preview);
  return (
    <span
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focus shows it on the board, as the pointer resting on it does
      tabIndex={0}
      {...data}
      className="-mx-[2px] rounded-[3px] px-[2px] text-accent underline decoration-accent-line decoration-dotted underline-offset-[3px] outline-none transition-colors duration-micro ease-standard hover:bg-accent-soft focus-visible:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent"
      {...handlers}
    >
      {children}
    </span>
  );
}

/**
 * A square the prose names (accent, dotted underline; moves are the solid-underlined links): the
 * pointer resting on it, or keyboard focus, rings the square on the analysis board in the position
 * the text is about (`fen`).
 */
function SquareRef({
  square,
  fen,
  children
}: {
  square: Square;
  fen: string;
  children: ReactNode;
}) {
  const preview = useMemo<BoardPreview>(() => ({ kind: "square", fen, square }), [fen, square]);
  return (
    <BoardRef preview={preview} data-square-ref={square}>
      {children}
    </BoardRef>
  );
}

/** Files the prose names: resting on them draws an arrow along each in the position `fen`. */
function FileRef({
  files,
  fen,
  children
}: {
  files: readonly BoardFile[];
  fen: string;
  children: ReactNode;
}) {
  const key = files.join("");
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for the files (a new array each tokenizing)
  const preview = useMemo<BoardPreview>(() => ({ kind: "file", fen, files }), [fen, key]);
  return (
    <BoardRef preview={preview} data-file-ref={key}>
      {children}
    </BoardRef>
  );
}

/**
 * Commentary prose with every resolvable SAN token rendered as a `MoveLink` (resting on one shows
 * the move on the position before it; a click plays it there, the move tree untouched, until
 * clicked again) and every square or file it names as a reference (resting on one marks it in the
 * position the sentence is about: after the move it last named, else after the commented move).
 */
export function CommentaryProse({
  prose,
  context
}: {
  prose: string;
  context: CommentaryMoveContext | null;
}) {
  const segments = useMemo(() => tokenizeCommentary(prose), [prose]);
  const resolved = useMemo(
    () => (context ? resolveCached(prose, segments, context) : NO_LINKS),
    [context, prose, segments]
  );
  const commentedFenAfter = context?.move.fenAfter ?? null;
  const positions = useMemo(
    () =>
      commentedFenAfter === null
        ? NO_POSITIONS
        : referencePositions(segments, resolved, commentedFenAfter),
    [commentedFenAfter, resolved, segments]
  );
  return (
    <>
      {segments.map((segment, position) => {
        if (segment.kind === "text") return <Fragment key={position}>{segment.text}</Fragment>;
        const target = segment.kind === "move" ? resolved.get(segment.index) : undefined;
        if (target) {
          return (
            <MoveLink
              key={position}
              san={target.san}
              preview={{ kind: "move", fen: target.fenBefore, uci: target.uci }}
              // The line played from its start through this move: the position after it.
              pin={{
                kind: "played",
                fen: target.fenAfter,
                uci: target.uci,
                fenBefore: target.fenBefore,
                label: segment.text
              }}
            >
              {segment.text}
            </MoveLink>
          );
        }
        const fen = positions.get(position);
        if (fen && segment.kind === "file") {
          return (
            <FileRef key={position} files={segment.files} fen={fen}>
              {segment.text}
            </FileRef>
          );
        }
        // A bare square that isn't a move here ("control of d5") is a square too.
        const named =
          segment.kind === "square"
            ? segment.square
            : segment.kind === "move"
              ? bareSquareOf(segment)
              : null;
        if (fen && named) {
          return (
            <SquareRef key={position} square={named} fen={fen}>
              {segment.text}
            </SquareRef>
          );
        }
        return <Fragment key={position}>{segment.text}</Fragment>;
      })}
    </>
  );
}
