import { useState, useEffect, useRef } from "react";
import {
  Undo2,
  Redo2,
  Save,
  FolderOpen,
  Import,
  Download,
  Settings,
  MousePointer2,
  Pencil,
  Minus,
  Circle,
  Square,
  CircleDot,
  Anchor,
  AudioWaveform,
  Cog,
  MoveUpRight,
  Eraser,
  ImagePlus,
  Camera,
  Hand,
  Ruler,
  Boxes,
  Grid2X2,
  PanelRight,
  Plus,
  X,
  Trash2,
  Copy,
  ScanLine,
} from "lucide-react";
import { motion } from "motion/react";
import {
  api,
  kinds,
  fresh,
  uid,
  type Scene,
  type Result,
  type Edge,
} from "./scene";
import { open, output, raster, useStore } from "./store";
import { Brand } from "./Home";
import { Drawing, Diagram } from "./Drawing";
import { Simulation } from "./Simulation";
import { Inspector } from "./Inspector";
const tools = {
  select: MousePointer2,
  pan: Hand,
  pencil: Pencil,
  rod: Minus,
  circle: Circle,
  block: Square,
  joint: CircleDot,
  anchor: Anchor,
  spring: AudioWaveform,
  gear: Cog,
  force: MoveUpRight,
  eraser: Eraser,
  calibrate: Ruler,
};
const modes = ["Sketch", "Recognition", "3D Model", "Simulation"];
export default function Workspace() {
  const {
      scene: s,
      mode,
      result,
      selected,
      edit,
      undo,
      past,
      future,
    } = useStore(),
    update = useStore.setState;
  const [tool, setTool] = useState("select"),
    [msg, say] = useState(""),
    [job, busy] = useState(""),
    [panel, toggle] = useState(innerWidth > 850),
    [snap, grid] = useState(true),
    [popup, menu] = useState(""),
    [recent, list] = useState<Scene[]>([]),
    [progress, report] = useState<Partial<Scene>>({}),
    [edges, mark] = useState<Edge[]>([]),
    [settings, configure] = useState(false),
    [step, support] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    video = useRef<HTMLVideoElement>(null),
    events = useRef<EventSource | null>(null),
    token = useRef(0);
  useEffect(() => {
    try {
      localStorage.vcProject = JSON.stringify(s);
    } catch {
      say("Recovery storage full. Save to the server.");
    }
  }, [s]);
  useEffect(() => {
    api("health")
      .then((r) => support(r.step))
      .catch(() => say("Server offline. Start FastAPI on port 8000."));
    const shortcut = (e: KeyboardEvent) => {
      if (["INPUT", "SELECT"].includes((e.target as HTMLElement).tagName))
        return;
      if (e.key === "Escape") {
        menu("");
        setTool("select");
      }
      if (e.ctrlKey || e.metaKey) {
        if (["z", "y", "s"].includes(e.key)) e.preventDefault();
        if (e.key === "z" || e.key === "y") undo(e.shiftKey || e.key === "y");
        if (e.key === "s") save(useStore.getState().scene);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("keydown", shortcut);
      events.current?.close();
      token.current++;
    };
  }, []);
  useEffect(() => {
    if (popup !== "Camera") return;
    let stream: MediaStream | undefined,
      live = true;
    if (!navigator.mediaDevices) {
      menu("");
      say("Camera requires localhost or HTTPS.");
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: true })
      .then((st) => {
        stream = st;
        if (live && video.current) video.current.srcObject = st;
        else st.getTracks().forEach((t) => t.stop());
      })
      .catch(() => {
        menu("");
        say("Camera unavailable. Try uploading an image.");
      });
    return () => {
      live = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [popup]);
  async function save(scene: Scene) {
    try {
      await api("projects", scene);
      say("Saved • " + scene.name);
    } catch (e) {
      say(String(e));
    }
  }
  function projects() {
    api("projects")
      .then(list)
      .catch((e) => say(String(e)));
    menu("Projects");
  }
  async function compile(target = 2, input = s) {
    if (job) return;
    setTool("select");
    const ticket = ++token.current;
    let src = input;
    say("Checking input");
    busy("pending");
    report({});
    mark([]);
    update({ mode: 1, result: undefined });
    try {
      if (
        input.strokes.length &&
        !input.parts.some((p) => p.id.startsWith("ink_"))
      ) {
        const image = await raster(input);
        const detected = await api("vision/detect", { ...fresh(), image });
        src = {
          ...input,
          parts: [
            ...input.parts.filter((p) => !p.id.startsWith("ink_")),
            ...detected.parts.map((p: Scene["parts"][0]) => ({
              ...p,
              id: "ink_" + p.id,
            })),
          ],
          preview: detected.preview,
        };
      }
      const { id } = await api("compile", src);
      if (ticket !== token.current) {
        api("jobs/" + id, undefined, "DELETE");
        return;
      }
      busy(id);
      const es = (events.current = new EventSource(
        "/api/jobs/" + id + "/events",
      ));
      es.onerror = () => {
        es.close();
        busy("");
        say("Connection lost. Compile again.");
      };
      es.onmessage = async (e) => {
        if (ticket !== token.current) return;
        const ev = JSON.parse(e.data);
        if (ev.label) say(ev.label);
        if (ev.preview) report({ preview: ev.preview });
        if (ev.parts) report((v) => ({ ...v, parts: ev.parts }));
        if (ev.edges) mark(ev.edges);
        if (!ev.state) return;
        es.close();
        try {
          if (ev.state !== "done") throw Error(ev.error || "Cancelled");
          const data: Result = (await api("jobs/" + id)).result;
          if (ticket !== token.current) return;
          const parts = data.scene.parts;
          update({
            scene: data.scene,
            result: data,
            mode: target,
            selected:
              parts.find((p) => p.id === selected)?.id ||
              parts.find((p) => ["circle", "block", "gear"].includes(p.kind))
                ?.id ||
              parts[0].id,
          });
          say(
            data.warnings[0] ||
              "Assembly ready • " + parts.length + " components",
          );
        } catch (err) {
          say(String(err));
        } finally {
          busy("");
        }
      };
    } catch (e) {
      busy("");
      say(String(e));
    }
  }
  function cancel() {
    token.current++;
    events.current?.close();
    if (job !== "pending") api("jobs/" + job, undefined, "DELETE");
    busy("");
    say("Cancelled. Your sketch is preserved.");
  }
  function upload(image: string) {
    const scene = { ...fresh("Scanned mechanism"), image };
    edit(scene);
    compile(1, scene);
  }
  async function read(f?: File) {
    if (!f) return;
    try {
      if (f.size > (f.name.endsWith(".json") ? 13000000 : 8000000))
        throw Error("Choose a file under 8 MB.");
      if (f.name.endsWith(".json")) {
        const scene = JSON.parse(await f.text());
        const validated = await api("scene/import", scene);
        open(validated);
        say("Imported project");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => upload(String(reader.result));
      reader.readAsDataURL(f);
    } catch (e) {
      say(String(e));
    }
  }
  function icon(
    title: string,
    Icon: typeof Undo2,
    action: () => void,
    disabled = false,
    on = false,
  ) {
    return (
      <button
        title={title}
        aria-label={title}
        key={title}
        disabled={disabled || !!job}
        className={on ? "active" : ""}
        onClick={action}
      >
        <Icon />
      </button>
    );
  }
  const select = (selected: string) => update({ selected });
  return (
    <div className={"workspace " + (panel ? "panel" : "")}>
      <header>
        <Brand />
        <input
          disabled={!!job}
          aria-label="Project name"
          maxLength={100}
          value={s.name}
          onChange={(e) => edit({ ...s, name: e.target.value })}
        />
        <div className="row">
          {icon("Undo", Undo2, () => undo(false), !past.length)}
          {icon("Redo", Redo2, () => undo(true), !future.length)}
          {icon("Projects", FolderOpen, projects)}
          {icon("Save", Save, () => save(s))}
          {icon("Import", Import, () => file.current?.click())}
          {icon("Export", Download, () => menu("Export"))}
          {icon("Settings", Settings, () => {
            configure(!settings);
            toggle(true);
          })}
          {icon("Inspector", PanelRight, () => toggle(!panel))}
        </div>
      </header>
      <input
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp,.json"
        ref={file}
        onChange={(e) => {
          read(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div className="tools">
        {Object.entries(tools).map(([key, Icon]) =>
          icon(
            key,
            Icon,
            () => {
              update({ mode: 0 });
              setTool(key);
            },
            false,
            tool === key,
          ),
        )}
        {icon("More parts", Plus, () => menu("More parts"))}
        {icon("Image upload", ImagePlus, () => file.current?.click())}
        {icon("Camera", Camera, () => menu("Camera"))}
        {icon("Snap", Grid2X2, () => grid(!snap), false, snap)}
      </div>
      <main>
        <div className="modes">
          {modes.map((m, i) => (
            <button
              disabled={!!job}
              key={m}
              className={i === mode ? "active" : ""}
              onClick={() =>
                i > 1 && !result ? compile(i) : update({ mode: i })
              }
            >
              {m}
            </button>
          ))}
        </div>
        {mode <= 1 || !result ? (
          <Drawing
            scene={job ? { ...s, ...progress } : s}
            change={job ? () => {} : edit}
            selected={selected}
            select={select}
            tool={tool}
            setTool={setTool}
            edges={mode === 1 ? (job ? edges : result?.edges || []) : []}
            snap={snap}
          />
        ) : (
          <Simulation result={result} fail={say} />
        )}
        {msg && (
          <motion.div
            key={msg}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            role="status"
            className="notice"
          >
            {job && <ScanLine />}
            {msg}
            {!job && (
              <button aria-label="Dismiss" onClick={() => say("")}>
                <X />
              </button>
            )}
          </motion.div>
        )}
      </main>
      {panel &&
        (job ? (
          <aside>
            <h4>Compiling</h4>
            <p>{msg}</p>
            {progress.preview && (
              <img src={progress.preview} alt="Cleaned sketch" />
            )}
            <p>
              {progress.parts?.length || 0} parts · {edges.length} connections
            </p>
          </aside>
        ) : (
          <Inspector settings={settings} refresh={() => compile()} />
        ))}
      <footer>
        {job ? (
          <button className="red" onClick={cancel}>
            Cancel compilation
          </button>
        ) : (
          <button className="red" onClick={() => compile()}>
            <Boxes /> Compile drawing
          </button>
        )}
        <label>
          Gravity{" "}
          <input
            disabled={!!job}
            aria-label="Gravity"
            type="number"
            step=".1"
            value={s.gravity}
            onChange={(e) => edit({ ...s, gravity: +e.target.value })}
          />{" "}
          m/s²
        </label>
        <a href="#examples">Examples ↗</a>
      </footer>
      {popup && (
        <div className="overlay" onClick={() => menu("")}>
          <div
            role="dialog"
            aria-label={popup}
            onClick={(e) => e.stopPropagation()}
          >
            <button style={{ float: "right" }} onClick={() => menu("")}>
              <X />
            </button>
            <h3>{popup}</h3>
            {popup === "More parts" ? (
              kinds.map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    update({ mode: 0 });
                    setTool(k);
                    menu("");
                    say("Place " + k + " on the grid");
                  }}
                >
                  {k}
                </button>
              ))
            ) : popup === "Projects" ? (
              <>
                <div className="row">
                  <button
                    onClick={() => {
                      open(fresh());
                      menu("");
                    }}
                  >
                    <Plus />
                    New
                  </button>
                  <button
                    onClick={() => {
                      const copy = { ...s, id: uid(), name: s.name + " copy" };
                      open(copy);
                      save(copy);
                      menu("");
                    }}
                  >
                    <Copy />
                    Duplicate
                  </button>
                </div>
                {recent.map((q) => (
                  <div className="row" key={q.id}>
                    <Diagram parts={q.parts} />
                    <button
                      onClick={() =>
                        api("projects/" + q.id)
                          .then(open)
                          .then(() => {
                            menu("");
                            say("Opened " + q.name);
                          })
                          .catch((e) => say(String(e)))
                      }
                    >
                      {q.name}
                    </button>
                    <button
                      aria-label="Delete"
                      onClick={() => {
                        if (confirm("Delete " + q.name + "?"))
                          api("projects/" + q.id, undefined, "DELETE").then(
                            projects,
                          );
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
              </>
            ) : popup === "Export" ? (
              <>
                {["json", "svg", "glb", "stl", "step", "png"].map((f) => (
                  <button
                    key={f}
                    disabled={
                      f === "step" &&
                      (!step ||
                        ["spring", "piston"].includes(
                          s.parts.find((p) => p.id === selected)?.kind || "",
                        ))
                    }
                    onClick={() => {
                      menu("");
                      output(f, s, selected, result).catch((e) =>
                        say(String(e)),
                      );
                    }}
                  >
                    {f.toUpperCase()}{" "}
                    {["stl", "step"].includes(f) ? "· selected part" : ""}
                  </button>
                ))}
                <p>
                  SVG from Sketch. PNG from the viewer. STEP requires
                  OpenCascade and an extruded profile. Export CSV from
                  Analytics.
                </p>
              </>
            ) : (
              <>
                <video autoPlay playsInline ref={video} />
                <button
                  onClick={() => {
                    const v = video.current!,
                      c = document.createElement("canvas");
                    if (!v.videoWidth) return;
                    c.width = v.videoWidth;
                    c.height = v.videoHeight;
                    c.getContext("2d")!.drawImage(v, 0, 0);
                    menu("");
                    upload(c.toDataURL("image/jpeg"));
                  }}
                >
                  Capture
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
