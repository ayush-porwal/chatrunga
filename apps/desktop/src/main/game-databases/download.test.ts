import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadVerified, DownloadStoppedError, type DownloadPart } from "./download";

const DATA = Buffer.from("0123456789".repeat(1000));
const SHA = createHash("sha256").update(DATA).digest("hex");
const URL_ = "https://github.com/ayush-porwal/chatrunga/releases/download/databases/x.pgn.zst";
const STORAGE = "https://release-assets.githubusercontent.com/x";

let dir = "";
/** Removes the test's scratch folder (and anything else a test left running). */
function cleanup(): void {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
}

function target(): string {
  dir = mkdtempSync(join(tmpdir(), "game-db-download-"));
  return join(dir, "x.pgn.zst");
}

const part = (overrides: Partial<DownloadPart> = {}): DownloadPart => ({
  url: URL_,
  sha256: SHA,
  sizeBytes: DATA.length,
  maxBytes: DATA.length,
  isAllowedUrl: (url) => url.startsWith("https://github.com/") || url.startsWith(STORAGE),
  ...overrides
});

/** A body that sends `bytes` and then fails once they reached `partPath`, like a dropped connection. */
function brokenBody(bytes: Buffer, partPath: string): ReadableStream<Uint8Array> {
  let sent = false;
  return new ReadableStream({
    async pull(controller) {
      if (!sent) {
        sent = true;
        controller.enqueue(new Uint8Array(bytes));
        return;
      }
      await vi.waitFor(
        () => expect(statSync(partPath, { throwIfNoEntry: false })?.size).toBe(bytes.length),
        { interval: 1 }
      );
      controller.error(new Error("connection reset"));
    }
  });
}

/**
 * A release download: github.com redirects to storage, which serves `data` with an ETag and
 * honours Range + If-Range. `cutAt` makes the first full response drop after that many bytes.
 */
function server(data: Buffer, options: { cutAt?: number; partPath?: string; etag?: string } = {}) {
  const requests: { url: string; headers: Record<string, string | undefined> }[] = [];
  let cut = options.cutAt;
  const etag = options.etag ?? '"v1"';
  const fetchImpl = async (url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string | undefined>;
    requests.push({ url, headers });
    if (url === URL_) return new Response(null, { status: 302, headers: { location: STORAGE } });
    const range = /^bytes=(\d+)-$/.exec(headers.Range ?? "");
    if (range && headers["If-Range"] === etag) {
      const start = Number(range[1]);
      return new Response(new Uint8Array(data.subarray(start)), {
        status: 206,
        headers: {
          etag,
          "content-length": String(data.length - start),
          "content-range": `bytes ${start}-${data.length - 1}/${data.length}`
        }
      });
    }
    const body =
      cut !== undefined
        ? brokenBody(data.subarray(0, cut), options.partPath ?? "")
        : new Uint8Array(data);
    cut = undefined;
    return new Response(body, {
      status: 200,
      headers: { etag, "content-length": String(data.length) }
    });
  };
  return { fetchImpl, requests };
}

const options = (fetchImpl: (url: string, init?: RequestInit) => Promise<Response>) => ({
  fetchImpl,
  signal: new AbortController().signal,
  onProgress: () => undefined
});

describe("downloadVerified", () => {
  afterEach(cleanup);

  it("follows the release redirect, verifies the file and puts it in place", async () => {
    const file = target();
    const { fetchImpl, requests } = server(DATA);
    await downloadVerified(part(), file, options(fetchImpl));
    expect(readFileSync(file).equals(DATA)).toBe(true);
    expect(existsSync(`${file}.part`)).toBe(false);
    expect(requests.map((request) => request.url)).toStrictEqual([URL_, STORAGE]);
    // Found verified on disk the next time: nothing is fetched.
    await downloadVerified(part(), file, options(fetchImpl));
    expect(requests).toHaveLength(2);
  });

  it("resumes a cut download where it stopped, for the same version only", async () => {
    const file = target();
    const { fetchImpl, requests } = server(DATA, { cutAt: 4000, partPath: `${file}.part` });
    await expect(downloadVerified(part(), file, options(fetchImpl))).rejects.toThrow(
      /connection reset/
    );
    expect(readFileSync(`${file}.part`)).toHaveLength(4000);
    await downloadVerified(part(), file, options(fetchImpl));
    expect(readFileSync(file).equals(DATA)).toBe(true);
    expect(requests.at(-1)?.headers).toMatchObject({ Range: "bytes=4000-", "If-Range": '"v1"' });
  });

  it("deletes a file whose checksum doesn't match, so the next try starts over", async () => {
    const file = target();
    const { fetchImpl } = server(DATA);
    await expect(
      downloadVerified(part({ sha256: "0".repeat(64) }), file, options(fetchImpl))
    ).rejects.toThrow(/checksum/);
    expect(existsSync(file)).toBe(false);
    expect(existsSync(`${file}.part`)).toBe(false);
    expect(existsSync(`${file}.part.validator`)).toBe(false);
  });

  it("refuses a server of the wrong size, a disallowed redirect, and stops when asked", async () => {
    const file = target();
    const { fetchImpl } = server(DATA);
    await expect(
      downloadVerified(part({ sizeBytes: 10, maxBytes: 10 }), file, options(fetchImpl))
    ).rejects.toThrow(/size/);
    await expect(
      downloadVerified(
        part({ isAllowedUrl: (url) => url.startsWith("https://github.com/") }),
        file,
        options(fetchImpl)
      )
    ).rejects.toThrow(/may not use/);
    const controller = new AbortController();
    controller.abort();
    await expect(
      downloadVerified(part(), file, { ...options(fetchImpl), signal: controller.signal })
    ).rejects.toBeInstanceOf(DownloadStoppedError);
  });
});
