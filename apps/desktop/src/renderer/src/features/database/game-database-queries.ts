/**
 * The game databases' queries and install progress, for the Databases page (loaded with it, so
 * none of this is in the startup bundle). Progress is kept in a store that outlives the page: on
 * opening it again, `active()` brings back an install still running.
 */
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import type { GameDatabaseProgress } from "@chaturanga/shared/types/game-databases";

const keys = {
  all: ["gameDatabases"] as const,
  installed: ["gameDatabases", "installed"] as const,
  offers: ["gameDatabases", "offers"] as const
};

function requireApi() {
  if (!window.chaturanga) throw new Error("Desktop API is unavailable in this environment.");
  return window.chaturanga;
}

export function useInstalledGameDatabasesQuery() {
  return useQuery({
    queryKey: keys.installed,
    queryFn: () => window.chaturanga?.gameDatabases.installed() ?? []
  });
}

/** What the sources offer (online; a failure is part of the answer, not a query error). */
export function useGameDatabaseOffersQuery() {
  return useQuery({
    queryKey: keys.offers,
    queryFn: () => window.chaturanga?.gameDatabases.offers() ?? { offers: [], error: null },
    staleTime: 10 * 60_000
  });
}

export function useInstallGameDatabaseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => requireApi().gameDatabases.install(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.installed })
  });
}

export function useRemoveGameDatabaseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => requireApi().gameDatabases.remove(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.installed })
  });
}

type ProgressStore = {
  progress: Partial<Record<string, GameDatabaseProgress>>;
  apply: (progress: GameDatabaseProgress) => void;
  clear: (databaseId: string) => void;
};

export const useGameDatabaseProgressStore = create<ProgressStore>((set) => ({
  progress: {},
  apply: (progress) =>
    set((state) => {
      const next = { ...state.progress };
      // A stopped install just goes back to its button.
      if (progress.state === "cancelled") delete next[progress.databaseId];
      else next[progress.databaseId] = progress;
      return { progress: next };
    }),
  clear: (databaseId) =>
    set((state) => {
      const next = { ...state.progress };
      delete next[databaseId];
      return { progress: next };
    })
}));

/** How long a finished install's full bar stays while the list is read again. */
const COMPLETED_MS = 1500;

/** Follows installs while the page is open, picking up any already running. */
export function useGameDatabaseProgress(): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    const api = window.chaturanga;
    if (!api) return;
    const store = useGameDatabaseProgressStore.getState();
    const timers = new Map<string, number>();
    const unsubscribe = api.events.onGameDatabaseProgress((progress) => {
      store.apply(progress);
      window.clearTimeout(timers.get(progress.databaseId));
      timers.delete(progress.databaseId);
      if (progress.state !== "completed") return;
      void queryClient.invalidateQueries({ queryKey: keys.installed });
      timers.set(
        progress.databaseId,
        window.setTimeout(() => {
          timers.delete(progress.databaseId);
          if (useGameDatabaseProgressStore.getState().progress[progress.databaseId] === progress)
            store.clear(progress.databaseId);
        }, COMPLETED_MS)
      );
    });
    let active = true;
    void api.gameDatabases
      .active()
      .then((running) => {
        if (!active) return;
        // An event that arrived meanwhile is newer than the snapshot.
        const known = useGameDatabaseProgressStore.getState().progress;
        for (const progress of running) if (!known[progress.databaseId]) store.apply(progress);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      unsubscribe();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [queryClient]);
}
