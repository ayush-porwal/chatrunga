import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * A file electron-vite emits beside the main entry (out/main: the worker threads, the opening
 * book), found from the module asking for it (`moduleUrl`, its `import.meta.url`). A lazily loaded
 * module runs from the build's chunks folder (out/main/chunks), so its own folder is one too deep.
 * From the sources (tests) it is the module's folder, where the bundled file doesn't exist.
 */
export function bundledMainFile(moduleUrl: string, name: string): string {
  const folder = dirname(fileURLToPath(moduleUrl));
  return join(basename(folder) === "chunks" ? dirname(folder) : folder, name);
}
