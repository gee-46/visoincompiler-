import { create } from "zustand";
import { example, fresh, check, type Scene, api, type Result } from "./scene";
type State = {
  scene: Scene;
  past: Scene[];
  future: Scene[];
  result?: Result;
  selected: string;
  mode: number;
  edit: (s: Scene) => void;
  undo: (redo: boolean) => void;
};
export const useStore = create<State>((set, get) => ({
  scene: fresh(),
  past: [],
  future: [],
  mode: 0,
  selected: "",
  edit(scene) {
    const { past, scene: old, mode } = get();
    set({
      scene,
      past: [...past.slice(-49), old],
      future: [],
      result: undefined,
      mode: Math.min(1, mode),
    });
  },
  undo(redo) {
    const { past, future, scene } = get(),
      next = redo ? future[0] : past.at(-1);
    if (next)
      set({
        scene: next,
        past: redo ? [...past, scene] : past.slice(0, -1),
        future: redo ? future.slice(1) : [scene, ...future],
        result: undefined,
        mode: 0,
        selected: "",
      });
  },
}));
export function open(scene: Scene) {
  check.parse(scene);
  useStore.setState({
    scene,
    past: [],
    future: [],
    result: undefined,
    mode: 0,
    selected:
      scene.parts.find((p) =>
        ["block", "circle", "gear", "piston"].includes(p.kind),
      )?.id ||
      scene.parts[0]?.id ||
      "",
  });
}
export function restore(path: string) {
  const target = path.split("/")[1];
  if (target && /^\d+$/.test(target) && Number(target) < 11)
    open(example(Number(target)));
  else if (target === "new") open(fresh());
  else
    try {
      open(JSON.parse(localStorage.vcProject));
    } catch {
      open(fresh());
    }
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function output(
  format: string,
  s: Scene,
  id: string,
  result?: Result,
) {
  let file: Blob;
  if (format === "json")
    file = new Blob([JSON.stringify(s, null, 2)], { type: "application/json" });
  else if (format === "svg") {
    const svg = document.querySelector("#sketch");
    if (!svg) throw Error("Open Sketch to export a diagram.");
    file = new Blob([new XMLSerializer().serializeToString(svg)], {
      type: "image/svg+xml",
    });
  } else if (format === "png") {
    const canvas = document.querySelector<HTMLCanvasElement>(".viewer canvas");
    if (!canvas) throw Error("Open the model first.");
    file = await (await fetch(canvas.toDataURL())).blob();
  } else {
    if (!result) throw Error("Compile the assembly before exporting.");
    if (format !== "glb" && !id) throw Error("Select a component.");
    file = await api(
      "export/" +
        format +
        (format === "glb" ? "" : "?part=" + encodeURIComponent(id)),
      s,
      "POST",
      true,
    );
  }
  download(file, s.name + "." + format);
}
export async function raster(s: Scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 520;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 800, 520);
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  for (const stroke of s.strokes) {
    ctx.beginPath();
    stroke.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.stroke();
  }
  return canvas.toDataURL();
}
