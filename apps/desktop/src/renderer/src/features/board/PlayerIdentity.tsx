import { memo, useState, type ReactNode } from "react";
import { Bot, UserRound } from "lucide-react";
import type { EngineIdentity } from "@/lib/engine-identity";
import { cn } from "@/lib/utils";
import { EngineAvatar } from "../analysis/EngineAvatar";
import { useYourPicture, YourAvatar } from "../profile/YourAvatar";
import { sideMark } from "../profile/side-mark";

/** Which edge of the board a player strip is joined to. */
export type PlayerEdge = "top" | "bottom";

/**
 * A player's picture filling the strip's square slot, the first that applies: the engine's picture
 * on the side an engine played, your picture on your side, the player's photo (a broadcast's, from
 * Lichess), a bot's mark for a BOT-titled player, else a person.
 */
function PlayerPicture({
  engine,
  you,
  photo,
  bot
}: {
  engine: EngineIdentity | null;
  you: boolean;
  photo: string | null;
  bot: boolean;
}) {
  const yours = useYourPicture();
  const mark = sideMark(engine, you ? yours : null);
  // A photo that fails to load falls back to the person (keyed by src: a new photo tries again).
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const tile = "grid h-full aspect-square shrink-0 place-items-center overflow-hidden bg-control";
  if (mark.kind !== "side")
    return (
      <span aria-hidden="true" className={tile}>
        {mark.kind === "engine" ? (
          <EngineAvatar engine={mark.engine} size="fill" />
        ) : (
          <YourAvatar picture={mark.picture} size="fill" />
        )}
      </span>
    );
  if (photo && failedPhoto !== photo)
    return (
      <span aria-hidden="true" className={tile}>
        <img
          className="size-full object-cover object-top"
          src={photo}
          alt=""
          decoding="async"
          draggable={false}
          onError={() => setFailedPhoto(photo)}
        />
      </span>
    );
  const Icon = bot ? Bot : UserRound;
  return (
    <span aria-hidden="true" className={cn(tile, "text-fg-subtle")}>
      <Icon className="size-[45%]" strokeWidth={1.75} />
    </span>
  );
}

/** A FIDE/Lichess title ("GM", "WIM", "BOT") before a player's name. */
function TitleBadge({ title }: { title: string }) {
  return (
    <span className="grid h-4 shrink-0 place-items-center rounded-[4px] bg-danger-soft px-1 text-[0.6875rem] leading-none font-bold text-danger">
      {title}
    </span>
  );
}

/**
 * The clock box beside a player row: a quiet sunken box, lit (the light side box) for the side to
 * move (`active`). Fixed minimum width and tabular digits so the text never shifts as it counts;
 * `low` (little time left) turns the time red, or the lit box red; `running` marks a clock counting down.
 */
export function ClockFace({
  color,
  text,
  active = false,
  low = false,
  running = false
}: {
  color: "white" | "black";
  text: string;
  active?: boolean;
  low?: boolean;
  running?: boolean;
}) {
  return (
    <div
      role="timer"
      aria-label={`${color === "white" ? "White" : "Black"} clock`}
      data-running={running ? "true" : undefined}
      className={cn(
        "grid h-7.5 min-w-[4.75rem] place-items-center rounded-lg border px-2.5 font-mono text-[0.9375rem] leading-none font-semibold tabular-nums",
        "transition-[background-color,border-color,color] duration-standard ease-standard",
        // Low on time while to move: the danger box (red figures on White's box can't reach 4.5:1).
        active && low
          ? "border-transparent bg-danger-solid text-solid-fg"
          : active
            ? "border-transparent bg-side-white text-side-white-fg"
            : cn("border-line bg-surface-sunken", low ? "text-danger" : "text-fg-muted")
      )}
    >
      {text}
    </div>
  );
}

/** A federation's flag before the rating; gone when it doesn't load (an unknown code). */
function FederationFlag({ src }: { src: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return null;
  return (
    <img
      className="h-3 w-[1.125rem] shrink-0 rounded-[2px] object-cover"
      src={src}
      alt=""
      decoding="async"
      draggable={false}
      onError={() => setFailed(src)}
    />
  );
}

/**
 * The strip's text, two lines on one left edge: the title badge and name, then the flag, rating and
 * hint beneath when there are any. Each line is one 1rem row, its items centred on it.
 */
function PlayerText({
  name,
  title,
  flag,
  elo,
  hint
}: {
  name: string;
  title: string | null;
  flag: string | null;
  elo: string | null;
  hint: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-2.5">
      <span className="flex h-4 min-w-0 items-center gap-1.5">
        {title ? <TitleBadge title={title} /> : null}
        <span className="truncate text-sm leading-4 font-semibold text-fg">{name}</span>
      </span>
      {flag || elo || hint ? (
        <span className="flex h-4 min-w-0 items-center gap-1.5 text-xs leading-4 text-fg-subtle">
          {flag ? <FederationFlag src={flag} /> : null}
          {elo ? <span className="shrink-0 tabular-nums">{elo}</span> : null}
          {hint ? <span className="truncate">{hint}</span> : null}
        </span>
      ) : null}
    </div>
  );
}

/**
 * One player strip joined to the board's top or bottom edge (BoardStage `attached`), like a
 * table's header and footer: the player's picture filling its square slot on the left, the title,
 * name, flag and rating (with the hint), and the clock on the right when there is one. Fixed height
 * whether or not a clock is shown, so the board never shifts between modes. `clock` is a PGN clock
 * string or a ready clock element (the live <EngineClock>). Shared by the game board (BoardView)
 * and the game review board.
 */
export const PlayerRow = memo(function PlayerRow({
  edge,
  color,
  name,
  elo = null,
  title = null,
  photo = null,
  flag = null,
  engine = null,
  you = false,
  hint = null,
  clock = null,
  clockActive = false
}: {
  edge: PlayerEdge;
  color: "white" | "black";
  name: string;
  elo?: string | null;
  /** The player's title ("GM"), when the game names one (a broadcast's players). */
  title?: string | null;
  /** The player's photo (a broadcast's, on Lichess's image host), or null. */
  photo?: string | null;
  /** The player's federation flag (a broadcast's), or null. */
  flag?: string | null;
  engine?: EngineIdentity | null;
  you?: boolean;
  hint?: ReactNode;
  clock?: ReactNode;
  clockActive?: boolean;
}) {
  return (
    <div
      data-edge={edge}
      className={cn(
        "flex h-10 w-full min-w-0 items-stretch overflow-hidden border-x border-line bg-surface",
        edge === "top" ? "rounded-t-lg border-t" : "rounded-b-lg border-b"
      )}
    >
      <PlayerPicture engine={engine} you={you} photo={photo} bot={title === "BOT"} />
      <PlayerText name={name} title={title} flag={flag} elo={elo} hint={hint} />
      <div className="flex shrink-0 items-center pr-1.5">
        {typeof clock === "string" ? (
          clock ? (
            <ClockFace color={color} text={clock} active={clockActive} />
          ) : null
        ) : (
          clock
        )}
      </div>
    </div>
  );
});
