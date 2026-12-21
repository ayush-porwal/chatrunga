export type PlatformId = "mac" | "windows" | "linux";

/** Shown on buttons and cards: "Download for <name>". */
export const PLATFORM_NAMES: Record<PlatformId, string> = {
  mac: "macOS",
  windows: "Windows",
  linux: "Linux"
};

type UAData = { platform?: string; mobile?: boolean };

/** The visitor's desktop OS, or null on phones, tablets and anything unrecognised. */
export function detectPlatform(): PlatformId | null {
  const nav = navigator as Navigator & { userAgentData?: UAData };
  const ua = nav.userAgent;
  if (nav.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(ua)) return null;
  const hint = `${nav.userAgentData?.platform ?? ""} ${ua}`;
  if (/Win/i.test(hint)) return "windows";
  // iPadOS reports a Mac user agent; a touch screen gives it away.
  if (/Mac/i.test(hint)) return nav.maxTouchPoints > 1 ? null : "mac";
  if (/Linux|X11|CrOS/i.test(hint)) return "linux";
  return null;
}
