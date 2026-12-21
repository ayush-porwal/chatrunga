import { useEffect, useState, type ReactNode } from "react";
import { SiteNav } from "../nav/SiteNav";
import { detectPlatform, PLATFORM_NAMES, type PlatformId } from "./platform";
import {
  fetchReleaseFiles,
  RELEASES_URL,
  preferredMacBuild,
  type BuildId,
  type ReleaseFiles
} from "./releaseFiles";
import "./downloads.css";

/** One card per system; each button is one of its builds. */
const SYSTEMS: readonly {
  platform: PlatformId;
  options: readonly { build: BuildId; label: string }[];
}[] = [
  {
    platform: "mac",
    options: [
      { build: "mac-arm64", label: "Apple silicon" },
      { build: "mac-x64", label: "Intel" }
    ]
  },
  {
    platform: "windows",
    options: [{ build: "win-x64", label: "Download" }]
  },
  {
    platform: "linux",
    options: [
      { build: "linux-appimage", label: "AppImage" },
      { build: "linux-deb", label: ".deb" },
      { build: "linux-rpm", label: ".rpm" }
    ]
  }
];

const DEFAULT_BUILD: Record<Exclude<PlatformId, "mac">, BuildId> = {
  windows: "win-x64",
  linux: "linux-appimage"
};

// Material Design Icons (apple, linux) and Remix Icon (windows-fill), Apache-2.0.
const ICONS: Record<PlatformId, ReactNode> = {
  mac: (
    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47c-1.34.03-1.77-.79-3.29-.79c-1.53 0-2 .77-3.27.82c-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51c1.28-.02 2.5.87 3.29.87c.78 0 2.26-1.07 3.81-.91c.65.03 2.47.26 3.64 1.98c-.09.06-2.17 1.28-2.15 3.81c.03 3.02 2.65 4.03 2.68 4.04c-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5c.13 1.17-.34 2.35-1.04 3.19c-.69.85-1.83 1.51-2.95 1.42c-.15-1.15.41-2.35 1.05-3.11" />
  ),
  windows: (
    <path d="m3.001 5.479l7.377-1.016v7.127H3zm0 13.042l7.377 1.017v-7.04H3zm8.188 1.125L21.001 21v-8.502h-9.812zm0-15.292v7.236h9.812V3z" />
  ),
  linux: (
    <path d="M14.62 8.35c-.42.28-1.75 1.04-1.95 1.19c-.39.31-.75.29-1.14-.01c-.2-.16-1.53-.92-1.95-1.19c-.48-.31-.45-.7.08-.92c1.64-.69 3.28-.64 4.91.03c.49.21.51.6.05.9m7.22 7.28c-.93-2.09-2.2-3.99-3.84-5.66a4.3 4.3 0 0 1-1.06-1.88c-.1-.33-.17-.67-.24-1.01c-.2-.88-.29-1.78-.7-2.61c-.73-1.58-2-2.4-3.84-2.47c-1.81.05-3.16.81-3.95 2.4c-.21.43-.36.88-.46 1.34c-.17.76-.32 1.55-.5 2.32c-.15.65-.45 1.21-.96 1.71c-1.61 1.57-2.9 3.37-3.88 5.35c-.14.29-.28.58-.37.88c-.19.66.29 1.12.99.96c.44-.09.88-.18 1.3-.31c.41-.15.57-.05.67.35c.65 2.15 2.07 3.66 4.24 4.5c4.12 1.56 8.93-.66 9.97-4.58c.07-.27.17-.37.47-.27c.46.14.93.24 1.4.35c.49.09.85-.16.92-.64c.03-.26-.06-.49-.16-.73" />
  )
};

export function DownloadsPage() {
  // Detected after hydration: the static page renders the generic button, then names the
  // visitor's OS. Phones, tablets and unknown systems keep the generic one.
  const [os, setOs] = useState<PlatformId | null>(null);
  const [macBuild, setMacBuild] = useState<BuildId>("mac-arm64");
  useEffect(() => {
    const detectedOs = detectPlatform();
    setOs(detectedOs);
    if (detectedOs !== "mac") return;
    let live = true;
    void preferredMacBuild().then((build) => {
      if (live) setMacBuild(build);
    });
    return () => {
      live = false;
    };
  }, []);
  const [files, setFiles] = useState<ReleaseFiles>({});
  useEffect(() => {
    const controller = new AbortController();
    fetchReleaseFiles(controller.signal).then(setFiles, () => {
      // Offline, rate-limited or no release yet: the buttons keep the releases page link.
    });
    return () => controller.abort();
  }, []);
  const fileHref = (build: BuildId) => files[build] ?? RELEASES_URL;
  return (
    <div className="downloads">
      <SiteNav active="downloads" />
      <div className="downloads__knight" aria-hidden="true" />
      <main>
        <section className="downloads__intro">
          <h1 className="downloads__title">Download Ashwamat</h1>
          <div className="downloads__actions">
            <a
              className="btn btn--primary"
              href={os ? fileHref(os === "mac" ? macBuild : DEFAULT_BUILD[os]) : RELEASES_URL}
            >
              {os ? `Download for ${PLATFORM_NAMES[os]}` : "Download"}
            </a>
          </div>
        </section>
        <section className="downloads__all" aria-labelledby="all-downloads">
          <h2 id="all-downloads" className="downloads__h2">
            All downloads
          </h2>
          <div className="downloads__cards">
            {SYSTEMS.map((card) => (
              <div className="download-card" key={card.platform}>
                <svg className="download-card__icon" viewBox="0 0 24 24" aria-hidden="true">
                  {ICONS[card.platform]}
                </svg>
                <h3 className="download-card__platform">{PLATFORM_NAMES[card.platform]}</h3>
                <div className="download-card__options">
                  {card.options.map((option) => (
                    <a className="download-option" href={fileHref(option.build)} key={option.build}>
                      {option.label}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
