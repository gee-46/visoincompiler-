import { z } from "zod";
export const kinds = [
  "anchor",
  "joint",
  "circle",
  "block",
  "rod",
  "ground",
  "spring",
  "gear",
  "wheel",
  "pulley",
  "rope",
  "piston",
  "damper",
  "bearing",
  "force",
] as const;
export type Kind = (typeof kinds)[number];
export const line = (p: Part) =>
  ["rod", "ground", "spring", "rope", "damper", "force"].includes(p.kind);
export const length = (p: Part) =>
  line(p) ? Math.hypot(p.u - p.x, p.v - p.y) : 0;
export const center = (p: Part) =>
  line(p) ? [(p.x + p.u) / 2, (p.y + p.v) / 2] : [p.x, p.y];
export const angle = (p: Part) =>
  line(p) ? Math.atan2(p.v - p.y, p.u - p.x) : (p.angle * Math.PI) / 180;
export const uid = () => crypto.randomUUID();
export function part(
  kind: Kind,
  x: number,
  y: number,
  opts: Partial<Defaults> = {},
) {
  return {
    ...defaults,
    id: uid(),
    kind,
    x,
    y,
    r:
      (
        {
          anchor: 16,
          joint: 9,
          rod: 11,
          ground: 7,
          spring: 19,
          gear: 60,
          rope: 2,
          force: 3,
          damper: 8,
        } as Partial<Record<Kind, number>>
      )[kind] || 31,
    material: ["rod", "anchor", "rope", "ground", "spring"].includes(kind)
      ? "Steel"
      : "Enamel",
    mass: kind === "rod" ? 0.02 : 1,
    ...opts,
  };
}
const defaults = {
  u: 0,
  v: 0,
  r: 20,
  h: 54,
  depth: 16,
  name: "",
  material: "Steel",
  mass: 1,
  density: 7800,
  friction: 0.35,
  bounce: 0.2,
  k: 100,
  damping: 0.6,
  rest: 180,
  coils: 10,
  wire: 3,
  teeth: 20,
  module: 6,
  pressure: 20,
  backlash: 0.1,
  bore: 12,
  hub: 26,
  angle: 0,
  motor: 0,
  force: 0,
  torque: 0,
  joint: "pivot",
  review: "",
  corrected: false,
};
type Defaults = typeof defaults;
export type Part = ReturnType<typeof part>;
export type Point = [number, number];
export function fresh(name = "Untitled mechanism", parts: Part[] = []) {
  return {
    version: 1,
    id: uid(),
    name,
    parts,
    original: [] as Part[],
    image: "",
    preview: "",
    strokes: [] as Point[][],
    transform: [] as number[][],
    scale: 0.004,
    gravity: 9.81,
    quality: "Engineering",
  };
}
export type Scene = ReturnType<typeof fresh>;
export const check = z.object({
  version: z.literal(1),
  name: z.string(),
  id: z.string(),
  parts: z
    .array(
      z.object({
        id: z.string(),
        kind: z.enum(kinds),
        x: z.number(),
        y: z.number(),
        r: z.number(),
      }),
    )
    .max(60),
  scale: z.number().positive(),
  strokes: z.array(z.array(z.tuple([z.number(), z.number()]))),
});
export type Edge = {
  a: string;
  b: string;
  type: string;
  x: number;
  y: number;
  end?: number;
};
export type Result = {
  scene: Scene;
  edges: Edge[];
  warnings: string[];
  dof: number;
  assembly: {
    id: string;
    z: number;
    meshes: { vertices: number[]; indices: number[]; material: string }[];
  }[];
};
export async function api(
  path: string,
  s?: Scene,
  method = s ? "POST" : "GET",
  binary = false,
) {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: s ? JSON.stringify(s) : undefined,
  });
  if (!res.ok) {
    const msg = (await res.json()).detail;
    throw Error(
      typeof msg === "string"
        ? msg
        : msg?.[0]?.loc?.join(" ") + " " + msg?.[0]?.msg,
    );
  }
  return binary ? res.blob() : res.json();
}
const A = (x: number, y: number) => part("anchor", x, y);
const R = (x: number, y: number, u: number, v: number, motor = 0) =>
  part("rod", x, y, { u, v, motor });
const B = (x: number, y: number, mass = 1) =>
  part("block", x, y, { mass, r: 45 });
const S = (x: number, u: number) =>
  part("spring", x, 90, { u, v: 350, rest: 160 });
export const examples = [
  [
    "Simple pendulum",
    "See how length changes the period.",
    [A(310, 90), R(310, 90, 495, 369), part("circle", 495, 369, { r: 44 })],
  ],
  [
    "Double pendulum",
    "Two linked arms exchange energy.",
    [
      A(360, 65),
      R(360, 65, 506, 195),
      part("circle", 506, 195),
      R(506, 195, 334, 368),
      part("circle", 334, 368, { material: "Brass" }),
    ],
  ],
  [
    "Spring oscillator",
    "Compare damping with elastic restoring force.",
    [A(400, 90), S(400, 400), B(400, 350)],
  ],
  [
    "Piston and crank",
    "Convert rotary motion into linear travel.",
    [
      A(230, 265),
      R(230, 265, 282, 161, 1.6),
      R(282, 161, 580, 265),
      part("piston", 580, 265, { joint: "slider", r: 42, h: 83 }),
    ],
  ],
  [
    "Four-bar linkage",
    "A driven crank moves a pivoted rocker.",
    [
      A(215, 355),
      R(215, 355, 159, 255, 1.3),
      R(159, 255, 484, 135),
      R(484, 135, 565, 355),
      A(565, 355),
    ],
  ],
  [
    "Gear transmission",
    "A 20-tooth driver turns a 40-tooth gear.",
    [
      part("gear", 240, 260, { motor: 1, module: 8, r: 80 }),
      part("gear", 480, 260, {
        teeth: 40,
        module: 8,
        r: 160,
        material: "Brass",
      }),
    ],
  ],
  [
    "Lever and fulcrum",
    "Move the center support to change leverage.",
    [A(400, 240), R(170, 240, 630, 240), B(170, 240), B(630, 240, 1.35)],
  ],
  [
    "Pulley system",
    "Compare two hanging masses on an ideal pulley.",
    [
      part("pulley", 400, 135, { r: 95 }),
      part("rope", 305, 135, { u: 305, v: 320 }),
      part("rope", 495, 135, { u: 495, v: 320 }),
      B(305, 320, 1.05),
      B(495, 320),
    ],
  ],
  [
    "Inclined plane",
    "Vary friction on a sloping track.",
    [
      part("ground", 95, 150, { u: 710, v: 404 }),
      part("block", 210, 149, { angle: 22.44, friction: 0.15 }),
    ],
  ],
  [
    "Mechanical suspension",
    "Two springs share a damped load.",
    [
      A(340, 90),
      A(460, 90),
      S(340, 400),
      S(460, 400),
      part("block", 400, 350, { r: 90, mass: 3, damping: 2 }),
    ],
  ],
  [
    "Collision",
    "Watch a ball rebound from a fixed surface.",
    [
      part("circle", 395, 100, { bounce: 0.86 }),
      part("ground", 130, 428, { u: 670, v: 428 }),
    ],
  ],
] as const;
export function example(i: number) {
  const [title, , parts] = examples[i];
  return fresh(title, [...parts]);
}
