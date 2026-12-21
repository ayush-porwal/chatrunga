import { memo, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { externalDatabaseSources } from "@chaturanga/shared/types/database";
import type { InstalledDatabase } from "@chaturanga/shared/types/database";
import type { ImportedGame } from "@chaturanga/shared/types/chess";
import {
  useDatabasesQuery,
  useDeleteDatabaseMutation,
  useDownloadDatabaseMutation
} from "../../queries/api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { Page, PageHeader } from "@/components/ui/page";
import { hasDesktopApi } from "@/lib/environment";
import { ipcErrorMessage } from "@/lib/ipc-error";
import { useDownloadStore } from "../../stores/download-store";
import { DatabaseCard, DatabaseCardSkeleton } from "./DatabaseCard";
import { MyGamesCard } from "./MyGamesCard";
import { GameDatabaseBrowser } from "./GameDatabaseBrowser";
import { GameDatabaseCard } from "./GameDatabaseCard";
import { gameDatabaseItems, type GameDatabaseItem } from "./game-database-card";
import {
  useGameDatabaseOffersQuery,
  useGameDatabaseProgress,
  useGameDatabaseProgressStore,
  useInstallGameDatabaseMutation,
  useInstalledGameDatabasesQuery,
  useRemoveGameDatabaseMutation
} from "./game-database-queries";

export const DatabasePage = memo(function DatabasePage({
  onTrain,
  onOpenGame
}: {
  /** Puzzles with this database (or the "From my games" set) chosen. */
  onTrain: (databaseId: string) => void;
  /** A game database's game, imported, onto the board. */
  onOpenGame: (imported: ImportedGame) => void;
}) {
  const databases = useDatabasesQuery();
  const downloadDatabase = useDownloadDatabaseMutation();
  const deleteDatabase = useDeleteDatabaseMutation();
  const desktopApiAvailable = hasDesktopApi();
  // Kept for the whole app (useDatabaseDownloads): a download started earlier still shows here.
  const downloadProgress = useDownloadStore((state) => state.progress);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<InstalledDatabase | null>(null);
  const installedBySource = new Map(databases.data?.map((item) => [item.sourceId, item]));
  const games = useGameDatabases();

  async function removeDatabase(database: InstalledDatabase) {
    if (!desktopApiAvailable) return;
    setDeleteError(null);
    try {
      await deleteDatabase.mutateAsync(database.id);
    } catch (error) {
      setDeleteError(
        `Couldn't delete ${database.name}: ${ipcErrorMessage(error) || "unknown error"}`
      );
    }
  }

  return (
    <Page>
      <PageHeader title="Databases" />
      {!desktopApiAvailable ? (
        <Notice tone="warn">
          Database downloads and local file management require the desktop app.
        </Notice>
      ) : null}
      {databases.isError ? (
        <Notice
          tone="danger"
          title="Couldn't read your databases"
          action={
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => void databases.refetch()}
            >
              <RotateCcw />
              Try again
            </Button>
          }
        >
          {ipcErrorMessage(databases.error) ||
            "The list of installed databases couldn't be loaded."}
        </Notice>
      ) : null}
      {deleteError ? <Notice tone="danger">{deleteError}</Notice> : null}
      {games.notice}

      {/* As many columns of at least 28rem as fit (one on a narrow window, up to three on a wide
          one); every row as tall as the tallest card, so the cards line up. */}
      <div className="grid auto-rows-fr grid-cols-[repeat(auto-fill,minmax(min(100%,28rem),1fr))] gap-4">
        {/* Without the puzzle list, a puzzle card can't tell whether its database is downloaded:
            none are shown. The game databases have lists of their own. */}
        {databases.isError ? null : (
          <>
            {/* Puzzles from the user's own games, first. */}
            {desktopApiAvailable ? <MyGamesCard onTrain={onTrain} /> : null}
            {databases.isPending && desktopApiAvailable
              ? externalDatabaseSources.map((source) => <DatabaseCardSkeleton key={source.id} />)
              : externalDatabaseSources.map((source) => (
                  <DatabaseCard
                    key={source.id}
                    source={source}
                    installed={installedBySource.get(source.id)}
                    progress={downloadProgress[source.id]}
                    starting={
                      downloadDatabase.isPending && downloadDatabase.variables === source.id
                    }
                    downloadDisabled={!desktopApiAvailable || downloadDatabase.isPending}
                    deleteDisabled={!desktopApiAvailable || deleteDatabase.isPending}
                    onDownload={() => downloadDatabase.mutate(source.id)}
                    onCancel={() => void window.chaturanga?.databases.cancelDownload(source.id)}
                    onDelete={setConfirmingDelete}
                    onTrain={onTrain}
                  />
                ))}
          </>
        )}
        {games.cards}
      </div>
      {games.browsing ? (
        <GameDatabaseBrowser
          item={games.browsing}
          onClose={() => games.setBrowsing(null)}
          onOpen={onOpenGame}
        />
      ) : null}
      {games.confirmingRemove ? (
        <Dialog
          size="sm"
          title={`Remove ${games.confirmingRemove.name}?`}
          description="Its games will be deleted from disk. You can install it again later."
          onClose={() => games.setConfirmingRemove(null)}
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => games.setConfirmingRemove(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="ghost-destructive"
                size="sm"
                className="border-danger-line bg-danger-soft text-danger"
                onClick={() => games.remove()}
              >
                <Trash2 />
                Remove
              </Button>
            </>
          }
        />
      ) : null}

      {confirmingDelete ? (
        <Dialog
          size="sm"
          title={`Delete ${confirmingDelete.name}?`}
          description="The downloaded file will be removed from disk."
          onClose={() => setConfirmingDelete(null)}
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmingDelete(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="ghost-destructive"
                size="sm"
                className="border-danger-line bg-danger-soft text-danger"
                onClick={() => {
                  setConfirmingDelete(null);
                  void removeDatabase(confirmingDelete);
                }}
              >
                <Trash2 />
                Delete
              </Button>
            </>
          }
        />
      ) : null}
    </Page>
  );
});

/**
 * The game databases' part of the page: one card per offered or installed database (catalogue and
 * monthly sources alike), a notice when a source couldn't be read (the installed ones still show),
 * and the browse and remove dialogs' state.
 */
function useGameDatabases() {
  const desktop = hasDesktopApi();
  useGameDatabaseProgress();
  const installed = useInstalledGameDatabasesQuery();
  const offers = useGameDatabaseOffersQuery();
  const install = useInstallGameDatabaseMutation();
  const removal = useRemoveGameDatabaseMutation();
  const progress = useGameDatabaseProgressStore((state) => state.progress);
  const [browsing, setBrowsing] = useState<GameDatabaseItem | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState<GameDatabaseItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!desktop)
    return {
      cards: null,
      notice: null,
      browsing,
      setBrowsing,
      confirmingRemove,
      setConfirmingRemove,
      remove: () => undefined
    };
  const items = gameDatabaseItems(offers.data?.offers ?? [], installed.data ?? []);
  const offersError = offers.data?.error ?? (offers.isError ? ipcErrorMessage(offers.error) : null);
  const remove = () => {
    const item = confirmingRemove;
    setConfirmingRemove(null);
    if (!item) return;
    setError(null);
    removal.mutate(item.id, {
      onError: (failure) =>
        setError(`Couldn't remove ${item.name}: ${ipcErrorMessage(failure) || "unknown error"}`)
    });
  };
  const notice = (
    <>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {offersError ? (
        <Notice
          tone="warn"
          title="Some game databases couldn't be listed"
          action={
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={offers.isFetching}
              onClick={() => void offers.refetch()}
            >
              <RotateCcw />
              Try again
            </Button>
          }
        >
          {offersError}
        </Notice>
      ) : null}
    </>
  );
  const cards = items.map((item) => (
    <GameDatabaseCard
      key={item.id}
      item={item}
      progress={progress[item.id]}
      starting={install.isPending && install.variables === item.id && !progress[item.id]}
      installDisabled={install.isPending && install.variables === item.id}
      removeDisabled={removal.isPending}
      onInstall={() => {
        useGameDatabaseProgressStore.getState().clear(item.id);
        install.mutate(item.id);
      }}
      onCancel={() => void window.chaturanga?.gameDatabases.cancel(item.id)}
      onRemove={() => setConfirmingRemove(item)}
      onBrowse={() => setBrowsing(item)}
    />
  ));
  return { cards, notice, browsing, setBrowsing, confirmingRemove, setConfirmingRemove, remove };
}
