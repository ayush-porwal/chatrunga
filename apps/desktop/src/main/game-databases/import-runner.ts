import { existsSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { bundledMainFile } from "../bundled-file";
import type { ImportProgress } from "./importer";
import type { ImportJob, ImportResult } from "./import-job";

/** Runs an import somewhere (the worker thread in the app; tests run it in their own thread). */
export type ImportRunner = (
  job: ImportJob,
  onProgress: (progress: ImportProgress) => void,
  signal: AbortSignal
) => Promise<ImportResult>;

const IMPORT_WORKER = bundledMainFile(import.meta.url, "game-database-import-worker.js");

type WorkerMessage =
  | ({ type: "progress" } & ImportProgress)
  | { type: "done"; result: ImportResult }
  | { type: "error"; message: string };

/**
 * Imports in a worker thread (import-worker.ts, bundled beside the main entry). Aborting `signal`
 * terminates the worker: its transaction never commits, so the database stays as it was. Settles
 * exactly once, also when the worker crashes or exits without an answer.
 */
export const workerImportRunner: ImportRunner = (job, onProgress, signal) =>
  new Promise<ImportResult>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    if (!existsSync(IMPORT_WORKER)) {
      reject(new Error("The game database importer is missing from this installation."));
      return;
    }
    const worker = new Worker(IMPORT_WORKER, { workerData: job });
    let settled = false;
    const finish = (outcome: { result: ImportResult } | { error: unknown }) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", abort);
      void worker.terminate();
      if ("result" in outcome) resolve(outcome.result);
      else reject(outcome.error);
    };
    const abort = () => finish({ error: signal.reason });
    signal.addEventListener("abort", abort, { once: true });
    worker.on("message", (message: WorkerMessage) => {
      if (message.type === "progress") onProgress({ games: message.games, bytes: message.bytes });
      else if (message.type === "done") finish({ result: message.result });
      else finish({ error: new Error(`The import failed: ${message.message}`) });
    });
    worker.once("error", (error: unknown) =>
      finish({
        error: new Error(
          `The importer crashed (${error instanceof Error ? error.message : String(error)})`
        )
      })
    );
    worker.once("exit", (code) =>
      // After any message still queued from the worker, which wins if there is one.
      setImmediate(() =>
        finish({ error: new Error(`The importer stopped without an answer (exit code ${code})`) })
      )
    );
  });
