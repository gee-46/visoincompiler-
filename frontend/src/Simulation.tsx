import { useState, useMemo, useEffect, useRef } from "react";
import {
  LineChart,
  Line,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  Play,
  Pause,
  RotateCcw,
  StepForward,
  ChartNoAxesCombined,
} from "lucide-react";
import { download, useStore } from "./store";
import { solver, dt, type Sample, type Frame } from "./physics";
import { Viewer } from "./Viewer";
import type { Result } from "./scene";
type Tick = { frame: Frame; values: Record<string, Sample> };
export function Simulation({
  result,
  fail,
}: {
  result: Result;
  fail: (s: string) => void;
}) {
  const { selected, mode } = useStore(),
    { parts } = result.scene;
  const [generation, reset] = useState(0),
    [play, run] = useState(false),
    [speed, setSpeed] = useState(1),
    [analytics, toggle] = useState(false),
    [trail, trace] = useState(false),
    [metric, set] = useState("Y (m)"),
    [compare, other] = useState(""),
    [cursor, seek] = useState(-1);
  const sim = useMemo(() => solver(result), [result, generation]);
  const ticks = useRef<Tick[]>([]);
  const [current, display] = useState<Frame>(() => sim.frame());
  const id = selected || parts[0].id;
  function record() {
    const f = sim.frame(),
      values: Record<string, Sample> = {};
    for (const p of parts)
      values[p.id] = sim.measure(f, p, ticks.current.at(-1)?.values[p.id]);
    ticks.current.push({ frame: f, values });
    if (ticks.current.length > 1800) ticks.current.shift();
    display(f);
  }
  useEffect(() => {
    set(
      parts.find((p) => p.id === id)?.kind === "gear" ? "Angle (rad)" : "Y (m)",
    );
  }, [id]);
  useEffect(() => {
    run(false);
    seek(-1);
    ticks.current = [];
    record();
  }, [sim]);
  useEffect(() => {
    if (!play || mode !== 3) return;
    let raf = 0,
      last = performance.now(),
      carry = 0;
    function animate(now: number) {
      carry += Math.min(0.08, (now - last) / 1000) * speed;
      last = now;
      try {
        let steps = 0;
        while (carry >= dt) {
          sim.step();
          steps++;
          carry -= dt;
        }
        if (steps) record();
        raf = requestAnimationFrame(animate);
      } catch (e) {
        run(false);
        fail((e as Error).message);
      }
    }
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [play, mode, speed, sim]);
  const history = ticks.current,
    data = history.map((t) => t.values[id]).filter(Boolean),
    row = data[cursor] || data.at(-1) || {},
    keys = Object.keys(row);
  const key = keys.includes(metric) ? metric : "Y (m)";
  function csv() {
    const headers = Object.keys(data.at(-1) ?? {});
    download(
      new Blob(
        [
          [
            headers.join(","),
            ...data.map((r) => headers.map((k) => r[k]).join(",")),
          ].join("\n"),
        ],
        { type: "text/csv" },
      ),
      "measurements.csv",
    );
  }
  return (
    <>
      <Viewer
        result={result}
        frame={history[cursor]?.frame || current}
        selected={selected}
        select={(selected) => useStore.setState({ selected })}
        trail={
          trail
            ? history
                .slice(-250)
                .map((t) => [t.frame[id].x, -t.frame[id].y, 55])
            : []
        }
      />
      {mode === 3 && (
        <div className="sim">
          {analytics && (
            <div className="analytics">
              <div className="row">
                <select
                  aria-label="Measurement"
                  value={key}
                  onChange={(e) => set(e.target.value)}
                >
                  {keys.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <select
                  aria-label="Compare"
                  value={compare}
                  onChange={(e) => other(e.target.value)}
                >
                  <option value="">Compare</option>
                  {keys.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <b>{row[key]?.toFixed(4)}</b>
                {compare && <b>{row[compare]?.toFixed(4)}</b>}
                <button onClick={csv}>CSV ↓</button>
                <button
                  className={trail ? "active" : ""}
                  onClick={() => trace(!trail)}
                >
                  Trail
                </button>
              </div>
              <ResponsiveContainer width="100%" height={126}>
                <LineChart data={data}>
                  <CartesianGrid stroke="#d5cab8" />
                  <XAxis
                    dataKey="Time (s)"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    tickFormatter={(v) => v.toFixed(2)}
                    minTickGap={32}
                  />
                  <YAxis
                    width={56}
                    tickFormatter={(v) => v.toFixed(2)}
                    domain={["auto", "auto"]}
                  />
                  <Tooltip />
                  <Line
                    dataKey={key}
                    stroke="#bd3015"
                    dot={false}
                    isAnimationActive={false}
                  />
                  {keys.includes(compare) && (
                    <Line
                      dataKey={compare}
                      stroke="#46674b"
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
              <input
                type="range"
                aria-label="History"
                min="0"
                max={Math.max(history.length - 1, 0)}
                value={cursor < 0 ? history.length - 1 : cursor}
                onChange={(e) => {
                  run(false);
                  seek(+e.target.value);
                }}
              />
            </div>
          )}
          <div className="row">
            <button
              aria-label={play ? "Pause" : "Play"}
              onClick={() => {
                seek(-1);
                run(!play);
              }}
            >
              {play ? <Pause /> : <Play />}
            </button>
            <button aria-label="Reset" onClick={() => reset(generation + 1)}>
              <RotateCcw />
            </button>
            <button
              aria-label="Single frame"
              onClick={() => {
                run(false);
                seek(-1);
                try {
                  sim.step();
                  record();
                } catch (e) {
                  fail(String(e));
                }
              }}
            >
              <StepForward />
            </button>
            <select
              aria-label="Speed"
              value={speed}
              onChange={(e) => setSpeed(+e.target.value)}
            >
              {[0.25, 0.5, 1, 2, 4].map((v) => (
                <option value={v} key={v}>
                  {v}×
                </option>
              ))}
            </select>
            <code>{(row["Time (s)"] || 0).toFixed(3)} s</code>
            <span>{sim.mode}</span>
            <button aria-label="Analytics" onClick={() => toggle(!analytics)}>
              <ChartNoAxesCombined />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
