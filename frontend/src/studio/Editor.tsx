import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Undo2,
  Redo2,
  Save,
  History,
  Upload,
  Download,
  Settings2,
  Camera,
  PanelLeft,
  PanelRight,
  MousePointer2,
  Move3d,
  Rotate3d,
  Scaling,
  Pencil,
  Copy,
  Trash2,
  FlipHorizontal,
  AlignStartVertical,
  Magnet,
  Ruler,
  Plus,
  Paintbrush,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Star,
  X,
  Scan,
  Boxes,
  Orbit,
  Group,
  ArrowUpRight,
  Sparkles,
  Layers,
  Box,
} from "lucide-react";
import { download } from "../store";
import { Brand } from "../Home";
import { uid } from "../scene";
import {
  base,
  request,
  item,
  validate,
  studios,
  materials,
  finish,
  mate,
  fasteners,
  groups,
  assetCopy,
  roomTypes,
  styles,
  vehicles,
  units,
  type Studio,
  type Design,
  type Item,
  type Kind,
} from "./design";
import {
  template,
  theme,
  plan,
  goals,
  vehicle,
  footprint,
  overlap,
  fixture,
} from "./planner";
import {
  Viewport,
  cameras,
  presets,
  environments,
  type Handle,
} from "./Viewport";
import { Plate, type Recent } from "./Plates";
import { Properties, Plan, Sketch, Numeric } from "./Panels";
import { exportFile, readDesign, readModel, loadModels } from "./io";
import { parse, transact } from "./draft";
import "./editor.css";
type System = {
  step: boolean;
  cpu: string;
  cores: number;
  gpu: string;
  local: boolean;
  size: number;
  worker: boolean;
  draft: boolean;
  segmentation: boolean;
};
const modes = [
  "Start from a template",
  "Draw from scratch",
  "Upload a sketch",
  "Upload reference images",
  "Describe with AI",
  "Import a 3D model",
  "Sketch + text",
  "Empty scene",
];
const tabs = [
  "Scene",
  "Library",
  "Sketches",
  "Assets",
  "Generated",
  "Favorites",
];
const types = (studio: Studio) =>
  studio === "Interior"
    ? roomTypes
    : studio === "Automotive"
      ? vehicles
      : studio === "Architecture"
        ? ["House", "Room"]
        : groups[studio].filter((k) => !["Extrusion", "Sweep"].includes(k));
function origins(studio: Studio) {
  return studio === "Product" ? "Lamp" : types(studio)[0];
}
export default function Editor({
  studio,
  project,
}: {
  studio: Studio;
  project?: string;
}) {
  const [s, set] = useState(() => base(studio)),
    [ready, start] = useState(!!project),
    [type, choose] = useState<string>(origins(studio)),
    [creation, purpose] = useState(modes[0]),
    [preferred, prefer] = useState("Default");
  const [ids, select] = useState<string[]>([]),
    [past, back] = useState<Design[]>([]),
    [future, forward] = useState<Design[]>([]),
    [mode, tool] = useState("select"),
    [tab, browse] = useState("Scene"),
    [left, lshow] = useState(innerWidth > 950),
    [right, rshow] = useState(innerWidth > 760),
    [lw, lwidth] = useState(226),
    [rw, rwidth] = useState(258);
  const [popup, menu] = useState(""),
    [message, say] = useState(""),
    [snap, magnet] = useState(true),
    [view, look] = useState(studio === "Interior" ? "Dollhouse" : "Iso"),
    [style, render] = useState("Studio"),
    [spin, turn] = useState(false),
    [iso, ortho] = useState(studio === "Interior"),
    [section, cut] = useState(false),
    [explode, spread] = useState(false),
    [solo, alone] = useState(false),
    [fit, zoom] = useState(0);
  const [text, write] = useState(""),
    [preview, show] = useState<Design>(),
    [draft, ask] = useState(false),
    [engine, route] = useState("Local commands"),
    [slot, region] = useState(""),
    [assets, list] = useState<Item[]>([]),
    [search, find] = useState(""),
    [category, cat] = useState(studio),
    [favs, favorite] = useState<string[]>(() =>
      JSON.parse(localStorage.vcStars || "[]"),
    ),
    [system, report] = useState<System>(),
    [rev, version] = useState(0),
    [clearance, gap] = useState(0.045),
    [layouts, compare] = useState<(Design | string)[]>([]),
    [busy, wait] = useState(false);
  const selected = s.objects.filter((o) => ids.includes(o.id)),
    o = s.objects.find((a) => a.id === ids[0]),
    active = preview || s,
    room = s.objects.find((t) => t.kind === "Room");
  const handle = useRef<Handle | null>(null),
    file = useRef<HTMLInputElement>(null),
    controller = useRef<AbortController | null>(null);
  function fail(e: unknown) {
    say(e instanceof Error ? e.message : String(e));
  }
  const refit = () => zoom((v) => v + 1);
  function focus(id: string, shift = false) {
    select(
      shift
        ? ids.includes(id)
          ? ids.filter((k) => k !== id)
          : [id, ...ids]
        : [id],
    );
    region("");
  }
  function adopt(doc: Design) {
    set(validate(doc));
    look(doc.studio === "Interior" ? "Dollhouse" : "Iso");
    ortho(doc.studio === "Interior");
    region("");
    tool("select");
    select(doc.objects[0] ? [doc.objects[0].id] : []);
    start(true);
    back([]);
    forward([]);
    show(undefined);
    menu("");
    cat(doc.studio);
    refit();
  }
  function commit(next: Design, sel?: string[]) {
    try {
      const valid = validate(next);
      back([...past.slice(-38), s]);
      forward([]);
      set(valid);
      show(undefined);
      if (sel) {
        select(sel);
        if (sel[0] !== ids[0]) region("");
      }
      say("");
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  }
  function undo(redo = false) {
    const a = redo ? future : past,
      prev = a.at(-1);
    if (!prev) return;
    if (redo) {
      forward(future.slice(0, -1));
      back([...past, s]);
    } else {
      back(past.slice(0, -1));
      forward([...future, s]);
    }
    set(prev);
    show(undefined);
    say("");
    select(ids.filter((id) => prev.objects.some((o) => o.id === id)));
  }
  function patch(id: string, changes: Partial<Item>) {
    const old = s.objects.find((q) => q.id === id);
    if (!old) return;
    if (
      old.locked &&
      changes.locked === undefined &&
      changes.hidden === undefined
    ) {
      say("Unlock " + old.name + " to edit.");
      return;
    }
    const updated = { ...old, ...changes };
    const dx = updated.x - old.x,
      dy = updated.y - old.y,
      dz = updated.z - old.z;
    const items = s.objects.map((q) => {
      if (q === old) return updated;
      if (q.locked) return q;
      if (q.mate === id && q.kind === "Nut")
        return {
          ...q,
          params: {
            ...q.params,
            head: updated.params.head,
            pitch: updated.params.pitch,
          },
        };
      if (q.support === id)
        return { ...q, x: q.x + dx, z: q.z + dz, y: updated.y + updated.h };
      if (
        (old.group && old.group === q.group) ||
        (ids.includes(q.id) && ids.includes(id))
      )
        return { ...q, x: q.x + dx, y: q.y + dy, z: q.z + dz };
      if (old.linked && q.linked === old.linked)
        return {
          ...q,
          w: updated.w,
          h: updated.h,
          d: updated.d,
          color: updated.color,
          material: updated.material,
          params: updated.params,
          slots: updated.slots,
        };
      return q;
    });
    commit({ ...s, objects: items });
  }
  function add(obj: Item) {
    if (commit({ ...s, objects: [...s.objects, obj] }, [obj.id])) {
      refit();
      browse("Scene");
      if (innerWidth < 950) lshow(false);
    }
  }
  function extra(kind: Kind) {
    const a = item(kind);
    if (s.studio === "Automotive" && kind === "Car")
      Object.assign(a, vehicle("Sports car"));
    if (!room && s.objects.length)
      a.x =
        Math.max(...s.objects.map((q) => q.x + q.w / 2)) + 0.08 * a.w + a.w / 2;
    if (room && kind === "Room") a.x = room.w + 0.24;
    add(a);
  }
  async function stepExport(node: Item) {
    try {
      const res = await fetch("/api/studio/step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(node),
      });
      if (!res.ok) throw Error((await res.json()).detail);
      download(await res.blob(), node.name + "-nominal.step");
      menu("");
    } catch (e) {
      fail(e);
    }
  }
  function operation(
    action: string,
    parameters: Record<string, unknown> = {},
    targets = ids,
  ) {
    try {
      const next = transact(s, [{ action, parameters, targets }]);
      commit(
        next,
        action === "delete_object"
          ? []
          : action === "duplicate_object"
            ? [next.objects.at(-1)!.id]
            : targets,
      );
    } catch (e) {
      fail(e);
    }
  }
  function paint(all: boolean, m: string, c: string) {
    if (!o) return;
    const targets = all
      ? s.objects
          .filter((q) => !q.locked && q.material === o.material)
          .map((q) => q.id)
      : ids;
    operation(
      "update_material",
      slot && !all ? { slot, color: c } : { material: m, color: c },
      targets,
    );
  }
  async function save() {
    try {
      const result = await request<{ rev: number }>("projects", s);
      version(result.rev);
      history.replaceState(null, "", "#design/" + s.id);
      say("Saved version " + result.rev);
    } catch (e) {
      fail(e);
    }
  }
  useEffect(() => {
    request<System>("hardware").then(report).catch(fail);
    request<Item[]>("assets").then(list).catch(fail);
    if (project)
      request<Design>("projects/" + project)
        .then(loadModels)
        .then((doc) => {
          adopt(doc);
          request<Recent[]>("projects").then((rows) =>
            version(rows.find((q) => q.id === doc.id)?.rev || 0),
          );
        })
        .catch((e) => {
          fail(e);
          start(false);
        });
    return () => controller.current?.abort();
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        menu("");
        ask(false);
        show(undefined);
        say("");
        return;
      }
      if (!ready || (e.target as HTMLElement).matches("input,textarea,select"))
        return;
      if (e.ctrlKey || e.metaKey) {
        if (["s", "z", "y", "d"].includes(e.key)) e.preventDefault();
        if (e.key === "s") save();
        if (e.key === "z" || e.key === "y") undo(e.shiftKey || e.key === "y");
        if (e.key === "d") operation("duplicate_object");
      } else if (e.key === "Delete") operation("delete_object");
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function begin() {
    try {
      const doc =
        creation === modes[0]
          ? type === "Room"
            ? { ...s, objects: [item("Room")] }
            : template(s.studio, type)
          : base(s.studio);
      Object.assign(doc, {
        name: s.name === studio + " design" ? type : s.name,
        quality: s.quality,
        unit: s.unit,
        intent: s.intent,
      });
      if (preferred !== "Default")
        doc.objects.forEach((a) => Object.assign(a, finish(preferred)));
      adopt(doc);
      if ([1, 2, 3, 6].includes(modes.indexOf(creation))) menu("Sketch");
      if (creation === modes[4]) ask(true);
      if (creation === modes[5]) menu("Import");
      if (!doc.objects.length) {
        browse("Library");
        lshow(innerWidth > 760);
      }
    } catch (e) {
      fail(e);
    }
  }
  async function input(f?: File) {
    if (!f) return;
    try {
      if (f.name.toLowerCase().endsWith(".json")) {
        adopt(await readDesign(f));
        version(0);
      } else add(await readModel(f, units[s.unit]));
      menu("");
    } catch (e) {
      fail(e);
    }
  }
  async function runDraft() {
    const ac = new AbortController();
    controller.current = ac;
    wait(true);
    say("");
    try {
      let next: Design;
      if (engine === "Local commands" || engine === "Configured Draft") {
        if (
          engine === "Local commands" &&
          /^(design|create|build|generate) /i.test(text) &&
          !s.objects.length &&
          [...vehicles, ...roomTypes].some((t) =>
            text.toLowerCase().includes(t.toLowerCase()),
          )
        ) {
          const chosen = [...vehicles, ...roomTypes].find((t) =>
            text.toLowerCase().includes(t.toLowerCase()),
          )!;
          const generated = template(
            vehicles.includes(chosen) ? "Automotive" : "Interior",
            chosen,
          );
          next = {
            ...s,
            objects: generated.objects,
            environment: /warm/.test(text) ? "Evening" : s.environment,
          };
        } else {
          const commands =
            engine === "Local commands"
              ? parse(text, s, ids)
              : await request(
                  "draft",
                  {
                    text,
                    context: {
                      studio: s.studio,
                      selected: ids,
                      objects: s.objects.map(({ mesh, ...rest }) => rest),
                    },
                  },
                  "POST",
                  ac.signal,
                );
          next = transact(s, commands);
        }
      } else {
        const image = Object.values(s.references)[0] || "";
        if (!image && engine === "TripoSR")
          throw Error("Keep an image in Sketch first.");
        const res = await request<{ glb: string }>(
          "mesh",
          { text, image, engine: engine === "TripoSR" ? "local" : "worker" },
          "POST",
          ac.signal,
        );
        const newItem = await readModel(
          new File(
            [Uint8Array.from(atob(res.glb), (c) => c.charCodeAt(0))],
            "Generated.glb",
          ),
          1,
        );
        next = { ...s, objects: [...s.objects, newItem] };
      }
      if (ac.signal.aborted) return;
      show(validate({ ...next, history: [...s.history.slice(-99), text] }));
      refit();
    } catch (e) {
      fail(e);
    } finally {
      wait(false);
    }
  }
  function arrangements() {
    compare(
      goals.map((_, i) => {
        try {
          return plan(s, i, clearance);
        } catch (e) {
          return (e as Error).message;
        }
      }),
    );
    menu("Layouts");
  }
  async function saveAsset() {
    if (!o) return;
    try {
      const a = assetCopy(o);
      await request("assets", a);
      list([a, ...assets]);
      browse("Assets");
      lshow(true);
      say("Saved " + a.name + " to your library.");
    } catch (e) {
      fail(e);
    }
  }
  function icon(
    label: string,
    Icon: typeof Save,
    fn: () => void,
    disabled = false,
    on = false,
  ) {
    return (
      <button
        key={label}
        aria-label={label}
        title={label}
        disabled={disabled}
        className={on ? "on" : ""}
        onClick={fn}
      >
        <Icon size={17} />
      </button>
    );
  }
  function choice(
    value: string,
    values: readonly string[],
    fn: (v: string) => void,
    label: string,
  ) {
    return (
      <select
        aria-label={label}
        value={value}
        onChange={(e) => fn(e.target.value)}
      >
        {values.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
    );
  }
  function actions() {
    return (
      <>
        {icon(
          "Select",
          MousePointer2,
          () => tool("select"),
          false,
          mode === "select",
        )}
        {icon(
          "Move",
          Move3d,
          () => tool("translate"),
          false,
          mode === "translate",
        )}
        {icon(
          "Rotate",
          Rotate3d,
          () => tool("rotate"),
          false,
          mode === "rotate",
        )}
        {icon("Scale", Scaling, () => tool("scale"), false, mode === "scale")}
        {icon("Draw or extrude", Pencil, () => menu("Sketch"))}
        {icon("Duplicate", Copy, () => operation("duplicate_object"), !o)}
        {icon(
          "Mirror",
          FlipHorizontal,
          () => o && patch(o.id, { mirror: !o.mirror }),
          !o,
        )}
        {icon("Group", Group, () => operation("group_objects"), ids.length < 2)}
        {icon(
          "Align Z",
          AlignStartVertical,
          () => operation("align_objects"),
          ids.length < 2,
        )}
        {icon("Snap to grid", Magnet, () => magnet(!snap), false, snap)}
        {icon(
          "Measure",
          Ruler,
          () => {
            if (!o) return;
            const b = selected[1],
              u = units[s.unit];
            say(
              (b
                ? "Origin distance " +
                  (Math.hypot(o.x - b.x, o.y - b.y, o.z - b.z) * u).toFixed(3)
                : [o.w, o.h, o.d].map((t) => +(t * u).toFixed(4)).join(" × ")) +
                " " +
                s.unit,
            );
          },
          !o,
        )}
        {icon("Add component", Plus, () => {
          browse("Library");
          lshow(true);
          rshow(innerWidth > 950 && right);
        })}
        {icon(
          "Material brush",
          Paintbrush,
          () => tool("paint"),
          !o,
          mode === "paint",
        )}
        {icon("Delete", Trash2, () => operation("delete_object"), !o)}
      </>
    );
  }
  const dialog = (children: ReactNode) => (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) menu("");
      }}
    >
      <section role="dialog" aria-label={popup}>
        <button className="dismiss" onClick={() => menu("")}>
          <X size={18} />
        </button>
        {children}
      </section>
    </div>
  );
  const notice = message && (
    <button className="studioNotice" role="status" onClick={() => say("")}>
      {message} ×
    </button>
  );
  const legacy = (
    <a
      href="#workspace"
      onClick={() => {
        if (s.legacy) localStorage.vcProject = s.legacy;
      }}
    >
      Mechanism simulator ↗
    </a>
  );
  const unitInput = choice(
    s.unit,
    Object.keys(units),
    (v) =>
      ready
        ? commit({ ...s, unit: v as Design["unit"] })
        : set({ ...s, unit: v as Design["unit"] }),
    "Units",
  );
  const quality = choice(
    s.quality,
    ["Draft", "Standard", "Fine"],
    (v) =>
      ready
        ? commit({ ...s, quality: v as Design["quality"] })
        : set({ ...s, quality: v as Design["quality"] }),
    "Quality",
  );
  if (!ready)
    return (
      <div className="home setup">
        <header>
          <Brand />
          <a href="#studios">← All studios</a>
        </header>
        <div className="setupGrid">
          <div>
            <small>
              0{studios.indexOf(studio) + 1} / {studio} studio
            </small>
            <h2>
              Begin a new <em>design.</em>
            </h2>
            <Plate index={studios.indexOf(studio)} />
            {studio === "Mechanical" && legacy}
          </div>
          <div>
            <label>
              Project name
              <input
                aria-label="Project name"
                value={s.name}
                onChange={(e) => set({ ...s, name: e.target.value })}
              />
            </label>
            <h3>How would you like to start?</h3>
            <div className="ways">
              {modes.map((t) => (
                <button
                  key={t}
                  className={t === creation ? "chosen" : ""}
                  onClick={() => purpose(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            {creation === modes[0] && (
              <label>
                {studio === "Interior"
                  ? "Room type"
                  : studio === "Automotive"
                    ? "Vehicle base"
                    : "Template"}
                {choice(type, types(studio), choose, "Template")}
              </label>
            )}
            <div className="setupRow">
              <label>Units{unitInput}</label>
              <label>Quality{quality}</label>
              <label>
                Intent
                {choice(
                  s.intent,
                  ["Concept", "Dimensioned"],
                  (v) => set({ ...s, intent: v as Design["intent"] }),
                  "Intent",
                )}
              </label>
            </div>
            <details>
              <summary>Preferred material</summary>
              {choice(
                preferred,
                ["Default", ...Object.keys(materials)],
                prefer,
                "Preferred material",
              )}
            </details>
            <button className="btn red" disabled={!s.name} onClick={begin}>
              Create project <ArrowUpRight />
            </button>
          </div>
        </div>
        {notice}
      </div>
    );
  function drag(side: number, e: React.PointerEvent) {
    const move = (ev: globalThis.PointerEvent) => {
      const w = Math.max(
        190,
        Math.min(425, side === 1 ? innerWidth - ev.clientX : ev.clientX - 46),
      );
      if (side === 1) rwidth(w);
      else lwidth(w);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener(
      "pointerup",
      () => window.removeEventListener("pointermove", move),
      { once: true },
    );
  }
  const showTab = (v: string) => {
    browse(v);
    find("");
  };
  const updateCamera = (t: string) => {
    if (mode === "wall") tool("select");
    look(t);
    if (["Walk", "Cabin"].includes(t)) ortho(false);
    if (["Top", "Dollhouse"].includes(t)) ortho(true);
  };
  return (
    <div className="studio">
      <header>
        <Brand />
        <input
          aria-label="Design name"
          value={s.name}
          onChange={(e) => commit({ ...s, name: e.target.value })}
        />
        <div className="inline">
          <button onClick={() => menu("File")}>File</button>
          {icon("Undo", Undo2, () => undo(), !past.length)}
          {icon("Redo", Redo2, () => undo(true), !future.length)}
          {icon("Save", Save, save)}
          {icon("Versions", History, () => menu("History"))}
          {icon("Import", Upload, () => menu("Import"))}
          {icon("Export", Download, () => menu("Export"))}
          {icon("Render", Camera, () => menu("Render"))}
          {icon("Settings", Settings2, () => menu("Settings"))}
          {icon("Library panel", PanelLeft, () => {
            lshow(!left);
            if (innerWidth < 950) rshow(false);
          })}
          {icon("Properties panel", PanelRight, () => {
            rshow(!right);
            if (innerWidth < 950) lshow(false);
          })}
        </div>
      </header>
      <div className="desk">
        <div className="toolStrip">{actions()}</div>
        {left && (
          <aside className="library" style={{ width: lw }}>
            <div className="resizer" onPointerDown={(e) => drag(-1, e)} />
            {choice(
              s.studio,
              studios,
              (v) => {
                cat(v as Studio);
                commit({ ...s, studio: v as Studio });
              },
              "Switch studio",
            )}
            <div className="subtabs">
              {tabs.map((t) => (
                <button
                  key={t}
                  className={t === tab ? "on" : ""}
                  onClick={() => showTab(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab === "Scene" && (
              <>
                <div className="sTitle">
                  Scene{" "}
                  <button onClick={() => showTab("Library")}>+ Add</button>
                </div>
                {!s.objects.length && (
                  <p>Add an object from the library or draw a profile.</p>
                )}
                {s.objects.map((q) => (
                  <div
                    key={q.id}
                    className={"node " + (ids.includes(q.id) ? "sel" : "")}
                  >
                    <button
                      onClick={(e) => {
                        if (q.group && !e.shiftKey)
                          select([
                            q.id,
                            ...s.objects
                              .filter((a) => a.group === q.group && a !== q)
                              .map((a) => a.id),
                          ]);
                        else focus(q.id, e.shiftKey);
                      }}
                    >
                      {q.group ? "↳ " : q.support ? "└ " : ""}
                      {q.name}
                    </button>
                    {icon(
                      (q.locked ? "Unlock " : "Lock ") + q.name,
                      q.locked ? Lock : Unlock,
                      () => patch(q.id, { locked: !q.locked }),
                    )}
                    {icon(
                      (q.hidden ? "Show " : "Hide ") + q.name,
                      q.hidden ? EyeOff : Eye,
                      () => patch(q.id, { hidden: !q.hidden }),
                    )}
                  </div>
                ))}
                {room && (
                  <>
                    <button className="red wide" onClick={arrangements}>
                      Arrange my room
                    </button>
                    <button
                      className="outlined wide"
                      onClick={() => menu("Styles")}
                    >
                      Style palettes
                    </button>
                  </>
                )}
                {s.studio === "Architecture" && room && (
                  <button
                    onClick={() => {
                      const top = Math.max(
                        ...s.objects
                          .filter((a) => a.kind === "Room")
                          .map((a) => a.y + a.h),
                      );
                      const floor = {
                        ...room,
                        id: uid(),
                        y: top,
                        name:
                          "Floor " +
                          (s.objects.filter((a) => a.kind === "Room").length +
                            1),
                      };
                      commit(
                        {
                          ...s,
                          objects: [
                            ...s.objects.map((a) =>
                              a.kind === "Roof" ? { ...a, y: top + room.h } : a,
                            ),
                            floor,
                          ],
                        },
                        [floor.id],
                      );
                      refit();
                    }}
                  >
                    + Add floor
                  </button>
                )}
                {s.studio === "Mechanical" && legacy}
                {s.studio === "Automotive" && (
                  <button onClick={() => menu("Variations")}>
                    Compare front ends
                  </button>
                )}
                <p>Shift + click to select several objects.</p>
              </>
            )}
            {["Library", "Favorites", "Assets"].includes(tab) && (
              <>
                <input
                  className="wide"
                  placeholder="Search components"
                  value={search}
                  onChange={(e) => find(e.target.value)}
                />
                {tab === "Library" &&
                  choice(
                    category,
                    studios,
                    (v) => cat(v as Studio),
                    "Category",
                  )}
                {tab !== "Assets" &&
                  (tab === "Favorites" ? kindsForStars(favs) : groups[category])
                    .filter((k) =>
                      k.toLowerCase().includes(search.toLowerCase()),
                    )
                    .map((k) => (
                      <div className="node" key={k}>
                        <button
                          draggable
                          onDragStart={(e) => e.dataTransfer.setData("kind", k)}
                          onClick={() => extra(k)}
                        >
                          + {k}
                        </button>
                        {icon(
                          "Favorite " + k,
                          Star,
                          () => {
                            const a = favs.includes(k)
                              ? favs.filter((t) => t !== k)
                              : [...favs, k];
                            favorite(a);
                            localStorage.vcStars = JSON.stringify(a);
                          },
                          false,
                          favs.includes(k),
                        )}
                      </div>
                    ))}
                {tab === "Assets" && (
                  <>
                    {!assets.length && (
                      <p>Select an object and save it from Properties.</p>
                    )}
                    {assets
                      .filter((a) =>
                        a.name.toLowerCase().includes(search.toLowerCase()),
                      )
                      .map((a) => (
                        <div className="node" key={a.id}>
                          <button
                            onClick={async () => {
                              try {
                                await loadModels({ ...s, objects: [a] });
                                add(assetCopy(a));
                              } catch (e) {
                                fail(e);
                              }
                            }}
                          >
                            + {a.name}
                          </button>
                          <button
                            title="Insert linked instance"
                            onClick={async () => {
                              await loadModels({ ...s, objects: [a] });
                              add({ ...assetCopy(a), linked: a.id });
                            }}
                          >
                            Link
                          </button>
                        </div>
                      ))}
                  </>
                )}
              </>
            )}
            {tab === "Sketches" && (
              <>
                <button className="outlined" onClick={() => menu("Sketch")}>
                  New profile
                </button>
                {Object.entries(s.references).map(([k, v]) => (
                  <figure key={k}>
                    <img src={v} alt={k} />
                    {k}
                  </figure>
                ))}
              </>
            )}
            {tab === "Generated" && (
              <>
                {s.objects
                  .filter((t) => t.note || t.mesh)
                  .map((t) => (
                    <button key={t.id} onClick={() => focus(t.id)}>
                      {t.name}
                    </button>
                  ))}
                <p>Draft history</p>
                {s.history.map((h, i) => (
                  <p key={i}>{h}</p>
                ))}
                <button onClick={() => ask(true)}>Open Draft</button>
              </>
            )}
          </aside>
        )}
        <main
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const k = e.dataTransfer.getData("kind"),
              m = e.dataTransfer.getData("material");
            if (groups[category].includes(k as Kind)) extra(k as Kind);
            if (o && materials[m]) paint(false, m, materials[m]);
          }}
        >
          <div className="sceneBar">
            {choice(
              view,
              [
                ...cameras,
                ...(room ? ["Plan"] : []),
                ...s.bookmarks.map((_, i) => "Camera " + (i + 1)),
              ],
              updateCamera,
              "View",
            )}
            {view === "Plan" && (
              <button
                aria-pressed={mode === "wall"}
                onClick={() => tool(mode === "wall" ? "select" : "wall")}
              >
                {mode === "wall" ? "Cancel wall" : "Draw wall"}
              </button>
            )}
            {view !== "Plan" && (
              <>
                {choice(style, presets, render, "Rendering")}
                <button onClick={() => ortho(!iso)}>
                  {iso ? "Ortho" : "Perspective"}
                </button>
                {icon("Fit scene", Scan, refit)}
                {icon("Turntable", Orbit, () => turn(!spin), false, spin)}
                {icon("Explode", Boxes, () => spread(!explode), false, explode)}
                {icon("Section", Layers, () => cut(!section), false, section)}
                {icon("Isolate", Box, () => alone(!solo), !o, solo)}
              </>
            )}
          </div>
          {view === "Plan" ? (
            <Plan
              onWall={
                mode === "wall"
                  ? (a) => {
                      add(a);
                      tool("select");
                    }
                  : undefined
              }
              snap={snap}
              s={active}
              selected={ids[0]}
              select={focus}
              onMove={(id, x, z) => {
                const grid = (n: number) =>
                  snap ? Math.round(n / s.grid) * s.grid : n;
                patch(id, { x: grid(x), z: grid(z) });
              }}
            />
          ) : (
            <Viewport
              s={active}
              handle={handle}
              selected={ids}
              pick={(id, shift, part) => {
                if (mode === "paint" && o) {
                  operation(
                    "update_material",
                    { material: o.material, color: o.color },
                    [id],
                  );
                  return;
                }
                focus(id, shift);
                if (shift && part !== "Body") region(part);
              }}
              edit={patch}
              mode={mode}
              view={view}
              style={style}
              snap={snap}
              iso={iso}
              section={section}
              spin={spin}
              explode={explode}
              solo={solo}
              fit={fit}
            />
          )}
          {["Walk", "Cabin"].includes(view) && (
            <small className="tip">W A S D · move / drag to orbit</small>
          )}
          {!s.objects.length && !preview && (
            <button className="emptyPrompt" onClick={() => menu("Sketch")}>
              + Draw your first profile
            </button>
          )}
          {!draft ? (
            <button className="assistant" onClick={() => ask(true)}>
              <Sparkles size={17} /> Draft
            </button>
          ) : (
            <div className="assistantBox">
              <div className="inline">
                <b>Draft</b>
                {choice(
                  engine,
                  [
                    "Local commands",
                    ...(system?.draft ? ["Configured Draft"] : []),
                    ...(system?.local ? ["TripoSR"] : []),
                    ...(system?.worker ? ["Mesh worker"] : []),
                  ],
                  route,
                  "Generation engine",
                )}
                {icon("Close Draft", X, () => {
                  ask(false);
                  show(undefined);
                  controller.current?.abort();
                })}
              </div>
              {["Mesh worker", "Configured Draft"].includes(engine) && (
                <p>
                  Preview sends your prompt and scene context or reference to
                  the configured provider.
                </p>
              )}
              <textarea
                aria-label="Draft command"
                placeholder={
                  room
                    ? "Move the chair next to the desk"
                    : o?.kind === "Bolt"
                      ? "Make this bolt 20 mm longer"
                      : "Make this dark green"
                }
                value={text}
                onChange={(e) => {
                  write(e.target.value);
                  show(undefined);
                }}
              />
              <div className="inline">
                {busy ? (
                  <button onClick={() => controller.current?.abort()}>
                    Cancel generation
                  </button>
                ) : preview ? (
                  <>
                    <button onClick={() => show(undefined)}>Discard</button>
                    <button
                      className="red"
                      onClick={() => {
                        commit(
                          preview,
                          preview.objects.some((q) => q.id === ids[0])
                            ? ids
                            : preview.objects.length
                              ? [preview.objects[0].id]
                              : [],
                        );
                        ask(false);
                        write("");
                      }}
                    >
                      Apply changes
                    </button>
                  </>
                ) : (
                  <button
                    className="red"
                    disabled={!text.trim()}
                    onClick={runDraft}
                  >
                    Preview
                  </button>
                )}
              </div>
            </div>
          )}
        </main>
        {right && (
          <aside className="inspector" style={{ width: rw }}>
            <div className="resizer" onPointerDown={(e) => drag(1, e)} />
            {o ? (
              <Properties
                key={o.id}
                o={o}
                s={s}
                patch={(v) => patch(o.id, v)}
                slot={slot}
                setSlot={region}
                paint={paint}
                mating={() => {
                  const nut = s.objects.find(
                    (q) => q.mate === o.id && q.kind === "Nut",
                  );
                  if (nut) focus(nut.id);
                  else add(mate(o));
                }}
                save={saveAsset}
                place={(t) =>
                  operation("apply_constraint", { constraint: "top", to: t.id })
                }
              />
            ) : (
              <p>Select an object to change dimensions and finishes.</p>
            )}
          </aside>
        )}
      </div>
      <footer>
        {unitInput}
        <span>
          {s.objects.length} objects · {o?.name || "Scene"}
        </span>
        <span>
          Grid {+(s.grid * units[s.unit]).toFixed(4)} {s.unit}
        </span>
        <span>
          {s.studio} / {s.intent} · unvalidated
        </span>
        <button onClick={() => menu("Settings")}>Models & lighting</button>
      </footer>
      {notice}
      {popup &&
        dialog(
          <>
            {popup !== "Sketch" && <h3>{popup}</h3>}
            {popup === "File" && (
              <>
                <a href="#studios">New design ↗</a>
                <a href="#projects">My projects ↗</a>
                {legacy}
                <button
                  onClick={() => {
                    adopt({ ...s, id: uid(), name: s.name + " copy" });
                    version(0);
                  }}
                >
                  Duplicate design
                </button>
                <button
                  onClick={() => {
                    menu("");
                    save();
                  }}
                >
                  Save version
                </button>
              </>
            )}
            {popup === "Sketch" && (
              <Sketch
                s={s}
                fail={fail}
                apply={(next) => {
                  if (
                    commit(
                      next,
                      next.objects.length ? [next.objects.at(-1)!.id] : [],
                    )
                  ) {
                    menu("");
                    refit();
                  }
                }}
              />
            )}
            {popup === "Import" && (
              <>
                <p>
                  GLB, embedded glTF, OBJ, STL, filled SVG or VisionCompiler
                  JSON. Unitless meshes use {s.unit}.
                </p>
                <input
                  ref={file}
                  type="file"
                  accept=".obj,.stl,.gltf,.glb,.svg,.json"
                  onChange={(e) => input(e.target.files?.[0])}
                />
                <button onClick={() => menu("Sketch")}>
                  Upload a photo or sketch
                </button>
              </>
            )}
            {popup === "History" && (
              <>
                {!rev && <p>Save a version first.</p>}
                {Array.from({ length: rev }, (_, i) => (
                  <button
                    key={i}
                    onClick={async () => {
                      try {
                        const prev = await loadModels(
                          await request<Design>(
                            "projects/" + s.id + "?rev=" + (rev - i),
                          ),
                        );
                        commit(prev, []);
                        menu("");
                        refit();
                      } catch (e) {
                        fail(e);
                      }
                    }}
                  >
                    Restore revision {rev - i}
                  </button>
                ))}
              </>
            )}
            {popup === "Layouts" && (
              <>
                <p>
                  Compare proposed footprints. Locked items stay fixed. Select a
                  layout to apply it.
                </p>
                <div className="layoutChoices">
                  {layouts.map((a, i) =>
                    typeof a === "string" ? (
                      <p key={i}>
                        {goals[i]} · {a}
                      </p>
                    ) : (
                      <button
                        key={i}
                        onClick={() => {
                          commit(a);
                          menu("");
                          updateCamera("Dollhouse");
                        }}
                      >
                        <Plan s={a} small />
                        {goals[i]}
                      </button>
                    ),
                  )}
                </div>
              </>
            )}
            {popup === "Variations" && (
              <div className="layoutChoices">
                {[0, 1, 2].map((n) => {
                  const next = {
                    ...s,
                    objects: s.objects.map((a) =>
                      a.kind === "Car"
                        ? { ...a, params: { ...a.params, nose: n } }
                        : a,
                    ),
                  };
                  return (
                    <button
                      key={n}
                      onClick={() => {
                        commit(next);
                        menu("");
                      }}
                      onMouseEnter={() => show(next)}
                      onMouseLeave={() => show(undefined)}
                    >
                      {
                        ["Sport • slim", "Wide grille", "Touring • tall lamps"][
                          n
                        ]
                      }
                    </button>
                  );
                })}
              </div>
            )}
            {popup === "Styles" &&
              Object.entries(styles).map(([name, palette]) => (
                <button
                  key={name}
                  onClick={() => {
                    commit(theme(s, name));
                    menu("");
                  }}
                >
                  {palette.map((c) => (
                    <i
                      key={c}
                      style={{ background: c, width: 36, height: 24 }}
                    />
                  ))}
                  {name}
                </button>
              ))}
            {popup === "Settings" && (
              <>
                <label>Quality {quality}</label>
                <label>
                  Environment{" "}
                  {choice(
                    s.environment,
                    environments,
                    (v) => commit({ ...s, environment: v }),
                    "Lighting",
                  )}
                </label>
                <Numeric
                  label={"Grid " + s.unit}
                  value={s.grid * units[s.unit]}
                  apply={(v) => commit({ ...s, grid: v / units[s.unit] })}
                />
                <Numeric
                  label="Planning gap (m)"
                  value={clearance}
                  apply={(v) => gap(Math.min(0.75, Math.max(0, v)))}
                />
                <button
                  onClick={() => {
                    if (handle.current)
                      commit({
                        ...s,
                        bookmarks: [...s.bookmarks, handle.current.bookmark()],
                      });
                  }}
                >
                  Bookmark camera
                </button>
                <h4>Generation & hardware</h4>
                {system ? (
                  <>
                    <p>
                      {system.cpu} • {system.cores} threads
                      <br />
                      {system.gpu}
                    </p>
                    <p>
                      Active • procedural geometry and deterministic commands.
                      Use Draft quality for complex scenes.
                    </p>
                    <p>
                      TripoSR •{" "}
                      {system.local
                        ? Math.round(system.size / 1048576) +
                          " MiB on disk, runtime unverified"
                        : "not configured"}
                      <br />
                      Remote mesh worker •{" "}
                      {system.worker ? "configured" : "unavailable"}
                      <br />
                      Draft provider •{" "}
                      {system.draft ? "configured" : "unavailable"}
                      <br />
                      Segmentation weights •{" "}
                      {system.segmentation ? "present" : "unavailable"}
                    </p>
                  </>
                ) : (
                  <p>Hardware status unavailable.</p>
                )}
              </>
            )}
            {popup === "Export" && (
              <>
                <p>
                  GLB preserves meshes and materials. OBJ exports geometry in
                  metres. STL exports the selection in mm. SVG contains plan
                  footprints. Use JSON for editable parameters.
                </p>
                {["json", "glb", "obj", "stl", "svg"].map((f) => (
                  <button
                    key={f}
                    onClick={() => {
                      menu("");
                      exportFile(s, f, o).catch(fail);
                    }}
                  >
                    {f.toUpperCase()}
                  </button>
                ))}
                <button onClick={() => menu("Render")}>PNG image</button>
                {system?.step &&
                  o &&
                  [...fasteners, "Washer", "Shaft", "Pin", "Bushing"].includes(
                    o.kind,
                  ) && (
                    <>
                      <button onClick={() => stepExport(o)}>
                        STEP · nominal solid
                      </button>
                      <p>
                        Selected part in local coordinates, millimetres. Smooth
                        thread envelopes without chamfers. Use STL for thread
                        detail.
                      </p>
                    </>
                  )}
                <p>
                  Additional STEP parts and measurement CSV are available in
                  Mechanics.
                </p>
                {legacy}
              </>
            )}
            {popup === "Render" && (
              <>
                {view === "Plan" ? (
                  <p>Choose a 3D view first.</p>
                ) : (
                  [1, 2, 3].map((n) => (
                    <button
                      key={n}
                      onClick={() => {
                        handle.current?.png(n);
                        menu("");
                      }}
                    >
                      PNG • {n}× viewport
                    </button>
                  ))
                )}
              </>
            )}
          </>,
        )}
    </div>
  );
}
function kindsForStars(a: string[]) {
  return Object.values(groups)
    .flat()
    .filter((k, i, arr) => a.includes(k) && arr.indexOf(k) === i);
}
