import { describe, expect, it } from "vitest";
import type { BroadcastPlayer } from "@chaturanga/shared/types/broadcast";
import { broadcastSides } from "./broadcast-sides";

const player = (
  fideId: number | null,
  title: string | null,
  federation: string | null = null
): BroadcastPlayer => ({ name: "Player", title, rating: 2700, federation, fideId });

describe("broadcast sides", () => {
  it("gives each side its name, title, flag and its photo by FIDE id", () => {
    const small = "https://image.lichess.org/display?h=100&path=a.webp";
    const photos = { "46616543": { small, medium: null, credit: null } };
    expect(
      broadcastSides(
        { white: player(46616543, "GM", "IND"), black: player(14205483, null, "uzb") },
        photos
      )
    ).toStrictEqual({
      white: {
        name: "Player",
        title: "GM",
        photo: small,
        flag: "https://lichess1.org/assets/fide/fed-webp/IND.webp"
      },
      black: { name: "Player", title: null, photo: null, flag: null }
    });
  });

  it("has no photos before the round is read or for a player without a FIDE id", () => {
    expect(
      broadcastSides({ white: player(null, "IM"), black: player(1, null) }, undefined)
    ).toStrictEqual({
      white: { name: "Player", title: "IM", photo: null, flag: null },
      black: { name: "Player", title: null, photo: null, flag: null }
    });
  });
});
