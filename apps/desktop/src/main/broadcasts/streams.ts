/**
 * Live streams of a broadcast (YouTube and Twitch): which channels are accepted, and every URL the
 * player or the browser opens, built here from a checked channel. Nothing else is ever loaded: the
 * renderer and Lichess only name a service and a channel. No Electron imports (unit-tested).
 */
import type {
  BroadcastStreamPlacement,
  BroadcastStream,
  BroadcastStreamService
} from "@chaturanga/shared/types/broadcast";
import { isOneOf } from "@chaturanga/shared/types/guards";
import { asObject, fail } from "../ipc/fields";

const SERVICES = ["youtube", "twitch"] as const satisfies readonly BroadcastStreamService[];
/** A YouTube channel id ("UC" and 22 more). */
const YOUTUBE_CHANNEL = /^UC[A-Za-z0-9_-]{22}$/;
/** A Twitch login (lower case: Twitch's own spelling of it). */
const TWITCH_LOGIN = /^[a-z0-9_]{1,25}$/;

/**
 * Who the player says embeds it. YouTube refuses an embed without a Referer (Error 153); for an app,
 * its guidance is the app id as an https origin. Twitch wants the same name as `parent`.
 */
const EMBEDDER = "com.chaturanga.desktop";
export const PLAYER_REFERRER = `https://${EMBEDDER}/`;

/** The player hosts the stream's own view may be on (its page and its redirects). */
const PLAYER_HOSTS = new Set(["www.youtube-nocookie.com", "www.youtube.com", "player.twitch.tv"]);
/** The pages the browser may be sent to from the player (its title, logo, "Watch on YouTube"). */
const WATCH_HOSTS = new Set([
  "www.youtube.com",
  "youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.twitch.tv",
  "twitch.tv"
]);

/** `{service, channel}` when both are what the service allows, else null. */
function streamOf(service: unknown, channel: unknown): BroadcastStream | null {
  if (!isOneOf(SERVICES, service) || typeof channel !== "string") return null;
  const valid = service === "youtube" ? YOUTUBE_CHANNEL : TWITCH_LOGIN;
  return valid.test(channel) ? { service, channel } : null;
}

/** The stream as its player shows it, playing (only ever loaded once someone picked it). */
export function playerUrl({ service, channel }: BroadcastStream): string {
  return service === "youtube"
    ? `https://www.youtube-nocookie.com/embed/live_stream?channel=${channel}&autoplay=1`
    : `https://player.twitch.tv/?channel=${channel}&parent=${EMBEDDER}&autoplay=true`;
}

/** The stream's page on its service, for the browser. */
export function streamPageUrl({ service, channel }: BroadcastStream): string {
  return service === "youtube"
    ? `https://www.youtube.com/channel/${channel}/live`
    : `https://www.twitch.tv/${channel}`;
}

function httpsHost(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.hostname : null;
  } catch {
    return null;
  }
}

/** The player's view may go to `url` (a redirect of its own page). */
export function isPlayerUrl(url: string): boolean {
  const host = httpsHost(url);
  return host !== null && PLAYER_HOSTS.has(host);
}

/** `url` is a YouTube or Twitch page the browser may open. */
export function isWatchPageUrl(url: string): boolean {
  const host = httpsHost(url);
  return host !== null && WATCH_HOSTS.has(host);
}

/**
 * The channel of a streamer's `service` from the link Lichess keeps for it
 * (`https://www.twitch.tv/<login>`, `https://www.youtube.com/channel/<id>/live`), or null.
 */
export function streamFromChannelUrl(
  service: BroadcastStreamService,
  url: unknown
): BroadcastStream | null {
  if (typeof url !== "string") return null;
  const host = httpsHost(url);
  // The service's own site only (a Twitch login is never read off a YouTube link).
  if (!host || !WATCH_HOSTS.has(host) || host.endsWith("twitch.tv") !== (service === "twitch"))
    return null;
  const segments = new URL(url).pathname.split("/").filter(Boolean);
  if (service === "twitch")
    return segments.length === 1 ? streamOf("twitch", segments[0]?.toLowerCase()) : null;
  return segments[0] === "channel" ? streamOf("youtube", segments[1]) : null;
}

/** IPC: a stream the renderer picked (a service and a channel it allows). */
export function parseStream(value: unknown): BroadcastStream {
  const fields = asObject(value, "stream");
  const stream = streamOf(fields.service, fields.channel);
  if (!stream) fail("stream", "expected a YouTube channel id or a Twitch login");
  return stream;
}

/** The largest coordinate a player's area may have (CSS pixels): past any screen. */
const MAX_COORDINATE = 20_000;

function coordinate(value: unknown, label: string, min: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > MAX_COORDINATE)
    fail(label, `expected a number from ${min} to ${MAX_COORDINATE}`);
  return value;
}

/** IPC: where the panel's player goes (its area, "covered", or null: off screen). */
export function parsePlacement(value: unknown): BroadcastStreamPlacement {
  if (value === null || value === "covered") return value;
  const fields = asObject(value, "player area");
  return {
    x: coordinate(fields.x, "x", -MAX_COORDINATE),
    y: coordinate(fields.y, "y", -MAX_COORDINATE),
    width: coordinate(fields.width, "width", 0),
    height: coordinate(fields.height, "height", 0)
  };
}
