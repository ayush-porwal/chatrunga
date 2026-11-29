import type { ReviewInsightPayload } from "../schemas/review-insight";

export type CommentaryDetailLevel = NonNullable<ReviewInsightPayload["commentaryDetail"]>;

/**
 * Per-detail budget for the prose. `targetSentences` / `targetChars` are what the prompt asks
 * for; `maxSentences` / `maxChars` are the validator's hard caps (looser, so a model that follows
 * the prompt is never rejected on a boundary). These are the only length controls: requests set no
 * token limit, so a thinking model thinks as long as it needs to.
 */
export const COMMENTARY_LIMITS: Record<
  CommentaryDetailLevel,
  {
    targetSentences: string;
    targetChars: number;
    maxSentences: number;
    maxChars: number;
  }
> = {
  concise: {
    targetSentences: "2-3",
    targetChars: 380,
    maxSentences: 4,
    maxChars: 500
  },
  balanced: {
    targetSentences: "4-5",
    targetChars: 720,
    maxSentences: 7,
    maxChars: 950
  },
  detailed: {
    targetSentences: "6-8",
    targetChars: 1150,
    maxSentences: 10,
    maxChars: 1450
  }
};

export const HEADLINE_MAX_WORDS = 8;

/** The prompt's length rule for every detail level. */
export const LENGTHS = `Length per commentaryDetail: concise = ${COMMENTARY_LIMITS.concise.targetSentences} sentences (under ${COMMENTARY_LIMITS.concise.targetChars} characters), balanced = ${COMMENTARY_LIMITS.balanced.targetSentences} sentences (under ${COMMENTARY_LIMITS.balanced.targetChars} characters), detailed = ${COMMENTARY_LIMITS.detailed.targetSentences} sentences (under ${COMMENTARY_LIMITS.detailed.targetChars} characters); default balanced.`;
