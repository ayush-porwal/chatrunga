import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The Staunty pieces as CSS, built from the app's own copies (scripts/piece-svg-sources) at build
 * time: each drawing gets the app's "ladder" fit (king tallest, pawn shortest, one floor), as on the
 * desktop board, and becomes a data URI on `.hero__piece[data-piece=…]`. Only these twelve
 * drawings reach the bundle, not the other sets or their fits.
 */
const sources = join(import.meta.dirname, "../../scripts/piece-svg-sources");
const CODES = ["wK", "wQ", "wR", "wB", "wN", "wP", "bK", "bQ", "bR", "bB", "bN", "bP"] as const;

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null && key in value
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined;
}

function ladderFit(): Record<string, string> {
  const fit: unknown = JSON.parse(readFileSync(join(sources, "fit.json"), "utf8"));
  const boxes = field(field(fit, "ladder"), "staunty");
  const out: Record<string, string> = {};
  for (const code of CODES) {
    const box = field(boxes, code);
    if (typeof box !== "string") throw new Error(`fit.json has no ladder.staunty.${code}`);
    out[code] = box;
  }
  return out;
}

export function stauntyPieceCss(): string {
  const fit = ladderFit();
  return CODES.map((code) => {
    const svg = readFileSync(join(sources, "staunty", `${code}.svg`), "utf8")
      .trim()
      .replace(/\sviewBox="[^"]*"/, ` viewBox="${fit[code]}"`);
    return `.hero__piece[data-piece="${code}"]{background-image:url("data:image/svg+xml,${encodeURIComponent(svg)}")}`;
  }).join("");
}
