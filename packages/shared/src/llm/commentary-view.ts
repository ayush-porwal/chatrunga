import type { ReviewInsightPayload } from "../schemas/review-insight";

/**
 * How the commentary payload is shown to the model: the verdict on the move from its deep search
 * (not the review's quick mark), and clocks in minutes and hours, as a commentator says them.
 */

const ERRORS = ["inaccuracy", "mistake", "blunder"] as const;
const ERROR_VERDICTS = new Set<string>(ERRORS);

/** The deep search's verdict on the move played (absent without the analysis). */
export function deepVerdict(payload: Pick<ReviewInsightPayload, "analysis">): string | undefined {
  return payload.analysis?.moverOptions.find((option) => option.played)?.verdict;
}

/**
 * The payload with its verdict words from the move's deep analysis: when the long search of the
 * move disagrees with the review's quicker mark about an error, the deep verdict wins (the
 * severity and an error mark follow it; a positive mark the deep search calls an error becomes
 * that error, and an error mark it clears becomes no mark). A "miss" stays. The review's own mark
 * on the board is unchanged.
 */
export function withDeepVerdict(payload: ReviewInsightPayload): ReviewInsightPayload {
  const verdict = deepVerdict(payload);
  if (!verdict) return payload;
  const { severity: _severity, ...rest } = payload;
  const error = ERRORS.find((item) => item === verdict);
  if (error) {
    return {
      ...rest,
      severity: error,
      annotation: payload.annotation === "miss" ? "miss" : error
    };
  }
  const annotation =
    payload.annotation && ERROR_VERDICTS.has(payload.annotation) ? null : payload.annotation;
  return { ...rest, annotation };
}

/**
 * A duration as a commentator says it: seconds under a minute, else about so many minutes, else
 * hours and minutes ("45 seconds", "about 8 minutes", "about 1 hour 20 minutes").
 */
export function durationWords(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  if (whole < 60) return `${whole} second${whole === 1 ? "" : "s"}`;
  const minutes = Math.round(whole / 60);
  if (minutes < 60) return `about ${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const hourText = `${hours} hour${hours === 1 ? "" : "s"}`;
  return rest ? `about ${hourText} ${rest} minute${rest === 1 ? "" : "s"}` : `about ${hourText}`;
}

/** The clock facts in words (the payload keeps seconds). */
function clockWords(clock: ReviewInsightPayload["clock"]) {
  if (!clock) return undefined;
  const words = (value: number | undefined) =>
    value === undefined ? undefined : durationWords(value);
  const shown = {
    moverRemaining: words(clock.moverRemainingSec),
    moverSpent: words(clock.moverSpentSec),
    opponentRemaining: words(clock.opponentRemainingSec)
  };
  return Object.fromEntries(Object.entries(shown).filter(([, value]) => value !== undefined));
}

/** The payload as the model reads it: the deep verdict, clocks in words. */
export function promptPayload(payload: ReviewInsightPayload): Record<string, unknown> {
  const { clock, ...rest } = withDeepVerdict(payload);
  const shownClock = clockWords(clock);
  return shownClock && Object.keys(shownClock).length ? { ...rest, clock: shownClock } : rest;
}
