/** Worker thread: one game database import (import-job.ts), so the main process stays responsive. */
import { parentPort, workerData } from "node:worker_threads";
import { runImportJob, type ImportJob } from "./import-job";

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the runner starts this worker with an ImportJob
runImportJob(workerData as ImportJob, (progress) =>
  parentPort?.postMessage({ type: "progress", ...progress })
).then(
  (result) => parentPort?.postMessage({ type: "done", result }),
  (error: unknown) =>
    parentPort?.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : String(error)
    })
);
