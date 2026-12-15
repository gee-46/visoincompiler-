import { useRef, useState, type PointerEvent } from "react";
import {
  item,
  materials,
  finish,
  fasteners,
  units,
  type Design,
  type Item,
  type Kind,
  type Studio,
} from "./design";
import { fromStroke, fileURL, outline, type Dot } from "./io";
import { area, footprint, overlap, fits } from "./planner";
export function Numeric({
  label,
  value,
  apply,
  step = 0.01,
}: {
  label: string;
  value: number;
  apply: (v: number) => void;
  step?: number;
}) {
  return (
    <label>
      {label}
      <input
        aria-label={label}
        type="number"
        key={String(value)}
        step={step}
        defaultValue={Number(value.toFixed(5))}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          if (
            e.target.value !== "" &&
            Number(e.target.value) !== Number(value.toFixed(5))
          )
            apply(+e.target.value);
          e.target.value = String(Number(value.toFixed(5)));
        }}
      />
    </label>
  );
}
const lengths = [
  "pitch",
  "thread",
  "head",
  "clearance",
  "chamfer",
  "bore",
  "wheelbase",
  "wheel",
  "ride",
  "track",
  "roof",
  "thickness",
  "window",
  "round",
];
const partSlots: Record<string, string[]> = {
  Car: [
    "Roof",
    "Doors",
    "Seats",
    "Rims",
    "Spokes",
    "Bumpers",
    "Mirrors",
    "Tail",
    "Glass",
    "Dashboard",
    "Tire",
  ],
  Room: [
    "Floor",
    "Wall north",
    "Wall east",
    "Wall south",
    "Wall west",
    "Door",
    "Frame",
  ],
  Bed: ["Throw", "Pillow", "Frame"],
  Chair: ["Legs", "Back"],
  Lamp: ["Light"],
  Table: ["Legs"],
  Desk: ["Legs"],
  Camera: ["Lens", "Edge"],
  Sofa: ["Arm", "Seat", "Back"],
};
export function Properties({
  o,
  s,
  patch,
  slot,
  setSlot,
  paint,
  mating,
  save,
  place,
}: {
  o: Item;
  s: Design;
  patch: (p: Partial<Item>) => void;
  slot: string;
  setSlot: (a: string) => void;
  paint: (all: boolean, m: string, c: string) => void;
  mating: () => void;
  save: () => void;
  place: (to: Item) => void;
}) {
  const u = units[s.unit],
    num = (
      k: "w" | "h" | "d" | "x" | "y" | "z" | "rotation" | "tilt" | "roll",
      label: string,
    ) => {
      const angular = ["rotation", "tilt", "roll"].includes(k),
        f = angular ? 1 : u;
      return (
        <Numeric
          key={k}
          label={label}
          step={f === 1000 ? 1 : angular ? 5 : 0.01}
          value={o[k] * f}
          apply={(v) =>
            patch({
              [k]: v / f,
              ...(k === "w" && fasteners.includes(o.kind) ? { d: v / f } : {}),
            })
          }
        />
      );
    };
  const col = o.slots[slot] || o.color;
  const [saved, keep] = useState<string[]>(() =>
    JSON.parse(localStorage.vcColors || "[]"),
  );
  const room = s.objects.find((q) => q.kind === "Room");
  const conflict =
    !o.support &&
    s.objects.find(
      (q) =>
        q.id !== o.id &&
        q.kind !== "Room" &&
        q.kind !== "Rug" &&
        q.mate !== o.id &&
        o.mate !== q.id &&
        q.y + q.h > o.y + 0.000001 &&
        o.y + o.h > q.y + 0.000001 &&
        overlap(footprint(q), footprint(o)),
    );
  return (
    <>
      <div className="sTitle">
        {o.kind} <span>{s.unit}</span>
      </div>
      <input
        aria-label="Component name"
        className="wide"
        value={o.name}
        onChange={(e) => patch({ name: e.target.value })}
      />
      {o.locked && <p>Position locked. Unlock in Scene to edit.</p>}
      {o.mate && (
        <>
          <p>Concentric mate • position, pitch and diameter follow the bolt.</p>
          <button onClick={() => patch({ mate: undefined })}>Detach nut</button>
        </>
      )}
      {o.note && <p>{o.note}</p>}
      {o.kind === "Room" ? (
        <small>{area(o).toFixed(2)} m² • floor area</small>
      ) : (
        conflict &&
        o.kind !== "Rug" && (
          <p className="alert">Bounding boxes intersect • {conflict.name}</p>
        )
      )}
      {o.kind === "Bed" && (
        <label>
          Bed size
          <select value={o.w} onChange={(e) => patch({ w: +e.target.value })}>
            {[
              [0.96, "Single"],
              [1.35, "Double"],
              [1.6, "Queen"],
              [1.94, "King"],
            ].map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      <details open>
        <summary>Dimensions · {s.unit}</summary>
        {!o.mate &&
          num(
            "w",
            fasteners.includes(o.kind)
              ? "Diameter"
              : o.kind === "Car"
                ? "Length"
                : "Width",
          )}
        {num("h", fasteners.includes(o.kind) ? "Length" : "Height")}
        {!fasteners.includes(o.kind) &&
          num("d", o.kind === "Car" ? "Width" : "Depth")}
        {Object.entries(o.params)
          .filter(
            ([k]) =>
              !["phase", "shape", "repaint", "exterior"].includes(k) &&
              !(o.mate && ["pitch", "detail", "thread"].includes(k)) &&
              !(k === "turns" && o.kind !== "Spring") &&
              !(k === "teeth" && o.kind !== "Gear") &&
              !(
                k === "bore" &&
                ![
                  "Gear",
                  "Washer",
                  "Pulley",
                  "Flywheel",
                  "Bushing",
                  "Bearing",
                ].includes(o.kind)
              ) &&
              !(
                k === "round" &&
                ![
                  "Camera",
                  "Speaker",
                  "Enclosure",
                  "Box",
                  "Wall",
                  "Shelf",
                  "Driveway",
                  "Rug",
                ].includes(o.kind)
              ),
          )
          .map(([k, v]) => {
            const f =
              lengths.includes(k) || (k === "door" && o.kind === "Room")
                ? u
                : 1;
            const title: Record<string, string> = {
              pitch: "Thread pitch",
              thread: "Thread length",
              head: "Head width",
              detail: "Modeled threads",
              wheel: "Wheel diameter",
              door: o.kind === "Room" ? "Door width" : "Door angle °",
              spin: "Wheel spin °",
              roof: "Roof rise",
              glass: "Glass opacity",
              round: "Edge radius",
            };
            const update = (n: number) =>
              patch({ params: { ...o.params, [k]: n } });
            return ["detail", "ceiling", "retro"].includes(k) ? (
              <label key={k}>
                {title[k] || k}
                <input
                  type="checkbox"
                  checked={!!v}
                  onChange={(e) => update(+e.target.checked)}
                />
              </label>
            ) : (
              <Numeric
                key={k}
                label={title[k] || k[0].toUpperCase() + k.slice(1)}
                value={v * f}
                step={f === 1000 ? 0.1 : 0.01}
                apply={(n) => update(n / f)}
              />
            );
          })}
        {["Bolt", "Socket screw", "Threaded rod"].includes(o.kind) && (
          <>
            <label>
              Head type
              <select
                value={o.kind}
                onChange={(e) => patch({ kind: e.target.value as Kind })}
              >
                <option>Bolt</option>
                <option>Socket screw</option>
                <option>Threaded rod</option>
              </select>
            </label>
            <button className="outlined" onClick={mating}>
              {s.objects.some((q) => q.mate === o.id && q.kind === "Nut")
                ? "Select matching nut"
                : "Add matching nut"}
            </button>
          </>
        )}
      </details>
      {!o.mate && (
        <details>
          <summary>Position & rotation</summary>
          {num("x", "X")}
          {num("y", "Y")}
          {num("z", "Z")}
          {num("rotation", "Yaw °")}
          {num("tilt", "Pitch °")}
          {num("roll", "Roll °")}
          {room && o !== room && (
            <button
              onClick={() =>
                patch({
                  x: room.x,
                  z: room.z - room.d / 2 + footprint(o).d / 2,
                })
              }
            >
              Snap to north wall
            </button>
          )}
          <label>
            Set on
            <select
              value=""
              onChange={(e) => {
                const target = s.objects.find((q) => q.id === e.target.value);
                if (target) place(target);
              }}
            >
              <option value="">Choose support</option>
              {s.objects
                .filter((q) => q.id !== o.id)
                .map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name}
                  </option>
                ))}
            </select>
          </label>
        </details>
      )}
      <details open>
        <summary>Materials & finish</summary>
        <label>
          Region
          <select value={slot} onChange={(e) => setSlot(e.target.value)}>
            <option value="">Component</option>
            {Array.from(
              new Set([
                ...(partSlots[o.kind] || []),
                ...Object.keys(o.slots),
                ...(slot ? [slot] : []),
              ]),
            ).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <div className="swatches">
          {Object.entries(materials).map(([m, c]) => (
            <button
              key={m}
              title={m}
              aria-label={m}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("material", m)}
              style={{ backgroundColor: c }}
              onClick={() => paint(false, m, c)}
            />
          ))}
        </div>
        <label>
          Finish
          <select
            value={o.material}
            disabled={!!slot}
            onChange={(e) =>
              paint(false, e.target.value, materials[e.target.value])
            }
          >
            {Object.keys(materials).map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label>
          Color
          <input
            type="color"
            value={col}
            onChange={(e) => paint(false, o.material, e.target.value)}
          />
        </label>
        <label>
          HEX
          <input
            key={o.id + slot + col}
            defaultValue={col}
            onBlur={(e) => {
              if (/^#[a-f0-9]{6}$/i.test(e.target.value))
                paint(false, o.material, e.target.value);
            }}
          />
        </label>
        <label>
          RGB
          <input
            key={"rgb" + o.id + slot + col}
            defaultValue={col
              .slice(1)
              .match(/../g)
              ?.map((v) => parseInt(v, 16))
              .join(",")}
            onBlur={(e) => {
              const rgb = e.target.value.split(",").map(Number);
              if (
                rgb.length === 3 &&
                rgb.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)
              )
                paint(
                  false,
                  o.material,
                  "#" +
                    rgb.map((v) => v.toString(16).padStart(2, "0")).join(""),
                );
            }}
          />
        </label>
        <button
          onClick={() => {
            const a = [...new Set([...saved, col])];
            keep(a);
            localStorage.vcColors = JSON.stringify(a);
          }}
        >
          + Save color
        </button>
        <div className="swatches">
          {saved.map((c) => (
            <button
              title={c}
              key={c}
              style={{ background: c }}
              onClick={() => paint(false, o.material, c)}
            />
          ))}
        </div>
        {(
          ["rough", "metal", "opacity", "coat", "glow", "texture"] as const
        ).map((k) => (
          <label key={k}>
            {
              {
                rough: "Roughness",
                metal: "Metalness",
                coat: "Clearcoat",
                glow: "Emission",
                texture: "Texture scale",
                opacity: "Opacity",
              }[k]
            }
            <input
              type="range"
              min={k === "texture" ? 0.1 : 0}
              max={k === "texture" ? 12 : k === "glow" ? 5 : 1}
              step=".01"
              value={o[k]}
              onChange={(e) => patch({ [k]: +e.target.value })}
            />
          </label>
        ))}
        <button onClick={() => paint(true, o.material, col)}>
          Apply color to matching materials
        </button>
      </details>
      <button className="outlined wide" onClick={save}>
        Save to personal library
      </button>
    </>
  );
}
export function Plan({
  s,
  onWall,
  snap,
  onMove,
  select,
  selected,
  small = false,
}: {
  onWall?: (a: Item) => void;
  snap?: boolean;
  s: Design;
  onMove?: (id: string, x: number, z: number) => void;
  select?: (id: string) => void;
  selected?: string;
  small?: boolean;
}) {
  const r = s.objects.find((t) => t.kind === "Room") || item("Room"),
    [temp, show] = useState<{ id: string; x: number; z: number }>(),
    svg = useRef<SVGSVGElement>(null);
  const offset = useRef({ x: 0, z: 0 }),
    [wall, line] = useState<{ x: number; z: number }>();
  function point(e: PointerEvent) {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.current!.getScreenCTM()!.inverse(),
    );
    return { x: pt.x, z: pt.y };
  }
  return (
    <svg
      ref={svg}
      className="plan"
      viewBox={`${r.x - r.w / 2 - 0.22} ${r.z - r.d / 2 - 0.22} ${r.w + 0.44} ${r.d + 0.44}`}
      style={{ touchAction: "none", cursor: onWall ? "crosshair" : undefined }}
      onPointerDown={(e) => {
        if (onWall) {
          svg.current!.setPointerCapture(e.pointerId);
          line(point(e));
        }
      }}
      onPointerMove={(e) => {
        if (temp || wall) {
          const p = point(e);
          show({
            id: temp?.id || "",
            x: p.x - (wall ? 0 : offset.current.x),
            z: p.z - (wall ? 0 : offset.current.z),
          });
        }
      }}
      onPointerUp={(e) => {
        if (wall && onWall) {
          const grid = (v: number) =>
            snap ? Math.round(v / s.grid) * s.grid : v;
          const end = point(e),
            x = grid(wall.x),
            z = grid(wall.z),
            dx = grid(end.x) - x,
            dz = grid(end.z) - z,
            w = Math.hypot(dx, dz);
          if (w >= 0.05)
            onWall(
              item("Wall", {
                x: x + dx / 2,
                z: z + dz / 2,
                w,
                h: r.h,
                d: r.params.thickness,
                rotation: (-Math.atan2(dz, dx) * 180) / Math.PI,
              }),
            );
        } else if (temp) {
          const o = s.objects.find((o) => o.id === temp.id);
          if (o && Math.hypot(o.x - temp.x, o.z - temp.z) > 0.001)
            onMove?.(temp.id, temp.x, temp.z);
        }
        line(undefined);
        show(undefined);
      }}
      onPointerCancel={() => {
        line(undefined);
        show(undefined);
      }}
    >
      {r.path.length ? (
        <polygon
          points={r.path
            .map(([x, z]) => [r.x + x * r.w, r.z + z * r.d].join(","))
            .join(" ")}
          fill="#fffcf4"
          stroke="#302518"
          strokeWidth=".06"
        />
      ) : (
        <rect
          x={r.x - r.w / 2}
          y={r.z - r.d / 2}
          width={r.w}
          height={r.d}
          fill="#fffaf0"
          stroke="#302518"
          strokeWidth=".08"
        />
      )}
      <path
        transform={`translate(${r.x - r.w / 2 + 0.3} ${r.z + r.d / 2})`}
        d={`M0 0v${-r.params.door}A${r.params.door} ${r.params.door} 0 0 1 ${r.params.door} 0Z`}
        fill="#ffebd1"
        stroke="#c5331b"
        strokeWidth=".025"
      />
      <path
        d={`M${r.x - r.params.window / 2} ${r.z - r.d / 2}h${r.params.window}`}
        stroke="#719599"
        strokeWidth=".09"
      />
      {s.objects
        .filter((o) => o !== r && !o.hidden)
        .sort(
          (a, b) =>
            Number(b.kind === "Rug") - Number(a.kind === "Rug") || a.y - b.y,
        )
        .map((o) => {
          const pos = temp?.id === o.id ? temp : o;
          return (
            <g
              key={o.id}
              transform={`translate(${pos.x} ${pos.z}) rotate(${-o.rotation})`}
              onPointerDown={(e) => {
                if (onWall) return;
                select?.(o.id);
                if (!o.locked && onMove) {
                  svg.current!.setPointerCapture(e.pointerId);
                  const p = point(e);
                  offset.current = { x: p.x - o.x, z: p.z - o.z };
                  show({ id: o.id, x: o.x, z: o.z });
                }
              }}
            >
              <rect
                x={-o.w / 2}
                y={-o.d / 2}
                width={o.w}
                height={o.d}
                fill={o.color}
                stroke={selected === o.id ? "#c53218" : "#34261a"}
                strokeWidth={selected === o.id ? 0.056 : 0.018}
              />
              {!small && (
                <text
                  textAnchor="middle"
                  fontSize=".092"
                  y=".03"
                  fill="#1a100d"
                  stroke="#fff5df"
                  strokeWidth=".024"
                  paintOrder="stroke"
                >
                  {o.name}
                </text>
              )}
            </g>
          );
        })}
      {wall && temp && (
        <line
          x1={wall.x}
          y1={wall.z}
          x2={temp.x}
          y2={temp.z}
          stroke="#bd3516"
          strokeWidth={r.params.thickness}
        />
      )}
    </svg>
  );
}
export function Sketch({
  s,
  apply,
  fail,
}: {
  s: Design;
  apply: (s: Design) => void;
  fail: (m: string) => void;
}) {
  const def: Kind =
    s.studio === "Automotive"
      ? "Car"
      : ["Interior", "Architecture"].includes(s.studio)
        ? "Room"
        : s.studio === "Product"
          ? "Table"
          : "Extrusion";
  const [kind, set] = useState<Kind>(def),
    [dots, draw] = useState<Dot[]>([]),
    [view, change] = useState("Front"),
    [width, resize] = useState(
      (def === "Room"
        ? 4
        : def === "Car"
          ? 4.4
          : def === "Table"
            ? 1.4
            : 0.32) * units[s.unit],
    ),
    [ref, image] = useState(s.references.Front || ""),
    [refs, store] = useState(s.references),
    [instruction, prompt] = useState("");
  const canvas = useRef<SVGSVGElement>(null),
    pen = useRef(false);
  function stroke(e: PointerEvent) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      canvas.current!.getScreenCTM()!.inverse(),
    );
    draw((t) => [...t.slice(-3999), [p.x, p.y]]);
  }
  async function generate() {
    try {
      let path = dots;
      if (!path.length && ref) path = await outline(ref);
      const target =
        (
          [
            "Table",
            "Car",
            "Room",
            "Desk",
            "Revolve",
            "Sweep",
            "Extrusion",
          ] as Kind[]
        ).find((k) => instruction.toLowerCase().includes(k.toLowerCase())) ||
        kind;
      const a = fromStroke(target, path, width / units[s.unit], view);
      if (refs.Top && view !== "Top" && target !== "Room")
        a.d = fromStroke(target, await outline(refs.Top), a.w, "Top").d;
      const m = Object.keys(materials).find((k) =>
        instruction.toLowerCase().includes(k.toLowerCase()),
      );
      if (m) Object.assign(a, finish(m));
      apply({ ...s, references: refs, objects: [...s.objects, a] });
    } catch (e) {
      fail(String(e));
    }
  }
  return (
    <>
      <h3>Sketch a profile</h3>
      <p>
        Trace a single outline or upload a dark silhouette on white. Top
        references provide depth using the same width.
      </p>
      <div className="inline">
        <select
          aria-label="Profile type"
          value={kind}
          onChange={(e) => set(e.target.value as Kind)}
        >
          {[
            "Table",
            "Desk",
            "Room",
            "Car",
            "Extrusion",
            "Revolve",
            "Sweep",
          ].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select
          value={view}
          onChange={(e) => {
            change(e.target.value);
            image(refs[e.target.value] || "");
            draw([]);
          }}
        >
          {["Front", "Side", "Top", "Perspective"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <label>
          Width ({s.unit}){" "}
          <input
            aria-label="Profile width"
            type="number"
            value={width}
            onChange={(e) => resize(+e.target.value)}
          />
        </label>
      </div>
      <svg
        className="sketchpad"
        ref={canvas}
        viewBox="0 0 600 340"
        onPointerDown={(e) => {
          pen.current = true;
          canvas.current?.setPointerCapture(e.pointerId);
          stroke(e);
        }}
        onPointerMove={(e) => {
          if (pen.current) stroke(e);
        }}
        onPointerUp={() => (pen.current = false)}
        onPointerCancel={() => (pen.current = false)}
      >
        {ref && <image href={ref} width="600" height="340" opacity=".46" />}
        <polyline
          points={dots.join(" ")}
          stroke="#2f1b11"
          strokeWidth="3"
          fill="none"
        />
      </svg>
      <input
        type="file"
        aria-label="Reference image"
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            if (f.size > 5000000)
              return fail("Keep each reference under 5 MB.");
            const url = await fileURL(f);
            image(url);
            store({ ...refs, [view]: url });
            draw([]);
          }
        }}
      />
      <input
        className="wide"
        placeholder="Optional type & material, e.g. walnut table"
        value={instruction}
        onChange={(e) => prompt(e.target.value)}
      />
      <div className="inline">
        <button onClick={() => draw([])}>Clear strokes</button>
        <button onClick={() => apply({ ...s, references: refs })}>
          Keep references
        </button>
        <button className="red" onClick={generate}>
          Build profile
        </button>
      </div>
    </>
  );
}
