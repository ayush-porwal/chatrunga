import type { ReactNode } from "react";
import { CornerUpLeft, GitBranch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/utils";
import {
  unpinBoardPreview,
  useBoardPreview,
  useIsPinned,
  useShownPin,
  type BoardPreview
} from "./board-preview";
import type { MoveNavigationTarget } from "./commentary-moves";

export type GoToLine = (target: MoveNavigationTarget) => void;

/**
 * An inline move. With `onActivate`, it jumps the board, move tree and graph to its position; with
 * `pin` instead (the commentary's moves), a click plays the move on the board only (`pin`, the
 * position after it), until it is clicked again. With `preview`, the pointer resting on it (or
 * keyboard focus) shows the move on the analysis board for a moment.
 */
export function MoveLink({
  san,
  children,
  onActivate,
  pin = null,
  className,
  nativeTitle = true,
  label,
  preview = null
}: {
  san: string;
  children?: ReactNode;
  onActivate?: () => void;
  /** The move played, pinned on the board by a click (when there is no `onActivate`). */
  pin?: BoardPreview | null;
  className?: string;
  /** What activating it does, for assistive tech (default: going to the move's position). */
  label?: string;
  /** The browser's "Go to …" hint; off where the position itself shows on hover (engine lines). */
  nativeTitle?: boolean;
  /** The move on the position before it, shown on the board while hovered or focused. */
  preview?: BoardPreview | null;
}) {
  const { handlers: previewHandlers, end, pin: pinOnBoard } = useBoardPreview(preview);
  const pinned = useIsPinned(onActivate ? null : pin);
  const showsOnBoard = !onActivate && pin !== null;
  const hint = showsOnBoard ? `Show ${san} on the board` : `Go to ${san}`;
  return (
    <button
      type="button"
      aria-label={label ?? (showsOnBoard ? hint : `Go to ${san} position`)}
      aria-pressed={showsOnBoard ? pinned : undefined}
      title={nativeTitle ? hint : undefined}
      {...previewHandlers}
      onClick={() => {
        if (onActivate) {
          // The board goes where the move leads: the preview of where it starts ends first.
          end();
          onActivate();
        } else if (pin) pinOnBoard(pin);
      }}
      className={cn(
        // The tint and underline fade in; the padding is paid back by the negative margin so the
        // prose never shifts on hover.
        "-mx-[2px] cursor-pointer rounded-[3px] px-[2px] text-accent underline decoration-transparent decoration-1 underline-offset-[3px] outline-none",
        "transition-[background-color,text-decoration-color,color] duration-micro ease-standard",
        "hover:bg-accent-soft hover:decoration-current aria-pressed:bg-accent-soft aria-pressed:decoration-current focus-visible:bg-accent-soft focus-visible:decoration-current focus-visible:ring-2 focus-visible:ring-accent",
        className
      )}
    >
      {children ?? san}
    </button>
  );
}

/**
 * "Showing 35. Ra5 on the board" with Back to the game, under the commentary while a move clicked
 * in it shows on the board (none otherwise): Back to the game puts the board back.
 */
export function PinnedMoveNote() {
  const pin = useShownPin();
  if (!pin) return null;
  return (
    <div className="flex min-w-0 items-center gap-2 text-xs text-fg-muted">
      <span className="min-w-0 flex-1 truncate">
        Showing <span className="font-mono text-fg">{pin.label}</span> on the board
      </span>
      <Button variant="ghost" size="xs" onClick={unpinBoardPreview}>
        <CornerUpLeft />
        Back to the game
      </Button>
    </div>
  );
}

/** The info band's subject: a variation of the game, or a scratch line (`scratch`: never saved). */
export type VariationAnchor = { label: string; scratch?: boolean; onBack: () => void };

/**
 * "Exploring a variation from 6… ♘f6" (a scratch line: "Trying moves from 6… ♘f6 · not saved") with
 * Back to game, as an info band: shown while the board is off the reviewed line (the panel then
 * shows the move the line leaves the game from).
 */
export function VariationAnchorNote({ label, scratch = false, onBack }: VariationAnchor) {
  return (
    <Notice
      tone="info"
      icon={<GitBranch />}
      className="items-center"
      action={
        <Button variant="ghost" size="xs" onClick={onBack}>
          <CornerUpLeft />
          Back to game
        </Button>
      }
    >
      {scratch ? "Trying moves from " : "Exploring a variation from "}
      <span className="font-mono text-fg">{label}</span>
      {scratch ? " · not saved" : null}
    </Notice>
  );
}
