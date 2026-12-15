import * as T from "three";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { decode, imported, build, pose } from "./geometry";
import {
  item,
  validate,
  migrate,
  type Design,
  type Item,
  type Kind,
  fasteners,
} from "./design";
import { download } from "../store";
import { check } from "../scene";
export type Dot = [number, number];
export function fromStroke(
  kind: Kind,
  points: Dot[],
  width: number,
  view = "Front",
) {
  if (points.length < 3) throw Error("Draw a continuous outline first.");
  const xs = points.map((t) => t[0]),
    ys = points.map((t) => t[1]),
    x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  if (w < 2 || h < 2 || !Number.isFinite(w + h) || width <= 0)
    throw Error("Use a wider outline with visible height.");
  const obj = item(kind);
  const ratio = width / w;
  obj.w = width;
  if (kind === "Room" || view === "Top") {
    obj.d = h * ratio;
    if (kind === "Room") {
      obj.params.door = 0;
      obj.params.window = 0;
    }
  } else {
    obj.h = h * ratio;
    obj.d =
      kind === "Table"
        ? width * 0.56
        : kind === "Car"
          ? width * 0.43
          : width * 0.23;
  }
  if (kind === "Car") {
    obj.params.wheelbase = width * 0.61;
    obj.params.wheel = width * 0.15;
    obj.params.track = obj.d * 0.85;
    obj.params.roof = obj.h * 0.36;
    obj.params.ride = obj.h * 0.12;
  }
  if (["Room", "Extrusion", "Sweep", "Revolve", "Car"].includes(kind))
    obj.path = points
      .filter((_, i) => i % Math.ceil(points.length / 500) === 0)
      .map(([a, b]) => [(a - x) / w - 0.5, (b - y) / h - 0.5]);
  obj.note =
    view +
    " profile • width supplied, aspect ratio measured. Other dimensions and details inferred. Check before use.";
  return obj;
}
export function fileURL(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const f = new FileReader();
    f.onload = () => resolve(String(f.result));
    f.onerror = reject;
    f.readAsDataURL(file);
  });
}
export async function outline(src: string): Promise<Dot[]> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas"),
    scale = Math.min(1, 900 / Math.max(image.width, image.height));
  const w = (canvas.width = Math.round(image.width * scale)),
    h = (canvas.height = Math.round(image.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(image, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const top: Dot[] = [],
    bottom: Dot[] = [];
  for (let x = 0; x < w; x++) {
    let lo = h,
      hi = -1;
    for (let y = 0; y < h; y++) {
      const j = (y * w + x) * 4;
      if (data[j] + data[j + 1] + data[j + 2] < 520) {
        lo = Math.min(y, lo);
        hi = Math.max(y, hi);
      }
    }
    if (hi >= 0) {
      top.push([x, lo]);
      bottom.push([x, hi]);
    }
  }
  if (
    top.length < 5 ||
    (top.length > 0.97 * w && top.filter(([, y]) => y < 2).length > w * 0.7)
  )
    throw Error(
      "No isolated silhouette. Use dark outlines on a clean white background.",
    );
  return [...top, ...bottom.reverse()];
}
async function binary(group: T.Object3D) {
  return (await new GLTFExporter().parseAsync(group, {
    binary: true,
    onlyVisible: true,
  })) as ArrayBuffer;
}
export async function loadModels(s: Design) {
  for (const o of s.objects)
    if (o.mesh && !imported.has(o.mesh))
      imported.set(o.mesh, await decode(o.mesh));
  return s;
}
export async function readModel(file: File, unit: number) {
  if (file.size > 10000000) throw Error("Maximum import size is 10 MB.");
  const ext = file.name.split(".").pop()?.toLowerCase(),
    root = new T.Group();
  if (ext === "glb" || ext === "gltf") {
    const buffer = await file.arrayBuffer();
    const { GLTFLoader } =
      await import("three/examples/jsm/loaders/GLTFLoader.js");
    const loader = new GLTFLoader(
      new T.LoadingManager().setURLModifier((u) => {
        if (!/^(blob:|data:)/.test(u))
          throw Error("Only embedded glTF files are supported.");
        return u;
      }),
    );
    root.add((await loader.parseAsync(buffer, "")).scene);
    unit = 1;
  } else if (ext === "obj") root.add(new OBJLoader().parse(await file.text()));
  else if (ext === "stl")
    root.add(
      new T.Mesh(
        new STLLoader().parse(await file.arrayBuffer()),
        new T.MeshStandardMaterial(),
      ),
    );
  else if (ext === "svg") {
    const paths = new SVGLoader().parse(await file.text()).paths;
    for (const path of paths)
      for (const shape of SVGLoader.createShapes(path)) {
        const part = new T.Mesh(
          new T.ExtrudeGeometry(shape, { depth: 5, bevelEnabled: false }),
          new T.MeshStandardMaterial({ color: path.color }),
        );
        part.rotation.x = Math.PI;
        root.add(part);
      }
  } else throw Error("Choose an embedded GLB, glTF, OBJ, STL or filled SVG.");
  const dims = new T.Box3().setFromObject(root).getSize(new T.Vector3());
  if (!dims.length()) throw Error("No visible mesh found.");
  const url = await fileURL(new Blob([await binary(root)]));
  imported.set(url, root);
  return item("Imported", {
    name: file.name,
    mesh: url,
    w: Math.max(0.0001, dims.x / unit),
    h: Math.max(0.0001, dims.y / unit),
    d: Math.max(0.0001, dims.z / unit),
    note: "Mesh asset • edit overall size or apply a uniform finish.",
  });
}
export async function readDesign(file: File) {
  const doc = JSON.parse(await file.text());
  if (doc.version === 1) {
    check.parse(doc);
    return migrate(doc);
  }
  return loadModels(validate(doc));
}
export function dispose(root: T.Object3D) {
  root.traverse((m) => {
    if (m instanceof T.Mesh) {
      m.geometry.dispose();
      for (const a of [m.material].flat()) {
        if (a.map?.isDataTexture) a.map.dispose();
        a.dispose();
      }
    }
  });
}
export async function exportFile(s: Design, format: string, selected?: Item) {
  const name = s.name + "." + format;
  if (format === "json")
    return download(new Blob([JSON.stringify(s, null, 2)]), name);
  if (format === "svg") {
    const paths = s.objects
      .filter((o) => !o.hidden)
      .map(
        (o) =>
          `<rect width="${o.w}" height="${o.d}" x="${-o.w / 2}" y="${-o.d / 2}" fill="${o.color}" stroke="#33251b" stroke-width="0.003" transform="translate(${o.x} ${o.z}) rotate(${-o.rotation})"/>`,
      );
    const a = Math.max(
      0.01,
      ...s.objects.map(
        (o) =>
          Math.max(Math.abs(o.x), Math.abs(o.z)) + Math.hypot(o.w, o.d) / 2,
      ),
    );
    return download(
      new Blob(
        [
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-a} ${-a} ${a * 2} ${a * 2}">${paths.join("")}</svg>`,
        ],
        { type: "image/svg+xml" },
      ),
      name,
    );
  }
  const group = new T.Group();
  try {
    const nodes =
      format === "stl" && selected
        ? [selected]
        : s.objects.filter((o) => !o.hidden);
    if (!nodes.length) throw Error("Add a visible object first.");
    for (const o of nodes) {
      const m = build(o, s.quality === "Fine");
      pose(m, o);
      group.add(m);
    }
    if (format === "stl") group.scale.setScalar(1000);
    group.updateMatrixWorld(true);
    if (format === "glb") download(new Blob([await binary(group)]), name);
    if (format === "obj")
      download(new Blob([new OBJExporter().parse(group)]), name);
    if (format === "stl") {
      const data = new STLExporter().parse(group, { binary: true });
      download(new Blob([data.buffer as ArrayBuffer]), name);
    }
  } finally {
    dispose(group);
  }
}
