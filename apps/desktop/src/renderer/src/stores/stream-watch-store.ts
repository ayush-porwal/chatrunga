import { create } from "zustand";
import type { BroadcastStream, BroadcastStreamPlayer } from "@chaturanga/shared/types/broadcast";
import { ipcErrorMessage } from "@/lib/ipc-error";

/** A stream the menu offers: an official channel or a live Lichess streamer. */
export type StreamPick = {
  /** Unique in the menu. */
  key: string;
  name: string;
  /** The stream's language ("en"), or null. */
  lang: string | null;
  stream: BroadcastStream;
};

/**
 * The live stream picked to watch beside a followed broadcast game, as the main process plays it:
 * in the panel or popped out into its own window, and why it stopped if it did.
 */
export type StreamWatch = {
  pick: StreamPick;
  /** The tournament it was picked for: following another one closes it (in the panel). */
  tourId: string;
  where: "panel" | "window";
  error: string | null;
};

type StreamWatchStore = {
  watch: StreamWatch | null;
  /** The main process's player changed (started, popped out, failed, closed). */
  receivePlayer: (player: BroadcastStreamPlayer) => void;
};

export const useStreamWatchStore = create<StreamWatchStore>((set) => ({
  watch: null,
  receivePlayer: (player) =>
    set(({ watch }) => {
      if (!player) return { watch: null };
      const { service, channel } = watch?.pick.stream ?? {};
      // Only the stream picked here (a stale event about one replaced since is dropped).
      if (!watch || service !== player.stream.service || channel !== player.stream.channel)
        return { watch };
      return { watch: { ...watch, where: player.where, error: player.error } };
    })
}));

/** Plays `pick`'s stream at the top of the panel (replacing one playing). */
export function watchStream(pick: StreamPick, tourId: string): void {
  const api = window.chaturanga?.broadcasts;
  if (!api) return;
  useStreamWatchStore.setState({ watch: { pick, tourId, where: "panel", error: null } });
  api.playStream(pick.stream).catch((error: unknown) => {
    const { watch } = useStreamWatchStore.getState();
    if (watch?.pick !== pick) return;
    useStreamWatchStore.setState({ watch: { ...watch, error: ipcErrorMessage(error) } });
  });
}

/** Moves the popped-out stream back into the panel (its window closes; it goes on playing). */
export function dockStreamWatch(): void {
  window.chaturanga?.broadcasts.dockStream().catch(() => undefined);
}

/** Stops the stream (its place in the panel goes, or its window closes). */
export function closeStreamWatch(): void {
  useStreamWatchStore.setState({ watch: null });
  window.chaturanga?.broadcasts.closeStream().catch(() => undefined);
}
