/**
 * The Moves tab's engine block while live analysis runs or is paused: one strip of engine tabs
 * (each engine's picture, name and score; its status on hover), then + to add an engine, Restart
 * and the Analysis switch for the selected tab, and the selected engine's lines under it. With one
 * engine it is that engine's analysis as it always was (useEngineDriver); with several, their
 * searches run together (MultiEngineDriver) and a Compare tab sets their best moves side by side.
 */
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject
} from "react";
import { Plus, RotateCcw, Scale, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { engineShares, isGpuEngine } from "@chaturanga/shared/engine/engine-shares";
import type { EngineConfig, EngineScore, EngineStatus } from "@chaturanga/shared/types/engine";
import { resolveEngineThreads, type AppSettings } from "@chaturanga/shared/types/settings";
import { IconButton } from "@/components/ui/icon-button";
import { Notice } from "@/components/ui/notice";
import { Switch } from "@/components/ui/switch";
import { useEventCallback } from "@/lib/use-event-callback";
import { cn } from "@/lib/utils";
import { useEnginesQuery, useUpdateSettingsMutation } from "../../../queries/api";
import { useLogicalCores } from "../../../queries/system";
import { useAnalysisStore } from "../../../stores/analysis-store";
import { useGameStore } from "../../../stores/game-store";
import { useReviewSideRatings } from "../../game-review/use-review-rating";
import { EngineAvatar } from "../EngineAvatar";
import { EngineLines, ScorePill, useLineInteractions } from "../EngineLines";
import { EnginePicker, engineOption } from "../EnginePicker";
import {
  AnalysisSwitch,
  restartLabel,
  useAnalysisSettings,
  useBoardEnginePosition,
  useEngineReadout,
  usePrincipalLine,
  type EnginePanelPosition
} from "../EngineStatusPanel";
import { onPausedPosition, pausedStatusLabel, type PausedAnalysis } from "../live-analysis";
import {
  addableEngines,
  addTab,
  closeTab,
  engineTabs,
  isMaiaTab,
  nodesLabel,
  percent,
  principalLine,
  sanOf,
  tabName,
  whiteScore
} from "./engine-tabs";
import {
  COMPARE,
  useEngineTabsStore,
  type EngineLane,
  type EngineLanes
} from "./engine-tabs-store";
import { MaiaLines } from "./MaiaLines";

// Compare reads every engine's best line: loaded when it is first opened.
const EngineCompare = lazy(() => import("./EngineCompare"));

type AnalysisControls = { onStartAnalysis?: () => void; onStopAnalysis?: () => void };

export default function EngineTabsPanel(controls: AnalysisControls) {
  const settings = useAnalysisSettings();
  const engines = useEnginesQuery();
  const { analysisEngineId, analysisExtraEngineIds } = settings;
  const tabs = useMemo(
    () => engineTabs(engines.data, { analysisEngineId, analysisExtraEngineIds }),
    [engines.data, analysisEngineId, analysisExtraEngineIds]
  );
  const actions = useTabActions(tabs, engines.data, controls);
  const add = (
    <EnginePicker
      ariaLabel="Add an engine"
      size="icon"
      trigger={<Plus aria-hidden="true" />}
      options={addableEngines(engines.data, tabs).map(engineOption)}
      value={null}
      onChange={actions.add}
      className="shrink-0"
    />
  );
  return analysisExtraEngineIds.length && tabs.length ? (
    <SeveralEngines tabs={tabs} settings={settings} add={add} actions={actions} {...controls} />
  ) : (
    <OneEngine
      engine={tabs[0] ?? null}
      settings={settings}
      add={add}
      actions={actions}
      {...controls}
    />
  );
}

type TabActions = { add: (engineId: string) => void; close: (engineId: string) => void };

/** Adding a tab (it starts at once, selected) and closing one (its engine stops). */
function useTabActions(
  tabs: readonly EngineConfig[],
  engines: readonly EngineConfig[] | undefined,
  { onStartAnalysis, onStopAnalysis }: AnalysisControls
): TabActions {
  const { mutate } = useUpdateSettingsMutation();
  return {
    add: (engineId) => {
      mutate({ patch: addTab(tabs, engineId) });
      const engine = engines?.find((candidate) => candidate.id === engineId);
      // The board follows an engine that evaluates, not Maia.
      useEngineTabsStore.getState().select(engineId, Boolean(engine && !isMaiaTab(engine)));
      if (useGameStore.getState().mode !== "analysis") onStartAnalysis?.();
    },
    close: (engineId) => {
      const patch = closeTab(tabs, engineId);
      if (patch) {
        mutate({ patch });
        return;
      }
      // The last engine that analyses: analysis goes off, its lines with it.
      onStopAnalysis?.();
      useAnalysisStore.getState().endPause();
      void window.chaturanga?.engines.close(engineId);
    }
  };
}

/** Threads each engine searches with now, for its status (as main works them out). */
function useThreads(
  settings: AppSettings,
  running: readonly EngineConfig[]
): (engineId: string) => number {
  const cores = useLogicalCores();
  const threads = resolveEngineThreads(settings.engineThreads, cores);
  const shares = engineShares(
    running.map((engine) => ({ id: engine.id, gpu: isGpuEngine(engine) })),
    {
      threads,
      hashMb: settings.engineHashMb,
      threadMode: settings.multiEngineThreads,
      sharedThreads: resolveEngineThreads(settings.multiEngineSharedThreads ?? threads, cores),
      hashMode: settings.multiEngineHash
    }
  );
  return (engineId) => shares.get(engineId)?.threads ?? threads;
}

function threadsLabel(count: number): string {
  return `${count} ${count === 1 ? "thread" : "threads"}`;
}

/* ---------------------------------------------------------------------------------------------- */
/* One engine: the analysis as it always ran, its row now a strip of one tab.                      */

/**
 * The position the lines belong to: the board's, or while paused the paused one (the board may
 * have moved on since): their moves, previews and picks are read from there.
 */
function useLinesPosition(
  board: EnginePanelPosition,
  paused: PausedAnalysis | null
): EnginePanelPosition {
  return useMemo(
    () => (paused ? { ...board, fen: paused.fen, nodeId: paused.nodeId } : board),
    [board, paused]
  );
}

/**
 * Restart: while live analysis runs, a fresh search; while paused, the board's position searched
 * from scratch, analysis on again (null: neither, or nothing to switch analysis on with). Both
 * store updates land before the engine driver's next sync (it runs once, after the current task),
 * so it starts one fresh search whatever their order.
 */
function useRestart(
  analysing: boolean,
  paused: boolean,
  onStartAnalysis: (() => void) | undefined
): (() => void) | null {
  const restartFresh = useAnalysisStore((state) => state.restartFresh);
  if (analysing) return restartFresh;
  if (!paused || !onStartAnalysis) return null;
  return () => {
    onStartAnalysis();
    restartFresh();
  };
}

/** The paused lines' status: where they were found, against the board's position now. */
function pausedLabel(
  paused: PausedAnalysis | null,
  board: EnginePanelPosition,
  depth: number | undefined
): string | null {
  if (!paused) return null;
  const here = onPausedPosition(paused, { currentNodeId: board.nodeId, currentFen: board.fen });
  return pausedStatusLabel(paused, here, depth);
}

/** Restart, for the selected engine. */
function RestartButton({ status, onClick }: { status: EngineStatus; onClick: () => void }) {
  return (
    <IconButton
      label={restartLabel(status)}
      icon={<RotateCcw />}
      size="icon-xs"
      onClick={onClick}
    />
  );
}

/** What the one engine is doing, in words: its tab's tooltip and read out with it. */
function oneEngineStatus({
  status,
  paused,
  depth,
  depthTarget,
  threads
}: {
  status: EngineStatus;
  /** The paused lines' label (null: not paused). */
  paused: string | null;
  depth: number | undefined;
  depthTarget: number | null;
  threads: number;
}): string {
  if (status === "error") return "The engine stopped with an error";
  if (paused !== null) return paused;
  if (status === "ready") return `Finished at depth ${depth ?? "–"}`;
  const reached = depth ? `depth ${depth}${depthTarget ? `/${depthTarget}` : ""}` : null;
  return ["Analysing", reached, threadsLabel(threads)].filter(Boolean).join(" · ");
}

function OneEngine({
  engine,
  settings,
  add,
  actions,
  onStartAnalysis,
  onStopAnalysis
}: AnalysisControls & {
  engine: EngineConfig | null;
  settings: AppSettings;
  add: ReactNode;
  actions: TabActions;
}) {
  const board = useBoardEnginePosition();
  const readout = useEngineReadout();
  const { status, topLines, error } = readout;
  const paused = useAnalysisStore((state) => (board.analysing ? null : state.paused));
  const position = useLinesPosition(board, paused);
  const { primary } = usePrincipalLine(readout);
  const interactions = useLineInteractions(position.fen);
  const restart = useRestart(board.analysing, paused !== null, onStartAnalysis);
  const threads = useThreads(settings, engine ? [engine] : []);
  const depth = primary?.depth;
  const statusText = oneEngineStatus({
    status,
    paused: pausedLabel(paused, board, depth),
    depth,
    depthTarget: settings.analysisLimit === "depth" ? settings.analysisDepth : null,
    threads: threads(engine?.id ?? "")
  });
  const score = primary?.score ? whiteScore(primary.score, position.fen) : null;
  return (
    <>
      <EngineStrip
        selected={engine?.id ?? ""}
        add={add}
        restart={restart ? <RestartButton status={status} onClick={restart} /> : null}
        toggle={<AnalysisSwitch onStart={onStartAnalysis} onStop={onStopAnalysis} />}
      >
        {engine ? (
          <EngineTab
            engine={engine}
            name={tabName(engine, null)}
            pill={<TabScore score={score} />}
            state={tabState(status, board.analysing)}
            status={statusText}
            selected
            onSelect={() => undefined}
            onClose={() => actions.close(engine.id)}
          />
        ) : null}
      </EngineStrip>
      <LinesBlock
        error={error}
        title="The engine stopped with an error"
        failed={status === "error"}
      >
        <EngineLines
          position={position}
          lines={topLines}
          reserved={settings.analysisLines}
          compact={false}
          interactions={interactions}
        />
      </LinesBlock>
    </>
  );
}

/** An engine's error (if any), then its lines, dimmed once it failed. */
function LinesBlock({
  error,
  title,
  failed,
  children
}: {
  error: string | null | undefined;
  title: string;
  failed: boolean;
  children: ReactNode;
}) {
  return (
    <>
      {error ? (
        <Notice tone="danger" title={title}>
          {error}
        </Notice>
      ) : null}
      <div className={cn("grid gap-2.5", failed && "opacity-45")}>{children}</div>
    </>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Several engines analysing together.                                                              */

/**
 * The switches of engines analysing together: each engine's (paused one by one), and Compare's
 * for all of them. Switching the last one on off turns analysis off (paused), as with one engine.
 */
function useLaneSwitches(
  ids: readonly string[],
  analysing: boolean,
  { onStartAnalysis, onStopAnalysis }: AnalysisControls
) {
  const paused = useEngineTabsStore((state) => state.paused);
  const setPaused = useEngineTabsStore((state) => state.setPaused);
  const isOn = (engineId: string) => analysing && !paused.includes(engineId);
  const switchOn = (engineId: string) => {
    if (analysing) {
      setPaused(paused.filter((id) => id !== engineId));
      return;
    }
    // Analysis back on for this engine alone.
    setPaused(ids.filter((id) => id !== engineId));
    onStartAnalysis?.();
  };
  const switchOff = (engineId: string) => {
    if (ids.some((id) => id !== engineId && isOn(id))) {
      setPaused([...paused, engineId]);
      return;
    }
    setPaused([]);
    onStopAnalysis?.();
  };
  return {
    isOn,
    toggle: (engineId: string, on: boolean) => (on ? switchOn(engineId) : switchOff(engineId)),
    toggleAll: (on: boolean) => {
      setPaused([]);
      if (on && !analysing) onStartAnalysis?.();
      if (!on) onStopAnalysis?.();
    }
  };
}

function SeveralEngines({
  tabs,
  settings,
  add,
  actions,
  ...controls
}: AnalysisControls & {
  tabs: readonly EngineConfig[];
  settings: AppSettings;
  add: ReactNode;
  actions: TabActions;
}) {
  const board = useBoardEnginePosition();
  const { lanes, selected, select, restart } = useEngineTabsStore(
    useShallow((state) => ({
      lanes: state.lanes,
      selected: state.selected,
      select: state.select,
      restart: state.restart
    }))
  );
  const { analysing } = board;
  const sides = useReviewSideRatings(settings);
  const maiaRating = sides[board.fen.split(" ")[1] === "b" ? "black" : "white"].rating;
  const switches = useLaneSwitches(
    tabs.map((engine) => engine.id),
    analysing,
    controls
  );
  const threads = useThreads(
    settings,
    tabs.filter((engine) => !isMaiaTab(engine) && switches.isOn(engine.id))
  );
  const comparing = selected === COMPARE && tabs.length > 1;
  const current = comparing ? null : (tabs.find((engine) => engine.id === selected) ?? tabs[0]);
  const restartable = current && !isMaiaTab(current) ? current : null;

  return (
    <>
      <EngineStrip
        selected={current?.id ?? COMPARE}
        compare={
          tabs.length > 1
            ? { selected: comparing, onSelect: () => select(COMPARE, false) }
            : undefined
        }
        add={add}
        restart={
          restartable ? (
            <RestartButton
              status={lanes[restartable.id]?.status ?? "idle"}
              onClick={() => {
                restart(restartable.id);
                if (!analysing) switches.toggle(restartable.id, true);
              }}
            />
          ) : null
        }
        toggle={
          <LaneSwitch
            switches={switches}
            engine={current}
            name={current ? tabName(current, maiaRating) : "every engine"}
            ids={tabs.map((engine) => engine.id)}
            {...controls}
          />
        }
      >
        {tabs.map((engine) => (
          <EngineTab
            key={engine.id}
            engine={engine}
            name={tabName(engine, maiaRating)}
            pill={<LanePill engine={engine} lane={lanes[engine.id]} compact={current !== engine} />}
            state={tabState(lanes[engine.id]?.status, switches.isOn(engine.id))}
            status={laneStatus(engine, lanes[engine.id], {
              on: switches.isOn(engine.id),
              threads: threads(engine.id),
              maiaRating
            })}
            selected={current === engine}
            onSelect={() => select(engine.id, !isMaiaTab(engine))}
            onClose={() => actions.close(engine.id)}
          />
        ))}
      </EngineStrip>
      {current ? (
        <LaneView
          key={current.id}
          engine={current}
          board={board}
          lines={settings.analysisLines}
          tabs={tabs}
          lanes={lanes}
        />
      ) : (
        <Suspense fallback={<div className="min-h-24" />}>
          <EngineCompare tabs={tabs} lanes={lanes} maiaRating={maiaRating} board={board} />
        </Suspense>
      )}
    </>
  );
}

function tabState(status: EngineStatus | undefined, on: boolean): keyof typeof DOT {
  if (status === "error") return "error";
  return on ? "on" : "off";
}

/**
 * The Analysis switch with several engines: the selected engine's (`engine`), or on Compare
 * every engine's at once.
 */
function LaneSwitch({
  switches,
  engine,
  name,
  ids,
  onStartAnalysis,
  onStopAnalysis
}: AnalysisControls & {
  switches: ReturnType<typeof useLaneSwitches>;
  engine: EngineConfig | null;
  name: string;
  ids: readonly string[];
}) {
  const on = engine ? switches.isOn(engine.id) : ids.some(switches.isOn);
  return (
    <Switch
      checked={on}
      disabled={!(on ? onStopAnalysis : onStartAnalysis)}
      aria-label={`Analysis with ${name}`}
      onCheckedChange={(next) =>
        engine ? switches.toggle(engine.id, next) : switches.toggleAll(next)
      }
    />
  );
}

type LaneStatusContext = { on: boolean; threads: number; maiaRating: number };

/** A lane's status in words (its tab's tooltip, read out with it). */
function laneStatus(
  engine: EngineConfig,
  lane: EngineLane | undefined,
  context: LaneStatusContext
): string {
  if (lane?.status === "error") return "Stopped with an error";
  return isMaiaTab(engine) ? maiaStatus(lane, context) : searchStatus(engine, lane, context);
}

function maiaStatus(lane: EngineLane | undefined, { on, maiaRating }: LaneStatusContext): string {
  if (!on) return "Paused";
  return lane?.maia ? `Likely moves at ${maiaRating}` : "Reading Maia's moves…";
}

function searchStatus(
  engine: EngineConfig,
  lane: EngineLane | undefined,
  { on, threads }: LaneStatusContext
): string {
  const line = lane ? principalLine(lane.topLines) : undefined;
  const depth = line?.depth;
  if (!on) return depth ? `Paused at depth ${depth}` : "Paused";
  if (lane?.status === "ready") return `Finished at depth ${depth ?? "–"}`;
  const gpu = isGpuEngine(engine);
  const nodes = gpu && line?.nodes ? nodesLabel(line.nodes) : null;
  return ["Analysing", depth ? `depth ${depth}` : null, nodes, gpu ? "GPU" : threadsLabel(threads)]
    .filter(Boolean)
    .join(" · ");
}

/** A lane's tab score: an engine's evaluation, or Maia's likeliest move and its chance. */
function LanePill({
  engine,
  lane,
  compact
}: {
  engine: EngineConfig;
  lane: EngineLane | undefined;
  /** An unselected tab: smaller, Maia's chance alone (its move is in the tooltip). */
  compact: boolean;
}) {
  const fen = lane?.position?.fen;
  if (isMaiaTab(engine)) {
    const top = lane?.maia?.at(0);
    const move = top && fen && !compact ? `${sanOf(fen, top.uci)} ` : "";
    return (
      <span
        className={cn(
          "inline-flex h-5 items-center justify-center rounded-[5px] bg-control-hover font-mono font-semibold whitespace-nowrap text-fg-secondary tabular-nums",
          compact ? PILL_COMPACT : PILL_FULL
        )}
      >
        {top ? `${move}${percent(top.prob)}` : "–"}
      </span>
    );
  }
  const line = lane ? principalLine(lane.topLines) : undefined;
  return (
    <TabScore score={line?.score && fen ? whiteScore(line.score, fen) : null} compact={compact} />
  );
}

/** The tab pills' sizes: the selected tab's, and an unselected tab's (tighter, a step smaller). */
const PILL_FULL = "min-w-10 px-1 text-[0.6875rem]";
const PILL_COMPACT = "min-w-0 px-0.5 text-[0.625rem]";

/** The score pill, tab-sized. */
function TabScore({ score, compact = false }: { score: EngineScore | null; compact?: boolean }) {
  return (
    <ScorePill
      score={score}
      className={cn("h-5 rounded-[5px]", compact ? PILL_COMPACT : PILL_FULL)}
    />
  );
}

/** The selected engine's lines (or Maia's moves), from the position they were found in. */
function LaneView({
  engine,
  board,
  lines,
  tabs,
  lanes
}: {
  engine: EngineConfig;
  board: EnginePanelPosition;
  lines: number;
  tabs: readonly EngineConfig[];
  lanes: EngineLanes;
}) {
  const lane = lanes[engine.id];
  const at = lane?.position;
  const position = useMemo(
    () => (at ? { ...board, fen: at.fen, nodeId: at.nodeId } : board),
    [board, at]
  );
  const interactions = useLineInteractions(position.fen);
  return (
    <LinesBlock
      error={lane?.error}
      title={`${tabName(engine, null)} stopped with an error`}
      failed={lane?.status === "error"}
    >
      {isMaiaTab(engine) ? (
        <MaiaLines
          position={position}
          moves={lane?.maia ?? []}
          reserved={lines}
          engines={tabs
            .filter((other) => !isMaiaTab(other) && lanes[other.id]?.position?.fen === position.fen)
            .map((other) => ({
              name: tabName(other, null),
              lines: lanes[other.id]?.topLines ?? []
            }))}
        />
      ) : (
        <EngineLines
          position={position}
          lines={lane?.topLines ?? []}
          reserved={lines}
          compact={false}
          interactions={interactions}
        />
      )}
    </LinesBlock>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* The strip.                                                                                       */

/** The selected tab's longest name (`max-w-28`), in px. */
const NAME_CAP_PX = 112;

/** The edges of the strip's tabs cut off (scrolled out of view), each faded. */
type Clipped = { start: boolean; end: boolean };

/**
 * Whether the tabs fit the strip: `tight` once they don't with Compare's label (Compare then shows
 * its icon alone, until there is room for the label again; before the selected engine's name is
 * cut), and which edges are cut off when even that doesn't fit (they scroll, faded at the cut edge).
 */
function useStripFit(listRef: RefObject<HTMLDivElement | null>, compare: boolean) {
  const [tight, setTight] = useState(false);
  const [clipped, setClipped] = useState<Clipped>({ start: false, end: false });
  // The width the tabs need with Compare's label, measured when they last didn't fit.
  const roomy = useRef(Number.POSITIVE_INFINITY);
  const measure = useEventCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const { scrollWidth, clientWidth, scrollLeft } = list;
    const name = list.querySelector<HTMLElement>("[data-tab-name]");
    // The selected engine's name cut short by the strip (not by its own cap, 7rem) counts as
    // not fitting.
    const squeezed =
      name && name.clientWidth < NAME_CAP_PX ? name.scrollWidth - name.clientWidth : 0;
    const needed = scrollWidth + squeezed;
    const overflow = scrollWidth > clientWidth + 1;
    if (!tight && compare && needed > clientWidth + 1) {
      roomy.current = needed;
      setTight(true);
    } else if (tight && (!compare || clientWidth >= roomy.current)) setTight(false);
    const start = overflow && scrollLeft > 1;
    const end = overflow && scrollLeft + clientWidth < scrollWidth - 1;
    setClipped((was) => (was.start === start && was.end === end ? was : { start, end }));
  });
  // The tabs' widths change with their scores and the selection: measured after every render.
  useEffect(measure);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", measure);
    };
  }, [listRef, measure]);
  return { tight, clipped };
}

/** A fade over the cut-off edge(s) of the scrolling tabs (never a hard cut through a tab). */
function fadeMask({ start, end }: Clipped): CSSProperties | undefined {
  if (!start && !end) return undefined;
  const mask = `linear-gradient(to right, ${start ? "transparent, #000 1.5rem" : "#000"}, ${end ? "#000 calc(100% - 1.5rem), transparent" : "#000"})`;
  return { maskImage: mask, WebkitMaskImage: mask };
}

/** The tab ←/→ (Home/End) moves to from `at`, of `count`; null for another key. */
function tabStep(key: string, at: number, count: number): number | null {
  if (key === "ArrowRight") return (at + 1) % count;
  if (key === "ArrowLeft") return (at - 1 + count) % count;
  if (key === "Home") return 0;
  return key === "End" ? count - 1 : null;
}

/**
 * The strip: the tabs, then + to add an engine, Restart and the Analysis switch, on one row. Only
 * the selected engine's tab shows its name and ×; the others are its picture, dot and score (named
 * in their tooltip and to assistive tech). When they still don't fit, Compare shows its icon alone,
 * then the tabs scroll sideways, faded at the cut edge, the selected one kept in view. ←/→
 * (Home/End) move between the tabs, selecting as they go.
 */
function EngineStrip({
  children,
  selected,
  compare,
  add,
  restart,
  toggle
}: {
  children: ReactNode;
  /** The selected tab (its engine's id, or Compare): scrolled into view when it changes. */
  selected: string;
  /** The Compare tab, after the engines' (none with one engine). */
  compare?: { selected: boolean; onSelect: () => void };
  add: ReactNode;
  restart: ReactNode;
  toggle: ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const { tight, clipped } = useStripFit(listRef, Boolean(compare));
  // Only the strip scrolls, sideways: never the panel around it.
  useEffect(() => {
    const list = listRef.current;
    const tab = list?.querySelector('[role="tab"][aria-selected="true"]')?.parentElement;
    if (!list || !tab) return;
    const box = tab.getBoundingClientRect();
    const view = list.getBoundingClientRect();
    if (box.left < view.left + 16) list.scrollLeft -= view.left + 16 - box.left;
    else if (box.right > view.right - 16) list.scrollLeft += box.right - view.right + 16;
  }, [selected, tight]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tabs = [...(listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
    const at = tabs.findIndex((tab) => tab === document.activeElement);
    const next = at < 0 ? null : tabStep(event.key, at, tabs.length);
    if (next === null) return;
    event.preventDefault();
    tabs[next]?.focus();
    tabs[next]?.click();
  };
  return (
    <div className="flex min-w-0 items-center gap-1">
      <div
        ref={listRef}
        role="tablist"
        aria-label="Engines"
        tabIndex={-1}
        // Room for the focus ring inside the scroller: it would be clipped at the edges.
        className="-m-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto p-1 outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={fadeMask(clipped)}
        onKeyDown={onKeyDown}
      >
        {children}
        {compare ? <CompareTab {...compare} iconOnly={tight} /> : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {add}
        {restart}
        {toggle}
      </div>
    </div>
  );
}

const TAB_SHELL =
  "group/tab flex h-8 min-w-0 items-center rounded-[9px] border transition-colors duration-micro";
const TAB_SELECTED = "border-line-strong bg-control text-fg";
const TAB_IDLE =
  "shrink-0 border-line bg-surface-sunken text-fg-muted hover:bg-control hover:text-fg-secondary";
const TAB_BUTTON =
  "flex h-full min-w-0 items-center gap-1 rounded-[8px] text-[0.8125rem] font-medium outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** The tab's dot: searching, switched off (paused), or failed. */
const DOT: Record<"on" | "off" | "error", string> = {
  on: "bg-accent-solid",
  off: "bg-fg-subtle",
  error: "bg-danger-solid"
};

/**
 * One engine's tab. Selected: its picture (its dot on the picture's corner: searching, paused or
 * failed), name, score and × to stop it. Otherwise just the picture, dot and score, its name in
 * the tooltip with its status (both read out with the tab); selecting it brings its × (the
 * keyboard reaches × on the selected tab: ←/→ select another). The selected tab's name gives way
 * first when the strip is short.
 */
function EngineTab({
  engine,
  name,
  pill,
  state,
  status,
  selected,
  onSelect,
  onClose
}: {
  engine: EngineConfig;
  name: string;
  pill: ReactNode;
  state: keyof typeof DOT;
  status: string;
  selected: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className={cn(TAB_SHELL, selected ? TAB_SELECTED : TAB_IDLE)}
      title={`${name} · ${status}`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={selected}
        tabIndex={selected ? 0 : -1}
        className={cn(TAB_BUTTON, selected ? "px-1" : "gap-[3px] px-0.5")}
        onClick={onSelect}
      >
        <span className="relative grid shrink-0">
          <EngineAvatar engine={engine} size="xs" />
          <span
            aria-hidden="true"
            className={cn(
              "absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 transition-colors duration-standard",
              selected ? "ring-control" : "ring-surface-sunken group-hover/tab:ring-control",
              DOT[state]
            )}
          />
        </span>
        {selected ? (
          <span data-tab-name="" className="min-w-8 max-w-28 truncate">
            {name}
          </span>
        ) : (
          <span className="sr-only">{name}</span>
        )}
        {pill}
        <span className="sr-only">, {status}</span>
      </button>
      {selected ? (
        <button
          type="button"
          aria-label={`Stop ${name}`}
          className="mr-0.5 grid size-4.5 shrink-0 place-items-center rounded-[5px] text-fg-subtle outline-none transition-colors duration-micro hover:bg-control-hover hover:text-fg focus-visible:ring-2 focus-visible:ring-accent [&_svg]:size-3.5"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/** The Compare tab, after the engines' tabs: its icon and label, the icon alone when tight. */
function CompareTab({
  selected,
  onSelect,
  iconOnly
}: {
  selected: boolean;
  onSelect: () => void;
  iconOnly: boolean;
}) {
  return (
    <div
      className={cn(TAB_SHELL, "shrink-0", selected ? TAB_SELECTED : TAB_IDLE)}
      title={iconOnly ? "Compare the engines" : undefined}
    >
      <button
        type="button"
        role="tab"
        aria-selected={selected}
        aria-label={iconOnly ? "Compare" : undefined}
        tabIndex={selected ? 0 : -1}
        className={cn(TAB_BUTTON, iconOnly ? "px-1.5" : "pr-2.5 pl-2", "[&_svg]:size-3.5")}
        onClick={onSelect}
      >
        <Scale aria-hidden="true" className="shrink-0" />
        {iconOnly ? null : "Compare"}
      </button>
    </div>
  );
}
