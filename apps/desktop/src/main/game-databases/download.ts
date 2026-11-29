/**
 * Downloads one file of a game database (a catalogue asset, or a month of a monthly source) to
 * disk, resumably and verified. Data goes to `<file>.part`; a download cut short resumes from where
 * it stopped (HTTP Range), but only while the server's ETag / Last-Modified matches the one the
 * partial file was started with, so two versions never mix. Every hop (redirects included) must be
 * an allowed https host; a file larger than allowed, of the wrong size or with the wrong SHA-256 is
 * deleted and refused. Only a verified file is renamed into place.
 */
import { createReadStream, createWriteStream } from "node:fs";
import { readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { isHtmlContentType } from "../databases/dataset-validation";
import { parseContentLength, rangeSize, rangeStart, rangeTotal } from "../databases/http-range";
import { errorCode } from "../system-error";
import { readableFromBody } from "../web-stream";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type DownloadPart = {
  url: string;
  /** Lowercase hex; the file is refused when it doesn't match. */
  sha256: string;
  /** The exact size, when the source says it. */
  sizeBytes: number | null;
  /** Larger than this, the download is refused. */
  maxBytes: number;
  /** Whether a request (or a redirect it follows) may go to `url`. */
  isAllowedUrl: (url: string) => boolean;
};

/** The download was stopped (Cancel, quitting); not a failure to report. */
export class DownloadStoppedError extends Error {
  constructor() {
    super("Stopped.");
    this.name = "DownloadStoppedError";
  }
}

const PROGRESS_INTERVAL_MS = 120;
/** No data for this long: the download is abandoned (its `.part` stays for a resume). */
const STALL_TIMEOUT_MS = 60_000;
const MAX_REDIRECTS = 5;
/** Byte offsets must address the file as stored, so no transfer encoding may apply. */
const IDENTITY = { "Accept-Encoding": "identity" };
const RESTART = Symbol("restart");

/** Downloads `part` to `filePath` (or finds it there, verified, from an earlier attempt). */
export async function downloadVerified(
  part: DownloadPart,
  filePath: string,
  options: {
    fetchImpl?: FetchLike;
    signal: AbortSignal;
    onProgress: (doneBytes: number, totalBytes: number | null) => void;
  }
): Promise<void> {
  const fetchImpl = options.fetchImpl ?? fetch;
  // A file downloaded and verified before (its import was stopped): no need to fetch it again.
  if ((await fileSize(filePath)) > 0) {
    if (await matches(filePath, part)) return;
    await unlink(filePath);
  }
  const partPath = `${filePath}.part`;
  const validatorPath = `${partPath}.validator`;
  const stall = new AbortController();
  const stalled = () => stall.abort(new Error("The download stalled. Try again to resume it."));
  let stallTimer = setTimeout(stalled, STALL_TIMEOUT_MS);
  const touch = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(stalled, STALL_TIMEOUT_MS);
  };
  const aborted = AbortSignal.any([options.signal, stall.signal]);
  const discard = async () => {
    await unlink(partPath).catch(() => undefined);
    await unlink(validatorPath).catch(() => undefined);
  };

  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = await downloadOnce();
      if (result !== RESTART) break;
      await discard();
      if (attempt === 2) throw new Error("The download couldn't be resumed. Try again later.");
    }
    aborted.throwIfAborted();
    const size = await fileSize(partPath);
    if (part.sizeBytes !== null && size !== part.sizeBytes) {
      await discard();
      throw new Error("The downloaded file isn't the size its source lists. Try again later.");
    }
    if ((await sha256Of(partPath)) !== part.sha256) {
      await discard();
      throw new Error(
        "The downloaded file didn't match its checksum, so it was deleted. Try again."
      );
    }
    await rename(partPath, filePath);
    await unlink(validatorPath).catch(() => undefined);
  } catch (error) {
    if (options.signal.aborted) throw new DownloadStoppedError();
    throw aborted.aborted ? aborted.reason : error;
  } finally {
    clearTimeout(stallTimer);
  }

  async function downloadOnce(): Promise<void | typeof RESTART> {
    const transfer = await startTransfer();
    if (transfer === RESTART || transfer === COMPLETE)
      return transfer === RESTART ? RESTART : undefined;
    const { body, resumed, startBytes, totalBytes } = transfer;
    let doneBytes = startBytes;
    let lastEmitAt = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        touch();
        doneBytes += chunk.byteLength;
        if (doneBytes > part.maxBytes) {
          callback(new Error("The file is larger than allowed."));
          return;
        }
        const now = Date.now();
        if (now - lastEmitAt >= PROGRESS_INTERVAL_MS) {
          lastEmitAt = now;
          options.onProgress(doneBytes, totalBytes);
        }
        callback(null, chunk);
      }
    });
    await pipeline(
      readableFromBody(body),
      meter,
      createWriteStream(partPath, { flags: resumed ? "a" : "w" }),
      { signal: aborted }
    );
    options.onProgress(doneBytes, totalBytes);
    if (totalBytes !== null && doneBytes !== totalBytes) {
      throw new Error("The download ended early. Try again to resume it.");
    }
  }

  /**
   * Asks for the file (the rest of it, when a partial of the same version is there): what to
   * write, or that the partial is already complete, or that it has to start over.
   */
  async function startTransfer(): Promise<Transfer | typeof RESTART | typeof COMPLETE> {
    const validator = (await readFile(validatorPath, "utf8").catch(() => "")).trim();
    // A partial with no recorded version can't be continued safely: start over.
    if (!validator) await unlink(partPath).catch(() => undefined);
    const offset = validator ? await fileSize(partPath) : 0;
    const response = await request(
      fetchImpl,
      part,
      offset ? { ...IDENTITY, Range: `bytes=${offset}-`, "If-Range": validator } : IDENTITY,
      aborted
    );
    touch();
    if (response.status === 416 && offset) {
      await response.body?.cancel();
      // Same version and nothing past `offset`: complete if that is the whole file.
      return rangeTotal(response.headers.get("content-range")) === offset ? COMPLETE : RESTART;
    }
    const body = await usableBody(response);
    const resumed = response.status === 206;
    if (resumed && rangeStart(response.headers.get("content-range")) !== offset) {
      await body.cancel();
      return RESTART;
    }
    const startBytes = resumed ? offset : 0;
    if (!resumed) await recordValidator(validatorPath, response.headers);
    const totalBytes = totalOf(response, startBytes, part);
    if (!sizeFits(totalBytes, part)) {
      await body.cancel();
      await discard();
      throw new Error("The file on the server isn't the size its source lists. Try again later.");
    }
    return { body, resumed, startBytes, totalBytes };
  }
}

const COMPLETE = Symbol("complete");

type Transfer = {
  body: ReadableStream<Uint8Array>;
  resumed: boolean;
  startBytes: number;
  totalBytes: number | null;
};

/** The body of a response the file can be written from; a refusal or a web page throws. */
async function usableBody(response: Response): Promise<ReadableStream<Uint8Array>> {
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`Download failed (${response.status} ${response.statusText})`);
  }
  if (isHtmlContentType(response.headers.get("content-type"))) {
    await response.body.cancel();
    throw new Error("The server sent a web page instead of the database.");
  }
  return response.body;
}

/** The whole file's size, as the response tells it (`startBytes` are in the partial already). */
function totalOf(response: Response, startBytes: number, part: DownloadPart): number | null {
  const remaining = parseContentLength(response.headers.get("content-length"));
  if (remaining !== null) return startBytes + remaining;
  if (response.status === 206) return rangeSize(response.headers.get("content-range"));
  return part.sizeBytes;
}

/** Whether a file of `totalBytes` is within the limit and the size its source lists. */
function sizeFits(totalBytes: number | null, part: DownloadPart): boolean {
  if (totalBytes === null) return true;
  return totalBytes <= part.maxBytes && (part.sizeBytes === null || totalBytes === part.sizeBytes);
}

/** A GET that follows redirects itself, so that every hop's host can be checked first. */
async function request(
  fetchImpl: FetchLike,
  part: DownloadPart,
  headers: Record<string, string>,
  signal: AbortSignal
): Promise<Response> {
  let url = part.url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!part.isAllowedUrl(url))
      throw new Error("The download was sent to a server it may not use.");
    const response = await fetchImpl(url, { headers, signal, redirect: "manual" });
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) return response;
    await response.body?.cancel();
    url = new URL(location, url).href;
  }
  throw new Error("The download was redirected too many times.");
}

/** A new version starts: its ETag / Last-Modified is what a later resume must match. */
async function recordValidator(validatorPath: string, headers: Headers): Promise<void> {
  const validator = headers.get("etag") ?? headers.get("last-modified");
  if (validator) await writeFile(validatorPath, validator);
  else await unlink(validatorPath).catch(() => undefined);
}

async function matches(filePath: string, part: DownloadPart): Promise<boolean> {
  if (part.sizeBytes !== null && (await stat(filePath)).size !== part.sizeBytes) return false;
  return (await sha256Of(filePath)) === part.sha256;
}

/** The file's size; 0 when it doesn't exist. */
async function fileSize(path: string): Promise<number> {
  try {
    return (await stat(path)).size;
  } catch (error) {
    if (errorCode(error) === "ENOENT") return 0;
    throw error;
  }
}

async function sha256Of(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(filePath), hash);
  return hash.digest("hex");
}
