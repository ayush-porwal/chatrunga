import { useSyncExternalStore } from "react";
import type { AnimCurrent } from "@lichess-org/chessground/anim";
import type { Api } from "@lichess-org/chessground/api";
import type { Config } from "@lichess-org/chessground/config";
import type { Key } from "@lichess-org/chessground/types";
import { key2pos, pos2key } from "@lichess-org/chessground/util";

/*
 * Board motion: one place for the timings the boards use and the small signals that decide when a
 * position change animates. Durations follow the app's motion tokens (styles/app.css).
 */

/** Piece slide for a single step (a move played, ← / →). */
export const PIECE_MOVE_MS = 180;
/** Highlights (last move, check, legal-move dots) fading in after a step. */
const HIGHLIGHT_FADE_MS = 140;
/** Position changes closer together than this snap instead of sliding (held keys, fast clicks). */
export const RAPID_STEP_MS = 90;
/**
 * Piece slide into, between and out of a commentary preview: slower than a step, so the eye can
 * follow the board while the pointer travels over the text.
 */
const PREVIEW_MOVE_MS = 380;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function reducedMotionQuery(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(REDUCED_MOTION_QUERY)
    : null;
}

export function prefersReducedMotion(): boolean {
  return reducedMotionQuery()?.matches ?? false;
}

function subscribeReducedMotion(onChange: () => void): () => void {
  const query = reducedMotionQuery();
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

/** Live `prefers-reduced-motion: reduce` (updates when the system setting changes). */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
}

let lastRapidNavigationAt = -Infinity;

/** Called by the keyboard shortcuts for auto-repeated steps (a held ← / →). */
export function markRapidNavigation(now = performance.now()): void {
  lastRapidNavigationAt = now;
}

/** True while the user is scrubbing (a key is being held): the board snaps instead of sliding. */
export function isRapidNavigation(now = performance.now()): boolean {
  return now - lastRapidNavigationAt < 160;
}

type TreeLink = { id: string; parentId: string | null };

/**
 * Whether going from `fromId` to `toId` is a single step (one ply forwards or back). Only single
 * steps slide pieces; jumps (Home / End, a distant move, a variation elsewhere) snap so the board
 * never flies half the pieces across at once.
 */
export function isSingleStep(
  moveTree: readonly TreeLink[],
  fromId: string | null,
  toId: string
): boolean {
  if (!fromId || fromId === toId) return false;
  for (const node of moveTree) {
    if (node.id === toId && node.parentId === fromId) return true;
    if (node.id === fromId && node.parentId === toId) return true;
  }
  return false;
}

/**
 * Fades freshly placed highlight squares in (`square.last-move`, `square.check`, ...). Chessground
 * recycles square elements between positions, so a CSS keyframe would only run the first time; the
 * Web Animations API restarts it on the recycled node. Call after the board has redrawn.
 */
export function fadeInSquares(
  wrap: HTMLElement | null,
  selector: string,
  durationMs = HIGHLIGHT_FADE_MS,
  keyframes: Keyframe[] = FADE_IN
): void {
  if (!wrap || prefersReducedMotion()) return;
  for (const square of wrap.querySelectorAll<HTMLElement>(selector)) {
    if (square.style.visibility === "hidden") continue;
    // Restart our own fade only; CSS keyframes on the square (puzzle flashes) keep running.
    for (const animation of square.getAnimations())
      if (!(animation instanceof CSSAnimation)) animation.cancel();
    square.animate(keyframes, { duration: durationMs, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }
}

const FADE_IN: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];

function expandBoard(fen: string): string {
  return (fen.split(" ")[0] ?? "").replace(/\d/g, (digits) => ".".repeat(Number(digits)));
}

/**
 * Whether two positions are one move apart as far as the eye can tell (at most four squares differ:
 * a move, a capture, en passant or castling). Used by boards that only receive a FEN.
 */
export function isOneMoveApart(fromFen: string, toFen: string): boolean {
  const from = expandBoard(fromFen);
  const to = expandBoard(toFen);
  if (!from || from.length !== to.length) return false;
  let differences = 0;
  for (let index = 0; index < from.length; index += 1) {
    if (from[index] !== to[index] && (differences += 1) > 4) return false;
  }
  return differences > 0;
}

/**
 * Points the slide that replaces a running one (`next`, replacing `previous`) from where the
 * pieces are now, mid-slide, instead of from the squares they were heading to: a new preview
 * retargets the running slide, never jumps or queues. A piece still sliding that stays on its
 * square glides the rest of the way. Mutates `next`'s plan.
 */
export function retargetAnimation(
  previous: AnimCurrent | undefined,
  next: AnimCurrent | undefined
): void {
  if (!previous || !next || previous === next) return;
  const leaving = new Set<Key>();
  for (const [key, vector] of next.plan.anims) {
    const [file, rank] = key2pos(key);
    const from = pos2key([file + vector[0], rank + vector[1]]);
    if (!from) continue;
    leaving.add(from);
    const running = previous.plan.anims.get(from);
    if (!running) continue;
    vector[0] += running[2];
    vector[1] += running[3];
    vector[2] = vector[0];
    vector[3] = vector[1];
  }
  for (const [key, running] of previous.plan.anims) {
    if (leaving.has(key) || next.plan.anims.has(key) || next.plan.fadings.has(key)) continue;
    next.plan.anims.set(key, [running[2], running[3], running[2], running[3]]);
  }
}

/**
 * Sets a board's position as a commentary preview begins, switches or ends: a slow slide
 * retargeting one already running, or a snap with `animate` off (the board-animation setting,
 * reduced motion).
 */
export function setPreviewPosition(ground: Api, config: Config, animate: boolean): void {
  const running = ground.state.animation.current;
  if (!animate) ground.state.animation.current = undefined;
  ground.set({ ...config, animation: { enabled: animate, duration: PREVIEW_MOVE_MS } });
  if (animate) retargetAnimation(running, ground.state.animation.current);
}
