import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ExternalLink, Mic, PanelTopOpen, PictureInPicture2, Tv, X } from "lucide-react";
import {
  OFFICIAL_STREAM_CHANNELS,
  type BroadcastStream,
  type BroadcastStreamer
} from "@chaturanga/shared/types/broadcast";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { usePresence } from "@/components/ui/use-presence";
import { frost, popover } from "@/lib/ui";
import { useDismiss } from "@/lib/use-dismiss";
import { cn } from "@/lib/utils";
import { OVERLAY_SELECTOR } from "../../app/useBoardShortcuts";
import { useLiveStreamersQuery } from "../../queries/broadcasts";
import {
  closeStreamWatch,
  dockStreamWatch,
  useStreamWatchStore,
  watchStream,
  type StreamPick,
  type StreamWatch
} from "../../stores/stream-watch-store";
import { streamersFor } from "./live-streamers";

const SERVICE_NAMES = { youtube: "YouTube", twitch: "Twitch" } as const;

/** The official channels, as the menu offers them (whatever each streams live now). */
const OFFICIAL_PICKS: readonly StreamPick[] = OFFICIAL_STREAM_CHANNELS.map(({ name, stream }) => ({
  key: `official:${stream.service}:${stream.channel}`,
  name,
  lang: null,
  stream
}));

function lichessPick(streamer: BroadcastStreamer): StreamPick {
  return {
    key: `lichess:${streamer.id}`,
    name: streamer.name,
    lang: streamer.lang,
    stream: streamer.stream
  };
}

/** "Twitch · English": the stream's service and language. */
function streamLabel({ stream, lang }: StreamPick): string {
  const service = SERVICE_NAMES[stream.service];
  if (!lang) return service;
  try {
    const language = new Intl.DisplayNames(undefined, { type: "language" }).of(lang);
    return `${service} · ${language ?? lang}`;
  } catch {
    return `${service} · ${lang}`;
  }
}

function openStreamPage(stream: BroadcastStream): void {
  window.chaturanga?.broadcasts.openStreamPage(stream).catch(() => undefined);
}

/**
 * The game bar's live streams button: the official channels (whatever each streams live now), then
 * the live Lichess streamers covering the broadcast (see live-streamers.ts), whose count it shows;
 * picking one plays its stream at the top of the panel.
 */
export function StreamersButton({
  tourId,
  tourName,
  games
}: {
  tourId: string;
  tourName: string;
  /** The round's pairings, by player name. */
  games: readonly { white: string; black: string }[];
}) {
  const live = useLiveStreamersQuery(true);
  const streamers = useMemo(
    () => streamersFor(live.data ?? [], { tourName, games }),
    [games, live.data, tourName]
  );
  const watching = useStreamWatchStore((state) => state.watch?.pick.key ?? null);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(rootRef, open, close);
  const { present, state } = usePresence(open);
  const count = streamers.length;
  const label =
    count > 0
      ? `Live streams (${count} Lichess ${count === 1 ? "streamer" : "streamers"})`
      : "Live streams";
  const item = (pick: StreamPick, picture: ReactNode, detail: string) => (
    <button
      key={pick.key}
      type="button"
      role="menuitem"
      tabIndex={state === "closed" ? -1 : undefined}
      aria-current={pick.key === watching || undefined}
      onClick={() => {
        setOpen(false);
        watchStream(pick, tourId);
      }}
      className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left outline-none transition-colors hover:bg-control focus-visible:bg-control aria-[current]:bg-control"
    >
      {picture}
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate text-sm font-medium text-fg">{pick.name}</span>
          <span className="shrink-0 text-2xs text-fg-subtle">{streamLabel(pick)}</span>
        </span>
        <span className="truncate text-xs text-fg-muted" title={detail}>
          {detail}
        </span>
      </span>
    </button>
  );
  return (
    // Not positioned itself: the menu spans the game bar (BroadcastLivePanel), not this button,
    // so a narrow panel never clips it.
    <div ref={rootRef} className="inline-flex">
      <span className="relative inline-flex">
        <IconButton
          label={label}
          icon={<Mic />}
          size="icon-xs"
          aria-haspopup="menu"
          aria-expanded={open}
          tooltip={!open}
          onClick={() => setOpen(!open)}
        />
        {count > 0 ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-0.5 -right-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-accent-solid px-1 text-[0.625rem] leading-none font-semibold text-solid-fg tabular-nums"
          >
            {count}
          </span>
        ) : null}
      </span>
      {present ? (
        <div
          role="menu"
          aria-label="Live streams"
          data-state={state}
          className={cn(
            "absolute top-[calc(100%-2px)] right-2 left-2 z-50",
            state === "closed" && "pointer-events-none"
          )}
        >
          <span
            aria-hidden="true"
            className={cn(frost, "rounded-lg animate-fade-in data-[state=closed]:animate-fade-out")}
            data-state={state}
          />
          <div
            data-state={state}
            className={cn(
              popover,
              "relative grid max-h-112 origin-top-right gap-2 overflow-y-auto"
            )}
          >
            <MenuGroup label="Official channels">
              {OFFICIAL_PICKS.map((pick) =>
                item(
                  pick,
                  <StreamerPicture src={null} icon={<Tv />} />,
                  "Plays the channel's current live stream, which may be another event"
                )
              )}
            </MenuGroup>
            {count > 0 ? (
              <MenuGroup label="Lichess streamers">
                {streamers.map((streamer) =>
                  item(
                    lichessPick(streamer),
                    <StreamerPicture src={streamer.image} icon={<Mic />} />,
                    streamer.title
                  )
                )}
              </MenuGroup>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** A labelled group of the streams menu. */
function MenuGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid gap-0.5">
      <span aria-hidden="true" className="px-2 pt-1 text-2xs font-semibold text-fg-subtle">
        {label}
      </span>
      {children}
    </div>
  );
}

/** A streamer's picture (Lichess's image host only), or `icon` when there is none. */
function StreamerPicture({ src, icon }: { src: string | null; icon: ReactNode }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-control text-fg-subtle [&_svg]:size-4">
      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        icon
      )}
    </span>
  );
}

/**
 * The picked stream at the top of the panel, full width at 16:9, with the way to the browser, Pop
 * out and Close; or why it stopped. Popped out, a row in its place says so, with the way back into
 * the panel. Nothing while none is picked.
 */
export function StreamPlayerArea() {
  const watch = useStreamWatchStore((state) => state.watch);
  if (!watch) return null;
  const { pick, error } = watch;
  const away = watch.where === "window";
  return (
    <section aria-label="Live stream" className="shrink-0 border-b border-line-subtle">
      {/* The stream's name and controls head it, above the video. */}
      <div className="flex h-9 items-center gap-1 pr-2 pl-4 text-[0.8125rem]">
        <span className="min-w-0 flex-1 truncate font-medium text-fg-secondary">
          {pick.name}
          <span className="font-normal text-fg-subtle">
            {" "}
            · {away ? "Playing in a separate window" : streamLabel(pick)}
          </span>
        </span>
        {away ? (
          <Button size="xs" variant="ghost" onClick={dockStreamWatch}>
            <PanelTopOpen />
            Back to panel
          </Button>
        ) : error ? null : (
          <>
            <IconButton
              label="Open in browser"
              icon={<ExternalLink />}
              size="icon-xs"
              onClick={() => openStreamPage(pick.stream)}
            />
            <IconButton
              label="Pop out"
              icon={<PictureInPicture2 />}
              size="icon-xs"
              onClick={() => {
                window.chaturanga?.broadcasts.popOutStream().catch(() => undefined);
              }}
            />
          </>
        )}
        <IconButton
          label="Close the stream"
          icon={<X />}
          size="icon-xs"
          onClick={closeStreamWatch}
        />
      </div>
      {away ? null : error ? <StreamError watch={watch} /> : <PlayerPlace />}
    </section>
  );
}

function StreamError({ watch }: { watch: StreamWatch }) {
  return (
    <div role="alert" className="grid justify-items-start gap-2 px-4 py-3 text-[0.8125rem]">
      <span className="text-fg-muted">{watch.error}</span>
      <Button size="xs" onClick={() => openStreamPage(watch.pick.stream)}>
        <ExternalLink />
        Open in browser
      </Button>
    </div>
  );
}

/** Whether something opened over `area`: a dialog, or a menu or list that overlaps it. */
function isCovered(area: DOMRect): boolean {
  for (const overlay of document.querySelectorAll(OVERLAY_SELECTOR)) {
    const role = overlay.getAttribute("role");
    if (
      role === "dialog" ||
      role === "alertdialog" ||
      overlay.getAttribute("aria-modal") === "true"
    )
      return true;
    const box = overlay.getBoundingClientRect();
    const overlaps =
      box.left < area.right &&
      box.right > area.left &&
      box.top < area.bottom &&
      box.bottom > area.top;
    if (overlaps) return true;
  }
  return false;
}

/**
 * The player's place: the main process lays the stream's view over it, so it follows every change
 * of the place's size and position (the window, the panel's splitter, the layout), steps aside
 * while something opens over it, and goes (silent) when the place does.
 */
function PlayerPlace() {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const api = window.chaturanga?.broadcasts;
    const element = ref.current;
    if (!api || !element) return;
    let sent = "";
    let frame = 0;
    const send = () => {
      frame = 0;
      const area = element.getBoundingClientRect();
      const placement = isCovered(area)
        ? "covered"
        : area.width > 0 && area.height > 0
          ? { x: area.left, y: area.top, width: area.width, height: area.height }
          : null;
      const key = JSON.stringify(placement);
      if (key === sent) return;
      sent = key;
      api.placeStream(placement).catch(() => undefined);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(send);
    };
    const resizes = new ResizeObserver(schedule);
    resizes.observe(element);
    resizes.observe(document.body);
    // Overlays opening and closing, and layout changes that move the place without resizing it.
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style", "data-state"]
    });
    window.addEventListener("resize", schedule);
    document.addEventListener("transitionend", schedule, true);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resizes.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", schedule);
      document.removeEventListener("transitionend", schedule, true);
      api.placeStream(null).catch(() => undefined);
    };
  }, []);
  return <div ref={ref} className="aspect-video w-full bg-black" />;
}
