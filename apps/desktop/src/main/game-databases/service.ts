/**
 * Installing, updating and removing game databases (sources.ts says what each takes). An install
 * fetches its files one at a time (download.ts: resumable, verified) and imports each in the
 * import worker (one transaction per file), then deletes the download.
 * - A catalogue database (replace) is built as `<id>.building.sqlite` and renamed over the
 *   installed copy only when complete, so the old copy works until then.
 * - A monthly source is built the same way on a first install (a stopped one continues with the
 *   months not imported yet); an update adds the new months to the installed copy, each month
 *   committed with the meta that lists it.
 * One install per database at a time (asking again joins it); Cancel stops it, keeping what is
 * already downloaded or imported for the next try. Remove stops it too, and an install asked for
 * while a removal runs waits for it to finish.
 */
import { mkdir, rename, rm, stat, unlink } from "node:fs/promises";
import { join } from "node:path";
import type {
  GameDatabaseOffers,
  GameDatabaseProgress,
  InstalledGameDatabase
} from "@chaturanga/shared/types/game-databases";
import { downloadVerified, DownloadStoppedError, type FetchLike } from "./download";
import type { ImportRunner } from "./import-runner";
import { buildingFile, closeReader, databaseFile, installedIds, metaAt } from "./readers";
import { planInstall, readSources, type PlannedPart, type SourceSnapshot } from "./sources";
import { INDEX_PLIES, type StoreMeta } from "./store";

/** How long the sources as read are reused before they are read again. */
const SOURCES_TTL_MS = 10 * 60_000;
/** Of each file's share of the progress bar, the download's part (the import takes the rest). */
const DOWNLOAD_SHARE = 0.3;

type ProgressSink = (progress: GameDatabaseProgress) => void;

export type GameDatabaseServiceOptions = {
  /** userData/game-databases. */
  dir: string;
  runner: ImportRunner;
  fetchImpl?: FetchLike;
  now?: () => number;
};

class InstallStoppedError extends Error {
  constructor() {
    super("Stopped.");
    this.name = "InstallStoppedError";
  }
}

export function createGameDatabaseService(options: GameDatabaseServiceOptions) {
  const { dir, runner } = options;
  // Looked up per request, so a fetch replaced later (the e2e run's network guard) is the one used.
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const now = options.now ?? Date.now;
  const downloads = join(dir, "downloads");
  const inFlight = new Map<
    string,
    { promise: Promise<InstalledGameDatabase | null>; controller: AbortController }
  >();
  const latest = new Map<string, GameDatabaseProgress>();
  const removing = new Map<string, Promise<void>>();
  let sources: { snapshot: SourceSnapshot; readAt: number } | null = null;
  let shuttingDown = false;

  async function snapshot(refresh: boolean): Promise<SourceSnapshot> {
    if (!refresh && sources && now() - sources.readAt < SOURCES_TTL_MS) return sources.snapshot;
    const read = await readSources(fetchImpl);
    // A failed read isn't kept: the next look tries again.
    sources = read.error ? null : { snapshot: read, readAt: now() };
    return read;
  }

  async function installed(): Promise<InstalledGameDatabase[]> {
    const list: InstalledGameDatabase[] = [];
    for (const id of await installedIds(dir)) {
      const path = databaseFile(dir, id);
      const meta = metaAt(path);
      if (meta?.id !== id) continue;
      list.push(describe(meta, await diskSize(path)));
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Installs or updates `id`; resolves null when it was stopped (Cancel, Remove, quitting). */
  function install(id: string, onProgress: ProgressSink): Promise<InstalledGameDatabase | null> {
    const running = inFlight.get(id);
    if (running) return running.promise;
    // Checked now, so that a bad id fails before anything is registered.
    databaseFile(dir, id);
    const controller = new AbortController();
    const report: ProgressSink = (progress) => {
      if (progress.state === "downloading" || progress.state === "importing")
        latest.set(id, progress);
      else latest.delete(id);
      onProgress(progress);
    };
    const promise = (removing.get(id) ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => {
        controller.signal.throwIfAborted();
        return runInstall(id, report, controller.signal);
      })
      .catch((error: unknown) => {
        const stopped = controller.signal.aborted || error instanceof DownloadStoppedError;
        report({
          ...idle(id),
          state: stopped ? "cancelled" : "failed",
          message: stopped ? undefined : error instanceof Error ? error.message : String(error)
        });
        if (stopped) return null;
        throw error;
      })
      .finally(() => {
        inFlight.delete(id);
        latest.delete(id);
      });
    inFlight.set(id, { promise, controller });
    return promise;
  }

  async function runInstall(
    id: string,
    report: ProgressSink,
    signal: AbortSignal
  ): Promise<InstalledGameDatabase> {
    report({ ...idle(id), state: "downloading", message: "Connecting…" });
    await mkdir(join(downloads, id), { recursive: true });
    const { plan, target, imported } = await prepare(id, signal);
    let parts = imported;
    for (const [index, part] of plan.parts.entries()) {
      if (shuttingDown) throw new InstallStoppedError();
      parts = [...new Set([...parts, part.key])];
      const meta = jobMeta(plan.meta, plan.mode === "append" ? parts : [part.key]);
      await installPart({ id, target, part, meta, report, signal }, index, plan.parts.length);
    }
    await promote(id, target, signal);
    await rm(join(downloads, id), { recursive: true, force: true });
    const finalPath = databaseFile(dir, id);
    const meta = metaAt(finalPath);
    if (!meta) throw new Error("The installed database couldn't be read.");
    const result = describe(meta, await diskSize(finalPath));
    report({ ...idle(id), state: "completed", percent: 100, games: result.games });
    return result;
  }

  /**
   * What the install takes and where it writes: a catalogue database into a new copy built from
   * scratch; a monthly source into the installed copy (an update), or into the copy a stopped first
   * install left (it continues with the months not imported yet).
   */
  async function prepare(id: string, signal: AbortSignal) {
    const finalPath = databaseFile(dir, id);
    const building = buildingFile(dir, id);
    const current = metaAt(finalPath);
    const read = await snapshot(true);
    signal.throwIfAborted();
    const appendTo = current?.origin === "monthly" ? finalPath : building;
    const resumed = appendTo === building ? metaAt(building) : current;
    const imported = resumed?.origin === "monthly" && resumed.id === id ? resumed.parts : [];
    const plan = planInstall(id, read, imported);
    if (plan.mode === "replace") await removeFiles(building);
    return { plan, target: plan.mode === "append" ? appendTo : building, imported };
  }

  /** Downloads one file and imports it, reporting both on the install's share of that file. */
  async function installPart(
    job: {
      id: string;
      target: string;
      part: PlannedPart;
      meta: ReturnType<typeof jobMeta>;
      report: ProgressSink;
      signal: AbortSignal;
    },
    index: number,
    count: number
  ): Promise<void> {
    const { id, target, part, report, signal } = job;
    const step = count > 1 ? { index: index + 1, count } : null;
    const share = (fraction: number) =>
      Math.min(99, Math.round(((index + fraction) / count) * 100));
    const filePath = join(downloads, id, `${part.key}.pgn.zst`);
    await downloadVerified(part.download, filePath, {
      fetchImpl,
      signal,
      onProgress: (doneBytes, totalBytes) =>
        report({
          ...idle(id),
          doneBytes,
          totalBytes,
          step,
          percent: share(totalBytes ? (doneBytes / totalBytes) * DOWNLOAD_SHARE : 0)
        })
    });
    report({ ...idle(id), state: "importing", step, percent: share(DOWNLOAD_SHARE) });
    const imported = (games: number) =>
      part.expectedGames ? Math.min(1, games / part.expectedGames) : 0;
    await runner(
      { dbPath: target, filePath, partKey: part.key, meta: job.meta },
      ({ games, bytes }) =>
        report({
          ...idle(id),
          state: "importing",
          games,
          doneBytes: bytes,
          step,
          percent: share(DOWNLOAD_SHARE + imported(games) * (1 - DOWNLOAD_SHARE))
        }),
      signal
    );
    await unlink(filePath).catch(() => undefined);
    // The installed copy changed (an update): its reader opens again with the new meta.
    closeReader(id);
  }

  /** A complete new copy takes the installed one's place. */
  async function promote(id: string, target: string, signal: AbortSignal): Promise<void> {
    const building = buildingFile(dir, id);
    if (target !== building) return;
    if (shuttingDown) throw new InstallStoppedError();
    signal.throwIfAborted();
    if (!metaAt(building)) throw new Error("The new copy of the database couldn't be read.");
    closeReader(id);
    const finalPath = databaseFile(dir, id);
    // The old copy's WAL files mustn't be read as the new copy's; the old file itself stays until
    // the rename replaces it in one step, so a crash or failed rename leaves it installed.
    await removeSidecars(finalPath);
    await rename(building, finalPath);
  }

  /**
   * The meta an import writes: the plan's, versioned by the newest file imported (the worker keeps
   * the database's first install date).
   */
  function jobMeta(planned: ReturnType<typeof planInstall>["meta"], parts: readonly string[]) {
    const version =
      planned.origin === "monthly"
        ? ([...parts].sort().at(-1) ?? planned.version)
        : planned.version;
    return {
      ...planned,
      version,
      indexPlies: INDEX_PLIES,
      installedAt: now(),
      updatedAt: now()
    };
  }

  function cancel(id: string): void {
    inFlight.get(id)?.controller.abort(new InstallStoppedError());
  }

  async function remove(id: string): Promise<void> {
    const finalPath = databaseFile(dir, id);
    // The install running now stops; one asked for from here on waits for the removal (both
    // settled before anything awaits, so the removal never waits for an install waiting for it).
    const running = inFlight.get(id);
    running?.controller.abort(new InstallStoppedError());
    const before = [removing.get(id), running?.promise].flatMap((wait) => (wait ? [wait] : []));
    const removal = removeNow(id, finalPath, before);
    removing.set(id, removal);
    try {
      await removal;
    } finally {
      if (removing.get(id) === removal) removing.delete(id);
    }
  }

  async function removeNow(
    id: string,
    finalPath: string,
    before: readonly Promise<unknown>[]
  ): Promise<void> {
    await Promise.allSettled(before);
    closeReader(id);
    await removeFiles(buildingFile(dir, id));
    await rm(join(downloads, id), { recursive: true, force: true });
    await removeFiles(finalPath);
  }

  /** Quitting: running installs stop (downloads and imported files stay for the next try). */
  async function stopAll(timeoutMs = 3_000): Promise<void> {
    shuttingDown = true;
    const running = [...inFlight.values()];
    for (const { controller } of running) controller.abort(new InstallStoppedError());
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      Promise.allSettled(running.map((item) => item.promise)),
      new Promise((resolve) => (timer = setTimeout(resolve, timeoutMs)))
    ]);
    clearTimeout(timer);
  }

  return {
    installed,
    offers: async (refresh = false): Promise<GameDatabaseOffers> => {
      const read = await snapshot(refresh);
      return { offers: read.offers, error: read.error };
    },
    install,
    cancel,
    remove,
    stopAll,
    active: () => [...latest.values()]
  };
}

export type GameDatabaseService = ReturnType<typeof createGameDatabaseService>;

function idle(databaseId: string): GameDatabaseProgress {
  return {
    databaseId,
    state: "downloading",
    doneBytes: 0,
    totalBytes: null,
    percent: null,
    games: 0,
    step: null
  };
}

function describe(meta: StoreMeta, fileSizeBytes: number): InstalledGameDatabase {
  return {
    id: meta.id,
    name: meta.name,
    description: meta.description,
    origin: meta.origin,
    version: meta.version,
    sha256: meta.sha256,
    games: meta.games,
    players: meta.players,
    fileSizeBytes,
    installedAt: meta.installedAt,
    updatedAt: meta.updatedAt,
    credit: meta.credit
  };
}

async function diskSize(path: string): Promise<number> {
  let total = 0;
  for (const file of [path, `${path}-wal`]) {
    total += await stat(file).then(
      (info) => info.size,
      () => 0
    );
  }
  return total;
}

/** A database file and SQLite's files beside it. */
async function removeFiles(path: string): Promise<void> {
  await removeSidecars(path);
  await rm(path, { force: true });
}

/** SQLite's files beside a database file. */
async function removeSidecars(path: string): Promise<void> {
  for (const file of [`${path}-wal`, `${path}-shm`]) await rm(file, { force: true });
}
