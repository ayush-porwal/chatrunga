import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode
} from "react";
import { Check, Trash2 } from "lucide-react";
import { annotationLabel } from "@chaturanga/shared/chess/move-assessment";
import { formatMoveEval } from "../game-review/review-score";
import type {
  GameOpening,
  MoveAnnotation,
  MoveReview,
  ReviewCommentary
} from "@chaturanga/shared/types/engine";
import type { Color, MoveNode } from "@chaturanga/shared/types/chess";
import { buildTreeModel, type VariationRow } from "./move-tree-model";
import {
  bareSan,
  hasBestLine,
  lineUnfolded,
  mainlineItems,
  sanPiece,
  setAllLineFolds,
  toggleLineFold,
  type LineFolds
} from "./move-list-model";
import { loadShowAllLines, saveShowAllLines } from "./move-list-prefs";
import { BestLineRow, type BrowseLine } from "./BestLineRow";
import { keepFocusOnPress } from "./LineRow";
import { MoveFlagGlyph, VariationLineRow } from "./VariationLineRow";
import type { BestLineCursor } from "./best-line-cursor";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { annotationTone } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { Figurine } from "../board/Figurine";
import { MoveMarkDisc } from "../board/MoveMarkDisc";
import { useBoardAppearance } from "../board/useBoardAppearance";
import { isRapidNavigation, usePrefersReducedMotion } from "../board/board-motion";

const ROOT_ID = "root";

/** Number · White's move · Black's move: two equal blocks, each holding its move's eval. */
const ROW_GRID = "grid-cols-[1.625rem_minmax(0,1fr)_minmax(0,1fr)]";

type TreeViewProps = {
  nodes: readonly MoveNode[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  /** Review data by node: each move's mark and eval, and the BEST line under a marked error. */
  reviews?: ReadonlyMap<string, MoveReview>;
  commentaryByNodeId?: ReadonlyMap<string, ReviewCommentary>;
  showCommentaryState?: boolean;
  onDeleteLine?: (nodeId: string) => void;
  /** A variation row's action: moves that variation up (see its owner). */
  onPromoteVariation?: (nodeId: string) => void;
  /** The game's opening: its row follows the last book move. */
  opening?: GameOpening | null;
  /** Shows a BEST line's move on the board (not added to the game). Unset, the lines only show. */
  onBrowseLine?: BrowseLine;
  /** The BEST line on the board, if any: its move is the current one, not the game's. */
  activeBestLine?: BestLineCursor | null;
  /** The way the BEST lines' preview boards face (the board's orientation). */
  orientation?: Color;
  /**
   * Game review's scratch line (see ScratchLineRow): its row, drawn with the list's column template,
   * under the pair of the main-line move `afterNodeId` ("root": first of all).
   */
  scratchRow?: ExtraLineRow;
  emptyLabel?: ReactNode;
  className?: string;
  ariaLabel?: string;
  /**
   * Moves standing for collapsed branches (node id → moves hidden behind it): drawn in their line
   * as "… N more moves", which calls `onExpandRow` instead of selecting a move.
   */
  collapsedRows?: ReadonlyMap<string, number>;
  onExpandRow?: (nodeId: string) => void;
  /** Each move's comment under the row holding it (Study). */
  showComments?: boolean;
  /** Controls drawn on the selected move, always visible (Study's move menu). */
  selectedActions?: ReactNode;
  /** A move was right-clicked (it is selected first): open its actions. */
  onMoveContextMenu?: (nodeId: string) => void;
  /** A class for a move's SAN by node id (Study: the kind of move), unless it carries a mark. */
  moveTones?: ReadonlyMap<string, string>;
  /**
   * Moves flagged with a warning (Study: the repertoire health check), by node id: what the flag
   * says. A move without a mark draws a small warning glyph; the text is its tooltip.
   */
  moveFlags?: ReadonlyMap<string, string>;
  /**
   * With `showComments`: each move that starts a book page (`[%page N]`, a repertoire imported
   * from a book) gets a chip with the page's label, which opens it.
   */
  bookPages?: BookPageLinks;
};

/** A line row of the caller's under a main-line pair: `render` draws it with the list's columns. */
export type ExtraLineRow = { afterNodeId: string; render: (gridClassName: string) => ReactNode };

/** How book page chips read (`label`: "p. 41", `title`: the PDF page) and what they open. */
export type BookPageLinks = {
  label: (page: number) => { text: string; title: string };
  onOpen: (nodeId: string, page: number) => void;
};

/**
 * The move list, the one every board page lists its moves with (Game review, Analyze, the game
 * board, Study): two moves to a row, each with its mark's disc, its piece in the board's own set
 * and its SAN (coloured by its mark), and its eval when there is review data. The opening's row
 * follows the last book move; a marked error's BEST line unfolds under it from its disc (or all of
 * them from the header). Each variation is a line row under the pair of the move it was played
 * instead of, after its BEST lines, with the variations inside it nested under it.
 */
export function TreeView({
  nodes,
  selectedNodeId,
  onSelectNode,
  reviews,
  commentaryByNodeId,
  showCommentaryState = false,
  onDeleteLine,
  onPromoteVariation,
  opening = null,
  onBrowseLine,
  activeBestLine = null,
  orientation = "white",
  scratchRow,
  emptyLabel = "No moves yet.",
  className,
  ariaLabel = "Move tree",
  collapsedRows,
  onExpandRow,
  showComments = false,
  selectedActions,
  onMoveContextMenu,
  moveTones,
  moveFlags,
  bookPages
}: TreeViewProps) {
  const model = useMemo(() => buildTreeModel(nodes, ROOT_ID), [nodes]);
  const listRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const { pieceClassName } = useBoardAppearance();
  const listId = useId();
  const showScores = Boolean(reviews?.size);

  const { folds, toggleFold, setAllFolds } = useLineFolds(activeBestLine?.markedNodeId ?? null);
  const hasLines = useMemo(
    () => (reviews ? [...reviews.values()].some((review) => hasBestLine(review)) : false),
    [reviews]
  );
  // The last book move's node: the opening's row follows it.
  const bookEndNodeId = useMemo(() => {
    if (!opening || !reviews) return null;
    for (const review of reviews.values())
      if (review.ply === opening.bookEndPly) return review.nodeId;
    return null;
  }, [opening, reviews]);
  const bestLineId = (nodeId: string) => `${listId}-best-${nodeId}`;
  const showsBestLine = (node: MoveNode) =>
    lineUnfolded(folds, node.id) && hasBestLine(reviews?.get(node.id));

  // Keep the current move in view inside the list only (never scrolls the page or the panel),
  // clear of the sticky header; glides for single steps, jumps while scrubbing.
  useEffect(() => {
    const list = listRef.current;
    if (!selectedNodeId || !list) return;
    // The start (First / Home) has no row of its own: the list goes back to its top.
    if (selectedNodeId === ROOT_ID) {
      list.scrollTo({ top: 0, behavior: reducedMotion || isRapidNavigation() ? "auto" : "smooth" });
      return;
    }
    const active = list.querySelector<HTMLElement>(
      `[data-tree-node-id="${CSS.escape(selectedNodeId)}"]`
    );
    if (!active) return;
    const listBox = list.getBoundingClientRect();
    const box = active.getBoundingClientRect();
    const top = listBox.top + (headerRef.current?.offsetHeight ?? 0) + SCROLL_MARGIN;
    const bottom = listBox.bottom - SCROLL_MARGIN;
    let delta = 0;
    if (box.top < top) delta = box.top - top;
    else if (box.bottom > bottom) delta = box.bottom - bottom;
    if (!delta) return;
    const smooth =
      !reducedMotion && !isRapidNavigation() && Math.abs(delta) < list.clientHeight * 2;
    list.scrollTo({ top: list.scrollTop + delta, behavior: smooth ? "smooth" : "auto" });
  }, [selectedNodeId, model, reducedMotion]);

  if (!model.mainline.length) {
    return <EmptyState compact title={emptyLabel} />;
  }

  const bestLine = (node: MoveNode) => {
    const review = reviews?.get(node.id);
    if (!hasBestLine(review)) return null;
    return (
      <BestLineRow
        key={`best-${node.id}`}
        id={bestLineId(node.id)}
        node={node}
        review={review}
        gridClassName={ROW_GRID}
        orientation={orientation}
        currentIndex={activeBestLine?.markedNodeId === node.id ? activeBestLine.index : null}
        onBrowse={onBrowseLine}
      />
    );
  };

  const cellProps = (node: MoveNode) => {
    const review = reviews?.get(node.id);
    const foldable = hasBestLine(review);
    // While a BEST line is on the board, its move is the current one, not the error's.
    const selected = selectedNodeId === node.id && !activeBestLine;
    return {
      node,
      selected,
      actions: selected ? selectedActions : undefined,
      tone: moveTones?.get(node.id),
      flag: moveFlags?.get(node.id),
      onContextMenu: onMoveContextMenu,
      review,
      commentary: commentaryByNodeId?.get(node.id),
      showScores,
      showCommentaryState,
      onSelectNode,
      onDeleteLine,
      lineUnfolded: foldable ? lineUnfolded(folds, node.id) : undefined,
      lineId: foldable ? bestLineId(node.id) : undefined,
      onToggleLine: foldable ? toggleFold : undefined
    };
  };

  // The current move, for the variation row holding it (other rows skip re-rendering).
  const currentIn = (row: VariationRow) =>
    !activeBestLine && row.moves.some((move) => move.node.id === selectedNodeId)
      ? selectedNodeId
      : null;

  const cell = (node: MoveNode | undefined) =>
    node ? <MoveCell {...cellProps(node)} /> : <span aria-hidden="true" />;

  const items = mainlineItems(model, {
    bookEndNodeId,
    showsBestLine,
    scratchAfterNodeId: scratchRow?.afterNodeId,
    showComments,
    bookPages: Boolean(bookPages)
  });

  return (
    <div
      ref={listRef}
      className={cn("scroll-area min-h-0 overflow-y-auto", className)}
      role="tree"
      aria-label={ariaLabel}
    >
      <div
        ref={headerRef}
        className={cn(
          "sticky top-0 z-10 mb-1 grid items-center gap-x-1 border-b border-line-subtle bg-surface py-1.5 text-xs text-fg-muted",
          ROW_GRID
        )}
      >
        <span className="text-center">#</span>
        <span className="px-1.5">White</span>
        <span className="flex min-w-0 items-center justify-between gap-2 pl-1.5">
          <span className="truncate">Black</span>
          {hasLines ? (
            <button
              type="button"
              aria-pressed={folds.showAll}
              className="shrink-0 cursor-pointer rounded-sm text-2xs whitespace-nowrap text-fg-subtle outline-none transition-colors duration-micro ease-standard hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
              onClick={() => setAllFolds(!folds.showAll)}
            >
              {folds.showAll ? "Hide all lines" : "Show all lines"}
            </button>
          ) : null}
        </span>
      </div>
      {/* The board's piece set, so every move's piece is the board's own. */}
      <div
        className={cn("cg-wrap grid gap-0.5", pieceClassName)}
        // Unlayered `.cg-wrap` rules (display: block, board.css inline-size containment) would lay this out.
        style={{ display: "grid", containerType: "normal" }}
      >
        {items.map((item) => {
          switch (item.kind) {
            case "moves":
              return (
                <div
                  key={`main-${item.number}-${item.white?.id ?? "empty"}-${item.black?.id ?? "empty"}`}
                  className={cn("grid min-h-8 items-center gap-x-1", ROW_GRID)}
                  role="row"
                  aria-level={1}
                >
                  <span className="font-mono text-xs text-fg-subtle tabular-nums">
                    {item.number}
                  </span>
                  {cell(item.white)}
                  {cell(item.black)}
                </div>
              );
            case "opening":
              return opening ? (
                <OpeningRow
                  key={`opening-${item.afterNodeId}`}
                  opening={opening}
                  gridClassName={ROW_GRID}
                />
              ) : null;
            case "best":
              return bestLine(item.node);
            case "scratch":
              return scratchRow ? (
                <Fragment key="scratch">{scratchRow.render(ROW_GRID)}</Fragment>
              ) : null;
            case "variation":
              return (
                <VariationLineRow
                  key={`variation-${item.row.id}`}
                  row={item.row}
                  gridClassName={ROW_GRID}
                  currentNodeId={currentIn(item.row)}
                  currentActions={currentIn(item.row) ? selectedActions : undefined}
                  moveTones={moveTones}
                  moveFlags={moveFlags}
                  onMoveContextMenu={onMoveContextMenu}
                  reviews={reviews}
                  collapsedRows={collapsedRows}
                  onSelectNode={onSelectNode}
                  onDeleteLine={onDeleteLine}
                  onPromoteVariation={onPromoteVariation}
                  onExpandRow={onExpandRow}
                />
              );
            case "comment":
              return (
                <CommentRow
                  key={`comment-${item.node.id}`}
                  text={item.text}
                  move={item.move}
                  depth={item.depth}
                  page={
                    item.page !== null && bookPages ? (
                      <BookPageChip nodeId={item.node.id} page={item.page} links={bookPages} />
                    ) : null
                  }
                />
              );
          }
        })}
      </div>
    </div>
  );
}

/** Room kept between the current move and the list's edges when scrolling it into view. */
const SCROLL_MARGIN = 8;

/** "📖 A28 English Opening: Four Knights System … book ends", after the last book move. */
function OpeningRow({ opening, gridClassName }: { opening: GameOpening; gridClassName: string }) {
  return (
    <div className={cn("grid", gridClassName)}>
      <p
        className="col-[2/-1] mb-1.5 flex min-w-0 items-center gap-2 rounded-md bg-mark-neutral/30 px-2.5 py-1.5 text-[0.8125rem] leading-[1.3] text-fg-secondary"
        aria-label={`${opening.eco} ${opening.name}: book ends`}
      >
        <MoveMarkDisc annotation="book" decorative />
        <span className="min-w-0 truncate" title={`${opening.eco} ${opening.name}`}>
          <b className="mr-1 font-mono text-xs font-semibold text-mark-neutral-text">
            {opening.eco}
          </b>
          {opening.name}
        </span>
        <span className="ml-auto shrink-0 font-mono text-[0.6875rem] whitespace-nowrap text-fg-subtle">
          book ends
        </span>
      </p>
    </div>
  );
}

/** Comments indent as their variation rows do (LineRow), up to as many levels. */
const MAX_COMMENT_INDENT = 4;

/**
 * A move's comment under its row, in the secondary text (named by its move where needed), after
 * the chip of the book page the move starts, if any.
 */
function CommentRow({
  text,
  move,
  depth,
  page
}: {
  text: string | null;
  move: string | null;
  depth: number;
  page: ReactNode;
}) {
  const indent = Math.min(depth, MAX_COMMENT_INDENT) * 0.875;
  return (
    <div className={cn("grid", ROW_GRID)}>
      <p
        className="col-[2/-1] mb-1 min-w-0 px-1.5 text-xs leading-relaxed whitespace-pre-line break-words text-fg-muted"
        style={indent ? { marginInlineStart: `${indent}rem` } : undefined}
      >
        {move ? <span className="mr-1.5 font-mono text-fg-subtle">{move}</span> : null}
        {page}
        {text}
      </p>
    </div>
  );
}

/** "p. 41": the book page a move starts; selects the move and shows the page. */
function BookPageChip({
  nodeId,
  page,
  links
}: {
  nodeId: string;
  page: number;
  links: BookPageLinks;
}) {
  const { text, title } = links.label(page);
  return (
    <button
      type="button"
      title={title}
      aria-label={`Show ${text} of the book`}
      className="mr-1.5 inline-flex h-4.5 cursor-pointer items-center rounded-full border border-line px-1.5 align-[1px] font-mono text-2xs text-fg-subtle outline-none transition-colors duration-micro ease-standard hover:border-line-strong hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
      onClick={() => links.onOpen(nodeId, page)}
    >
      {text}
    </button>
  );
}

type MoveCellProps = {
  node: MoveNode;
  selected: boolean;
  /** Drawn at the end of the selected move, always visible (`selectedActions`). */
  actions?: ReactNode;
  /** The SAN's class when the move carries no mark (`moveTones`). */
  tone?: string;
  /**
   * A warning on the move (`moveFlags`): a glyph in the mark's slot (a mark's disc covers it), the
   * text its tooltip.
   */
  flag?: string;
  onContextMenu?: (nodeId: string) => void;
  review?: MoveReview;
  commentary?: ReviewCommentary;
  showScores: boolean;
  showCommentaryState: boolean;
  onSelectNode: (nodeId: string) => void;
  onDeleteLine?: (nodeId: string) => void;
  /** A marked error with a BEST line: whether it is unfolded (undefined: the move has none). */
  lineUnfolded?: boolean;
  /** The BEST row's element id, which the disc unfolds. */
  lineId?: string;
  onToggleLine?: (nodeId: string) => void;
};

/**
 * One move: a fixed slot for its mark's disc (a marked error's disc folds its BEST line), a fixed
 * slot for its piece in the board's set (a pawn for pawn moves, the king for castling), then the
 * SAN without its piece letter, coloured by the mark. Its eval follows in its own column.
 */
const MoveCell = memo(function MoveCell({
  node,
  selected,
  actions,
  tone,
  flag,
  onContextMenu,
  review,
  commentary,
  showScores,
  showCommentaryState,
  onSelectNode,
  onDeleteLine,
  lineUnfolded,
  lineId,
  onToggleLine
}: MoveCellProps) {
  const annotation = review?.assessment?.annotation ?? null;
  const openActions = onContextMenu
    ? (event: MouseEvent) => {
        event.preventDefault();
        onSelectNode(node.id);
        onContextMenu(node.id);
      }
    : undefined;

  return (
    <div
      className={cn(
        "group relative min-w-0 rounded-[0.3125rem] transition-colors duration-micro ease-standard",
        selected ? "bg-accent-soft" : "hover:bg-control"
      )}
      data-move-cell={node.id}
    >
      <button
        type="button"
        data-tree-node-id={node.id}
        aria-current={selected ? "step" : undefined}
        // Named by its SAN (the piece is drawn, not written); the mark has its own name beside it.
        aria-label={node.san ?? "–"}
        className={cn(
          "flex h-8 w-full min-w-0 items-center gap-[0.4375rem] rounded-[0.3125rem] px-1.5 text-left text-[0.90625rem] font-medium tracking-[0.01em] outline-none",
          "focus-visible:ring-2 focus-visible:ring-accent",
          moveTextClass(annotation, selected, tone),
          actions ? "pr-8" : null
        )}
        title={moveTitle(node, review, flag)}
        onMouseDown={keepFocusOnPress}
        onClick={() => onSelectNode(node.id)}
        onContextMenu={openActions}
      >
        {/* The mark's slot: its disc sits over it (beside the button, so it can be its own control);
            a flagged move without a mark shows its warning there. */}
        <span aria-hidden className="flex w-[1.125rem] shrink-0 justify-center">
          <MoveFlagGlyph flag={flag} />
        </span>
        <MoveSan san={node.san} />
        <MoveCellEnd
          commentaryReady={showCommentaryState && Boolean(commentary)}
          selected={selected}
          showScores={showScores}
          review={review}
        />
      </button>
      {annotation ? (
        <MoveCellMark
          annotation={annotation}
          nodeId={node.id}
          lineUnfolded={lineUnfolded}
          lineId={lineId}
          onToggleLine={onToggleLine}
        />
      ) : null}
      {actions ? (
        <span className="absolute right-0.5 top-1/2 flex -translate-y-1/2">{actions}</span>
      ) : selected && onDeleteLine ? (
        <IconButton
          label={`Delete line from ${node.san ?? "selected move"}`}
          icon={<Trash2 />}
          variant="ghost-destructive"
          size="icon-xs"
          tooltipSide="left"
          className="absolute right-0.5 top-1/2 -translate-y-1/2 bg-accent-soft opacity-0 hover:bg-danger-soft group-hover:opacity-100 focus-visible:opacity-100"
          onClick={(event) => {
            event.stopPropagation();
            onDeleteLine(node.id);
          }}
        />
      ) : null}
    </div>
  );
});

/**
 * The BEST lines folded or unfolded (all of them as last left, then one by one), and the line the
 * board browses (`browsedLine`, its error's node), which unfolds as its disc would: ↑ ↓ switch to
 * folded ones too.
 */
function useLineFolds(browsedLine: string | null) {
  const [folds, setFolds] = useState<LineFolds>(() => setAllLineFolds(loadShowAllLines()));
  const toggleFold = useCallback(
    (nodeId: string) => setFolds((current) => toggleLineFold(current, nodeId)),
    []
  );
  const [unfoldedFor, setUnfoldedFor] = useState<string | null>(null);
  if (browsedLine !== unfoldedFor) {
    setUnfoldedFor(browsedLine);
    if (browsedLine && !lineUnfolded(folds, browsedLine))
      setFolds(toggleLineFold(folds, browsedLine));
  }
  const setAllFolds = (showAll: boolean) => {
    saveShowAllLines(showAll);
    setFolds(setAllLineFolds(showAll));
  };
  return { folds, toggleFold, setAllFolds };
}

/** The move's end: a check once its commentary is written (where shown), and its eval column. */
function MoveCellEnd({
  commentaryReady,
  selected,
  showScores,
  review
}: {
  commentaryReady: boolean;
  selected: boolean;
  showScores: boolean;
  review: MoveReview | undefined;
}) {
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1.5">
      {commentaryReady ? (
        <Check
          aria-label="Commentary ready"
          className={cn("size-3 shrink-0", selected ? "text-fg" : "text-accent")}
        />
      ) : null}
      {/* Its eval, right-aligned inside the move's block (a fixed width keeps rows aligned). */}
      {showScores ? (
        <span className="w-[2.5rem] text-right font-mono text-[0.71875rem] font-normal tracking-normal text-fg-subtle tabular-nums">
          {review ? formatMoveEval(review) : null}
        </span>
      ) : null}
    </span>
  );
}

/** The move's tooltip: its mark and eval once reviewed, else its warning (`flag`) or its SAN. */
function moveTitle(node: MoveNode, review: MoveReview | undefined, flag?: string): string {
  if (!review) return flag ?? node.san ?? "Move";
  const annotation = review.assessment?.annotation ?? null;
  return `${annotation ? `${annotationLabel(annotation)} · ` : ""}${formatMoveEval(review)}`;
}

/** The SAN's colour: its mark's, else the current move's stronger text, else its `tone`. */
function moveTextClass(
  annotation: MoveAnnotation | null,
  selected: boolean,
  tone: string | undefined
): string {
  const text = annotation
    ? annotationTone[annotation].text
    : selected
      ? "text-fg"
      : (tone ?? "text-fg-secondary");
  return cn(text, selected && "font-semibold");
}

/**
 * A fixed slot for the piece in the board's set (a pawn for pawn moves, the king for castling),
 * then the SAN without its piece letter.
 */
function MoveSan({ san }: { san: string | null | undefined }) {
  return (
    <span className="flex min-w-0 items-center">
      {san ? (
        <span className="inline-flex w-[1.3em] shrink-0 justify-center">
          <Figurine role={sanPiece(san)} className="m-0" />
        </span>
      ) : null}
      <span className="truncate">{san ? bareSan(san) : (san ?? "–")}</span>
    </span>
  );
}

/** The mark's disc over its slot; a marked error's disc folds its BEST line (`lineId`). */
function MoveCellMark({
  annotation,
  nodeId,
  lineUnfolded,
  lineId,
  onToggleLine
}: {
  annotation: MoveAnnotation;
  nodeId: string;
  lineUnfolded: boolean | undefined;
  lineId: string | undefined;
  onToggleLine: ((nodeId: string) => void) | undefined;
}) {
  const foldable = lineUnfolded !== undefined && Boolean(onToggleLine);
  return (
    <span className="pointer-events-none absolute top-1/2 left-1.5 flex -translate-y-1/2">
      {foldable ? (
        <button
          type="button"
          aria-expanded={lineUnfolded}
          aria-controls={lineUnfolded ? lineId : undefined}
          aria-label={`${annotationLabel(annotation)}: ${lineUnfolded ? "hide" : "show"} the best line`}
          title={`${annotationLabel(annotation)} · ${lineUnfolded ? "hide" : "show"} the best line`}
          className="pointer-events-auto flex cursor-pointer rounded-full outline-none transition-transform duration-micro ease-standard hover:scale-110 focus-visible:ring-2 focus-visible:ring-accent"
          onMouseDown={keepFocusOnPress}
          onClick={() => onToggleLine?.(nodeId)}
        >
          <MoveMarkDisc annotation={annotation} decorative />
        </button>
      ) : (
        <MoveMarkDisc annotation={annotation} />
      )}
    </span>
  );
}
