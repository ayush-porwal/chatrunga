import type { BroadcastStreamer } from "@chaturanga/shared/types/broadcast";

/**
 * Which live Lichess streamers cover a broadcast.
 *
 * Lichess's own rule (lila-ws `CrowdJson.roomSpectatorsOf`, `Streamer.intersect(crowd.users)`, sent
 * as the round's `crowd.streams` and listed by lila's `relayCtrl`): a broadcast round's streamers
 * are the live Lichess streamers (`/api/streamer/live`) whose Lichess account has the round's page
 * open right now. Who has a page open isn't public, so this goes by what the public list says, the
 * stream's title: a streamer counts when it names the tournament (every distinctive word of its
 * name before any section: "FIDE World Chess Championship 2026" → "world", "championship") or both
 * players of one of the round's games ("Gukesh vs Sindarov"). Lichess's official pinned stream
 * ("Watch live with FIDE") is only in its web page, never in its public API, so it isn't listed.
 */

/** Words too common in tournament names (or stream titles) to say which tournament a title means. */
const COMMON_WORDS = new Set([
  "and",
  "the",
  "for",
  "chess",
  "fide",
  "open",
  "live",
  "round",
  "game",
  "games",
  "tournament",
  "festival",
  "international",
  "masters",
  "women",
  "womens",
  "men",
  "group",
  "section",
  "division",
  "league",
  "edition"
]);

/** Shortest word that can name a player. */
const MIN_PLAYER_WORD = 4;

/** Lower case, accents dropped, split on anything but letters and digits. */
function words(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** The words that name the tournament: before any section (":", "|", " - ", "("), not common ones. */
function tournamentWords(name: string): string[] {
  const head = name.split(/[:|(]| - /)[0] ?? name;
  return words(head).filter(
    (word) => word.length >= 3 && !/^\d+$/.test(word) && !COMMON_WORDS.has(word)
  );
}

/** The words that name a player: the family name ("Sindarov, Javokhir"), or any long word ("Gukesh D"). */
function playerWords(name: string): string[] {
  const family = name.includes(",") ? name.slice(0, name.indexOf(",")) : name;
  return words(family).filter((word) => word.length >= MIN_PLAYER_WORD);
}

export function streamersFor(
  streamers: readonly BroadcastStreamer[],
  broadcast: { tourName: string; games: readonly { white: string; black: string }[] }
): BroadcastStreamer[] {
  const tour = tournamentWords(broadcast.tourName);
  const pairs = broadcast.games.map(({ white, black }) => [playerWords(white), playerWords(black)]);
  return streamers.filter((streamer) => {
    const title = new Set(words(streamer.title));
    const names = (candidates: readonly string[]) => candidates.some((word) => title.has(word));
    if (tour.length > 0 && tour.every((word) => title.has(word))) return true;
    return pairs.some(([white = [], black = []]) => names(white) && names(black));
  });
}
