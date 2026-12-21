import { useCallback, useEffect, useRef } from "react";
import type confetti from "canvas-confetti";

/** The confetti's colours: the theme's solids, White's colour and the mistake mark's orange. */
const PALETTE = [
  "--color-accent-solid",
  "--color-success-solid",
  "--color-warn-solid",
  "--color-side-white",
  "--color-mark-poor"
] as const;

/**
 * A CSS colour as "#rrggbb", which is all canvas-confetti reads (the tokens are `oklch()`): painted
 * on a 1×1 canvas and read back. Null when there is no canvas or no colour.
 */
function toHex(color: string, context: CanvasRenderingContext2D | null): string | null {
  if (!color || !context) return null;
  context.clearRect(0, 0, 1, 1);
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/** The confetti library, loaded on the first burst: a win or a solve is rare, startup is not. */
let confettiModule: Promise<typeof confetti> | null = null;
const loadConfetti = () =>
  (confettiModule ??= import("canvas-confetti").then((module) => module.default));

/**
 * A short confetti burst from the board, for a win or a solved puzzle. It draws on its own
 * full-window canvas (no pointer events, so nothing under it stops working), created on the first
 * burst and removed with the board. Nothing plays for users who prefer reduced motion.
 */
export function useBoardConfetti(): (board: HTMLElement | null, size: "game" | "puzzle") => void {
  const instance = useRef<{ fire: confetti.CreateTypes; canvas: HTMLCanvasElement } | null>(null);
  // Set on unmount: a burst whose library arrives after the board is gone draws nothing.
  const disposed = useRef(false);

  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
      instance.current?.fire.reset();
      instance.current?.canvas.remove();
      instance.current = null;
    };
  }, []);

  return useCallback((board, size) => {
    if (!board) return;
    const rect = board.getBoundingClientRect();
    if (!rect.width || !window.innerWidth || !window.innerHeight) return;
    const styles = getComputedStyle(document.documentElement);
    const swatch = document.createElement("canvas");
    swatch.width = swatch.height = 1;
    const context = swatch.getContext("2d", { willReadFrequently: true });
    // A token that can't be read is left out; with none, confetti uses its own colours.
    const colors = PALETTE.flatMap(
      (token) => toHex(styles.getPropertyValue(token).trim(), context) ?? []
    );
    const burst = {
      particleCount: size === "puzzle" ? 60 : 110,
      spread: size === "puzzle" ? 60 : 75,
      startVelocity: Math.min(48, Math.max(24, rect.width / 15)),
      gravity: 1.1,
      ticks: 220,
      scalar: 0.9,
      ...(colors.length > 0 && { colors }),
      // From the board's centre, a little below it, so the pieces rise over the board and fall
      // past it. A bigger board gets a stronger throw so the burst stays in proportion.
      origin: {
        x: (rect.left + rect.width / 2) / window.innerWidth,
        y: (rect.top + rect.height * 0.6) / window.innerHeight
      },
      disableForReducedMotion: true
    };
    loadConfetti()
      .then((library) => {
        if (disposed.current) return;
        instance.current ??= createInstance(library);
        void instance.current.fire(burst);
      })
      // A celebration that can't load is skipped: the game or puzzle goes on as it is.
      .catch(() => undefined);
  }, []);
}

/** Confetti's own full-window canvas, over the app without catching pointer events. */
function createInstance(library: typeof confetti) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: "60"
  });
  document.body.appendChild(canvas);
  return { canvas, fire: library.create(canvas, { resize: true, disableForReducedMotion: true }) };
}
