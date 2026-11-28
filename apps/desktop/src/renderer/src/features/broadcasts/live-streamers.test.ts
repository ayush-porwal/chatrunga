import { describe, expect, it } from "vitest";
import type { BroadcastStreamer } from "@chaturanga/shared/types/broadcast";
import { streamersFor } from "./live-streamers";

const streamer = (name: string, title: string): BroadcastStreamer => ({
  id: name.toLowerCase(),
  name,
  title,
  lang: "en",
  image: null,
  stream: { service: "twitch", channel: name.toLowerCase() }
});

/** The live list as it stood during the 2026 World Championship's game 4. */
const LIVE = [
  streamer("Jon_Speelman", "Wch game 4 Commentary for lichess.org starting now"),
  streamer("ElyneLee", "Fami-Lee Weekly Thematic !Simul | lichess.org"),
  streamer("Shubham", "World Chess Championship Game 4 Live @lichess.org"),
  streamer("HijodeRick", "GAME 4 Gukesh vs Sindarov | GM Manuel Pena | lichess.org"),
  streamer(
    "Malan77",
    "🔴 LIVE | FIDE WORLD CHESS CHAMPIONSHIP 2026 ♟️ GUKESH vs SINDAROV | GAME 4"
  ),
  streamer("Gukeshfan", "Gukesh's best games, blitz with viewers"),
  streamer("KSix", "Lichess Rapid 8 +0 für die Borderless Bishops")
];

const names = (list: readonly BroadcastStreamer[]) => list.map((item) => item.name);

describe("streamersFor", () => {
  it("takes the streams whose title names the tournament or both players of a game", () => {
    expect(
      names(
        streamersFor(LIVE, {
          tourName: "FIDE World Chess Championship 2026",
          games: [{ white: "Gukesh D", black: "Sindarov, Javokhir" }]
        })
      )
    ).toStrictEqual(["Shubham", "HijodeRick", "Malan77"]);
  });

  it("goes by the tournament's own name, before its section, ignoring case and accents", () => {
    const live = [
      streamer("A", "london chess classic round 4!"),
      streamer("B", "London weekend blitz"),
      streamer("C", "Šampionat Hrvatske – ekipno"),
      streamer("D", "Hrvatske news")
    ];
    expect(
      names(streamersFor(live, { tourName: "London Chess Classic 2026: Masters", games: [] }))
    ).toStrictEqual(["A"]);
    expect(
      names(streamersFor(live, { tourName: "Ekipno šampionat Hrvatske | 1. HŠL", games: [] }))
    ).toStrictEqual(["C"]);
  });

  it("matches nothing on common words alone or one player's name", () => {
    const live = [streamer("A", "Masters blitz"), streamer("B", "Carlsen speedrun")];
    expect(
      streamersFor(live, {
        tourName: "2026 US Masters",
        games: [{ white: "Carlsen, Magnus", black: "Caruana, Fabiano" }]
      })
    ).toStrictEqual([]);
  });
});
