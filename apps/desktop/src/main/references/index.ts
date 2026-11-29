import { app } from "electron";
import { join } from "node:path";
import type { ReviewInsightPayload } from "@chaturanga/shared/schemas";
import { settingsRepository } from "../db/repositories";
import { getLichessAccountStore } from "../lichess";
import { withReferenceFacts } from "./enrich";
import { createLichessReferences, type LichessReferences } from "./lichess-references";

let lichess: LichessReferences | null = null;

function lichessReferences(): LichessReferences {
  lichess ??= createLichessReferences({
    token: () => getLichessAccountStore().getToken(),
    cachePath: join(app.getPath("userData"), "lichess-references.json")
  });
  return lichess;
}

/**
 * The commentary payloads with the tablebase's and the opening statistics' facts added (and each
 * one's credit lines): Lichess (online) only when Settings → AI allows it, the installed game
 * databases always. `signal` stops the lookups when the request is cancelled.
 */
export async function addReferenceFacts(
  payloads: readonly ReviewInsightPayload[],
  signal?: AbortSignal
): Promise<{ payloads: ReviewInsightPayload[]; credits: string[][] }> {
  const online = settingsRepository.getAll().onlineReferenceSources;
  const { localOpeningSources } = await import("../game-databases");
  return withReferenceFacts(
    payloads,
    { online: online ? lichessReferences() : null, local: localOpeningSources },
    signal
  );
}
