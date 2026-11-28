import { describe, expect, it } from "vitest";
import { OFFICIAL_STREAM_CHANNELS } from "@chaturanga/shared/types/broadcast";
import {
  isPlayerUrl,
  isWatchPageUrl,
  parsePlacement,
  parseStream,
  playerUrl,
  streamPageUrl
} from "./streams";

const YOUTUBE = { service: "youtube", channel: "UC1lKR2X2FDtCCVpw00zanAg" } as const;
const TWITCH = { service: "twitch", channel: "jonspeelman" } as const;

describe("broadcast streams", () => {
  it("builds the player and the page from the channel alone", () => {
    expect(playerUrl(YOUTUBE)).toBe(
      "https://www.youtube-nocookie.com/embed/live_stream?channel=UC1lKR2X2FDtCCVpw00zanAg&autoplay=1"
    );
    expect(playerUrl(TWITCH)).toBe(
      "https://player.twitch.tv/?channel=jonspeelman&parent=com.chaturanga.desktop&autoplay=true"
    );
    expect(streamPageUrl(YOUTUBE)).toBe(
      "https://www.youtube.com/channel/UC1lKR2X2FDtCCVpw00zanAg/live"
    );
    expect(streamPageUrl(TWITCH)).toBe("https://www.twitch.tv/jonspeelman");
  });

  it("accepts only a service and a channel it allows from the renderer", () => {
    expect(parseStream({ ...YOUTUBE, url: "https://evil.example" })).toStrictEqual(YOUTUBE);
    expect(parseStream(TWITCH)).toStrictEqual(TWITCH);
    for (const bad of [
      null,
      "jonspeelman",
      { service: "kick", channel: "jonspeelman" },
      { service: "twitch", channel: "JonSpeelman" },
      { service: "twitch", channel: "jon&parent=evil.example" },
      { service: "youtube", channel: "jonspeelman" },
      { service: "youtube", channel: "UC1lKR2X2FDtCCVpw00zanAg/../x" }
    ])
      expect(() => parseStream(bad)).toThrow(/Invalid stream/);
  });

  it("accepts every official channel the menu offers", () => {
    for (const { stream } of OFFICIAL_STREAM_CHANNELS)
      expect(parseStream(stream)).toStrictEqual(stream);
  });

  it("accepts the player's area, covered or off screen, within bounds", () => {
    expect(parsePlacement({ x: 900.5, y: 44, width: 380, height: 213.75, extra: 1 })).toStrictEqual(
      { x: 900.5, y: 44, width: 380, height: 213.75 }
    );
    expect(parsePlacement("covered")).toBe("covered");
    expect(parsePlacement(null)).toBeNull();
    expect(() => parsePlacement({ x: 0, y: 0, width: -1, height: 10 })).toThrow("Invalid width");
    expect(() => parsePlacement({ x: Number.NaN, y: 0, width: 1, height: 1 })).toThrow("Invalid x");
    expect(() => parsePlacement({ x: 0, y: 0, width: 1e9, height: 1 })).toThrow("Invalid width");
    expect(() => parsePlacement("hidden")).toThrow("Invalid player area");
  });

  it("keeps the player on its hosts and sends only YouTube and Twitch pages to the browser", () => {
    expect(isPlayerUrl("https://www.youtube-nocookie.com/embed/x")).toBe(true);
    expect(isPlayerUrl("https://player.twitch.tv/?channel=a")).toBe(true);
    expect(isPlayerUrl("http://player.twitch.tv/")).toBe(false);
    expect(isPlayerUrl("https://accounts.google.com/")).toBe(false);
    expect(isWatchPageUrl("https://www.youtube.com/watch?v=FTA2RC71GgA")).toBe(true);
    expect(isWatchPageUrl("https://www.twitch.tv/jonspeelman")).toBe(true);
    expect(isWatchPageUrl("https://www.twitch.tv.example.com/")).toBe(false);
    expect(isWatchPageUrl("file:///etc/passwd")).toBe(false);
    expect(isWatchPageUrl("not a url")).toBe(false);
  });
});
