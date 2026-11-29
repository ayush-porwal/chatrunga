import { reviewInsightPayloadSchema, type ReviewInsightPayload } from "@chaturanga/shared/schemas";
import {
  puzzleInsightPayloadSchema,
  type PuzzleInsightPayload
} from "@chaturanga/shared/schemas/puzzle-insight";
import {
  buildRetryMessage,
  type CommentaryValidationFailure,
  type CommentaryValidationResult
} from "@chaturanga/shared/llm/commentary";
import {
  PUZZLE_COACH_SYSTEM_PROMPT,
  buildPuzzleUserMessage,
  validatePuzzleProse
} from "@chaturanga/shared/llm/puzzle-explanation";
import type {
  BroadcastMoveCommentary,
  PuzzleExplanation,
  ReviewCommentary
} from "@chaturanga/shared/types/engine";
import { DEFAULT_COMMENTARY_MODEL } from "@chaturanga/shared/llm/models";
import {
  AGENTIC_LIMITS,
  runAgenticCommentary,
  type AgenticLimits,
  type AgenticResult,
  type Ask,
  type AttemptReason,
  type CommentaryEngines
} from "./agentic-commentary";
import { CommentaryCancelledError } from "./engine-oracle";
import {
  CommentaryCancelled,
  CommentaryFailure,
  INVALID_ANSWER_ERROR,
  TIMEOUT_ERROR,
  TOOLS_REFUSED_ERROR,
  ToolsUnsupported,
  UNREACHABLE_ERROR,
  markToolsUnsupported,
  modelSupportsTools,
  requestTurn,
  type ChatMessage,
  type CommentaryFailureCode,
  type CommentaryUsage,
  type Connection,
  type FetchLike
} from "./openrouter-chat";

/**
 * The only limit on a request: it guards against a hung connection, not the model's thinking
 * (requests set no token limit). Two minutes fits a thinking model that takes its time over a
 * short note; a timed-out move can be retried.
 */
const DEFAULT_TIMEOUT_MS = 120_000;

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
  /**
   * The app's engines, for the commentator's tools and the claim checks (review and broadcast
   * commentary). Absent: the commentary is written from the facts alone, as before.
   */
  engines?: CommentaryEngines | null;
  /** Cancels the request (the user moved on). */
  signal?: AbortSignal;
  /** Overrides of the tool budget and time caps (tests). */
  limits?: Partial<AgenticLimits>;
};

export type { CommentaryFailureCode, CommentaryUsage } from "./openrouter-chat";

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
      reason: AttemptReason;
      /**
       * `accepted` / `validation_failed` for an answer that arrived, `tool_calls` for a turn that
       * asked the tools; otherwise why nothing arrived.
       */
      result: "accepted" | "validation_failed" | "tool_calls" | CommentaryFailureCode;
      httpStatus: number | null;
      latencyMs: number;
      /** Reported for an answer, and for an attempt that ran out of room before one (billed). */
      usage: CommentaryUsage | null;
      /**
       * The request for usage analytics: the messages with player and engine names replaced
       * ({@link analyticsRedactor}), never the key.
       */
      request: { messages: readonly ReportedMessage[] };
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
  /** `signal` cancelled it (nothing to show or count). */
  cancelled?: boolean;
};

export const NO_API_KEY_ERROR =
  "Add an OpenRouter API key in Settings → Commentary to get commentary.";
/** A key is saved but can't be decrypted on this computer (keychain access denied, copied profile). */
export const UNREADABLE_API_KEY_ERROR =
  "Your saved OpenRouter key couldn't be read on this computer. Add it again in Settings → Commentary.";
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
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    signal: options.signal
  };
  let error: string | null = null;
  // Set by the workers (a closure the compiler doesn't follow).
  const state = { cancelled: false };
  const results = await mapWithConcurrency(payloads, 3, async (payload) => {
    const ply = payload.game.ply;
    const startedAt = monotonic();
    const trace: AttemptTrace = { attempts: 0, firstAttemptValid: false };
    const redact = analyticsRedactor(payload);
    report({ type: "request", ply });
    try {
      const result = await generateReview(payload, connection, {
        instrumentation: { trace, monotonic, report },
        engines: options.engines ?? null,
        limits: options.limits,
        now
      });
      report({
        type: "outcome",
        ply,
        ok: true,
        code: null,
        ...trace,
        latencyMs: monotonic() - startedAt,
        prose: redact(result.prose)
      });
      return { ...accepted(payload, model, result), generatedAt: now() };
    } catch (failure) {
      if (failure instanceof CommentaryCancelled) {
        state.cancelled = true;
        return null;
      }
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

  const commentary = results.filter((item): item is ReviewCommentary => item !== null);
  return state.cancelled ? { commentary, error: null, cancelled: true } : { commentary, error };
}

/**
 * For usage analytics: replaces the players' names (PGN headers; Lichess usernames for synced
 * games) and the engines' configured names (the evaluation engine's and the deep analysis's second
 * engine's) with placeholders wherever they appear, in the prompt and in the model's answer. What is sent to OpenRouter is unchanged.
 */
export function analyticsRedactor(payload: ReviewInsightPayload): (text: string) => string {
  const replacements: Array<[string, string]> = [];
  const add = (value: string | undefined, placeholder: string) => {
    // One Unicode form for names and text alike (é as one code point or e + accent).
    const trimmed = value?.normalize("NFC").trim();
    if (trimmed && !replacements.some(([name]) => name === trimmed)) {
      replacements.push([trimmed, placeholder]);
    }
  };
  add(payload.context?.players?.white, "[White]");
  add(payload.context?.players?.black, "[Black]");
  add(payload.engines.stockfish.engineName, "[engine]");
  add(payload.analysis?.engineName, "[engine]");
  add(payload.analysis?.secondOpinion?.engineName, "[second engine]");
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

/**
 * A request's message as usage analytics records it: plain text, names replaced; a tool turn as
 * the calls it made, a tool's answer as its text.
 */
export type ReportedMessage = { role: ChatMessage["role"]; content: string };

type AttemptTrace = { attempts: number; firstAttemptValid: boolean };

type Instrumentation = {
  trace: AttemptTrace;
  monotonic: () => number;
  report: (event: CommentaryReport) => void;
};

function accepted(
  payload: ReviewInsightPayload,
  model: string,
  result: AgenticResult
): Omit<ReviewCommentary, "generatedAt"> {
  return {
    ply: payload.game.ply,
    prose: result.prose,
    ...(result.headline ? { headline: result.headline } : {}),
    providerModel: model,
    ...(result.lines ? { lines: result.lines } : {})
  };
}

/** A message for usage analytics (see {@link ReportedMessage}). */
function reportedMessage(message: ChatMessage, redact: (text: string) => string): ReportedMessage {
  if (message.role !== "assistant") return { role: message.role, content: redact(message.content) };
  const calls = (message.tool_calls ?? []).map(
    (call) => `${call.function.name}(${call.function.arguments})`
  );
  const text = [message.content ?? "", ...calls].filter(Boolean).join("\n");
  return { role: "assistant", content: redact(text) };
}

/** What an answered attempt was: a turn of tool calls, or an answer and its check. */
function attemptResult(turn: { toolCalls: unknown[] }, check: CommentaryValidationResult | null) {
  if (check) return check.ok ? ("accepted" as const) : ("validation_failed" as const);
  return turn.toolCalls.length ? ("tool_calls" as const) : ("accepted" as const);
}

/**
 * Requests reported as attempts (latency, outcome, usage, the redacted messages and answer): the
 * {@link Ask} the commentary runs with.
 */
function reportedAsk(
  connection: Connection,
  instrumentation: Instrumentation,
  context: { ply: number; redact: (text: string) => string }
): Ask {
  const { trace, monotonic, report } = instrumentation;
  const { ply, redact } = context;
  return async (reason, messages, offer, validate) => {
    trace.attempts += 1;
    const startedAt = monotonic();
    const base = {
      type: "attempt" as const,
      ply,
      attempt: trace.attempts,
      reason,
      request: { messages: messages.map((message) => reportedMessage(message, redact)) }
    };
    try {
      const turn = await requestTurn(connection, messages, offer);
      const check = turn.toolCalls.length || !validate ? null : validate(turn.content ?? "");
      if (check?.ok && trace.attempts === 1) trace.firstAttemptValid = true;
      report({
        ...base,
        result: attemptResult(turn, check),
        httpStatus: 200,
        latencyMs: monotonic() - startedAt,
        usage: turn.usage,
        output: turn.content === null ? null : redact(turn.content)
      });
      return { turn, check };
    } catch (error) {
      if (error instanceof ToolsUnsupported) {
        // Refused before any answer (the model can't take tools): asked again without them.
        trace.attempts -= 1;
      } else if (!(error instanceof CommentaryCancelled)) {
        report({ ...base, ...failedAttempt(error), latencyMs: monotonic() - startedAt });
      }
      throw error;
    }
  };
}

/** A failed attempt's outcome fields (a failure's code, status and billed usage). */
function failedAttempt(error: unknown) {
  const known = error instanceof CommentaryFailure ? error : null;
  return {
    result: known?.code ?? ("network" as const),
    httpStatus: known?.httpStatus ?? null,
    usage: known?.usage ?? null,
    output: null
  };
}

/**
 * One move's commentary in the payload's voice (Game review's coach, a broadcast's commentator):
 * agentic-commentary.ts, under the comment's time cap. A cancel ends it as cancelled, the cap as a
 * timeout.
 */
async function generateReview(
  payload: ReviewInsightPayload,
  connection: Connection,
  run: {
    instrumentation: Instrumentation;
    engines: CommentaryEngines | null;
    limits?: Partial<AgenticLimits>;
    now: () => number;
  }
): Promise<AgenticResult> {
  const totalMs = run.limits?.totalMs ?? AGENTIC_LIMITS.totalMs;
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), totalMs);
  const signal = connection.signal
    ? AbortSignal.any([connection.signal, deadline.signal])
    : deadline.signal;
  const timed: Connection = { ...connection, deadline: deadline.signal };
  try {
    return await runAgenticCommentary({
      payload,
      ask: reportedAsk(timed, run.instrumentation, {
        ply: payload.game.ply,
        redact: analyticsRedactor(payload)
      }),
      signal,
      engines: run.engines,
      supportsTools: () => modelSupportsTools(connection.model, connection.fetchImpl, signal),
      onToolsRefused: () => markToolsUnsupported(connection.model),
      now: run.now,
      deadlineAt: run.now() + totalMs,
      limits: run.limits
    });
  } catch (error) {
    if (connection.signal?.aborted) throw new CommentaryCancelled();
    if (error instanceof CommentaryCancelledError || deadline.signal.aborted)
      throw new CommentaryFailure(TIMEOUT_ERROR, "timeout");
    // Refused after the first request took them (that one falls back to answering without).
    if (error instanceof ToolsUnsupported)
      throw new CommentaryFailure(TOOLS_REFUSED_ERROR, "provider_error", error.httpStatus);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One plain coach request (a puzzle's explanation): the system and user turns, how to check an
 * answer against the facts and the correction for the single retry.
 */
type CoachTask = {
  messages: ChatMessage[];
  validate: (raw: string) => CommentaryValidationResult;
  retryMessage: (failure: CommentaryValidationFailure) => string;
};

async function generateOne(
  task: CoachTask,
  connection: Connection,
  instrumentation: Instrumentation
): Promise<Extract<CommentaryValidationResult, { ok: true }>> {
  const ask = reportedAsk(connection, instrumentation, { ply: 0, redact: (text) => text });
  const first = await ask("initial", task.messages, undefined, task.validate);
  const firstCheck = first.check ?? task.validate(first.turn.content ?? "");
  if (firstCheck.ok) return firstCheck;
  // One retry that tells the model exactly what was wrong with its answer.
  const retry: ChatMessage[] = [
    ...task.messages,
    { role: "assistant", content: first.turn.content ?? "" },
    { role: "user", content: task.retryMessage(firstCheck) }
  ];
  const second = await ask("validation_retry", retry, undefined, task.validate);
  const secondCheck = second.check ?? task.validate(second.turn.content ?? "");
  if (secondCheck.ok) return secondCheck;
  throw new CommentaryFailure(INVALID_ANSWER_ERROR, "validation_failed");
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

type SingleRequestOptions = Omit<OpenRouterCommentaryOptions, "report">;

/** How one on-demand request ended: the accepted answer, a safe error to show, or cancelled. */
type SingleOutcome<T> =
  | { ok: true; answer: T; model: string }
  | { ok: false; error: string | null; cancelled?: boolean };

/**
 * One on-demand coach request (a puzzle's explanation, a broadcast move's commentary): `work` with
 * the connection, its answer validated against its facts. `signal` cancels it (the user moved on).
 * Not reported to usage analytics.
 */
async function requestOnce<T>(
  options: SingleRequestOptions,
  work: (connection: Connection, instrumentation: Instrumentation) => Promise<T>
): Promise<SingleOutcome<T>> {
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
    return { ok: true, answer: await work(connection, instrumentation), model };
  } catch (failure) {
    if (failure instanceof CommentaryCancelled) return { ok: false, error: null, cancelled: true };
    return {
      ok: false,
      error: failure instanceof CommentaryFailure ? failure.message : UNREACHABLE_ERROR
    };
  }
}

/** A failed or cancelled outcome as a result's error fields. */
function unanswered(outcome: { error: string | null; cancelled?: boolean }) {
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
  const task: CoachTask = {
    messages: [
      { role: "system", content: PUZZLE_COACH_SYSTEM_PROMPT },
      { role: "user", content: buildPuzzleUserMessage(payload) }
    ],
    validate: (raw) => validatePuzzleProse(raw, payload),
    retryMessage: (failure) => buildRetryMessage(failure, payload)
  };
  const outcome = await requestOnce(options, (connection, instrumentation) =>
    generateOne(task, connection, instrumentation)
  );
  if (!outcome.ok) return { explanation: null, ...unanswered(outcome) };
  const { answer, model } = outcome;
  return {
    explanation: {
      prose: answer.prose,
      ...(answer.headline ? { headline: answer.headline } : {}),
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
 * Commentates one move of a followed broadcast game: the same facts, prompt rules, tools and checks
 * as Game review's coach, in the commentator's voice (`payload.voice`). `signal` cancels it (a
 * newer move arrived, the follow ended).
 */
export async function explainBroadcastMoveWithOpenRouter(
  payload: ReviewInsightPayload,
  options: SingleRequestOptions
): Promise<BroadcastMoveCommentaryResult> {
  const outcome = await requestOnce(options, (connection, instrumentation) =>
    generateReview(payload, connection, {
      instrumentation,
      engines: options.engines ?? null,
      limits: options.limits,
      now: options.now ?? Date.now
    })
  );
  if (!outcome.ok) return { commentary: null, ...unanswered(outcome) };
  const { answer, model } = outcome;
  return {
    commentary: {
      prose: answer.prose,
      providerModel: model,
      generatedAt: (options.now ?? Date.now)(),
      ...(answer.lines ? { lines: answer.lines } : {})
    },
    error: null
  };
}

/** Validate one move's payload at the main-process boundary before any provider call. */
export function parseCommentaryPayload(input: unknown): ReviewInsightPayload {
  return reviewInsightPayloadSchema.parse(input);
}

/** Validate a puzzle explanation request at the main-process boundary before any provider call. */
export function parsePuzzleExplanationPayload(input: unknown): PuzzleInsightPayload {
  return puzzleInsightPayloadSchema.parse(input);
}
