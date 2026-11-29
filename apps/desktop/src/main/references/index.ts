import { app } from "electron";
import { join } from "node:path";
import type { ReviewInsightPayload } from "@chaturanga/shared/schemas";
import type { OpeningStatsSource, TablebasePosition } from "@chaturanga/shared/types/references";
import { settingsRepository } from "../db/repositories";
import { getLichessAccountStore } from "../lichess";
import { MASTERS_ATTRIBUTION, MASTERS_NAME, withReferenceFacts } from "./enrich";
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

/**
 * The commentator's tools' reference lookups (main/commentary/engine-oracle.ts): the tablebase
 * (online only: null when Settings → AI's online sources are off) and opening statistics from the
 * masters database (online) and the installed game databases.
 */
export async function referenceLookups(): Promise<{
  tablebase: ((fen: string) => Promise<TablebasePosition | null>) | null;
  openings: (fen: string) => Promise<OpeningStatsSource[]>;
}> {
  const online = settingsRepository.getAll().onlineReferenceSources ? lichessReferences() : null;
  const { localOpeningSources } = await import("../game-databases");
  return {
    tablebase: online ? (fen) => online.tablebase(fen) : null,
    openings: async (fen) => {
      const masters = online ? await online.masters(fen).catch(() => null) : null;
      const local = await localOpeningSources(fen).catch(() => []);
      return [
        ...(masters
          ? [
              {
                kind: "masters" as const,
                name: MASTERS_NAME,
                attribution: MASTERS_ATTRIBUTION,
                position: masters
              }
            ]
          : []),
        ...local
      ];
    }
  };
}
