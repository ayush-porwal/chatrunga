/**
 * Adds the reference facts to commentary payloads before they are sent (llm/reference-facts.ts):
 * the endgame tablebase's verdict (seven pieces or fewer) and opening statistics from the masters
 * database and the installed game databases. Online sources are asked only when the setting allows;
 * anything that fails or doesn't answer is simply left out, so commentary never waits on them for
 * long and works offline from local data.
 */
import { reviewInsightPayloadSchema, type ReviewInsightPayload } from "@chaturanga/shared/schemas";
import {
  TABLEBASE_MAX_PIECES,
  buildOpeningFacts,
  buildTablebaseFacts,
  pieceCount
} from "@chaturanga/shared/llm/reference-facts";
import type { OpeningStatsSource } from "@chaturanga/shared/types/references";
import type { LichessReferences } from "./lichess-references";

/** The masters database is asked about the first 30 moves only (theory ends long before). */
const MASTERS_MAX_PLY = 60;

export const MASTERS_NAME = "Lichess masters database";
export const MASTERS_ATTRIBUTION = "Masters games from the Lichess masters database (lichess.org)";
const TABLEBASE_ATTRIBUTION = "Endgame tablebase by Lichess (tablebase.lichess.org)";

export type ReferenceDeps = {
  /** Lichess's tablebase and masters database; null when online sources are off. */
  online: LichessReferences | null;
  /** The installed game databases' records of a position. */
  local: (fen: string) => Promise<OpeningStatsSource[]>;
};

/**
 * The payloads with their reference facts, in the same order, and each one's credit lines (the
 * sources its facts came from, to show with its commentary). In a batch (a game's moves), once the
 * masters database no longer knows a position, later moves aren't asked about: the game has left
 * the known games. Once `signal` aborts (the request moved on), no more lookups are made.
 */
export async function withReferenceFacts(
  payloads: readonly ReviewInsightPayload[],
  deps: ReferenceDeps,
  signal?: AbortSignal
): Promise<{ payloads: ReviewInsightPayload[]; credits: string[][] }> {
  const order = [...payloads.keys()].sort((a, b) => payloads[a].game.ply - payloads[b].game.ply);
  const result = [...payloads];
  const credits: string[][] = payloads.map(() => []);
  const batch = { mastersLeftBook: false };
  for (const index of order) {
    if (signal?.aborted) break;
    const payload = payloads[index];
    const { fenBefore, san } = payload.game;
    const sources = await openingSources(payload, deps, batch, signal);
    const opening = buildOpeningFacts({ fenBefore, playedSan: san, sources });
    const tablebase = await tablebaseFacts(payload, deps, signal);
    if (!opening && !tablebase) continue;
    const enriched = reviewInsightPayloadSchema.safeParse({
      ...payload,
      ...(opening ? { opening } : {}),
      ...(tablebase ? { tablebase } : {})
    });
    if (!enriched.success) continue;
    result[index] = enriched.data;
    credits[index] = [
      ...(opening ? sources.filter(hasGames).map((source) => source.attribution) : []),
      ...(tablebase ? [TABLEBASE_ATTRIBUTION] : [])
    ];
  }
  return { payloads: result, credits };
}

/** The masters database's (while the batch is still in book) and the installed databases' records. */
async function openingSources(
  payload: ReviewInsightPayload,
  deps: ReferenceDeps,
  batch: { mastersLeftBook: boolean },
  signal: AbortSignal | undefined
): Promise<OpeningStatsSource[]> {
  const { fenBefore, ply } = payload.game;
  const sources: OpeningStatsSource[] = [];
  const masters =
    deps.online && !batch.mastersLeftBook && ply <= MASTERS_MAX_PLY
      ? await deps.online.masters(fenBefore, signal)
      : null;
  if (masters) {
    sources.push({
      kind: "masters",
      name: MASTERS_NAME,
      attribution: MASTERS_ATTRIBUTION,
      position: masters
    });
    if (masters.white + masters.draws + masters.black === 0) batch.mastersLeftBook = true;
  }
  sources.push(...(await deps.local(fenBefore).catch(() => [])));
  return sources;
}

/** The tablebase's verdict on the move, for seven pieces or fewer (online only). */
async function tablebaseFacts(
  payload: ReviewInsightPayload,
  deps: ReferenceDeps,
  signal: AbortSignal | undefined
) {
  const { fenBefore, san } = payload.game;
  if (!deps.online || pieceCount(fenBefore) > TABLEBASE_MAX_PIECES) return undefined;
  const position = await deps.online.tablebase(fenBefore, signal);
  return position ? buildTablebaseFacts({ fenBefore, playedSan: san, position }) : undefined;
}

function hasGames(source: OpeningStatsSource): boolean {
  const { white, draws, black } = source.position;
  return white + draws + black > 0;
}
