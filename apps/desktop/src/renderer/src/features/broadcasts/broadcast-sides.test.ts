import { describe, expect, it } from "vitest";
import type { BroadcastPlayer } from "@chaturanga/shared/types/broadcast";
import { broadcastSides } from "./broadcast-sides";

const player = (fideId: number | null, title: string | null): BroadcastPlayer => ({
  name: "Player",
  title,
  rating: 2700,
  federation: null,
  fideId
});

describe("broadcast sides", () => {
  it("gives each side its title and its photo by FIDE id", () => {
    const small = "https://image.lichess.org/display?h=100&path=a.webp";
    const photos = { "46616543": { small, medium: null, credit: null } };
    expect(
      broadcastSides({ white: player(46616543, "GM"), black: player(14205483, null) }, photos)
    ).toStrictEqual({
      white: { title: "GM", photo: small },
      black: { title: null, photo: null }
    });
  });

  it("has no photos before the round is read or for a player without a FIDE id", () => {
    expect(
      broadcastSides({ white: player(null, "IM"), black: player(1, null) }, undefined)
    ).toStrictEqual({
      white: { title: "IM", photo: null },
      black: { title: null, photo: null }
    });
  });
});
