import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { bundledMainFile } from "./bundled-file";

const main = join("/app", "out", "main");
const url = (...parts: string[]) => pathToFileURL(join(main, ...parts)).href;

describe("bundledMainFile", () => {
  it("finds a bundled worker beside the main entry, from the entry or a lazily loaded chunk", () => {
    const worker = join(main, "repertoire-import-worker.js");
    expect(bundledMainFile(url("index.js"), "repertoire-import-worker.js")).toBe(worker);
    // The repertoire service loads lazily: its code runs from out/main/chunks.
    expect(bundledMainFile(url("chunks", "service-abc.js"), "repertoire-import-worker.js")).toBe(
      worker
    );
  });
});
