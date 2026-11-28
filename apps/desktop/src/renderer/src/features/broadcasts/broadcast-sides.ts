import type { BroadcastPlayer, BroadcastRoundDetail } from "@chaturanga/shared/types/broadcast";
import type { Color } from "@chaturanga/shared/types/chess";
import { useBroadcastStore } from "../../stores/broadcast-store";
import { useBroadcastRoundQuery } from "../../queries/broadcasts";

/** What a broadcast game's player strip adds to the PGN's name and rating: title and photo. */
export type BroadcastSide = { title: string | null; photo: string | null };

/** Each side's title, and photo from the round's photos (by FIDE id; null without one). */
export function broadcastSides(
  players: Record<Color, BroadcastPlayer>,
  photos: BroadcastRoundDetail["photos"] | undefined
): Record<Color, BroadcastSide> {
  const side = (player: BroadcastPlayer): BroadcastSide => ({
    title: player.title,
    photo: player.fideId === null ? null : (photos?.[String(player.fideId)]?.small ?? null)
  });
  return { white: side(players.white), black: side(players.black) };
}

/**
 * The followed broadcast game's sides on this board (`board`: the game store's), or null when
 * the board isn't following one. The photos come from the round's summary (read once, cached).
 */
export function useBroadcastSides(board: number): Record<Color, BroadcastSide> | null {
  const follow = useBroadcastStore((state) =>
    state.follow?.board === board ? state.follow : null
  );
  const game = useBroadcastStore((state) => (follow ? state.games[follow.gameId] : undefined));
  const round = useBroadcastRoundQuery(follow?.roundId ?? null);
  if (!follow || !game) return null;
  return broadcastSides({ white: game.white, black: game.black }, round.data?.photos);
}
