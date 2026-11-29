import { useDeferredValue, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import type { ImportedGame } from "@chaturanga/shared/types/chess";
import type { GameDatabaseGame } from "@chaturanga/shared/types/game-databases";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { ipcErrorMessage } from "@/lib/ipc-error";
import { flushGameAutosave, IMPORT_NEEDS_SAVE } from "../../app/useGameAutosave";
import { Credit } from "./GameDatabaseCard";
import type { GameDatabaseItem } from "./game-database-card";

const PAGE = 50;

/**
 * An installed game database's games, searched by player (from the start of the name, as PGN
 * writes it: "Carlsen" finds "Carlsen, Magnus"), newest first. Picking one opens it on the board
 * like an imported PGN. The database's credit line shows under the list.
 */
export function GameDatabaseBrowser({
  item,
  onClose,
  onOpen
}: {
  item: GameDatabaseItem;
  onClose: () => void;
  onOpen: (imported: ImportedGame) => void;
}) {
  const [player, setPlayer] = useState("");
  const search = useDeferredValue(player.trim());
  const [opening, setOpening] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const games = useInfiniteQuery({
    queryKey: ["gameDatabases", "search", item.id, search],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      window.chaturanga
        ? window.chaturanga.gameDatabases.search({
            databaseId: item.id,
            player: search,
            offset: pageParam,
            limit: PAGE
          })
        : { games: [], hasMore: false },
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length * PAGE : undefined)
  });
  const rows = games.data?.pages.flatMap((page) => page.games) ?? [];

  async function open(game: GameDatabaseGame) {
    const api = window.chaturanga;
    if (!api || opening !== null) return;
    setOpening(game.id);
    setError(null);
    try {
      // The board's pending edits first, as for any import.
      if (!(await flushGameAutosave())) {
        setError(IMPORT_NEEDS_SAVE);
        return;
      }
      const pgn = await api.gameDatabases.gamePgn(item.id, game.id);
      onOpen(await api.games.importPgn({ pgn }));
      onClose();
    } catch (failure) {
      setError(`Couldn't open that game: ${ipcErrorMessage(failure) || "unknown error"}`);
    } finally {
      setOpening(null);
    }
  }

  return (
    <Dialog title={item.name} description={<Credit item={item} />} onClose={onClose}>
      <div className="grid gap-3">
        <Input
          type="search"
          placeholder="Search by player (surname first)"
          aria-label="Search by player"
          value={player}
          autoFocus
          onChange={(event) => setPlayer(event.target.value)}
        />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {games.isError ? (
          <Notice tone="danger">
            {ipcErrorMessage(games.error) || "The games couldn't be read."}
          </Notice>
        ) : null}
        <ul className="grid max-h-[55vh] gap-px overflow-y-auto rounded-[0.625rem] border border-line bg-line-subtle">
          {rows.map((game) => (
            <li key={game.id}>
              <button
                type="button"
                className="grid w-full grid-cols-[1fr_auto] gap-x-3 bg-surface px-3 py-2 text-left hover:bg-control disabled:opacity-60"
                disabled={opening !== null}
                onClick={() => void open(game)}
              >
                <span className="truncate text-[0.84375rem] text-fg">
                  {named(game.white, game.whiteElo)} – {named(game.black, game.blackElo)}
                </span>
                <span className="text-[0.8125rem] font-semibold tabular-nums text-fg-muted">
                  {opening === game.id ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    game.result
                  )}
                </span>
                <span className="col-span-2 truncate text-xs text-fg-subtle">
                  {[game.event, game.date?.replace(/\.\?\?/g, "")].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>
          ))}
          {!games.isPending && !rows.length ? (
            <li className="bg-surface px-3 py-6 text-center text-[0.8125rem] text-fg-muted">
              No games found.
            </li>
          ) : null}
        </ul>
        {games.hasNextPage ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-center"
            disabled={games.isFetchingNextPage}
            onClick={() => void games.fetchNextPage()}
          >
            {games.isFetchingNextPage ? <Loader2 className="animate-spin" /> : null}
            More games
          </Button>
        ) : null}
      </div>
    </Dialog>
  );
}

/** "Carlsen, Magnus (2830)". */
function named(name: string, elo: number | null): string {
  return elo ? `${name} (${elo})` : name;
}
