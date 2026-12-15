import * as T from "three";
import type { Tools } from "./geometry";
import type { Item } from "./design";
const pi = Math.PI;
export function automobile(o: Item, { mesh, cyl, box, ring, ball }: Tools) {
  const { w, h, d, params: p } = o,
    R = (p.wheel || 0.61) / 2,
    moto = o.kind === "Motorcycle",
    span = p.wheelbase || 1.38,
    track = p.track || 0;
  const rubber = "#1e2021",
    alloy = "#b4b7bc",
    glass = "#42596a";
  for (const end of [-1, 1])
    for (const side of moto ? [0] : [-1, 1]) {
      const x = (end * span) / 2,
        z = (side * track) / 2;
      const tire = ring(x, R, z, R * 0.79, R * 0.21, "Tire", rubber);
      tire.scale.z = 1.62;
      for (const sign of [-1, 1]) {
        const front = z + sign * R * 0.295;
        ring(x, R, front, R * 0.59, 0.018, "Rims", alloy);
        cyl(x, R, front, 0.088, 0.08, "Hub", rubber).rotation.x = pi / 2;
        const n = Math.min(24, Math.max(3, Math.round(p.spokes || 7)));
        for (let j = 0; j < n; j++) {
          const a = (j * 2 * pi) / n + ((p.spin || 0) * pi) / 180;
          const m = box(
            x + Math.sin(a) * R * 0.32,
            R + Math.cos(a) * R * 0.32,
            front,
            0.042,
            R * 0.54,
            0.024,
            "Spokes",
            alloy,
            0.006,
          );
          m.rotation.z = -a;
        }
      }
    }
  if (moto) {
    box(-0.33, 0.7, 0, 0.72, 0.15, 0.38, "Seat", rubber, 0.065);
    ball(0.15, 0.72, 0, 0.3, 0.2, 0.22);
    for (const sign of [-1, 1]) {
      const fork = cyl(0.55, 0.65, sign * 0.13, 0.032, 0.97, "Fork", alloy);
      fork.rotation.z = 0.32;
      box(
        -0.32,
        0.38,
        sign * 0.12,
        0.75,
        0.09,
        0.06,
        "Swingarm",
        alloy,
      ).rotation.z = 0.16;
      cyl(-0.25, 0.26, sign * 0.27, 0.065, 0.73, "Exhaust", alloy).rotation.z =
        pi / 2 + 0.14;
    }
    cyl(0, 0.42, 0, 0.24, 0.4, "Engine", rubber).rotation.x = pi / 2;
    cyl(0.4, 1.1, 0, 0.024, 0.72, "Bar", rubber).rotation.x = pi / 2;
    ball(0.56, 0.92, 0, 0.11, 0.12, 0.12, "Light", "#ffe9bf");
    return;
  }
  const base = h - p.roof,
    hood = p.ride + 0.19,
    shape = p.shape;
  // Closed cross sections sampled along the longitudinal axis.
  function loft(sections: number[][], slot: string, color?: string) {
    const verts: number[] = [],
      indices: number[] = [];
    for (const [x, b, top, half, ratio] of sections) {
      const points = [
        [-0.94, 0],
        [0.94, 0],
        [1, 0.32],
        [0.998, 0.76],
        [ratio, 0.965],
        [0, 1],
        [-ratio, 0.965],
        [-0.998, 0.76],
        [-1, 0.32],
      ];
      points.forEach(([s, t]) => verts.push(x, b + (top - b) * t, s * half));
    }
    const n = 9,
      last = (sections.length - 1) * n;
    for (let i = 0; i < last; i++) {
      const j = i % n === n - 1 ? i - n + 1 : i + 1;
      indices.push(i, j, i + n, j, j + n, i + n);
    }
    for (let i = 1; i < n - 1; i++)
      indices.push(0, i + 1, i, last, last + i, last + i + 1);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    mesh(g, 0, 0, 0, slot, color);
  }
  const sideProfile = (x: number) => {
    const pts = o.path.filter(([a]) => Math.abs(a - x) < 0.05);
    return pts.length
      ? Math.max(0.26 * h, ...pts.map(([, b]) => (0.5 - b) * h))
      : undefined;
  };
  const sections: number[][] = [];
  for (let j = 0; j <= 52; j++) {
    const u = j / 52 - 0.5,
      x = w * u,
      t = Math.abs(u) * 2;
    const arch = Math.abs(Math.abs(x) - span / 2);
    const bottom =
      arch < R * 1.09 ? R + Math.sqrt((R * 1.09) ** 2 - arch ** 2) : p.ride;
    const top =
      sideProfile(u) ??
      base + 0.065 - 0.24 * t ** 4 + (u > 0 ? p.nose * 0.06 : 0);
    sections.push([
      x,
      bottom,
      Math.max(bottom + 0.045, top),
      d * (0.5 - 0.066 * t ** 6),
      0.86,
    ]);
  }
  loft(sections, "Body");
  const rear = shape === 5 ? -0.1 : shape === 6 || shape === 1 ? -0.45 : -0.35,
    front = shape === 6 ? 0.4 : 0.275;
  const roofRear = rear + ([1, 3, 6].includes(shape) || p.retro ? 0.05 : 0.15),
    roofFront = front - (p.retro ? 0.075 : 0.155);
  if (!o.path.length) {
    loft(
      [
        [w * rear, base - 0.02, base + 0.1, d * 0.434, 0.86],
        [w * roofRear, base - 0.02, h, d * 0.43, 0.83],
        [w * roofFront, base - 0.02, h, d * 0.43, 0.83],
        [w * front, base - 0.02, base + 0.1, d * 0.434, 0.86],
      ],
      "Glass",
      glass,
    );
    box(
      ((roofRear + roofFront) * w) / 2,
      h,
      0,
      (roofFront - roofRear) * w + 0.08,
      0.064,
      d * 0.72,
      "Roof",
      undefined,
      0.03,
    );
  }
  for (const sign of [-1, 1]) {
    const angle = (sign * p.door * pi) / 180,
      L = span * 0.53;
    const panel = box(
      0.13 * w - (L * Math.cos(angle)) / 2,
      (base + p.ride) / 2,
      sign * d * 0.495 + (Math.sin(angle) * L) / 2,
      L,
      base - p.ride - 0.045,
      0.035,
      "Doors",
      undefined,
      0.017,
    );
    panel.rotation.y = angle;
    if (!o.path.length) {
      box(
        w * roofFront,
        base + p.roof * 0.5,
        sign * d * 0.414,
        0.05,
        p.roof * 0.87,
        0.055,
        "Pillar",
        rubber,
      );
      box(
        -0.09 * w,
        base + p.roof * 0.5,
        sign * d * 0.426,
        0.055,
        p.roof * 0.92,
        0.04,
        "Pillar",
        rubber,
      );
      box(
        0.15 * w,
        base + 0.08,
        sign * d * 0.55,
        0.22,
        0.105,
        0.21,
        "Mirrors",
        undefined,
        0.05,
      );
    }
    box(
      w * 0.5,
      hood + 0.14,
      sign * d * 0.28,
      0.096,
      p.nose === 2 ? 0.17 : 0.104,
      0.435,
      "Housing",
      rubber,
      0.038,
    );
    box(
      w * 0.512,
      hood + 0.15,
      sign * d * 0.28,
      0.026,
      p.nose === 2 ? 0.115 : 0.046,
      0.38,
      "Light",
      "#fff7cc",
      0.014,
    );
    box(
      w * 0.512,
      hood + 0.105,
      sign * d * 0.36,
      0.024,
      0.022,
      0.073,
      "Signal",
      "#ffa823",
    );
    box(
      0.496 * w,
      hood - 0.028,
      sign * d * 0.29,
      0.105,
      0.082,
      0.34,
      "Vent",
      rubber,
      0.03,
    );
    box(
      -w * 0.5,
      base - 0.21,
      sign * d * 0.29,
      0.06,
      0.108,
      0.37,
      "Tail",
      "#af140b",
      0.042,
    );
    box(
      -0.18,
      base - 0.1,
      sign * d * 0.215,
      0.45,
      0.65,
      0.5,
      "Seats",
      "#703f29",
      0.11,
    );
    box(
      sign * w * 0.486,
      p.ride + 0.075,
      0,
      0.14,
      0.16,
      d * 0.84,
      "Bumpers",
      rubber,
      0.06,
    );
  }
  box(
    0.502 * w,
    hood,
    0,
    0.041,
    0.22,
    p.nose === 1 ? 0.98 : 0.67,
    "Grille base",
    rubber,
    0.035,
  );
  box(0.505 * w, p.ride, 0, 0.14, 0.05, d * 0.91, "Lip", rubber, 0.018);
  box(w * 0.505, hood + 0.165, 0, 0.024, 0.043, 0.072, "Badge", alloy);
  box(
    0.18 * w,
    base - 0.01,
    0,
    0.26,
    0.12,
    d * 0.68,
    "Dashboard",
    rubber,
    0.05,
  );
  ring(
    0.12 * w,
    base + 0.055,
    0.37,
    0.145,
    0.021,
    "Steering",
    rubber,
  ).rotation.y = pi / 2;
  for (let j = 0; j < 4; j++)
    box(
      w * 0.508,
      p.ride + 0.15 + 0.035 * j,
      0,
      0.026,
      0.02,
      p.nose === 1 ? 0.85 : 0.54,
      "Grille",
      rubber,
    );
}
