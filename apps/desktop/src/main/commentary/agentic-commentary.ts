import type { ReviewInsightPayload } from "@chaturanga/shared/schemas";
import type { CommentaryLines } from "@chaturanga/shared/types/engine";
import {
  buildRetryMessage,
  buildUserMessage,
  answerShapeFor,
  systemPromptFor,
  validateCommentary,
  validateProse,
  type CommentaryValidationResult
} from "@chaturanga/shared/llm/commentary";
import { COMMENTARY_TOOL_BUDGET } from "@chaturanga/shared/llm/commentary-prompts";
import { logger } from "../logger";
import {
  createClaimChecker,
  describeFailedClaims,
  dropSentences,
  missingVerdictClaim,
  parseClaim,
  unclaimedSentences,
  unexplainedVerdicts,
  type Claim,
  type ClaimCheck
} from "./claim-check";
import { TOOL_DEFINITIONS, createToolbox, type Toolbox } from "./commentary-tools";
import { buildLineFacts, playedIsError } from "./line-facts";
import { CommentaryCancelledError, type EngineOracle } from "./engine-oracle";
import {
  CommentaryFailure,
  INVALID_ANSWER_ERROR,
  ToolsUnsupported,
  assistantMessage,
  type AssistantTurn,
  type ChatMessage,
  type ToolOffer
} from "./openrouter-chat";

/**
 * One move's commentary, the agentic way (Game review's coach, a broadcast's commentator):
 * 1. With the app's engines and a model that can call tools, the model looks further ahead first
 *    (commentary-tools.ts): up to {@link COMMENTARY_TOOL_BUDGET} calls, run while it waits, in at
 *    most {@link AGENTIC_LIMITS}.toolPhaseMs; then it answers {prose, claims}. A model without
 *    tools answers at once from the facts (as before).
 * 2. The answer's moves and squares must be grounded in the facts or a tool result (one corrective
 *    retry, as before).
 * 3. With the engines, every claim is re-run on them (claim-check.ts). Failed claims (and checkable
 *    sentences without a claim) go back to the model once with the real results; what still fails
 *    is cut from the prose, which is then validated again.
 * The whole comment has {@link AGENTIC_LIMITS}.totalMs; its signal (a cancel or the time cap)
 * stops the engines and the requests.
 */

export const AGENTIC_LIMITS = {
  /** Tool calls per comment. */
  toolBudget: COMMENTARY_TOOL_BUDGET,
  /** Model turns in the tool phase (each may ask several tools at once). */
  maxRounds: COMMENTARY_TOOL_BUDGET + 1,
  /** No tool call starts after this long; the model is asked to answer. */
  toolPhaseMs: 150_000,
  /** The whole comment: tools, answer, checks and revision. */
  totalMs: 240_000
};

export type AgenticLimits = typeof AGENTIC_LIMITS;

/** Why a request was made (usage analytics). */
export type AttemptReason = "initial" | "tool_round" | "validation_retry" | "claim_revision";

/**
 * One reported request: the turn, and the answer checked with `validate` when it is one (null for
 * a turn of tool calls).
 */
export type Ask = (
  reason: AttemptReason,
  messages: readonly ChatMessage[],
  offer?: ToolOffer,
  validate?: (content: string) => CommentaryValidationResult
) => Promise<{ turn: AssistantTurn; check: CommentaryValidationResult | null }>;

/** The app's engines for one comment (null: none installed, the comment goes on without tools). */
export type CommentaryEngines = (signal: AbortSignal) => Promise<EngineOracle | null>;

export type AgenticRun = {
  payload: ReviewInsightPayload;
  ask: Ask;
  /** Aborted by a cancel or the time cap. */
  signal: AbortSignal;
  engines: CommentaryEngines | null;
  /** Whether the model takes tools (null: unknown, try). */
  supportsTools: () => Promise<boolean | null>;
  /** The model refused a request with tools. */
  onToolsRefused: () => void;
  now: () => number;
  /** When the comment's time is up (on `now`'s clock): the tool phase ends a minute before. */
  deadlineAt?: number;
  limits?: Partial<AgenticLimits>;
};

export type AgenticResult = {
  prose: string;
  headline?: string;
  /** The tools' lines tied to the move, for links (absent without tool lines). */
  lines?: Pick<CommentaryLines, "top" | "reply">;
};

type Accepted = Extract<CommentaryValidationResult, { ok: true }>;

/** Likely moves and claim checks read players at this rating unless told otherwise. */
const DEFAULT_LIKELY_RATING = 2600;

const OUT_OF_LOOKS =
  "That was your last look at the position. Write the final answer now: only the JSON object.";

export async function runAgenticCommentary(run: AgenticRun): Promise<AgenticResult> {
  const limits = { ...AGENTIC_LIMITS, ...run.limits };
  const oracle = await openEngines(run);
  try {
    const toolbox = oracle
      ? createToolbox(oracle, {
          fenBefore: run.payload.game.fenBefore,
          fenAfter: run.payload.game.fenAfter,
          defaultRating: DEFAULT_LIKELY_RATING
        })
      : null;
    const validate = (content: string) => validateProse(content, run.payload, toolbox?.grounding());
    const lines = toolbox ? await upFrontLines(run, toolbox) : undefined;
    const answer =
      (toolbox && (await run.supportsTools()) !== false
        ? await withTools(run, toolbox, limits, { validate, lines })
        : null) ?? (await plainAnswer(run, { validate, lines }));
    const accepted = await grounded(run, answer, validate);
    const final = toolbox ? await checkedClaims(run, toolbox, accepted) : accepted;
    const linked = toolbox?.lines();
    return {
      prose: final.prose,
      ...(final.headline ? { headline: final.headline } : {}),
      ...(linked && (linked.top.length || linked.reply.length) ? { lines: linked } : {})
    };
  } finally {
    oracle?.dispose();
  }
}

async function openEngines(run: AgenticRun): Promise<EngineOracle | null> {
  if (!run.engines) return null;
  try {
    return await run.engines(run.signal);
  } catch (error) {
    logger.warn(
      "commentary",
      "The engines couldn't be prepared; commentary goes on without tools:",
      error
    );
    return null;
  }
}

/** What the model answered and the conversation that led to it. */
type Answer = { messages: ChatMessage[]; content: string; check: CommentaryValidationResult };

/**
 * The LINES worked out before the model starts (line-facts.ts). A failure leaves them out; a
 * cancel or the time cap stops the comment.
 */
async function upFrontLines(
  run: AgenticRun,
  toolbox: Toolbox
): Promise<Record<string, unknown> | undefined> {
  try {
    trace("verdict", {
      severity: run.payload.severity ?? null,
      annotation: run.payload.annotation ?? null,
      options: run.payload.analysis?.moverOptions.map((option) => ({
        san: option.san,
        verdict: option.verdict,
        played: option.played ?? false,
        rank: option.engineRank ?? null,
        outlook: option.outlook ?? null
      }))
    });
    const lines = await buildLineFacts(toolbox, run.payload);
    trace("lines", lines ?? null);
    return lines;
  } catch (error) {
    if (error instanceof CommentaryCancelledError) throw error;
    logger.warn(
      "commentary",
      "The lines couldn't be worked out; commentary goes on without them:",
      error
    );
    return undefined;
  }
}

async function plainAnswer(
  run: AgenticRun,
  input: {
    validate: (content: string) => CommentaryValidationResult;
    lines?: Record<string, unknown>;
  }
): Promise<Answer> {
  const { validate } = input;
  const messages: ChatMessage[] = [
    { role: "system", content: systemPromptFor(run.payload) },
    { role: "user", content: buildUserMessage(run.payload, false, input.lines) }
  ];
  const { turn, check } = await run.ask("initial", messages, undefined, validate);
  return { messages, content: turn.content ?? "", check: check ?? validate(turn.content ?? "") };
}

/** Where the tool phase stands: calls made, whether a line was traced, the nudge to trace one. */
type ToolPhase = { calls: number; traced: boolean; nudged: boolean; until: number };

/** Answering time kept after the tool phase (the answer, its checks and the revision). */
const ANSWER_RESERVE_MS = 60_000;

/** The tools that walk a line (a refutation must be traced with one of them). */
const LINE_TOOLS = new Set(["play_line", "analyse"]);

function traceFirst(payload: ReviewInsightPayload): string {
  return `Before writing: ${payload.game.moveNumberSan} ${payload.game.san} is an error, so trace its refutation with play_line (fen "before", moves starting with ${payload.game.san}, or fen "after" with the punishing moves) and name its turning points in the prose. Then answer with only the JSON object.`;
}

/** Runs one turn's tool calls (within the budget), adding the calls and their results. */
async function runCalls(
  run: AgenticRun,
  toolbox: Toolbox,
  step: { turn: AssistantTurn; open: boolean; round: number },
  state: { messages: ChatMessage[]; phase: ToolPhase; limits: AgenticLimits }
): Promise<void> {
  const { turn, open, round } = step;
  const { messages, phase, limits } = state;
  messages.push(assistantMessage(turn));
  const allowed = open ? limits.toolBudget - phase.calls : 0;
  trace(
    `round ${round}`,
    turn.toolCalls.map((call, index) => ({
      name: call.function.name,
      args: call.function.arguments,
      ...(index < allowed ? {} : { refused: true })
    }))
  );
  const results = await Promise.all(
    turn.toolCalls.map((call, index) =>
      index < allowed
        ? toolbox.run(call.function.name, call.function.arguments)
        : Promise.resolve(JSON.stringify({ error: "No more looks: answer now." }))
    )
  );
  throwIfAborted(run.signal);
  turn.toolCalls.slice(0, allowed).forEach((call) => {
    if (LINE_TOOLS.has(call.function.name)) phase.traced = true;
  });
  phase.calls += Math.min(allowed, turn.toolCalls.length);
  turn.toolCalls.forEach((call, index) =>
    messages.push({ role: "tool", tool_call_id: call.id, content: results[index] })
  );
  if (phase.calls >= limits.toolBudget || run.now() >= phase.until)
    messages.push({ role: "user", content: OUT_OF_LOOKS });
}

/** One tool-phase request; null when the model refuses tools on the first one. */
async function askWithTools(
  run: AgenticRun,
  messages: readonly ChatMessage[],
  step: { round: number; open: boolean },
  validate: (content: string) => CommentaryValidationResult
): Promise<Awaited<ReturnType<Ask>> | null> {
  try {
    return await run.ask(
      step.round === 0 ? "initial" : "tool_round",
      messages,
      { tools: TOOL_DEFINITIONS, choice: step.open ? "auto" : "none" },
      validate
    );
  } catch (error) {
    if (!(error instanceof ToolsUnsupported) || step.round > 0) throw error;
    run.onToolsRefused();
    return null;
  }
}

/**
 * The tool phase: the model asks, the tools answer (concurrently within a turn), until it answers
 * or the budget or time runs out. After an error by the deep verdict, an answer that traced no line
 * is sent back once to trace the refutation first. Null when the model refuses tools (the caller
 * asks without).
 */
async function withTools(
  run: AgenticRun,
  toolbox: Toolbox,
  limits: AgenticLimits,
  input: {
    validate: (content: string) => CommentaryValidationResult;
    lines?: Record<string, unknown>;
  }
): Promise<Answer | null> {
  const { validate } = input;
  const messages: ChatMessage[] = [
    { role: "system", content: systemPromptFor(run.payload, true) },
    { role: "user", content: buildUserMessage(run.payload, true, input.lines) }
  ];
  const deadlineAt = run.deadlineAt ?? Number.POSITIVE_INFINITY;
  const phase: ToolPhase = {
    calls: 0,
    traced: false,
    nudged: false,
    until: Math.min(run.now() + limits.toolPhaseMs, deadlineAt - ANSWER_RESERVE_MS)
  };
  const mustTrace = playedIsError(run.payload);
  for (let round = 0; round <= limits.maxRounds; round += 1) {
    const open =
      phase.calls < limits.toolBudget && run.now() < phase.until && round < limits.maxRounds;
    const asked = await askWithTools(run, messages, { round, open }, validate);
    if (!asked) return null;
    const { turn, check } = asked;
    if (turn.toolCalls.length) {
      await runCalls(run, toolbox, { turn, open, round }, { messages, phase, limits });
      continue;
    }
    if (mustTrace && open && !phase.traced && !phase.nudged) {
      phase.nudged = true;
      trace(`round ${round}`, "answered without tracing the refutation: sent back to trace it");
      messages.push(assistantMessage(turn), { role: "user", content: traceFirst(run.payload) });
      continue;
    }
    const content = turn.content ?? "";
    return { messages, content, check: check ?? validate(content) };
  }
  throw new CommentaryFailure(INVALID_ANSWER_ERROR, "validation_failed");
}

/**
 * The debug trace (CHATURANGA_COMMENTARY_TRACE=1, development only): each round's tool calls and
 * every claim check, in the main log, to see the model actually explore lines.
 */
function trace(event: string, data: unknown): void {
  if (process.env.CHATURANGA_COMMENTARY_TRACE !== "1") return;
  logger.info("commentary-trace", event, JSON.stringify(data));
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new CommentaryCancelledError();
}

/** The tools stay offered (so the conversation's tool turns stay valid) but may not be called. */
function closedOffer(messages: readonly ChatMessage[]): ToolOffer | undefined {
  return messages.some((message) => message.role === "tool")
    ? { tools: TOOL_DEFINITIONS, choice: "none" }
    : undefined;
}

/** The answer grounded in the facts and the tools' results, with one corrective retry. */
async function grounded(
  run: AgenticRun,
  answer: Answer,
  validate: (content: string) => CommentaryValidationResult
): Promise<Accepted & { messages: ChatMessage[]; content: string }> {
  if (answer.check.ok)
    return { ...answer.check, messages: answer.messages, content: answer.content };
  const messages: ChatMessage[] = [
    ...answer.messages,
    { role: "assistant", content: answer.content },
    {
      role: "user",
      content: buildRetryMessage(answer.check, run.payload, answerShapeFor(run.payload))
    }
  ];
  const { turn, check } = await run.ask(
    "validation_retry",
    messages,
    closedOffer(messages),
    validate
  );
  const content = turn.content ?? "";
  const result = check ?? validate(content);
  if (!result.ok) throw new CommentaryFailure(INVALID_ANSWER_ERROR, "validation_failed");
  return { ...result, messages, content };
}

/** Every claim checked; a failure to check (not a cancel) counts as a failed claim. */
async function checkAll(
  checker: ReturnType<typeof createClaimChecker>,
  claims: readonly unknown[]
): Promise<ClaimCheck[]> {
  const checks: ClaimCheck[] = [];
  for (const raw of claims) {
    try {
      checks.push(await checker.check(raw));
    } catch (error) {
      if (error instanceof CommentaryCancelledError) throw error;
      const claim = parseClaim(raw);
      checks.push({
        claim: "error" in claim ? null : claim,
        ok: false,
        reason: "It couldn't be checked; leave it out."
      });
    }
  }
  return checks;
}

function readClaims(checks: readonly ClaimCheck[]): Claim[] {
  return checks.flatMap((check) => (check.claim ? [check.claim] : []));
}

/** What is wrong with an answer's claims: the failed ones and the unbacked sentences. */
async function claimProblems(
  checker: ReturnType<typeof createClaimChecker>,
  answer: Accepted,
  payload: ReviewInsightPayload
) {
  const checks = await checkAll(checker, answer.claims ?? []);
  const claims = readClaims(checks);
  const unexplained = unexplainedVerdicts(answer.prose, claims);
  const unclaimed = unclaimedSentences(answer.prose, claims, payload).filter(
    (sentence) => !unexplained.includes(sentence)
  );
  const failed = checks.filter((check) => !check.ok);
  // Asked for in the revision; a trimmed answer can't add it, so it never blocks one.
  const missingVerdict = playedIsError(payload) ? missingVerdictClaim(checks, payload) : null;
  trace(
    "claims",
    checks.map((check) => ({
      claim: check.claim ?? "unreadable",
      ok: check.ok,
      reason: check.reason
    }))
  );
  return {
    checks,
    unclaimed,
    unexplained,
    missingVerdict,
    failed,
    clean: !failed.length && !unclaimed.length && !unexplained.length && !missingVerdict
  };
}

/** `answer` without the sentences of its failed claims and unbacked statements, re-validated. */
function trimmed(
  run: AgenticRun,
  toolbox: Toolbox,
  answer: Accepted,
  problems: Awaited<ReturnType<typeof claimProblems>>
): Accepted | null {
  const failedClaims = readClaims(problems.failed);
  const prose = dropSentences(answer.prose, failedClaims, [
    ...problems.unclaimed,
    ...problems.unexplained
  ]);
  if (!prose) return null;
  const check = validateCommentary(
    { body: prose, ...(answer.headline ? { headline: answer.headline } : {}) },
    run.payload,
    toolbox.grounding()
  );
  return check.ok ? check : null;
}

async function checkedClaims(
  run: AgenticRun,
  toolbox: Toolbox,
  answer: Accepted & { messages: ChatMessage[]; content: string }
): Promise<Accepted> {
  const checker = createClaimChecker(toolbox, DEFAULT_LIKELY_RATING);
  const first = await claimProblems(checker, answer, run.payload);
  if (first.clean) return answer;
  const messages: ChatMessage[] = [
    ...answer.messages,
    { role: "assistant", content: answer.content },
    { role: "user", content: revisionMessage(first, run.payload) }
  ];
  const validate = (content: string) => validateProse(content, run.payload, toolbox.grounding());
  const { turn, check } = await run.ask(
    "claim_revision",
    messages,
    closedOffer(messages),
    validate
  );
  const revised = check ?? validate(turn.content ?? "");
  if (revised.ok) {
    const second = await claimProblems(checker, revised, run.payload);
    if (second.clean) return revised;
    const kept = trimmed(run, toolbox, revised, second);
    if (kept) return kept;
  }
  const kept = trimmed(run, toolbox, answer, first);
  if (kept) return kept;
  throw new CommentaryFailure(INVALID_ANSWER_ERROR, "validation_failed");
}

function revisionMessage(
  problems: Pick<
    Awaited<ReturnType<typeof claimProblems>>,
    "checks" | "unclaimed" | "unexplained" | "missingVerdict"
  >,
  payload: ReviewInsightPayload
): string {
  return [
    "CLAIM CHECK. A deep search re-ran your claims and these don't hold:",
    [
      describeFailedClaims(problems.checks, problems.unclaimed, problems.unexplained),
      problems.missingVerdict
    ]
      .filter(Boolean)
      .join("\n"),
    "Rewrite the commentary with these fixed: correct each statement to what the search found, or drop it. Keep the voice, the length and the grounding rules; list every remaining checkable statement in claims.",
    `Return only the JSON object ${answerShapeFor(payload)}.`
  ].join("\n");
}
