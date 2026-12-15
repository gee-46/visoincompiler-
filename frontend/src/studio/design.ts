import { z } from "zod";
import { uid, type Scene } from "../scene";
export const studios = [
  "Mechanical",
  "Automotive",
  "Interior",
  "Architecture",
  "Product",
  "Freeform",
] as const;
export type Studio = (typeof studios)[number];
export const descriptions = [
  "Design precise parts, tools and working mechanisms.",
  "Shape vehicles, customize components and explore automotive concepts.",
  "Create spaces, arrange furniture and find your style.",
  "Develop floor plans, buildings and exterior concepts.",
  "Turn product ideas into detailed three-dimensional concepts.",
  "Start with anything you can imagine.",
];
export const materials: Record<string, string> = {
  "Brushed aluminum": "#b7bdc1",
  "Stainless steel": "#90989f",
  Chrome: "#cdd3d8",
  Brass: "#ca983e",
  Copper: "#b96b46",
  Titanium: "#787c83",
  "Black steel": "#262a30",
  "Painted metal": "#cc391e",
  Oak: "#c99a67",
  Walnut: "#754634",
  Pine: "#ebcd97",
  Teak: "#b47742",
  Ash: "#d8bd96",
  Mahogany: "#74362b",
  Cotton: "#efe6d2",
  Linen: "#d7c8b4",
  Velvet: "#41746b",
  Leather: "#8c4831",
  Suede: "#b88960",
  Glass: "#a8c6cc",
  "Frosted glass": "#d6e4dc",
  Marble: "#e9e2d8",
  Concrete: "#a8a7a0",
  Ceramic: "#f7f1e6",
  Rubber: "#242427",
  Plastic: "#d36236",
  "Carbon fiber": "#34343a",
  "Automotive paint": "#b42414",
  "Wall paint": "#e8dccc",
};
export const units = {
  mm: 1000,
  cm: 100,
  m: 1,
  in: 1 / 0.0254,
  ft: 1 / 0.3048,
};
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const value = z.number().min(-10000).max(10000);
const size = z.number().min(0.00001).max(1000);
const color = z.string().regex(/^#[\da-f]{6}$/i);
const fraction = z.number().min(0).max(1);
export const kinds = [
  "Bolt",
  "Nut",
  "Socket screw",
  "Threaded rod",
  "Washer",
  "Pin",
  "Bearing",
  "Shaft",
  "Bushing",
  "Gear",
  "Pulley",
  "Spring",
  "Hinge",
  "Bracket",
  "Connecting rod",
  "Piston",
  "Flywheel",
  "Screwdriver",
  "Spanner",
  "Clamp",
  "Support",
  "Car",
  "Motorcycle",
  "Bed",
  "Bedside table",
  "Wardrobe",
  "Desk",
  "Chair",
  "Bookshelf",
  "Mirror",
  "Television",
  "Rug",
  "Curtains",
  "Plant",
  "Lamp",
  "Sofa",
  "Armchair",
  "Table",
  "Cabinet",
  "Art",
  "Fridge",
  "Island",
  "Sink",
  "Shelf",
  "Stove",
  "Bathtub",
  "Toilet",
  "Room",
  "Wall",
  "Window",
  "Door",
  "Stairs",
  "Roof",
  "Balcony",
  "Tree",
  "Driveway",
  "Headphones",
  "Speaker",
  "Camera",
  "Bottle",
  "Watch",
  "Enclosure",
  "Sculpture",
  "Extrusion",
  "Revolve",
  "Sweep",
  "Box",
  "Sphere",
  "Imported",
] as const;
export type Kind = (typeof kinds)[number];
const point = z.tuple([value, value]);
const vec = z.tuple([value, value, value]);
const record = z.record(z.string().regex(/^[a-zA-Z][\w ]{0,40}$/), value);
export const nodeSchema = z.object({
  id,
  kind: z.enum(kinds),
  name: z.string().max(100),
  x: value,
  y: value,
  z: value,
  rotation: value,
  tilt: value,
  roll: value,
  w: size,
  h: size,
  d: size,
  material: z.string().refine((m) => Object.hasOwn(materials, m)),
  color,
  rough: fraction,
  metal: fraction,
  opacity: fraction,
  coat: fraction,
  glow: z.number().min(0).max(10),
  texture: z.number().min(0.1).max(100),
  params: record,
  slots: z.record(z.string(), color),
  path: z.array(point).max(1024),
  mesh: z.string().max(11000000).optional(),
  group: id.optional(),
  support: id.optional(),
  mate: id.optional(),
  locked: z.boolean(),
  hidden: z.boolean(),
  mirror: z.boolean(),
  linked: id.optional(),
  note: z.string().max(500),
});
export type Item = z.infer<typeof nodeSchema>;
export const designSchema = z.object({
  version: z.literal(2),
  id,
  name: z.string().min(1).max(100),
  studio: z.enum(studios),
  unit: z.enum(["mm", "cm", "m", "in", "ft"]),
  objects: z.array(nodeSchema).max(200),
  intent: z.enum(["Concept", "Dimensioned"]),
  quality: z.enum(["Draft", "Standard", "Fine"]),
  environment: z.string(),
  grid: size,
  history: z.array(z.string().max(800)).max(100),
  bookmarks: z.array(z.object({ eye: vec, target: vec })).max(20),
  references: z.record(z.string(), z.string().max(8000000)),
  legacy: z.string().optional(),
});
export type Design = z.infer<typeof designSchema>;
export function validate(scene: Design) {
  const s = designSchema.parse(scene),
    ids = new Set(s.objects.map((o) => o.id));
  if (ids.size !== s.objects.length) throw Error("Duplicate object ID.");
  for (const o of s.objects) {
    const p = o.params;
    const range = (key: string, lo: number, hi: number) => {
      if (!Number.isFinite(p[key]) || p[key] < lo || p[key] > hi)
        throw Error(
          o.name + " • " + key + " must be between " + lo + " and " + hi,
        );
    };
    if (fasteners.includes(o.kind)) {
      if (o.mate && o.kind === "Nut") {
        const bolt = s.objects.find((a) => a.id === o.mate);
        if (
          !bolt ||
          !["Bolt", "Socket screw", "Threaded rod"].includes(bolt.kind)
        )
          throw Error("Choose a compatible bolt or detach the nut.");
        const offset = Math.min(
          bolt.h * 0.16,
          Math.min(bolt.h, bolt.params.thread) - o.h,
        );
        if (offset < 0)
          throw Error(
            "Nut exceeds threaded length. Extend the thread or reduce nut height.",
          );
        const ax = (bolt.tilt * Math.PI) / 180,
          ay = (bolt.rotation * Math.PI) / 180,
          az = (bolt.roll * Math.PI) / 180;
        const delta = {
          x:
            bolt.x +
            offset *
              (-Math.cos(ay) * Math.sin(az) +
                Math.sin(ay) * Math.sin(ax) * Math.cos(az)),
          y: bolt.y + offset * Math.cos(ax) * Math.cos(az),
          z:
            bolt.z +
            offset *
              (Math.sin(ay) * Math.sin(az) +
                Math.cos(ay) * Math.sin(ax) * Math.cos(az)),
          w: bolt.w,
          d: bolt.w,
          rotation: bolt.rotation,
          tilt: bolt.tilt,
          roll: bolt.roll,
        };
        if (
          o.locked &&
          Object.entries(delta).some(
            ([k, v]) => Math.abs(Number(o[k as keyof Item]) - v) > 1e-6,
          )
        )
          throw Error("Unlock the nut before moving its bolt.");
        Object.assign(o, delta);
        Object.assign(p, {
          pitch: bolt.params.pitch,
          phase: offset,
          detail: bolt.params.detail,
        });
      }
      range("clearance", 0, o.w * 0.25);
      range("chamfer", 0, o.w * 0.25);
      range("thread", 0, 1000);
      range("detail", 0, 1);
      range("head", 1.18 * o.w, 1000);
      if (p.head <= o.w + 2 * (p.clearance + p.chamfer))
        throw Error("Head width must allow clearance and chamfer.");
    }
    if (o.kind === "Room") {
      range("door", 0, o.w - 0.45);
      range("thickness", 0.02, 0.9);
      range("window", 0, o.w - 0.45);
    }
    if (o.kind === "Car") {
      range("spokes", 3, 24);
      range("glass", 0, 1);
      range("door", 0, 85);
      range("track", 0.15, o.d);
      range("ride", 0, o.h * 0.4);
      range("roof", 0.1, o.h * 0.68);
      range("nose", 0, 2);
      range("wheelbase", 0.1, o.w);
      range("wheel", 0.1, o.h);
    }
    if (o.kind === "Gear") range("teeth", 8, 100);
    if (o.kind === "Spring") range("turns", 1, 22);
    if (
      ["Washer", "Gear", "Bushing", "Bearing", "Pulley", "Flywheel"].includes(
        o.kind,
      )
    )
      range(
        "bore",
        0.00001,
        o.w * (o.kind === "Gear" || o.kind === "Flywheel" ? 0.44 : 0.72),
      );

    for (const target of [o.support, o.mate])
      if (target && (!ids.has(target) || o.id === target))
        throw Error("Missing or invalid attachment for " + o.name);
    if (
      fasteners.includes(o.kind) &&
      (!(o.params.pitch > 0) ||
        o.params.pitch > o.w * 0.6 ||
        o.h / o.params.pitch > 220 ||
        o.params.clearance < 0 ||
        o.params.clearance > o.w * 0.25 ||
        o.params.head < o.w * 1.18)
    )
      throw Error(
        "Check head width, clearance and pitch. Use at most 220 turns.",
      );
    if (o.kind === "Room" && (o.w < 1.5 || o.d < 1.5 || o.h < 2))
      throw Error("Room must be at least 1.5 × 1.5 × 2 m.");
    if (
      o.kind === "Car" &&
      (o.params.wheelbase + o.params.wheel > o.w ||
        o.params.wheelbase < o.w * 0.3 ||
        o.params.wheel < 0.1 ||
        o.params.roof < 0.1)
    )
      throw Error(
        "Fit both wheels inside the car length and use a positive roof height.",
      );
    if (o.kind === "Imported" && !o.mesh) throw Error("Missing model data.");
  }
  return s;
}
export const fasteners: Kind[] = [
  "Bolt",
  "Socket screw",
  "Nut",
  "Threaded rod",
];
export const groups: Record<Studio, readonly Kind[]> = {
  Mechanical: kinds.slice(0, 21),
  Automotive: ["Car", "Motorcycle"],
  Interior: kinds.slice(23, 50),
  Architecture: [
    "Room",
    "Wall",
    "Door",
    "Window",
    "Stairs",
    "Roof",
    "Balcony",
    "Tree",
    "Driveway",
  ],
  Product: [
    "Headphones",
    "Speaker",
    "Camera",
    "Lamp",
    "Bottle",
    "Watch",
    "Enclosure",
    "Table",
    "Chair",
  ],
  Freeform: ["Sculpture", "Box", "Sphere", "Bottle"],
};
export const roomTypes = [
  "Bedroom",
  "Living room",
  "Kitchen",
  "Bathroom",
  "Dining room",
  "Home office",
  "Gaming room",
  "Studio apartment",
  "Classroom",
  "Retail space",
  "Custom room",
];
export const vehicles = [
  "Sports car",
  "Hatchback",
  "Sedan",
  "SUV",
  "Supercar",
  "Pickup truck",
  "Van",
  "Motorcycle",
  "Electric vehicle",
  "Custom concept",
];
export const styles: Record<string, string[]> = {
  Scandinavian: ["#efe8d9", "#c1996c", "#71867b"],
  Japandi: ["#e6d7bd", "#744931", "#9f9272"],
  Minimalist: ["#f9f9f4", "#d3cfc8", "#525858"],
  Japanese: ["#e4d3b6", "#805e3f", "#5c6042"],
  "Modern luxury": ["#f0e7db", "#574338", "#b78d43"],
  Industrial: ["#b5aca3", "#46372e", "#35383a"],
  Retro: ["#eac98f", "#955333", "#c5512a"],
  Classical: ["#efddc0", "#694234", "#927355"],
  Contemporary: ["#dddeda", "#885c43", "#476070"],
  Bohemian: ["#efcbad", "#af7434", "#a24023"],
};
const spec: Partial<Record<Kind, [number, number, number, string]>> = {
  Bed: [1.6, 0.95, 2, "Linen"],
  "Bedside table": [0.46, 0.5, 0.42, "Oak"],
  Wardrobe: [1.6, 2.12, 0.58, "Oak"],
  Desk: [1.24, 0.75, 0.58, "Walnut"],
  Chair: [0.48, 0.9, 0.5, "Velvet"],
  Bookshelf: [0.84, 1.8, 0.3, "Oak"],
  Rug: [2, 0.012, 2.8, "Cotton"],
  Lamp: [0.27, 0.42, 0.27, "Brass"],
  Plant: [0.35, 0.72, 0.35, "Ceramic"],
  Table: [1.4, 0.76, 0.85, "Oak"],
  Sofa: [2.2, 0.96, 0.94, "Velvet"],
  Armchair: [0.85, 0.92, 0.84, "Leather"],
  Room: [4, 2.8, 5, "Wall paint"],
  Wall: [3, 2.8, 0.12, "Wall paint"],
  Door: [0.9, 2.1, 0.08, "Walnut"],
  Window: [1.5, 1.25, 0.08, "Glass"],
  Car: [4.4, 1.32, 1.9, "Automotive paint"],
  Motorcycle: [2.1, 1.18, 0.74, "Automotive paint"],
  Bottle: [0.085, 0.26, 0.085, "Glass"],
  Camera: [0.14, 0.1, 0.12, "Black steel"],
  Headphones: [0.21, 0.235, 0.09, "Leather"],
  Speaker: [0.24, 0.38, 0.24, "Walnut"],
  Watch: [0.05, 0.015, 0.2, "Leather"],
  Enclosure: [0.2, 0.09, 0.14, "Brushed aluminum"],
  Stairs: [1, 2.8, 3, "Oak"],
  Roof: [4.4, 1.4, 5.4, "Black steel"],
  Balcony: [3, 1, 1.2, "Concrete"],
  Tree: [1.4, 3.3, 1.4, "Oak"],
  Driveway: [3, 0.04, 5, "Concrete"],
  Fridge: [0.9, 2, 0.7, "Brushed aluminum"],
  Island: [2, 0.93, 1, "Marble"],
  Television: [1.25, 0.78, 0.08, "Rubber"],
  Mirror: [0.75, 1, 0.045, "Chrome"],
  Art: [0.84, 0.72, 0.04, "Oak"],
  Curtains: [1.8, 2.2, 0.08, "Linen"],
  Bathtub: [1.7, 0.62, 0.9, "Ceramic"],
  Toilet: [0.5, 0.8, 0.7, "Ceramic"],
  Shelf: [1.2, 0.08, 0.3, "Pine"],
  Sink: [0.8, 0.9, 0.6, "Ceramic"],
  Stove: [0.75, 0.9, 0.65, "Black steel"],
};
export function finish(material: string, color = materials[material]) {
  const metal =
      Object.keys(materials).indexOf(material) < 8 ||
      material === "Automotive paint",
    glass = material.toLowerCase().includes("glass");
  return {
    material,
    color,
    metal: metal ? 0.8 : 0,
    rough: material === "Chrome" ? 0.1 : metal ? 0.27 : glass ? 0.16 : 0.67,
    opacity: glass ? 0.45 : 1,
    coat: material === "Automotive paint" ? 1 : 0.05,
    texture: 1,
    glow: 0,
  };
}
export function item(kind: Kind, extra: Partial<Item> = {}): Item {
  const mech = groups.Mechanical.includes(kind);
  let [w, h, d, m] =
    spec[kind] ||
    (mech
      ? ([0.04, 0.018, 0.04, "Brushed aluminum"] as const)
      : ([0.7, 0.85, 0.6, "Oak"] as const));
  let params: Record<string, number> = {};
  if (fasteners.includes(kind)) {
    w = d = 0.01;
    h = kind === "Nut" ? 0.008 : 0.05;
    params = {
      pitch: 0.0015,
      head: 0.017,
      clearance: 0.00018,
      thread: 0.04,
      chamfer: 0.00045,
      detail: 1,
    };
  } else if (kind === "Car")
    params = {
      wheel: 0.69,
      wheelbase: 2.7,
      roof: 0.47,
      ride: 0.16,
      track: 1.6,
      spokes: 5,
      door: 0,
      spin: 0,
      glass: 0.58,
      nose: 0,
      retro: 0,
    };
  else if (kind === "Room")
    params = { thickness: 0.12, door: 0.9, window: 1.6, ceiling: 0 };
  else if (mech) {
    params = { teeth: 24, bore: 0.012, turns: 10 };
    if (
      [
        "Screwdriver",
        "Spanner",
        "Shaft",
        "Pin",
        "Connecting rod",
        "Spring",
      ].includes(kind)
    ) {
      w = d = 0.024;
      h = 0.14;
    }
  } else params = { round: 0.025 };
  return {
    id: uid(),
    kind,
    name: kind,
    x: 0,
    y: 0,
    z: 0,
    rotation: 0,
    tilt: 0,
    roll: 0,
    w,
    h,
    d,
    ...finish(m),
    params,
    slots: {},
    path: [],
    locked: false,
    hidden: false,
    mirror: false,
    note: "",
    ...extra,
  };
}
export function base(studio: Studio, name = studio + " design"): Design {
  const mm = studio === "Mechanical" || studio === "Product";
  return {
    version: 2,
    id: uid(),
    studio,
    name,
    unit: mm ? "mm" : "m",
    grid: mm ? 0.001 : 0.05,
    objects: [],
    intent: studio === "Mechanical" ? "Dimensioned" : "Concept",
    quality: "Standard",
    environment: "Warm studio",
    history: [],
    references: {},
    bookmarks: [],
  };
}
export function migrate(old: Scene) {
  const s = base("Mechanical", old.name);
  s.id = old.id;
  s.legacy = JSON.stringify(old);
  s.objects = old.parts.map((p) => {
    const line = [
      "rod",
      "spring",
      "ground",
      "rope",
      "damper",
      "force",
    ].includes(p.kind);
    const kind: Kind =
      (
        {
          gear: "Gear",
          spring: "Spring",
          pulley: "Pulley",
          rod: "Connecting rod",
          piston: "Piston",
          bearing: "Bearing",
          block: "Box",
          wheel: "Flywheel",
        } as Record<string, Kind>
      )[p.kind] || "Pin";
    return item(kind, {
      id: p.id,
      name: p.name || p.kind,
      x: ((line ? (p.x + p.u) / 2 : p.x) - 400) * old.scale,
      y: 0,
      z: ((line ? (p.y + p.v) / 2 : p.y) - 260) * old.scale,
      w: p.r * 2 * old.scale,
      h: (line ? Math.hypot(p.u - p.x, p.v - p.y) : p.depth) * old.scale,
      d: p.r * 2 * old.scale,
      tilt: line ? 90 : 0,
      rotation: line ? (Math.atan2(p.u - p.x, p.v - p.y) * 180) / Math.PI : 0,
      note: "Approximate v1 preview. Open Mechanics for original constraints and motion.",
    });
  });
  return validate(s);
}
export function mate(bolt: Item) {
  return item("Nut", {
    x: bolt.x,
    y: bolt.y + bolt.h * 0.16,
    z: bolt.z,
    w: bolt.w,
    h: bolt.w * 0.8,
    d: bolt.w,
    params: { ...bolt.params, phase: bolt.h * 0.16 },
    mate: bolt.id,
    rotation: bolt.rotation,
    ...finish("Brass"),
  });
}
export function assetCopy(o: Item) {
  const copy = structuredClone(o);
  return {
    ...copy,
    id: uid(),
    group: undefined,
    mate: undefined,
    support: undefined,
    x: 0,
    y: 0,
    z: 0,
    locked: false,
    hidden: false,
  };
}
export async function request<T>(
  path: string,
  data?: unknown,
  method = data ? "POST" : "GET",
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch("/api/studio/" + path, {
    method,
    body: data ? JSON.stringify(data) : undefined,
    headers: { "Content-Type": "application/json" },
    signal,
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw Error(
      typeof d.detail === "string"
        ? d.detail
        : "Studio request failed • " + res.status,
    );
  }
  return res.json();
}
