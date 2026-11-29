import type {
  GameDatabaseCredit,
  GameDatabaseOffer,
  GameDatabaseOrigin,
  GameDatabaseProgress,
  InstalledGameDatabase
} from "@chaturanga/shared/types/game-databases";
import { formatBytes, type DatabaseFact } from "./database-card";

/** A game database's card: what its source offers now and what is installed, either may be missing. */
export type GameDatabaseItem = {
  id: string;
  name: string;
  description: string;
  origin: GameDatabaseOrigin;
  credit: GameDatabaseCredit;
  offer: GameDatabaseOffer | null;
  installed: InstalledGameDatabase | null;
};

/**
 * One card per database: the offers in their sources' order, then installed databases no source
 * offers any more (or that couldn't be read now: offline), which can still be browsed and removed.
 */
export function gameDatabaseItems(
  offers: readonly GameDatabaseOffer[],
  installed: readonly InstalledGameDatabase[]
): GameDatabaseItem[] {
  const byId = new Map(installed.map((database) => [database.id, database]));
  const items: GameDatabaseItem[] = offers.map((offer) => {
    const database = byId.get(offer.id) ?? null;
    byId.delete(offer.id);
    return {
      id: offer.id,
      name: offer.name,
      description: offer.description,
      origin: offer.origin,
      credit: offer.credit,
      offer,
      installed: database
    };
  });
  for (const database of byId.values()) {
    items.push({
      id: database.id,
      name: database.name,
      description: database.description,
      origin: database.origin,
      credit: database.credit,
      offer: null,
      installed: database
    });
  }
  return items;
}

/**
 * Whether the source has something newer than what is installed: a catalogue database another
 * version or file, a monthly source a newer month.
 */
export function updateAvailable(item: GameDatabaseItem): boolean {
  const { offer, installed } = item;
  if (!offer || !installed) return false;
  if (offer.origin === "monthly") return offer.version > installed.version;
  return (
    offer.version !== installed.version ||
    (offer.sha256 !== null && installed.sha256 !== null && offer.sha256 !== installed.sha256)
  );
}

/** What the card's action row holds. */
export type GameDatabaseAction =
  | { kind: "install"; starting: boolean }
  | { kind: "progress"; progress: GameDatabaseProgress }
  | { kind: "failed"; message: string }
  | { kind: "update"; starting: boolean }
  | { kind: "installed" }
  | { kind: "unavailable" };

export function gameDatabaseAction({
  item,
  progress,
  starting
}: {
  item: GameDatabaseItem;
  progress: GameDatabaseProgress | undefined;
  /** An install was asked for and its first progress hasn't arrived. */
  starting: boolean;
}): GameDatabaseAction {
  if (progress && progress.state !== "cancelled") {
    if (progress.state === "failed")
      return { kind: "failed", message: progress.message ?? "The install failed." };
    // Finished, while the list is read again: the full bar until the new copy shows.
    const listed = progress.state === "completed" && item.installed && !updateAvailable(item);
    if (!listed) return { kind: "progress", progress };
  }
  if (item.installed)
    return updateAvailable(item) ? { kind: "update", starting } : { kind: "installed" };
  return item.offer ? { kind: "install", starting } : { kind: "unavailable" };
}

/**
 * The card's facts. Installed: games, players, its size on disk and version. Not installed: what
 * the source says (unknown facts are left out).
 */
export function gameDatabaseFacts(item: GameDatabaseItem): DatabaseFact[] {
  const { installed, offer } = item;
  const facts: (DatabaseFact | null)[] = installed
    ? [
        { label: "Games", value: compactCount(installed.games) },
        installed.players ? { label: "Players", value: compactCount(installed.players) } : null,
        { label: "On disk", value: formatBytes(installed.fileSizeBytes) },
        { label: "Version", value: installed.version }
      ]
    : [
        offer?.games ? { label: "Games", value: compactCount(offer.games) } : null,
        offer?.players ? { label: "Players", value: compactCount(offer.players) } : null,
        offer?.downloadBytes
          ? { label: "Download", value: formatBytes(offer.downloadBytes) }
          : null,
        offer
          ? { label: offer.origin === "monthly" ? "Up to" : "Version", value: offer.version }
          : null
      ];
  return facts.filter((fact): fact is DatabaseFact => fact !== null);
}

/** "Month 3 of 82 · Downloading… 12.3 MB of 22.6 MB" / "Importing… 45,210 games". */
export function gameDatabaseProgressText(progress: GameDatabaseProgress): string {
  const step = progress.step ? `File ${progress.step.index} of ${progress.step.count} · ` : "";
  if (progress.state === "completed") return "Installed";
  if (progress.state === "importing") {
    const games = progress.games ? ` ${new Intl.NumberFormat().format(progress.games)} games` : "";
    return `${step}Importing…${games}`;
  }
  if (progress.message) return `${step}${progress.message}`;
  const bytes = progress.totalBytes
    ? `${formatBytes(progress.doneBytes)} of ${formatBytes(progress.totalBytes)}`
    : formatBytes(progress.doneBytes);
  return `${step}Downloading… ${bytes}`;
}

/** 1234567 → "1.2M". */
function compactCount(value: number): string {
  return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(
    value
  );
}
