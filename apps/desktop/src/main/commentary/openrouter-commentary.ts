import { reviewInsightPayloadSchema, type ReviewInsightPayload } from "@chaturanga/shared/schemas";
import {
  puzzleInsightPayloadSchema,
  type PuzzleInsightPayload
} from "@chaturanga/shared/schemas/puzzle-insight";
import {
  COACH_SYSTEM_PROMPT,
  buildRetryMessage,
  buildUserMessage,
  validateProse,
  type CommentaryValidationFailure,
  type CommentaryValidationResult
} from "@chaturanga/shared/llm/commentary";
import {
  PUZZLE_COACH_SYSTEM_PROMPT,
  buildPuzzleUserMessage,
  validatePuzzleProse
} from "@chaturanga/shared/llm/puzzle-explanation";
import {
  BROADCAST_COMMENTARY_SYSTEM_PROMPT,
  buildBroadcastRetryMessage,
  buildBroadcastUserMessage,
  validateBroadcastProse
} from "@chaturanga/shared/llm/broadcast-commentary";
import {
  broadcastCommentaryPayloadSchema,
  type BroadcastCommentaryPayload
} from "@chaturanga/shared/schemas/broadcast-commentary";
import type {
  BroadcastMoveCommentary,
  PuzzleExplanation,
  ReviewCommentary
} from "@chaturanga/shared/types/engine";
import { DEFAULT_COMMENTARY_MODEL } from "@chaturanga/shared/llm/models";
import { isRecord } from "@chaturanga/shared/types/guards";
import {
  OPENROUTER_ENDPOINT,
  completionHitTokenLimit,
  completionText,
  openRouterHeaders,
  openRouterHttpFailure,
  parseUsage,
  type OpenRouterUsage
} from "./openrouter-http";

/**
 * The only limit on a request: it guards against a hung connection, not the model's thinking
 * (requests set no token limit). Two minutes fits a thinking model that takes its time over a
 * short note; a timed-out move can be retried.
 */
const DEFAULT_TIMEOUT_MS = 120_000;

type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export type OpenRouterCommentaryOptions = {
  apiKey: string | null;
  model?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  now?: () => number;
  /** Monotonic clock for latencies (ms). */
  monotonic?: () => number;
  /** Told about each move's request, every HTTP attempt and the outcome (usage analytics). */
  report?: (event: CommentaryReport) => void;
};

/** Why a move's commentary failed, as a code (messages are for the UI; codes for analytics). */
export type CommentaryFailureCode =
  | "no_api_key"
  | "unreadable_key"
  | "invalid_key"
  | "insufficient_credits"
  | "invalid_model"
  | "rate_limited"
  | "provider_error"
  | "network"
  | "timeout"
  | "empty_response"
  | "length_exhausted"
  | "validation_failed";

/** Token counts and cost as OpenRouter reported them; a field it didn't report stays unknown. */
export type CommentaryUsage = OpenRouterUsage;

/**
 * One logical request per move (`request`), each HTTP attempt it took (`attempt`: the first, and
 * the corrective retry after a failed validation), and its single terminal `outcome`.
 */
export type CommentaryReport =
  | { type: "request"; ply: number }
  | {
      type: "attempt";
      ply: number;
      attempt: number;
      reason: "initial" | "validation_retry";
      /** `accepted` / `validation_failed` for an answer that arrived; otherwise why it didn't. */
      result: "accepted" | "validation_failed" | CommentaryFailureCode;
      httpStatus: number | null;
      latencyMs: number;
      /** Reported for an answer, and for an attempt that ran out of room before one (billed). */
      usage: CommentaryUsage | null;
      /**
       * The request for usage analytics: the messages with player and engine names replaced
       * ({@link analyticsRedactor}), never the key.
       */
      request: { messages: readonly ChatMessage[] };
      /** The model's answer, when one arrived (names replaced the same way). */
      output: string | null;
    }
  | {
      type: "outcome";
      ply: number;
      ok: boolean;
      code: CommentaryFailureCode | null;
      attempts: number;
      firstAttemptValid: boolean;
      latencyMs: number;
      /** The accepted explanation (successful outcomes only; names replaced). */
      prose?: string;
    };

export type OpenRouterCommentaryResult = {
  commentary: ReviewCommentary[];
  /** A safe, user-facing status; provider response bodies and secrets are never returned. */
  error: string | null;
};

export const NO_API_KEY_ERROR =
  "Add an OpenRouter API key in Settings → Commentary to get commentary.";
/** A key is saved but can't be decrypted on this computer (keychain access denied, copied profile). */
export const UNREADABLE_API_KEY_ERROR =
  "Your saved OpenRouter key couldn't be read on this computer. Add it again in Settings → Commentary.";
const UNREACHABLE_ERROR = "OpenRouter couldn't be reached. Check your connection and try again.";
const TIMEOUT_ERROR = "OpenRouter took too long to answer. Try again in a moment.";
const EMPTY_ANSWER_ERROR = "The model returned an empty answer. Try again, or pick another model.";
const LENGTH_EXHAUSTED_ERROR =
  "The model ran out of room before answering. Try again, or pick another model.";
const INVALID_ANSWER_ERROR =
  "The model's answer didn't match the engine facts, even after a retry.";

/**
 * A failure with a message that is safe to show. Provider response bodies and credential-bearing
 * errors are never passed through; anything else reads as {@link UNREACHABLE_ERROR}.
 */
class CommentaryFailure extends Error {
  constructor(
    message: string,
    readonly code: CommentaryFailureCode,
    readonly httpStatus: number | null = null,
    /** What a request that got no usable answer was still charged (thinking is billed). */
    readonly usage: CommentaryUsage | null = null
  ) {
    super(message);
  }
}

/** The caller cancelled the request (the user moved on); not a failure to show or count. */
class CommentaryCancelled extends Error {}

function httpFailure(status: number): CommentaryFailure {
  const { message, code } = openRouterHttpFailure(status);
  return new CommentaryFailure(message, code, status);
}

/**
 * Generate a grounded batch from OpenRouter in the main process.
 *
 * Only accepted (validated) explanations are returned. A ply whose request or validation fails
 * (after the one corrective retry) is left out and `error` says why, so the renderer can offer a
 * retry for that move. The API key never leaves the main process.
 */
export async function generateOpenRouterCommentary(
  payloads: readonly ReviewInsightPayload[],
  options: OpenRouterCommentaryOptions
): Promise<OpenRouterCommentaryResult> {
  const now = options.now ?? Date.now;
  const monotonic = options.monotonic ?? (() => performance.now());
  const report = (event: CommentaryReport) => {
    try {
      options.report?.(event);
    } catch {
      // Reporting is for analytics only; it never changes the commentary.
    }
  };
  const apiKey = options.apiKey?.trim();
  if (!apiKey) {
    for (const payload of payloads) reportUnsent(report, payload.game.ply, "no_api_key");
    return { commentary: [], error: NO_API_KEY_ERROR };
  }

  const model = options.model?.trim() || DEFAULT_COMMENTARY_MODEL;
  const connection: Connection = {
    apiKey,
    model,
    fetchImpl: options.fetchImpl ?? fetch,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  };
  let error: string | null = null;
  const results = await mapWithConcurrency(payloads, 3, async (payload) => {
    const ply = payload.game.ply;
    const startedAt = monotonic();
    const trace: AttemptTrace = { attempts: 0, firstAttemptValid: false };
    report({ type: "request", ply });
    try {
      const check = await generateOne(reviewTask(payload), connection, {
        trace,
        monotonic,
        report
      });
      const result = accepted(payload, model, check);
      report({
        type: "outcome",
        ply,
        ok: true,
        code: null,
        ...trace,
        latencyMs: monotonic() - startedAt,
        prose: analyticsRedactor(payload)(result.prose)
      });
      return { ...result, generatedAt: now() };
    } catch (failure) {
      const known = failure instanceof CommentaryFailure ? failure : null;
      error ??= known ? known.message : UNREACHABLE_ERROR;
      report({
        type: "outcome",
        ply,
        ok: false,
        code: known?.code ?? "network",
        ...trace,
        latencyMs: monotonic() - startedAt
      });
      return null;
    }
  });

  return { commentary: results.filter((item): item is ReviewCommentary => item !== null), error };
}

/**
 * For usage analytics: replaces the players' names (PGN headers; Lichess usernames for synced
 * games) and the engine's configured name with placeholders wherever they appear, in the prompt
 * and in the model's answer. What is sent to OpenRouter is unchanged.
 */
export function analyticsRedactor(payload: ReviewInsightPayload): (text: string) => string {
  const replacements: Array<[string, string]> = [];
  const add = (value: string | undefined, placeholder: string) => {
    // One Unicode form for names and text alike (é as one code point or e + accent).
    const trimmed = value?.normalize("NFC").trim();
    if (trimmed) replacements.push([trimmed, placeholder]);
  };
  add(payload.context?.players?.white, "[White]");
  add(payload.context?.players?.black, "[Black]");
  add(payload.engines.stockfish.engineName, "[engine]");
  if (!replacements.length) return (text) => text;
  // Longest first, so a name containing another is replaced whole; whole words only, so a short
  // name ("A") doesn't eat letters out of other words.
  replacements.sort((a, b) => b[0].length - a[0].length);
  // One group per name: the matching group picks the placeholder (re-keying the match by
  // lowercasing it would miss case-insensitive matches such as Σ / ς).
  const names = replacements.map(([value]) => `(${escapeRegExp(value)})`).join("|");
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${names})(?![\\p{L}\\p{N}_])`, "giu");
  return (text) =>
    text.normalize("NFC").replace(pattern, (match: string, ...groups: unknown[]) => {
      const index = groups.slice(0, replacements.length).findIndex((group) => group !== undefined);
      return index >= 0 ? replacements[index][1] : match;
    });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A move whose request never reached the provider (no key): one request, no attempts, a failure. */
export function reportUnsent(
  report: (event: CommentaryReport) => void,
  ply: number,
  code: CommentaryFailureCode
): void {
  report({ type: "request", ply });
  report({
    type: "outcome",
    ply,
    ok: false,
    code,
    attempts: 0,
    firstAttemptValid: false,
    latencyMs: 0
  });
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

type AttemptTrace = { attempts: number; firstAttemptValid: boolean };

/** Where and how one coach request goes: the account, the model, and its time limit. */
type Connection = {
  apiKey: string;
  model: string;
  fetchImpl: FetchLike;
  timeoutMs: number;
  /** Cancels the request (the caller moved on). */
  signal?: AbortSignal;
};

type Instrumentation = {
  trace: AttemptTrace;
  monotonic: () => number;
  report: (event: CommentaryReport) => void;
};

function accepted(
  payload: ReviewInsightPayload,
  model: string,
  check: Extract<CommentaryValidationResult, { ok: true }>
): Omit<ReviewCommentary, "generatedAt"> {
  return {
    ply: payload.game.ply,
    prose: check.prose,
    ...(check.headline ? { headline: check.headline } : {}),
    providerModel: model
  };
}

/**
 * One coach request: the system and user turns, how to check an answer against the facts, the
 * correction for the single retry, and how the analytics copy is redacted.
 */
type CoachTask = {
  ply: number;
  messages: ChatMessage[];
  validate: (raw: string) => CommentaryValidationResult;
  retryMessage: (failure: CommentaryValidationFailure) => string;
  redact: (text: string) => string;
};

function reviewTask(payload: ReviewInsightPayload): CoachTask {
  return {
    ply: payload.game.ply,
    messages: [
      { role: "system", content: COACH_SYSTEM_PROMPT },
      { role: "user", content: buildUserMessage(payload) }
    ],
    validate: (raw) => validateProse(raw, payload),
    retryMessage: (failure) => buildRetryMessage(failure, payload),
    redact: analyticsRedactor(payload)
  };
}

async function generateOne(
  task: CoachTask,
  connection: Connection,
  instrumentation: Instrumentation
): Promise<Extract<CommentaryValidationResult, { ok: true }>> {
  const { trace, monotonic, report } = instrumentation;
  const { ply, redact } = task;
  /** One HTTP attempt, reported with its latency, outcome and (when known) usage. */
  const attempt = async (reason: "initial" | "validation_retry", messages: ChatMessage[]) => {
    trace.attempts += 1;
    const startedAt = monotonic();
    const reported = {
      messages: messages.map((message) => ({
        role: message.role,
        content: redact(message.content)
      }))
    };
    const base = {
      type: "attempt" as const,
      ply,
      attempt: trace.attempts,
      reason,
      request: reported
    };
    try {
      const answer = await requestCompletion(connection, messages);
      const check = task.validate(answer.content);
      report({
        ...base,
        result: check.ok ? "accepted" : "validation_failed",
        httpStatus: 200,
        latencyMs: monotonic() - startedAt,
        usage: answer.usage,
        output: redact(answer.content)
      });
      return { content: answer.content, check };
    } catch (error) {
      if (error instanceof CommentaryCancelled) throw error;
      const known = error instanceof CommentaryFailure ? error : null;
      report({
        ...base,
        result: known?.code ?? "network",
        httpStatus: known?.httpStatus ?? null,
        latencyMs: monotonic() - startedAt,
        usage: known?.usage ?? null,
        output: null
      });
      throw error;
    }
  };

  const first = await attempt("initial", task.messages);
  if (first.check.ok) {
    trace.firstAttemptValid = true;
    return first.check;
  }

  // One retry that tells the model exactly what was wrong with its answer.
  const retry: ChatMessage[] = [
    ...task.messages,
    { role: "assistant", content: first.content },
    { role: "user", content: task.retryMessage(first.check) }
  ];
  const second = await attempt("validation_retry", retry);
  if (second.check.ok) return second.check;
  throw new CommentaryFailure(INVALID_ANSWER_ERROR, "validation_failed");
}

async function requestCompletion(
  { apiKey, model, fetchImpl, timeoutMs, signal }: Connection,
  messages: readonly ChatMessage[]
): Promise<{ content: string; usage: CommentaryUsage | null }> {
  if (signal?.aborted) throw new CommentaryCancelled();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const response = await fetchImpl(OPENROUTER_ENDPOINT, {
      method: "POST",
      headers: openRouterHeaders(apiKey),
      // No token limit, temperature or sampling settings: a thinking model (Claude Haiku 5.5
      // thinks by default) thinks as long as it needs to, the prompt and the validator keep the
      // answer short, and Haiku 5.5 rejects any temperature but 1. `exclude` only leaves the
      // thinking text out of the response (it is still billed); models that don't reason ignore it.
      body: JSON.stringify({ model, messages, reasoning: { exclude: true } }),
      signal: controller.signal
    });
    if (!response.ok) throw httpFailure(response.status);
    const body: unknown = await response.json();
    const content = completionText(body);
    const usage = parseUsage(isRecord(body) ? body.usage : undefined);
    if (!content && completionHitTokenLimit(body)) {
      // The model used its whole output limit (thinking) before any answer.
      const status = response.status;
      throw new CommentaryFailure(LENGTH_EXHAUSTED_ERROR, "length_exhausted", status, usage);
    }
    if (!content) {
      throw new CommentaryFailure(EMPTY_ANSWER_ERROR, "empty_response", response.status);
    }
    return { content, usage };
  } catch (error) {
    if (signal?.aborted) throw new CommentaryCancelled();
    // Not the caller's cancel, so the controller's other abort: the timeout.
    if (controller.signal.aborted) throw new CommentaryFailure(TIMEOUT_ERROR, "timeout");
    if (error instanceof CommentaryFailure) throw error;
    throw new CommentaryFailure(UNREACHABLE_ERROR, "network");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
  }
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await task(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

/** Validate at the main-process boundary before any provider call. */
export function parseCommentaryPayloads(input: unknown): ReviewInsightPayload[] {
  return reviewInsightPayloadSchema.array().min(1).max(600).parse(input);
}

export type PuzzleExplanationResult = {
  explanation: PuzzleExplanation | null;
  /** A safe, user-facing status (as for review commentary); null when it worked or was cancelled. */
  error: string | null;
  /** `signal` aborted it before an answer was accepted. */
  cancelled?: boolean;
};

type SingleRequestOptions = Omit<OpenRouterCommentaryOptions, "report"> & { signal?: AbortSignal };

/** How one on-demand request ended: the accepted answer, a safe error to show, or cancelled. */
type SingleOutcome =
  | { ok: true; check: Extract<CommentaryValidationResult, { ok: true }>; model: string }
  | { ok: false; error: string | null; cancelled?: boolean };

/**
 * One on-demand coach request (a puzzle's explanation, a broadcast move's commentary): validated
 * against its facts, with the same single corrective retry as review commentary. `signal` cancels
 * it (the user moved on). Not reported to usage analytics.
 */
async function requestOnce(
  task: Omit<CoachTask, "ply" | "redact">,
  options: SingleRequestOptions
): Promise<SingleOutcome> {
  const apiKey = options.apiKey?.trim();
  if (!apiKey) return { ok: false, error: NO_API_KEY_ERROR };
  const model = options.model?.trim() || DEFAULT_COMMENTARY_MODEL;
  const instrumentation: Instrumentation = {
    trace: { attempts: 0, firstAttemptValid: false },
    monotonic: options.monotonic ?? (() => performance.now()),
    report: () => undefined
  };
  try {
    const connection: Connection = {
      apiKey,
      model,
      fetchImpl: options.fetchImpl ?? fetch,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      signal: options.signal
    };
    const check = await generateOne(
      { ...task, ply: 0, redact: (text) => text },
      connection,
      instrumentation
    );
    return { ok: true, check, model };
  } catch (failure) {
    if (failure instanceof CommentaryCancelled) return { ok: false, error: null, cancelled: true };
    return {
      ok: false,
      error: failure instanceof CommentaryFailure ? failure.message : UNREACHABLE_ERROR
    };
  }
}

/** A failed or cancelled outcome as a result's error fields. */
function unanswered(outcome: Extract<SingleOutcome, { ok: false }>) {
  return { error: outcome.error, ...(outcome.cancelled ? { cancelled: true } : {}) };
}

/**
 * Explains one finished puzzle (see packages/shared/src/llm/puzzle-explanation.ts): one request,
 * validated against the puzzle's facts. `signal` cancels it (the user moved on to another puzzle).
 */
export async function explainPuzzleWithOpenRouter(
  payload: PuzzleInsightPayload,
  options: SingleRequestOptions
): Promise<PuzzleExplanationResult> {
  const outcome = await requestOnce(
    {
      messages: [
        { role: "system", content: PUZZLE_COACH_SYSTEM_PROMPT },
        { role: "user", content: buildPuzzleUserMessage(payload) }
      ],
      validate: (raw) => validatePuzzleProse(raw, payload),
      retryMessage: (failure) => buildRetryMessage(failure, payload)
    },
    options
  );
  if (!outcome.ok) return { explanation: null, ...unanswered(outcome) };
  const { check, model } = outcome;
  return {
    explanation: {
      prose: check.prose,
      ...(check.headline ? { headline: check.headline } : {}),
      providerModel: model,
      generatedAt: (options.now ?? Date.now)()
    },
    error: null
  };
}

export type BroadcastMoveCommentaryResult = {
  commentary: BroadcastMoveCommentary | null;
  /** A safe, user-facing status; null when it worked or was cancelled. */
  error: string | null;
  cancelled?: boolean;
};

/**
 * Commentates one move of a followed broadcast game (see
 * packages/shared/src/llm/broadcast-commentary.ts): one request, validated against the move's
 * facts. `signal` cancels it (a newer move arrived, the follow ended).
 */
export async function explainBroadcastMoveWithOpenRouter(
  payload: BroadcastCommentaryPayload,
  options: SingleRequestOptions
): Promise<BroadcastMoveCommentaryResult> {
  const outcome = await requestOnce(
    {
      messages: [
        { role: "system", content: BROADCAST_COMMENTARY_SYSTEM_PROMPT },
        { role: "user", content: buildBroadcastUserMessage(payload) }
      ],
      validate: (raw) => validateBroadcastProse(raw, payload),
      retryMessage: buildBroadcastRetryMessage
    },
    options
  );
  if (!outcome.ok) return { commentary: null, ...unanswered(outcome) };
  return {
    commentary: {
      prose: outcome.check.prose,
      providerModel: outcome.model,
      generatedAt: (options.now ?? Date.now)()
    },
    error: null
  };
}

/** Validate a broadcast move commentary request at the main-process boundary before any provider call. */
export function parseBroadcastCommentaryPayload(input: unknown): BroadcastCommentaryPayload {
  return broadcastCommentaryPayloadSchema.parse(input);
}

/** Validate a puzzle explanation request at the main-process boundary before any provider call. */
export function parsePuzzleExplanationPayload(input: unknown): PuzzleInsightPayload {
  return puzzleInsightPayloadSchema.parse(input);
}
