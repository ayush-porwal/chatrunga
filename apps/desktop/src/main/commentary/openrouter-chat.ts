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
import type { ToolDefinition } from "./commentary-tools";

/**
 * One OpenRouter chat request of the coach (review commentary, broadcasts, puzzles): the messages
 * (with tool calls and their results for the commentator's tools), the failures a request can end
 * in (each with a message safe to show) and whether a model can call tools at all.
 */

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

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

type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls?: ToolCall[];
      /** A thinking model's reasoning blocks, passed back with its tool calls as OpenRouter asks. */
      reasoning_details?: unknown[];
    }
  | { role: "tool"; tool_call_id: string; content: string };

export const UNREACHABLE_ERROR =
  "OpenRouter couldn't be reached. Check your connection and try again.";
export const TIMEOUT_ERROR = "OpenRouter took too long to answer. Try again in a moment.";
const EMPTY_ANSWER_ERROR = "The model returned an empty answer. Try again, or pick another model.";
const LENGTH_EXHAUSTED_ERROR =
  "The model ran out of room before answering. Try again, or pick another model.";
export const INVALID_ANSWER_ERROR =
  "The model's answer didn't match the engine facts, even after a retry.";
/** The model refused the tools partway through a comment (after taking them at first). */
export const TOOLS_REFUSED_ERROR =
  "The model stopped taking the commentator's tools. Try again, or pick another model.";

/**
 * A failure with a message that is safe to show. Provider response bodies and credential-bearing
 * errors are never passed through; anything else reads as {@link UNREACHABLE_ERROR}.
 */
export class CommentaryFailure extends Error {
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
export class CommentaryCancelled extends Error {}

/** Where and how one coach request goes: the account, the model, and its time limits. */
export type Connection = {
  apiKey: string;
  model: string;
  fetchImpl: FetchLike;
  timeoutMs: number;
  /** Cancels the request (the caller moved on). */
  signal?: AbortSignal;
  /** Aborted when the comment's whole time is up: the request ends as a timeout. */
  deadline?: AbortSignal;
};

/** What a request offers the model beyond its messages: the tools, and whether it may call them. */
export type ToolOffer = { tools: readonly ToolDefinition[]; choice: "auto" | "none" };

/** The model's turn: its text (null with only tool calls), its tool calls and reasoning blocks. */
export type AssistantTurn = {
  content: string | null;
  toolCalls: ToolCall[];
  reasoningDetails?: unknown[];
  usage: CommentaryUsage | null;
};

/**
 * The model rejected a request with tools, saying it can't call them ({@link refusesTools}): the
 * caller answers without.
 */
export class ToolsUnsupported extends Error {
  constructor(readonly httpStatus: number) {
    super("The model can't call tools");
  }
}

/**
 * A refusal that says the model can't take tools: OpenRouter's "No endpoints found that support
 * tool use" (or the `tool_choice` given), or a provider's that tools or function calling aren't
 * supported. Other refusals (a context overflow, a thinking mismatch) are failures like any other.
 */
const TOOLS_REFUSALS = [
  /no endpoints found that support (tool use|the provided .tool_choice.)/i,
  /(does ?n[o']t|do ?n[o']t|not) support (tools|tool use|tool calling|tool_choice|function calling)/i,
  /(tools|tool use|tool calling|tool_choice|function calling) (is|are) not (supported|enabled|available)/i
];

/** Whether a 400 or 404 to a request with tools refuses the tools (its body says so). */
async function refusesTools(response: Response): Promise<boolean> {
  if (response.status !== 400 && response.status !== 404) return false;
  // The body is only matched, never shown; an unreadable one is no refusal of tools.
  const body = await response.text().catch(() => "");
  return TOOLS_REFUSALS.some((pattern) => pattern.test(body));
}

function toolCallsOf(body: unknown): ToolCall[] {
  const choices: unknown = isRecord(body) ? body.choices : undefined;
  const choice: unknown = Array.isArray(choices) ? choices[0] : undefined;
  const message: unknown = isRecord(choice) ? choice.message : undefined;
  const calls: unknown = isRecord(message) ? message.tool_calls : undefined;
  if (!Array.isArray(calls)) return [];
  return calls.flatMap((call: unknown, index): ToolCall[] => {
    if (!isRecord(call) || !isRecord(call.function)) return [];
    const { name, arguments: args } = call.function;
    if (typeof name !== "string") return [];
    const id = typeof call.id === "string" && call.id ? call.id : `call_${index}`;
    return [
      {
        id,
        type: "function",
        function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args ?? {}) }
      }
    ];
  });
}

function reasoningDetailsOf(body: unknown): unknown[] | undefined {
  const choices: unknown = isRecord(body) ? body.choices : undefined;
  const choice: unknown = Array.isArray(choices) ? choices[0] : undefined;
  const message: unknown = isRecord(choice) ? choice.message : undefined;
  const details: unknown = isRecord(message) ? message.reasoning_details : undefined;
  return Array.isArray(details) && details.length ? (details as unknown[]) : undefined;
}

/** The request body: no token limit or sampling settings (see {@link requestTurn}). */
function requestBody(model: string, messages: readonly ChatMessage[], offer?: ToolOffer) {
  if (!offer) return { model, messages, reasoning: { exclude: true } };
  // With tools the reasoning comes back, to be passed back with the tool calls it led to.
  return { model, messages, tools: offer.tools, tool_choice: offer.choice };
}

/** The model's turn read from a successful response (or the failure its emptiness is). */
function readTurn(body: unknown, status: number, offer: ToolOffer | undefined): AssistantTurn {
  const content = completionText(body);
  const toolCalls = offer ? toolCallsOf(body) : [];
  const usage = parseUsage(isRecord(body) ? body.usage : undefined);
  if (!content && !toolCalls.length) {
    // A thinking model can use its whole output limit before any answer.
    if (completionHitTokenLimit(body))
      throw new CommentaryFailure(LENGTH_EXHAUSTED_ERROR, "length_exhausted", status, usage);
    throw new CommentaryFailure(EMPTY_ANSWER_ERROR, "empty_response", status);
  }
  const reasoningDetails = offer ? reasoningDetailsOf(body) : undefined;
  return { content, toolCalls, usage, ...(reasoningDetails ? { reasoningDetails } : {}) };
}

/** A failed request as what the caller sees: cancelled, timed out, or a safe failure. */
function requestFailure(error: unknown, signal: AbortSignal | undefined, aborted: boolean): Error {
  if (signal?.aborted) return new CommentaryCancelled();
  // Not the caller's cancel, so the deadline or this request's own time limit.
  if (aborted) return new CommentaryFailure(TIMEOUT_ERROR, "timeout");
  if (error instanceof CommentaryFailure || error instanceof ToolsUnsupported) return error;
  return new CommentaryFailure(UNREACHABLE_ERROR, "network");
}

/**
 * One chat request. No token limit, temperature or sampling settings: a thinking model (Claude
 * Haiku 5.5 thinks by default) thinks as long as it needs to, the prompt and the validator keep
 * the answer short, and Haiku 5.5 rejects any temperature but 1. Without tools, `exclude` leaves
 * the thinking text out of the response (it is still billed); models that don't reason ignore it.
 */
export async function requestTurn(
  connection: Connection,
  messages: readonly ChatMessage[],
  offer?: ToolOffer
): Promise<AssistantTurn> {
  const { apiKey, model, fetchImpl, timeoutMs, signal, deadline } = connection;
  if (signal?.aborted) throw new CommentaryCancelled();
  if (deadline?.aborted) throw new CommentaryFailure(TIMEOUT_ERROR, "timeout");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  deadline?.addEventListener("abort", abort, { once: true });
  try {
    const response = await fetchImpl(OPENROUTER_ENDPOINT, {
      method: "POST",
      headers: openRouterHeaders(apiKey),
      body: JSON.stringify(requestBody(model, messages, offer)),
      signal: controller.signal
    });
    // OpenRouter answers a request with tools no provider of the model supports with 404 (or 400).
    if (offer && (await refusesTools(response))) throw new ToolsUnsupported(response.status);
    if (!response.ok) {
      const { message, code } = openRouterHttpFailure(response.status);
      throw new CommentaryFailure(message, code, response.status);
    }
    return readTurn(await response.json(), response.status, offer);
  } catch (error) {
    throw requestFailure(error, signal, controller.signal.aborted);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
    deadline?.removeEventListener("abort", abort);
  }
}

/** The assistant message to send back after a turn (its tool calls and reasoning with it). */
export function assistantMessage(turn: AssistantTurn): ChatMessage {
  return {
    role: "assistant",
    content: turn.content,
    ...(turn.toolCalls.length ? { tool_calls: turn.toolCalls } : {}),
    ...(turn.reasoningDetails ? { reasoning_details: turn.reasoningDetails } : {})
  };
}

const MODEL_ENDPOINTS_URL = "https://openrouter.ai/api/v1/models";
const CAPABILITY_TIMEOUT_MS = 8_000;
/** Per model: whether any of its providers takes tools (kept for the session). */
const toolSupport = new Map<string, boolean>();

/**
 * Whether OpenRouter lists a provider of `model` that takes `tools` (its endpoints'
 * `supported_parameters`); null when that can't be told (offline, an unknown id): the caller tries
 * with tools and falls back if the request is refused.
 */
export async function modelSupportsTools(
  model: string,
  fetchImpl: FetchLike,
  signal?: AbortSignal
): Promise<boolean | null> {
  const known = toolSupport.get(model);
  if (known !== undefined) return known;
  const slug = model.split(":")[0];
  if (!/^[\w.-]+\/[\w.-]+$/.test(slug)) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CAPABILITY_TIMEOUT_MS);
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const response = await fetchImpl(`${MODEL_ENDPOINTS_URL}/${slug}/endpoints`, {
      signal: controller.signal
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    const data: unknown = isRecord(body) ? body.data : undefined;
    const endpoints: unknown = isRecord(data) ? data.endpoints : undefined;
    if (!Array.isArray(endpoints)) return null;
    const supported = endpoints.some(
      (endpoint: unknown) =>
        isRecord(endpoint) &&
        Array.isArray(endpoint.supported_parameters) &&
        endpoint.supported_parameters.includes("tools")
    );
    toolSupport.set(model, supported);
    return supported;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

/** Remembers that `model` refused tools (a 404/400 to a request with them that says so). */
export function markToolsUnsupported(model: string): void {
  toolSupport.set(model, false);
}
