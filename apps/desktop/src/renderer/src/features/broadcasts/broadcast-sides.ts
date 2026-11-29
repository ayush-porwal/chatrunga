import type { BroadcastPlayer, BroadcastRoundDetail } from "@chaturanga/shared/types/broadcast";
import type { Color } from "@chaturanga/shared/types/chess";
import { useBroadcastStore } from "../../stores/broadcast-store";
import { useBroadcastRoundQuery } from "../../queries/broadcasts";

/**
 * What a broadcast game's player strip shows beyond the rating: the name without its title (the
 * board's PGN copy writes "GM Gukesh D"), the title, photo and federation flag.
 */
export type BroadcastSide = {
  name: string;
  title: string | null;
  photo: string | null;
  flag: string | null;
};

/** FIDE federation flags on Lichess's asset host (the renderer's CSP allows it). */
const FLAG_URL = "https://lichess1.org/assets/fide/fed-webp/";

/** A federation's flag ("IND"), or null for a code that isn't three capital letters. */
function federationFlag(federation: string | null): string | null {
  return federation && /^[A-Z]{3}$/.test(federation) ? `${FLAG_URL}${federation}.webp` : null;
}

/** Each side's name, title and flag, and photo from the round's photos (by FIDE id). */
export function broadcastSides(
  players: Record<Color, BroadcastPlayer>,
  photos: BroadcastRoundDetail["photos"] | undefined
): Record<Color, BroadcastSide> {
  const side = (player: BroadcastPlayer): BroadcastSide => ({
    name: player.name,
    title: player.title,
    flag: federationFlag(player.federation),
    photo: player.fideId === null ? null : (photos?.[String(player.fideId)]?.small ?? null)
  });
  return { white: side(players.white), black: side(players.black) };
}

/**
 * The followed broadcast game's sides on this board (`board`: the game store's), or null when
 * the board isn't following one. The players come from the stream (or the round's summary before
 * a game's first move), the photos from the summary (read once, cached).
 */
export function useBroadcastSides(board: number): Record<Color, BroadcastSide> | null {
  const follow = useBroadcastStore((state) =>
    state.follow?.board === board ? state.follow : null
  );
  const game = useBroadcastStore((state) => (follow ? state.games[follow.gameId] : undefined));
  const round = useBroadcastRoundQuery(follow?.roundId ?? null);
  // Before the stream sends the game (one that hasn't started), the round's summary names them.
  const players = game ?? round.data?.games.find((item) => item.id === follow?.gameId);
  if (!follow || !players) return null;
  return broadcastSides({ white: players.white, black: players.black }, round.data?.photos);
}
