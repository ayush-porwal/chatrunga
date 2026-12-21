// Launches the built Chaturanga app for the smoke journeys: a throwaway profile per test, no
// network, no native dialogs, nothing sent anywhere. Never points at a real profile.
import {
  _electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page
} from "@playwright/test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ChaturangaApi } from "../../../packages/shared/src/ipc/chaturanga-api";

export const desktopDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Every request the app makes goes here and is refused (port 9: discard, nothing listens). */
const BLACKHOLE = "http://127.0.0.1:9";

/**
 * The app under test: the electron-vite build (`out/main/index.js`) on the Electron from
 * node_modules by default. `CHATURANGA_E2E_EXECUTABLE=<path>` runs a packaged app's executable
 * instead; `CHATURANGA_E2E_PACKAGED=1` finds the one electron-builder left in `dist/`.
 */
export function appTarget(): { executablePath: string; args: string[]; packaged: boolean } {
  const explicit = process.env.CHATURANGA_E2E_EXECUTABLE;
  if (explicit) return { executablePath: resolve(explicit), args: [], packaged: true };
  if (process.env.CHATURANGA_E2E_PACKAGED === "1")
    return { executablePath: findPackagedExecutable(), args: [], packaged: true };
  const main = join(desktopDir, "out/main/index.js");
  if (!existsSync(main))
    throw new Error(`${main} is missing: run \`pnpm build\` in apps/desktop first.`);
  const electron = createRequire(join(desktopDir, "package.json"))("electron") as unknown as string;
  return { executablePath: electron, args: [main], packaged: false };
}

/** The unpacked app electron-builder wrote for this OS and CPU (`--dir`, or any target's staging folder). */
function findPackagedExecutable(distDir = join(desktopDir, "dist")): string {
  const folders = existsSync(distDir)
    ? readdirSync(distDir).filter((name) => statSync(join(distDir, name)).isDirectory())
    : [];
  // electron-builder names x64 folders without a suffix (`mac`, `linux-unpacked`, `win-unpacked`).
  const archMatches = (name: string) =>
    process.arch === "x64"
      ? !/-(arm64|ia32|armv7l|universal)/.test(name)
      : name.includes(process.arch);
  const candidates: string[] = [];
  for (const folder of folders.filter(archMatches)) {
    const path = join(distDir, folder);
    if (process.platform === "darwin" && folder.startsWith("mac")) {
      candidates.push(join(path, "Chaturanga.app/Contents/MacOS/Chaturanga"));
    } else if (process.platform === "win32" && folder.startsWith("win")) {
      candidates.push(join(path, "Chaturanga.exe"));
    } else if (process.platform === "linux" && folder.startsWith("linux")) {
      // The executable is named after the package; the only other executables are Chromium helpers.
      for (const file of readdirSync(path)) {
        const full = join(path, file);
        const stat = statSync(full);
        if (stat.isFile() && stat.mode & 0o111 && !/^chrome|\.so(\.|$)/.test(file))
          candidates.push(full);
      }
    }
  }
  const found = candidates.find((path) => existsSync(path));
  if (!found)
    throw new Error(`No packaged app for ${process.platform}-${process.arch} under ${distDir}.`);
  return found;
}

export type LaunchedApp = { app: ElectronApplication; page: Page; pageErrors: string[] };

/** How a launch differs from a normal start. */
type LaunchOptions = {
  /**
   * Maia 3 is the app's deterministic stand-in (`CHATURANGA_E2E_MAIA3=fixture`, main's
   * maia/model-path.ts): installed, its "Maia (managed)" engine listed, answering at once, so no
   * journey downloads the model. Off, Maia 3 isn't installed (its download is offered).
   */
  maia3Fixture?: boolean;
};

/** What a launch leaves behind to explain a quit that hangs: its profile and its console's tail. */
const launches = new WeakMap<
  ElectronApplication,
  { profile: string; output: string[]; logStart: number }
>();
/** Lines of the app's stdout and stderr kept per launch. */
const OUTPUT_LINES = 200;

/**
 * Starts the app on `profile` and makes it safe to drive: network refused (Chromium through a dead
 * proxy, Node's fetch through the same proxy and a guard that only serves `routeToFile` URLs),
 * analytics and updates off, native open/save/message dialogs and external links stubbed.
 */
async function launchApp(profile: string, options: LaunchOptions = {}): Promise<LaunchedApp> {
  const target = appTarget();
  // Where this launch's lines start in main.log (a profile launched before has some already).
  const logStart = readMainLog(profile).length;
  const env = launchEnv(profile, options);
  const switches = [`--proxy-server=${BLACKHOLE}`];
  // CHATURANGA_E2E_SMALL_SCREEN=1: the window GitHub's Windows runners give the app (a 1024×768
  // screen at 1×, less the title bar, the resize borders and the taskbar), to check layout
  // assumptions before CI does.
  const smallScreen = process.env.CHATURANGA_E2E_SMALL_SCREEN === "1";
  if (smallScreen) switches.push("--force-device-scale-factor=1");
  // Run locally on macOS, the window never shows on screen, so a run doesn't cover the developer's
  // work (CHATURANGA_E2E_FOREGROUND=1 to watch it); Chromium mustn't slow or skip frames for a window
  // it sees as hidden. On CI, and on Linux and Windows (where a never-shown window gets no frames and
  // every journey crawls), the window shows as in normal use.
  const background =
    process.platform === "darwin" &&
    !process.env.CI &&
    process.env.CHATURANGA_E2E_FOREGROUND !== "1";
  if (background) {
    env.CHATURANGA_E2E_BACKGROUND = "1";
    switches.push("--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding");
  }
  // macOS: Chromium keeps its cookie key in the login keychain under "Chaturanga Safe Storage". An
  // item an installed Chaturanga created belongs to that build's signature, so a freshly packaged
  // (ad-hoc signed) app reading it, as it does on quit, waits on a keychain password prompt and
  // never exits. A throwaway profile needs no real key: the mock keychain never asks.
  if (process.platform === "darwin") switches.push("--use-mock-keychain");
  // Escape hatch for Linux hosts without unprivileged user namespaces (no Chromium sandbox there).
  if (process.env.CHATURANGA_E2E_NO_SANDBOX === "1") switches.push("--no-sandbox");
  const app = await _electron.launch({
    executablePath: target.executablePath,
    args: [...switches, ...target.args],
    cwd: desktopDir,
    env,
    timeout: 60_000
  });
  const output: string[] = [];
  launches.set(app, { profile, output, logStart });
  for (const stream of [app.process().stdout, app.process().stderr]) {
    stream?.on("data", (chunk: Buffer) => {
      output.push(...chunk.toString("utf8").split(/\r?\n/).filter(Boolean));
      output.splice(0, output.length - OUTPUT_LINES);
    });
  }
  await installMainProcessGuards(app);
  if (smallScreen) {
    await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows().at(0);
      window?.setMinimumSize(800, 600);
      window?.setContentSize(1008, 677);
    });
    // Some Linux window managers (Wayland) refuse programmatic resizes silently; asserting the
    // result keeps such a host from running the journeys against the full-size layout.
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getContentSize())
      )
      .toEqual([1008, 677]);
  }
  const page = await app.firstWindow();
  // Without OS focus the page would see itself unfocused (focus events, :focus-visible); the
  // tests behave as in a focused window.
  if (background) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  }
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.waitForLoadState("domcontentloaded");
  return { app, page, pageErrors };
}

/**
 * The app's environment: the caller's, less what would change what launches, plus the throwaway
 * profile, analytics off and every request through a dead proxy.
 */
function launchEnv(
  profile: string,
  { maia3Fixture = false }: LaunchOptions
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) if (value !== undefined) env[key] = value;
  // A dev-server URL or run-as-node from the caller's shell would change what launches.
  delete env.ELECTRON_RENDERER_URL;
  delete env.ELECTRON_RUN_AS_NODE;
  // Maia 3's stand-in only where a journey asks for it.
  delete env.CHATURANGA_E2E_MAIA3;
  if (maia3Fixture) env.CHATURANGA_E2E_MAIA3 = "fixture";
  return Object.assign(env, {
    CHATURANGA_USER_DATA_DIR: profile,
    CHATURANGA_TELEMETRY_ENABLED: "false",
    // Packaged builds check for updates; they would ask this dead address instead of GitHub.
    CHATURANGA_UPDATE_FEED_URL: `${BLACKHOLE}/`,
    NODE_USE_ENV_PROXY: "1",
    HTTP_PROXY: BLACKHOLE,
    HTTPS_PROXY: BLACKHOLE,
    NO_PROXY: "localhost,127.0.0.1,::1"
  });
}

/** Test doubles inside the main process; their records live on `globalThis.__e2e`. */
async function installMainProcessGuards(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ app, dialog, session, shell }, dialogLogName) => {
    type Record = {
      fetches: string[];
      workers: string[];
      workerMessages: string[];
      workerAnswers: WorkerAnswer[];
      dialogs: string[];
      routes: { [url: string]: string };
    };
    const state: Record = {
      fetches: [],
      workers: [],
      workerMessages: [],
      workerAnswers: [],
      dialogs: [],
      routes: {}
    };
    (globalThis as unknown as { __e2e: Record }).__e2e = state;
    const fs = process.getBuiltinModule("node:fs");
    const path = process.getBuiltinModule("node:path");
    // Also written down in the profile's logs: once a quit starts, Playwright no longer reaches the
    // main process, and a quit that hangs is explained by the dialogs it showed (see closeApp).
    const dialogLog = path.join(app.getPath("logs"), dialogLogName);
    const recordDialog = (entry: string) => {
      state.dialogs.push(entry);
      try {
        fs.mkdirSync(path.dirname(dialogLog), { recursive: true });
        fs.appendFileSync(dialogLog, `${new Date().toISOString()} ${entry}\n`);
      } catch {
        // The record in memory is enough for the tests that read it.
      }
    };

    // Native dialogs would block the run: open/save are cancelled unless a test stubs a file;
    // message boxes answer their default button and are recorded.
    dialog.showOpenDialog = async () => {
      recordDialog("open");
      return { canceled: true, filePaths: [] };
    };
    dialog.showSaveDialog = async () => {
      recordDialog("save");
      return { canceled: true, filePath: "" };
    };
    dialog.showMessageBoxSync = (...args: unknown[]) => {
      const options = (args.length > 1 ? args[1] : args[0]) as {
        message?: string;
        defaultId?: number;
      };
      recordDialog(`message: ${options.message ?? ""}`);
      return options.defaultId ?? 0;
    };
    dialog.showMessageBox = async (...args: unknown[]) => {
      const options = (args.length > 1 ? args[1] : args[0]) as {
        message?: string;
        defaultId?: number;
      };
      recordDialog(`message: ${options.message ?? ""}`);
      return { response: options.defaultId ?? 0, checkboxChecked: false };
    };
    shell.openExternal = async (url: string) => {
      recordDialog(`openExternal: ${url}`);
    };

    // Node's fetch (Lichess, GitHub, dataset downloads): only routed URLs answer, from a local file.
    globalThis.fetch = async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      state.fetches.push(url);
      const file = state.routes[url];
      if (!file) throw new TypeError(`fetch failed: network is disabled in the e2e run (${url})`);
      const body = fs.readFileSync(file);
      return new Response(body, {
        status: 200,
        headers: { "content-length": String(body.length), etag: '"e2e-fixture"' }
      });
    };

    // Chromium's fetch on the accounts' picture session (main/profile-picture): only routed URLs
    // answer, from a local file with its picture type; anything else fails as a network error.
    const pictureTypes: { [extension: string]: string } = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".gif": "image/gif",
      ".webp": "image/webp"
    };
    session.fromPartition("profile-picture").protocol.handle("https", (request) => {
      state.fetches.push(request.url);
      const file = state.routes[request.url];
      if (!file) return Response.error();
      return new Response(fs.readFileSync(file), {
        headers: { "content-type": pictureTypes[path.extname(file)] ?? "application/octet-stream" }
      });
    });

    // Records worker threads (the puzzle scan) and their answers. The bundle imports Worker as an
    // ES binding: syncBuiltinESMExports makes it see the wrapped class.
    const threads = process.getBuiltinModule("node:worker_threads");
    const Original = threads.Worker;
    threads.Worker = class RecordedWorker extends Original {
      constructor(filename: string | URL, options?: ConstructorParameters<typeof Original>[1]) {
        super(filename, options);
        state.workers.push(String(filename));
        this.once("message", (message: unknown) => {
          state.workerMessages.push(JSON.stringify(message).slice(0, 200));
          // A puzzle scan's answer, in full: whether it read the whole file, and the ids it kept.
          // Other workers (a repertoire import's writer) answer without rows.
          const answer = message as {
            ok?: boolean;
            result?: { rows?: string[][]; matches?: number; complete?: boolean };
          };
          state.workerAnswers.push({
            ok: answer.ok === true,
            complete: answer.result?.complete ?? null,
            matches: answer.result?.matches ?? null,
            ids: answer.result?.rows?.map((row) => row[0] ?? "") ?? []
          });
        });
      }
    };
    process.getBuiltinModule("node:module").syncBuiltinESMExports();
  }, DIALOG_LOG);
}

/** The dialogs the main-process doubles answered, one per line, in the profile's logs folder. */
const DIALOG_LOG = "e2e-dialogs.log";

/** A worker thread's answer, as recorded: a puzzle scan's is `{ ok, complete, matches, ids }`. */
type WorkerAnswer = {
  ok: boolean;
  complete: boolean | null;
  matches: number | null;
  ids: string[];
};

/** What the main-process doubles recorded. */
export function mainRecord(app: ElectronApplication) {
  return app.evaluate(() => {
    const state = (
      globalThis as unknown as {
        __e2e: {
          fetches: string[];
          workers: string[];
          workerMessages: string[];
          workerAnswers: WorkerAnswer[];
          dialogs: string[];
        };
      }
    ).__e2e;
    return {
      fetches: [...state.fetches],
      workers: [...state.workers],
      workerMessages: [...state.workerMessages],
      workerAnswers: [...state.workerAnswers],
      dialogs: [...state.dialogs]
    };
  });
}

/** Serves `url` from a local file to the app's Node fetch (e.g. a dataset download). */
export function routeToFile(app: ElectronApplication, url: string, file: string) {
  return app.evaluate(
    (_electron, [url, file]) => {
      (globalThis as unknown as { __e2e: { routes: { [url: string]: string } } }).__e2e.routes[
        url
      ] = file;
    },
    [url, file] as const
  );
}

/** The next native open dialog picks `file`. */
export function stubOpenFile(app: ElectronApplication, file: string) {
  return app.evaluate(({ dialog }, file) => {
    const previous = dialog.showOpenDialog.bind(dialog);
    dialog.showOpenDialog = async () => {
      dialog.showOpenDialog = previous;
      return { canceled: false, filePaths: [file] };
    };
  }, file);
}

/** What the fake OpenRouter answers a book import, by the prompt a request is. */
export type FakeBookAnswers = { ocr: string; outline: string; lines: string; repair: string };

/**
 * Stands in for OpenRouter in the main process, for this launch only: its chat endpoint answers
 * from `answers`, telling the import's prompts apart by how they start (`prompts`); every other
 * request still meets the network guard. An API key can then be saved without the OS keychain
 * (safeStorage's encryption is a plain copy in this throwaway profile).
 */
export function fakeOpenRouter(
  app: ElectronApplication,
  prompts: { ocr: string; outline: string; lines: string },
  answers: FakeBookAnswers
) {
  return app.evaluate(
    ({ safeStorage }, [prompts, answers]) => {
      const state = (globalThis as unknown as { __e2e: { fetches: string[] } }).__e2e;
      const guarded = globalThis.fetch;
      type Part = { type: string; text?: string };
      globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
        const url =
          typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url !== "https://openrouter.ai/api/v1/chat/completions") return guarded(input, init);
        state.fetches.push(url);
        const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
          messages?: { content: string | Part[] }[];
        };
        const first = body.messages?.[0]?.content ?? "";
        const text =
          typeof first === "string" ? first : first.map((part) => part.text ?? "").join("");
        const kind = text.startsWith(prompts.ocr)
          ? "ocr"
          : text === prompts.outline
            ? "outline"
            : text.startsWith(prompts.lines)
              ? "lines"
              : "repair";
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: answers[kind] } }],
            usage: { cost: 0.001 }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      };
      safeStorage.isEncryptionAvailable = () => true;
      safeStorage.encryptString = (text: string) => Buffer.from(text, "utf8");
      safeStorage.decryptString = (data: Buffer) => data.toString("utf8");
    },
    [prompts, answers] as const
  );
}

/** The repo's scripted UCI engine (streams `info` lines on `go infinite`), run by this Node. */
const FAKE_ENGINE = join(desktopDir, "src/main/engine/__fixtures__/fake-live-uci.mjs");

/**
 * Registers the fake engine, through the preload bridge (the Settings form needs a native file
 * picker; this is set-up, not the journey): by default as "Fake UCI", the default engine. Its log
 * of UCI commands goes to `logFile`; `mode` is the script's own (e.g. "lines": lines that fit the
 * position, see the script). `name` registers another one beside it (not the default).
 */
export function registerFakeEngine(
  page: Page,
  logFile: string,
  mode?: string,
  { name = "Fake UCI" }: { name?: string } = {}
) {
  return page.evaluate(
    ([executablePath, script, log, mode, name]) => {
      const api = (window as unknown as { chaturanga: ChaturangaApi }).chaturanga;
      return api.engines.create({
        name,
        executablePath,
        args: mode ? [script, log, mode] : [script, log],
        isDefault: name === "Fake UCI"
      });
    },
    [process.execPath, FAKE_ENGINE, logFile, mode ?? "", name] as const
  );
}

/**
 * Imports a PGN file through Play's "Start something new" → Import PGN (its native picker stubbed
 * to `file`), opening Play from the sidebar first when another screen is shown (a Back step).
 */
export async function importPgnFile(
  app: ElectronApplication,
  page: Page,
  file: string
): Promise<void> {
  await stubOpenFile(app, file);
  const play = sidebar(page).getByRole("button", { name: "Play", exact: true });
  if ((await play.getAttribute("aria-pressed")) !== "true") await play.click();
  await playPage(page).startNew.getByRole("button", { name: "Import PGN", exact: true }).click();
}

/** The Play page's bottom row: Recent games and Start something new (Play has no page heading). */
const playPage = (page: Page) => ({
  recentGames: page.getByRole("region", { name: "Recent games" }),
  startNew: page.getByRole("region", { name: "Start something new" })
});

/** Play is on screen: its sidebar item is the current one and its Recent games table shows. */
export async function expectPlayPage(page: Page): Promise<void> {
  await expect(sidebar(page).getByRole("button", { name: "Play", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(playPage(page).recentGames).toBeVisible();
}

/** Leaves the first-run welcome through "Skip setup" (Welcome's footer), which lands on Play. */
export async function skipWelcome(page: Page): Promise<void> {
  const welcome = page.getByRole("dialog", { name: "Welcome to Chaturanga" });
  await expect(welcome).toBeVisible({ timeout: 30_000 });
  await welcome.getByRole("button", { name: "Skip setup" }).click();
  await expect(welcome).toBeHidden();
}

/**
 * A colour token (`--color-<name>`, @chaturanga/tokens) as the page computes it, in the same form
 * `getComputedStyle` reports a colour, so specs compare against the theme instead of a copied value.
 */
export async function tokenColour(page: Page, name: string): Promise<string> {
  return page.evaluate((token) => {
    const probe = document.createElement("span");
    probe.style.color = `var(--color-${token})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, name);
}

export const sidebar = (page: Page) =>
  page.getByRole("navigation", { name: "Application actions" });

/** The square's centre on the visible board (white at the bottom unless `flipped`). */
export async function clickSquare(page: Page, square: string, flipped = false): Promise<void> {
  const board = page.getByRole("region", { name: "Board" }).locator("cg-board");
  const box = await board.boundingBox();
  if (!box) throw new Error("board not visible");
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const column = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;
  const x = box.x + ((column + 0.5) * box.width) / 8;
  const y = box.y + ((row + 0.5) * box.height) / 8;
  // A page that is fading out (route transitions) can still sit on top of the board: wait until
  // the board is what a click there would hit.
  await expect
    .poll(() =>
      page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest("cg-container")), [
        x,
        y
      ] as const)
    )
    .toBe(true);
  await page.mouse.click(x, y);
}

/**
 * Quits the app and waits for it to exit. Two deadlines, for two different things:
 * - `quitTimeoutMs`: the app's own quit (writing pending saves, the shutdown steps) ends with
 *   main.log's "exiting" line, well under a second after quitting. An app that hasn't got there
 *   by then is stuck quitting (a dialog it is waiting on, a step that hangs): the test fails.
 * - `exitTimeoutMs`: the process then exits once Electron has torn Chromium down. That takes a
 *   fraction of a second too, but on a Windows runner whose CPUs are all busy (a release build's,
 *   while antivirus scans the installers it just made) it has been measured at 8 to 23 s, outside
 *   Playwright too, with the app's own quit done in a quarter of a second. That wait isn't a hang;
 *   one past this longer deadline, counted from the end of the quit, is.
 * An app past a deadline is killed with its child processes (on Windows that takes `taskkill /T`:
 * killing only the main process there leaves its helpers running and holding the profile's files),
 * and the failure says why: its processes still running, the dialogs it showed and the end of its
 * log (main.log times each step of quitting), with the whole log and its console attached.
 */
export async function closeApp(
  app: ElectronApplication,
  { quitTimeoutMs = 10_000, exitTimeoutMs = 45_000 } = {}
): Promise<void> {
  // An app closed before (by the test) has no process to ask about.
  let child: ReturnType<ElectronApplication["process"]> | null = null;
  try {
    child = app.process();
  } catch {
    child = null;
  }
  const processExited = new Promise<true>((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) resolve(true);
    else child.once("exit", () => resolve(true));
  });
  // This launch's "exiting" line, even if it quit before (a journey that closes its window).
  const launch = launches.get(app);
  // A close that fails counts as exited only once the process has: a rejection with the app
  // still running waits for the deadlines (and the kill) like any other stuck quit.
  const closed = app.close().then(
    () => "exited" as const,
    () => processExited.then(() => "exited" as const)
  );
  let quitTimer: NodeJS.Timeout | undefined;
  let exitTimer: NodeJS.Timeout | undefined;
  let pollTimer: NodeJS.Timeout | undefined;
  const quitLate = new Promise<"late">(
    (resolve) => (quitTimer = setTimeout(() => resolve("late"), quitTimeoutMs))
  );
  let stopPolling = false;
  const quit = new Promise<"quit">((resolve) => {
    const poll = () => {
      if (stopPolling) return;
      if (launch && quitLogged(launch)) resolve("quit");
      else pollTimer = setTimeout(poll, 100);
    };
    if (launch) poll();
  });
  let outcome = await Promise.race([closed, quit, quitLate]);
  const quitDone = outcome === "quit";
  // The exit's deadline runs from the end of the quit: a slow quit doesn't shorten it.
  if (quitDone)
    outcome = await Promise.race([
      closed,
      new Promise<"late">(
        (resolve) => (exitTimer = setTimeout(() => resolve("late"), exitTimeoutMs))
      )
    ]);
  stopPolling = true;
  for (const timer of [quitTimer, exitTimer, pollTimer]) clearTimeout(timer);
  if (outcome === "exited") return;

  const pid = app.process().pid;
  // Playwright counts the app closed once every process holding its output pipes has gone (on
  // Windows `app.process()` is the shell that started Electron): all of them are listed, then
  // killed.
  const processes = pid === undefined ? [] : processTree(pid);
  // Where a stuck process is waiting, before it goes: each of its threads' native stack.
  const stacks = pid === undefined ? "" : nativeStacks(pid);
  if (pid !== undefined) killProcesses([pid, ...processes.map((entry) => entry.pid)]);
  await closed;
  const listed = processes
    .map((entry) => `${entry.pid} (parent ${entry.parent}) ${entry.command}`)
    .join("\n");
  const what = quitDone
    ? `The app quit, but its process hadn't exited ${exitTimeoutMs / 1000} s later`
    : `The app hadn't finished quitting ${quitTimeoutMs / 1000} s after it was asked to`;
  throw new Error(
    `${what}, so it was killed.\nIts processes then:\n${listed || "(none)"}` +
      (await quitDiagnostics(app, stacks))
  );
}

/**
 * Every thread's native stack in process `pid`, sampled for two seconds (macOS's `sample`): what a
 * process that quit but never exited is waiting on. "" where there is no such tool (Linux, Windows:
 * the hang has only been seen on macOS) or the sample fails.
 */
function nativeStacks(pid: number): string {
  if (process.platform !== "darwin") return "";
  const file = join(tmpdir(), `chaturanga-e2e-sample-${pid}.txt`);
  const sampled = spawnSync("sample", [String(pid), "2", "-mayDie", "-file", file], {
    stdio: "ignore",
    timeout: 20_000
  });
  try {
    return sampled.status === 0 ? readFileSync(file, "utf8") : "";
  } catch {
    return "";
  } finally {
    rmSync(file, { force: true });
  }
}

/** Kills a stuck app's processes; on Windows with their children (`taskkill /T`). */
function killProcesses(ids: readonly number[]): void {
  if (process.platform === "win32") {
    for (const id of ids)
      spawnSync("taskkill", ["/pid", String(id), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  for (const id of ids) {
    try {
      process.kill(id, "SIGKILL");
    } catch {
      // Gone already.
    }
  }
}

/** The profile's main.log ("" until the app writes it). */
function readMainLog(profile: string): string {
  try {
    return readFileSync(join(profile, "logs", "main.log"), "utf8");
  } catch {
    return "";
  }
}

/** Whether the launch has logged the end of its quit ("exiting", main's `quit` event). */
function quitLogged(launch: { profile: string; logStart: number }): boolean {
  const log = readMainLog(launch.profile);
  // A log rotated at launch starts over.
  return log
    .slice(log.length < launch.logStart ? 0 : launch.logStart)
    .includes("[main] exiting (code");
}

/** `root` and the processes descended from it, with their parents and command lines. */
function processTree(root: number): { pid: number; parent: number; command: string }[] {
  const rows: { pid: number; parent: number; command: string }[] = [];
  if (process.platform === "win32") {
    const listed = spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress"
      ],
      { encoding: "utf8", timeout: 15_000 }
    );
    try {
      const parsed = JSON.parse(listed.stdout) as {
        ProcessId: number;
        ParentProcessId: number;
        CommandLine: string | null;
      }[];
      for (const row of parsed)
        rows.push({
          pid: row.ProcessId,
          parent: row.ParentProcessId,
          command: row.CommandLine ?? ""
        });
    } catch {
      return [];
    }
  } else {
    const listed = spawnSync("ps", ["-A", "-o", "pid=,ppid=,command="], { encoding: "utf8" });
    for (const line of listed.stdout.split("\n")) {
      const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
      if (match) rows.push({ pid: Number(match[1]), parent: Number(match[2]), command: match[3] });
    }
  }
  const found = rows.filter((row) => row.pid === root);
  const parents = [root];
  while (parents.length) {
    const parent = parents.pop();
    for (const row of rows) {
      if (row.parent !== parent || found.some((entry) => entry.pid === row.pid)) continue;
      found.push(row);
      parents.push(row.pid);
    }
  }
  return found.map((row) => ({ ...row, command: row.command.slice(0, 300) }));
}

/** The dialogs and the log of a launch that hung quitting, attached to the running test. */
async function quitDiagnostics(app: ElectronApplication, stacks = ""): Promise<string> {
  const launch = launches.get(app);
  if (!launch) return "";
  const read = (name: string) => {
    try {
      return readFileSync(join(launch.profile, "logs", name), "utf8");
    } catch {
      return "";
    }
  };
  const log = read("main.log");
  const dialogs = read(DIALOG_LOG).trim();
  const attachments: [string, string][] = [
    ["main.log", log],
    ["console", launch.output.join("\n")],
    ["native stacks", stacks]
  ];
  try {
    for (const [name, body] of attachments)
      if (body) await test.info().attach(name, { body, contentType: "text/plain" });
  } catch {
    // Not inside a test: the message below still says it.
  }
  const tail = log.trimEnd().split("\n").slice(-30).join("\n");
  const sampled = stacks ? "\nIts threads' native stacks are attached (native stacks)." : "";
  return `\nDialogs shown:\n${dialogs || "(none)"}\nThe end of main.log:\n${tail || "(empty)"}${sampled}`;
}

/**
 * Deletes a used profile. On Windows a just-closed app's helper processes (crash reporter, GPU) can
 * hold its files for a moment, so it is retried for a few seconds; a profile still locked after
 * that is left in the temp folder with a warning, not reported as the test failing.
 */
function removeProfile(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (error) {
    console.warn(`Couldn't delete the e2e profile ${dir}: ${(error as Error).message}`);
  }
}

type Fixtures = {
  /** A fresh profile directory, deleted after the test. */
  profile: string;
  /**
   * Launches the app on a profile (the test's own by default), with `options`; every launch is
   * closed afterwards.
   */
  launch: (profile?: string, options?: LaunchOptions) => Promise<LaunchedApp>;
};

export const test = base.extend<Fixtures>({
  // oxlint-disable-next-line no-empty-pattern -- a Playwright fixture lists the fixtures it uses: none
  profile: async ({}, provide) => {
    // The long form of the path: Windows' temp folder can be a short 8.3 name (RUNNER~1).
    const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "chaturanga-e2e-")));
    await provide(dir);
    removeProfile(dir);
  },
  launch: async ({ profile }, provide, testInfo) => {
    const launched: LaunchedApp[] = [];
    await provide(async (dir = profile, options) => {
      const app = await launchApp(dir, options);
      launched.push(app);
      return app;
    });
    // Every launch is closed even when one fails to quit; the first failure is reported after.
    let stuck: unknown;
    for (const [index, { app, page }] of launched.entries()) {
      if (testInfo.status !== testInfo.expectedStatus && !page.isClosed()) {
        await testInfo.attach(`screen-${index}`, {
          body: await page.screenshot().catch(() => Buffer.alloc(0)),
          contentType: "image/png"
        });
      }
      await closeApp(app).catch((error: unknown) => (stuck ??= error));
    }
    if (stuck) throw stuck;
    for (const { pageErrors } of launched)
      expect(pageErrors, "uncaught errors in the window").toEqual([]);
  }
});

export { expect };
