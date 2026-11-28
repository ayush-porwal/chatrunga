import { beforeEach, describe, expect, it } from "vitest";
import { useStreamWatchStore, type StreamPick } from "./stream-watch-store";

const PICK: StreamPick = {
  key: "official:twitch:chess",
  name: "Chess.com",
  lang: null,
  stream: { service: "twitch", channel: "chess" }
};

describe("stream watch", () => {
  beforeEach(() => {
    useStreamWatchStore.setState({
      watch: { pick: PICK, tourId: "GrSw2026", where: "panel", error: null }
    });
  });

  it("follows the player out to its window and back into the panel", () => {
    const { receivePlayer } = useStreamWatchStore.getState();
    receivePlayer({ stream: PICK.stream, where: "window", error: null });
    expect(useStreamWatchStore.getState().watch?.where).toBe("window");
    receivePlayer({ stream: PICK.stream, where: "panel", error: null });
    expect(useStreamWatchStore.getState().watch).toMatchObject({ pick: PICK, where: "panel" });
    receivePlayer(null);
    expect(useStreamWatchStore.getState().watch).toBeNull();
  });

  it("ignores news of a stream replaced since", () => {
    useStreamWatchStore.getState().receivePlayer({
      stream: { service: "twitch", channel: "lichessdotorg" },
      where: "window",
      error: null
    });
    expect(useStreamWatchStore.getState().watch?.where).toBe("panel");
  });
});
