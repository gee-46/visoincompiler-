import { useState, useRef, type PointerEvent } from "react";
import {
  type Scene,
  type Part,
  type Point,
  type Kind,
  line,
  part,
  length,
  angle,
  center,
  type Edge,
} from "./scene";
export function SymbolPart({ p }: { p: Part }) {
  const { r, h, kind: k } = p,
    L = length(p),
    [x, y] = center(p);
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${(angle(p) * 180) / Math.PI})`}
      stroke="currentColor"
      strokeWidth="3"
      strokeLinejoin="round"
      fill="#fff8e8"
    >
      {k === "anchor" ? (
        <>
          <path d="M0 0L-26 31H26Z" fill="#c73920" />
          <path d="M-33 32H33m-53 0l-9 10m24 -10l-9 10m24 -10l-9 10m24 -10l-9 10" />
          <circle r="6" />
        </>
      ) : k === "spring" ? (
        <polyline
          fill="none"
          points={Array.from({ length: p.coils * 2 + 1 }, (_, i) =>
            [
              L * (i / (2 * p.coils) - 0.5),
              i === 0 || i === p.coils * 2 ? 0 : i % 2 ? r : -r,
            ].join(","),
          ).join(" ")}
        />
      ) : line(p) ? (
        <>
          <path
            d={`M${-L / 2} 0H${L / 2}`}
            strokeWidth={k === "ground" ? 10 : 5}
          />
          {k === "force" && (
            <path d={`M${L / 2 - 19} -10l19 10 -19 10`} fill="#c53218" />
          )}
        </>
      ) : ["block", "piston"].includes(k) ? (
        <rect x={-r} y={-h / 2} width={r * 2} height={h} rx="3" />
      ) : (
        <>
          <circle r={r} fill={k === "circle" ? "#d94a28" : "#fff8e8"} />
          {k === "gear" &&
            Array.from({ length: p.teeth }, (_, i) => (
              <path
                key={i}
                transform={`rotate(${(360 * i) / p.teeth})`}
                d={`M0 ${r - 2}v${p.module + 2}`}
                strokeWidth={p.module * 1.5}
              />
            ))}
          <circle r={Math.max(3, r * 0.22)} />
        </>
      )}
    </g>
  );
}
export function Diagram({
  parts,
  rough = false,
}: {
  parts: readonly Part[];
  rough?: boolean;
}) {
  return (
    <svg viewBox="0 0 800 520" className="diagram">
      <g filter={rough ? "url(#rough)" : undefined}>
        {parts.map((p) => (
          <SymbolPart key={p.id} p={p} />
        ))}
      </g>
    </svg>
  );
}
export function Drawing({
  scene,
  change,
  tool,
  setTool,
  selected,
  select,
  edges,
  snap,
}: {
  scene: Scene;
  change: (s: Scene) => void;
  tool: string;
  setTool: (t: string) => void;
  selected: string;
  select: (id: string) => void;
  edges: Edge[];
  snap: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [view, move] = useState([0, 0, 800]),
    [pos, loc] = useState<Point>([0, 0]),
    [drag, start] = useState<{
      at: Point;
      p?: Part;
      stroke?: Point[];
      pan?: number[];
      end?: number;
    }>(),
    [temp, show] = useState<Part>();
  const picked = scene.parts.find((p) => p.id === selected);
  function xy(e: PointerEvent): Point {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      ref.current!.getScreenCTM()!.inverse(),
    );
    const grid = snap && tool !== "pencil" ? 5 : 1;
    return [Math.round(pt.x / grid) * grid, Math.round(pt.y / grid) * grid];
  }
  function down(e: PointerEvent, p?: Part, end?: number) {
    e.stopPropagation();
    ref.current!.setPointerCapture(e.pointerId);
    const at = xy(e),
      [x, y] = at;
    if (e.button === 1 || tool === "pan") {
      start({ at: [e.clientX, e.clientY], pan: view });
      return;
    }
    if (tool === "eraser") {
      change({
        ...scene,
        parts: scene.parts.filter((q) =>
          p ? q !== p : !q.id.startsWith("ink_"),
        ),
        strokes: p ? scene.strokes : scene.strokes.slice(0, -1),
      });
      return;
    }
    if (tool === "select") {
      select(p?.id || "");
      if (p) start({ at, p, end });
      return;
    }
    if (tool === "pencil") {
      start({ at, stroke: [at] });
      return;
    }
    start({ at });
    show(
      part(tool === "calibrate" ? "rod" : (tool as Kind), x, y, { u: x, v: y }),
    );
  }
  function motion(e: PointerEvent) {
    const at = xy(e);
    loc(at);
    if (!drag) return;
    const [x, y] = at,
      dx = x - drag.at[0],
      dy = y - drag.at[1],
      { p, stroke, pan, end } = drag;
    if (pan) {
      const s = 1 / ref.current!.getScreenCTM()!.a;
      move([
        pan[0] - (e.clientX - drag.at[0]) * s,
        pan[1] - (e.clientY - drag.at[1]) * s,
        pan[2],
      ]);
      return;
    }
    if (stroke) {
      start({ ...drag, stroke: [...stroke, at] });
      return;
    }
    if (p) {
      show({
        ...p,
        ...(end === 1
          ? { u: x, v: y }
          : end === 0
            ? { x, y }
            : { x: p.x + dx, y: p.y + dy, u: p.u + dx, v: p.v + dy }),
        corrected: true,
      });
      return;
    }
    if (temp) {
      const r = Math.max(5, Math.round(Math.hypot(dx, dy)));
      show({
        ...temp,
        u: x,
        v: y,
        ...(["circle", "wheel", "pulley", "bearing"].includes(temp.kind)
          ? { r }
          : temp.kind === "gear"
            ? { module: Math.max(1, Math.min(20, r / 10)), r }
            : temp.kind === "block"
              ? {
                  r: Math.max(6, Math.abs(dx)),
                  h: Math.max(8, 2 * Math.abs(dy)),
                }
              : {}),
      });
    }
  }
  function up() {
    if (drag?.stroke)
      change({
        ...scene,
        parts: scene.parts.filter((p) => !p.id.startsWith("ink_")),
        strokes: [...scene.strokes, drag.stroke],
      });
    else if (temp && (!line(temp) || length(temp) > 4)) {
      if (tool === "calibrate") {
        let meters = Number(prompt("Known distance in metres", "1"));
        if (meters > 0) change({ ...scene, scale: meters / length(temp) });
      } else {
        change({
          ...scene,
          parts: drag?.p
            ? scene.parts.map((p) => (p.id === temp.id ? temp : p))
            : [...scene.parts, temp],
        });
        select(temp.id);
      }
      setTool("select");
    }
    start(undefined);
    show(undefined);
  }
  function zoom(by: number) {
    let w = Math.min(2500, Math.max(150, view[2] * by));
    move([view[0] + (view[2] - w) / 2, view[1] + (view[2] - w) * 0.325, w]);
  }
  return (
    <div className="drawing" onWheel={(e) => zoom(e.deltaY > 0 ? 1.12 : 0.89)}>
      <svg
        id="sketch"
        ref={ref}
        viewBox={`${view[0]} ${view[1]} ${view[2]} ${view[2] * 0.65}`}
        onPointerDown={(e) => down(e)}
        onPointerMove={motion}
        onPointerUp={up}
        onPointerCancel={() => {
          start(undefined);
          show(undefined);
        }}
      >
        <defs>
          <pattern
            id="grid"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <path d="M0 20V0H20" fill="none" stroke="#d4cbbb" />
          </pattern>
        </defs>
        <rect
          x="-4000"
          y="-4000"
          width="8000"
          height="8000"
          fill="url(#grid)"
        />
        {(scene.preview || scene.image) && (
          <image
            href={scene.preview || scene.image}
            width="800"
            height="520"
            opacity={scene.parts.length ? 0.26 : 0.8}
          />
        )}
        {[...scene.strokes, drag?.stroke || []].map((stroke, i) => (
          <polyline
            key={i}
            points={stroke.join(" ")}
            fill="none"
            stroke="#24180f"
            strokeWidth="4"
            strokeLinecap="round"
          />
        ))}
        {scene.parts
          .filter((p) => p.id !== temp?.id)
          .map((p) => (
            <g
              key={p.id}
              onPointerDown={(e) => down(e, p)}
              color={selected === p.id ? "#bc3016" : "#251b15"}
            >
              <SymbolPart p={p} />
            </g>
          ))}
        {temp && <SymbolPart p={temp} />}
        {edges.map((e, i) => (
          <circle
            key={i}
            cx={e.x}
            cy={e.y}
            r="8"
            stroke="#46674b"
            strokeWidth="3"
            fill="none"
            pointerEvents="none"
          />
        ))}
        {drag && snap && (
          <path
            d={`M-3000 ${pos[1]}H3000M${pos[0]} -3000V3000`}
            stroke="#c53218"
            strokeDasharray="5 7"
            pointerEvents="none"
          />
        )}
        {picked && !temp && (
          <g fill="#c53218">
            {(line(picked)
              ? [
                  [picked.x, picked.y],
                  [picked.u, picked.v],
                ]
              : [[picked.x, picked.y]]
            ).map(([x, y], i) => (
              <rect
                key={i}
                x={x - 6}
                y={y - 6}
                width="12"
                height="12"
                stroke="white"
                onPointerDown={(e) =>
                  down(e, picked, line(picked) ? i : undefined)
                }
              />
            ))}
            <g
              transform={`translate(${center(picked).join(" ")}) rotate(${(angle(picked) * 180) / Math.PI})`}
              pointerEvents="none"
            >
              <path
                d={`M${-(length(picked) / 2 || picked.r)} -36v12m0 -6h${length(picked) || 2 * picked.r}m0 -6v12`}
                stroke="currentColor"
              />
              <text y="-40" textAnchor="middle" fontSize="14">
                {(
                  (length(picked) || 2 * picked.r) *
                  scene.scale *
                  1000
                ).toFixed(1)}{" "}
                mm
              </text>
            </g>
          </g>
        )}
      </svg>
      <div className="coords">
        X {pos[0]} • Y {pos[1]} &nbsp;{" "}
        <button onClick={() => zoom(0.8)}>+</button>
        <button onClick={() => move([0, 0, 800])}>
          {Math.round(80000 / view[2])}%
        </button>
        <button onClick={() => zoom(1.25)}>−</button>
      </div>
    </div>
  );
}
