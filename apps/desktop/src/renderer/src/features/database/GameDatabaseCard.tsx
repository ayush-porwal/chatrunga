import {
  CircleAlert,
  CircleCheck,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X
} from "lucide-react";
import type { GameDatabaseProgress } from "@chaturanga/shared/types/game-databases";
import { Button } from "@/components/ui/button";
import { OverflowMenu } from "@/components/ui/menu";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { BoardThumbnail } from "../settings/board-thumbnail";
import { board, body, cardShell, FactsStrip, footer, IconLink, titleBar } from "./DatabaseCard";
import { databaseSample } from "./database-card";
import {
  gameDatabaseAction,
  gameDatabaseFacts,
  gameDatabaseProgressText,
  type GameDatabaseAction,
  type GameDatabaseItem
} from "./game-database-card";

/**
 * A game database's card (a catalogue database or a monthly source), built from the same parts as
 * the puzzle databases' cards: its source and licence, what it holds, and one action row (install
 * with progress, update, browse its games). The credit line shows wherever its games are.
 */
export function GameDatabaseCard({
  item,
  progress,
  starting,
  installDisabled,
  removeDisabled,
  onInstall,
  onCancel,
  onRemove,
  onBrowse
}: {
  item: GameDatabaseItem;
  progress: GameDatabaseProgress | undefined;
  starting: boolean;
  installDisabled: boolean;
  removeDisabled: boolean;
  onInstall: () => void;
  onCancel: () => void;
  onRemove: () => void;
  onBrowse: () => void;
}) {
  const action = gameDatabaseAction({ item, progress, starting });
  const busy = starting || action.kind === "progress";
  const sample = databaseSample(item.id);
  return (
    <article className={cardShell}>
      <div className={titleBar}>
        <h2 className="min-w-0 truncate text-sm font-semibold text-fg" title={item.name}>
          {item.name}
        </h2>
        <span className="shrink-0 rounded-full bg-control px-2 py-0.5 text-[0.6875rem] font-semibold text-fg-muted">
          Games
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {item.installed ? (
            <span className="mr-1 inline-flex animate-pop-in items-center gap-1.25 text-xs text-accent-fg [&>svg]:size-3.25 [&>svg]:text-accent">
              <CircleCheck />
              Installed
            </span>
          ) : null}
          <IconLink label="Source page" href={item.credit.sourceUrl} icon={<ExternalLink />} />
          {item.installed ? (
            <OverflowMenu
              label={`${item.name} actions`}
              size="icon-xs"
              items={[
                {
                  label: "Remove",
                  icon: <Trash2 />,
                  onSelect: onRemove,
                  disabled: removeDisabled || busy,
                  destructive: true
                }
              ]}
            />
          ) : null}
        </div>
      </div>

      <div className={body}>
        <BoardThumbnail
          fen={sample.fen}
          orientation={sample.orientation}
          lastMove={sample.lastMove}
          rounded="md"
          className={board}
        />
        <div className="grid min-w-0 flex-1 content-start gap-3">
          <Credit item={item} />
          <p className="text-[0.84375rem] leading-normal text-fg-muted">{item.description}</p>
          <FactsStrip facts={gameDatabaseFacts(item)} />
        </div>
      </div>

      <div className={footer}>
        <ActionRow
          action={action}
          installDisabled={installDisabled}
          onInstall={onInstall}
          onCancel={onCancel}
          onBrowse={onBrowse}
        />
      </div>
    </article>
  );
}

/** "Lumbra's Gigabase · CC BY-NC 4.0", both linked, with the attribution as its title. */
export function Credit({ item }: { item: Pick<GameDatabaseItem, "credit"> }) {
  const { credit } = item;
  const link = "underline decoration-line underline-offset-2 hover:text-fg";
  return (
    <p className="text-[0.78125rem] text-fg-subtle" title={credit.attribution}>
      <a className={link} href={credit.sourceUrl} target="_blank" rel="noreferrer">
        {credit.sourceName}
      </a>
      {" · "}
      <a className={link} href={credit.licenceUrl} target="_blank" rel="noreferrer">
        {credit.licenceName}
      </a>
    </p>
  );
}

function ActionRow({
  action,
  installDisabled,
  onInstall,
  onCancel,
  onBrowse
}: {
  action: GameDatabaseAction;
  installDisabled: boolean;
  onInstall: () => void;
  onCancel: () => void;
  onBrowse: () => void;
}) {
  const row = "flex h-10 min-w-0 items-center gap-3";
  const browse = (
    <Button type="button" variant="outline" onClick={onBrowse}>
      <Search />
      Browse games
    </Button>
  );
  switch (action.kind) {
    case "progress": {
      const text = gameDatabaseProgressText(action.progress);
      const running = action.progress.state !== "completed";
      return (
        <div className={cn(row, "animate-fade-in")}>
          <div className="grid min-w-0 flex-1 gap-1.5">
            <Progress value={action.progress.percent} aria-label={text} />
            <span className="truncate text-xs tabular-nums text-fg-muted">{text}</span>
          </div>
          {running ? (
            <Button type="button" variant="ghost" size="xs" className="shrink-0" onClick={onCancel}>
              <X />
              Cancel
            </Button>
          ) : null}
        </div>
      );
    }
    case "failed":
      return (
        <div className={row}>
          <span
            className="flex min-w-0 items-center gap-1.75 text-[0.8125rem] text-danger [&>svg]:size-3.75 [&>svg]:shrink-0"
            title={action.message}
          >
            <CircleAlert />
            <span className="truncate">{action.message}</span>
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto shrink-0"
            disabled={installDisabled}
            onClick={onInstall}
          >
            <RotateCcw />
            Try again
          </Button>
        </div>
      );
    case "update":
      return (
        <div className={row}>
          <Button type="button" variant="primary" disabled={installDisabled} onClick={onInstall}>
            {action.starting ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            {action.starting ? "Starting update…" : "Update available"}
          </Button>
          {browse}
        </div>
      );
    case "installed":
      return <div className={row}>{browse}</div>;
    case "install":
      return (
        <div className={row}>
          <Button type="button" variant="primary" disabled={installDisabled} onClick={onInstall}>
            {action.starting ? <Loader2 className="animate-spin" /> : <Download />}
            {action.starting ? "Starting…" : "Install"}
          </Button>
        </div>
      );
    case "unavailable":
      return <div className={row} />;
  }
}
