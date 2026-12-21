// Direct links to the latest release's installers. The file names carry the version
// (Chaturanga-0.2.13-mac-arm64.dmg), so the page asks GitHub for the latest release once it loads
// and matches each build by its suffix. Until that answers, or if it fails, buttons keep the
// releases page link.
const REPO = "ayush-porwal/chatrunga";
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;

/** Every release, prereleases included: where a button goes until its file's link is known. */
export const RELEASES_URL = `https://github.com/${REPO}/releases`;

export type BuildId =
  | "mac-arm64"
  | "mac-x64"
  | "win-x64"
  | "linux-appimage"
  | "linux-deb"
  | "linux-rpm";

export type ReleaseFiles = Partial<Record<BuildId, string>>;

// electron-builder names the architecture as each package format does: x86_64 for AppImage and
// rpm, amd64 for deb.
const PATTERNS: readonly (readonly [BuildId, RegExp])[] = [
  ["mac-arm64", /-mac-arm64\.dmg$/],
  ["mac-x64", /-mac-x64\.dmg$/],
  ["win-x64", /-win-x64-setup\.exe$/],
  ["linux-appimage", /-linux-(x86_64|x64|amd64)\.AppImage$/],
  ["linux-deb", /-linux-(amd64|x64|x86_64)\.deb$/],
  ["linux-rpm", /-linux-(x86_64|x64|amd64)\.rpm$/]
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Picks each build's download link out of a GitHub release response; ignores anything else. */
function filesFromRelease(release: unknown): ReleaseFiles {
  const files: ReleaseFiles = {};
  if (!isRecord(release) || !Array.isArray(release.assets)) return files;
  for (const asset of release.assets) {
    if (!isRecord(asset)) continue;
    const { name, browser_download_url: url } = asset;
    if (typeof name !== "string" || typeof url !== "string") continue;
    if (!url.startsWith("https://github.com/")) continue;
    for (const [id, pattern] of PATTERNS) {
      if (pattern.test(name)) files[id] = url;
    }
  }
  return files;
}

export async function fetchReleaseFiles(signal: AbortSignal): Promise<ReleaseFiles> {
  const response = await fetch(LATEST_RELEASE_API, {
    headers: { Accept: "application/vnd.github+json" },
    signal
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return filesFromRelease(await response.json());
}

/**
 * The Mac build to offer first. Chromium browsers can say whether the Mac is Apple silicon;
 * Safari and Firefox cannot, so they get Apple silicon, which every Mac since 2020 has.
 */
export async function preferredMacBuild(): Promise<BuildId> {
  // User-Agent Client Hints; not in TypeScript's DOM types yet.
  const data = (
    navigator as Navigator & {
      userAgentData?: { getHighEntropyValues(hints: string[]): Promise<{ architecture?: string }> };
    }
  ).userAgentData;
  if (!data) return "mac-arm64";
  try {
    const { architecture } = await data.getHighEntropyValues(["architecture"]);
    return architecture === "x86" ? "mac-x64" : "mac-arm64";
  } catch {
    return "mac-arm64";
  }
}
