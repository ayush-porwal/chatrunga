import {
  COMMENTARY_DEPTH_RANGE,
  COMMENTARY_TIME_RANGE_SEC,
  type AppSettings
} from "@chaturanga/shared/types/settings";
import { SettingRow } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SectionHeader } from "@/components/ui/page";
import { useEnginesQuery } from "../../queries/api";
import { EnginePicker, engineOption, type EnginePickerOption } from "../analysis/EnginePicker";
import { useSetSetting } from "./use-set-setting";

const DEPTHS = [20, 24, 30, 36, 40, 50];
const TIMES_SEC = [5, 10, 20, 30, 60];
/** The picker's "no second engine" choice (an engine id is never empty). */
const NONE = "";

/** `values` with `current` among them, in order (a stored value the list doesn't offer stays). */
function withCurrent(
  values: readonly number[],
  current: number,
  range: { min: number; max: number }
) {
  const all = values.includes(current) ? [...values] : [...values, current].sort((a, b) => a - b);
  return all.filter((value) => value >= range.min && value <= range.max);
}

/**
 * Settings → AI, "Commentary analysis": before a move is explained (Game review's commentary, a
 * broadcast's), the evaluation engine and Maia analyse that move in depth; a second engine can add
 * its view of the position. How deep, and how long at most, each position is searched, and
 * whether Lichess's tablebase and masters database (online) are asked too.
 */
export function CommentaryAnalysisSettings({ appearance }: { appearance: AppSettings }) {
  const setSetting = useSetSetting();
  const engines = useEnginesQuery();
  const options: EnginePickerOption[] = [
    { value: NONE, engine: null, label: "None" },
    ...(engines.data ?? [])
      .filter((engine) => !engine.isHumanPrediction && engine.runtime !== "maia3")
      .map((engine) => engineOption(engine))
  ];
  return (
    <div className="grid gap-1">
      <SectionHeader
        as="h3"
        title="Commentary analysis"
        description="Before a move is explained, the evaluation engine and Maia analyse it in depth: its threats, both sides' plans and the moves a strong player would consider."
      />
      <div className="grid divide-y divide-line-subtle">
        <SettingRow
          label="Second engine"
          htmlFor="setting-commentary-second-engine"
          description="Its view of the position is added as a second opinion, such as Lc0's."
          control={
            <EnginePicker
              id="setting-commentary-second-engine"
              ariaLabel="Second engine for commentary"
              options={options}
              value={appearance.commentarySecondEngineId ?? NONE}
              onChange={(value) =>
                setSetting("commentarySecondEngineId", value === NONE ? null : value)
              }
            />
          }
        />
        <SettingRow
          label="Analysis depth"
          htmlFor="setting-commentary-depth"
          control={
            <Select
              id="setting-commentary-depth"
              className="w-40"
              value={appearance.commentaryDepth}
              onChange={(event) => setSetting("commentaryDepth", Number(event.target.value))}
            >
              {withCurrent(DEPTHS, appearance.commentaryDepth, COMMENTARY_DEPTH_RANGE).map(
                (depth) => (
                  <option key={depth} value={depth}>
                    Depth {depth}
                  </option>
                )
              )}
            </Select>
          }
        />
        <SettingRow
          label="Time per position"
          htmlFor="setting-commentary-time"
          description="The most each position may take; a move needs up to six positions."
          control={
            <Select
              id="setting-commentary-time"
              className="w-40"
              value={appearance.commentaryTimeSec}
              onChange={(event) => setSetting("commentaryTimeSec", Number(event.target.value))}
            >
              {withCurrent(TIMES_SEC, appearance.commentaryTimeSec, COMMENTARY_TIME_RANGE_SEC).map(
                (seconds) => (
                  <option key={seconds} value={seconds}>
                    {seconds} s
                  </option>
                )
              )}
            </Select>
          }
        />
        <SettingRow
          label="Online sources"
          htmlFor="setting-online-reference-sources"
          description="Also ask Lichess's endgame tablebase and masters database about each move. Off, only your installed game databases are used."
          control={
            <Switch
              id="setting-online-reference-sources"
              checked={appearance.onlineReferenceSources}
              onCheckedChange={(value) => setSetting("onlineReferenceSources", value)}
            />
          }
        />
      </div>
    </div>
  );
}
