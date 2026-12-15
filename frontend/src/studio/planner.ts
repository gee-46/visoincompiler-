import {
  item,
  base,
  finish,
  styles,
  vehicles,
  type Kind,
  type Studio,
  type Item,
  type Design,
  validate,
  mate,
} from "./design";
type Rect = { x: number; z: number; w: number; d: number };
export function footprint(o: Item): Rect {
  const a = (o.rotation * Math.PI) / 180,
    c = Math.abs(Math.cos(a)),
    s = Math.abs(Math.sin(a));
  return { x: o.x, z: o.z, w: o.w * c + o.d * s, d: o.d * c + o.w * s };
}
export const overlap = (a: Rect, b: Rect, gap = 0) =>
  Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 + gap - 1e-6 &&
  Math.abs(a.z - b.z) < (a.d + b.d) * 0.5 + gap - 1e-6;
export const fixture = (o: Item) =>
  [
    "Room",
    "Roof",
    "Door",
    "Window",
    "Rug",
    "Art",
    "Mirror",
    "Curtains",
    "Shelf",
  ].includes(o.kind);
export function inside(x: number, z: number, r: Item) {
  if (!r.path.length)
    return (
      Math.abs(x - r.x) <= r.w / 2 + 0.00001 &&
      Math.abs(z - r.z) <= r.d / 2 + 0.00001
    );
  let yes = false;
  for (let i = 0, j = r.path.length - 1; i < r.path.length; j = i++) {
    const [a, b] = r.path[i],
      [c, d] = r.path[j],
      u = (x - r.x) / r.w,
      v = (z - r.z) / r.d;
    if (b > v !== d > v && u < ((c - a) * (v - b)) / (d - b) + a) yes = !yes;
  }
  return yes;
}
export function area(r: Item) {
  return (
    r.w *
    r.d *
    (r.path.length
      ? Math.abs(
          r.path.reduce((sum, [x, y], i) => {
            const [a, b] = r.path[(i + 1) % r.path.length];
            return sum + x * b - y * a;
          }, 0),
        ) / 2
      : 1)
  );
}
export function fits(o: Item, r: Item, placed: Item[], gap = 0.04) {
  const b = footprint(o);
  for (const dx of [-0.5, 0, 0.5])
    for (const dz of [-0.5, 0, 0.5])
      if (!inside(b.x + dx * b.w, b.z + dz * b.d, r)) return false;
  const door = r.params.door || 0;
  if (
    door &&
    overlap(b, {
      x: r.x - r.w * 0.5 + 0.3 + door / 2,
      z: r.z + r.d * 0.5 - door / 2,
      w: door + 0.16,
      d: door + 0.12,
    })
  )
    return false;
  if (
    door &&
    overlap(b, {
      x: r.x - r.w * 0.5 + 0.3 + door / 2,
      z: r.z + r.d * 0.5 - door - 0.35,
      w: 0.65,
      d: 0.7,
    })
  )
    return false;
  if (
    o.h > 1.05 &&
    b.z - b.d / 2 < r.z - r.d / 2 + 0.12 &&
    Math.abs(b.x - r.x) < (r.params.window + b.w) / 2
  )
    return false;
  return !placed.some(
    (p) =>
      !fixture(p) &&
      !p.support &&
      p.id !== o.id &&
      overlap(b, footprint(p), gap),
  );
}
export const goals = [
  "Open space",
  "Natural light",
  "Productivity",
  "Balanced",
];
export function plan(scene: Design, goal = 0, gap = 0.045) {
  const s = structuredClone(scene),
    r = s.objects.find((o) => o.kind === "Room");
  if (!r) throw Error("Add a room first.");
  const solid = s.objects.filter((o) => !fixture(o)),
    fixed = solid.filter(
      (o) => o.locked || o.kind === "Wall" || o.kind === "Stairs",
    );
  const placed: Item[] = [];
  for (const o of fixed) {
    if (!fits(o, r, placed, 0))
      throw Error(
        "Check locked placement of " +
          o.name +
          " near the doorway, window or another object.",
      );
    placed.push(o);
  }
  const rank = (o: Item) =>
    (
      ({
        Bed: 1,
        Sofa: 2,
        "Bedside table": 3,
        Wardrobe: 4,
        Desk: 5,
        Chair: 6,
        Lamp: 99,
      }) as Record<string, number>
    )[o.kind] || 5;
  const order = solid
    .filter((o) => !fixed.includes(o))
    .sort((a, b) => rank(a) - rank(b) || b.w * b.d - a.w * a.d);
  const supports = new Set(fixed.map((o) => o.support));
  for (const o of order) {
    delete o.support;
    if (o.kind === "Lamp") {
      const table = placed.find(
        (q) =>
          ["Bedside table", "Desk", "Table", "Cabinet"].includes(q.kind) &&
          !supports.has(q.id) &&
          q.w >= o.w &&
          q.d >= o.d,
      );
      if (table) {
        Object.assign(o, {
          x: table.x,
          z: table.z,
          y: table.y + table.h,
          support: table.id,
        });
        supports.add(table.id);
        placed.push(o);
        continue;
      }
    }
    const bed = placed.find((b) => b.kind === "Bed"),
      desk = placed.find((b) => b.kind === "Desk");
    let best: Item | undefined,
      score = Infinity;
    for (const rot of [0, 90, 180, 270]) {
      const candidate = { ...o, rotation: rot, y: r.y };
      const b = footprint(candidate),
        maxX = (r.w - b.w) / 2 - 0.025,
        maxZ = (r.d - b.d) / 2 - 0.025;
      if (maxX < 0 || maxZ < 0) continue;
      const nx = Math.min(55, Math.ceil(maxX * 16) + 1),
        nz = Math.min(55, Math.ceil(maxZ * 16) + 1);
      for (let ix = 0; ix <= nx; ix++)
        for (let iz = 0; iz <= nz; iz++) {
          const x = ((2 * ix) / nx - 1) * maxX,
            z = ((2 * iz) / nz - 1) * maxZ;
          candidate.x = r.x + x;
          candidate.z = r.z + z;
          if (!fits(candidate, r, placed, gap)) continue;
          const back =
            rot === 0
              ? maxZ + z
              : rot === 90
                ? maxX + x
                : rot === 180
                  ? maxZ - z
                  : maxX - x;
          let cost =
            back * 4 + (0.1 + goal * 0.06) * (rot / 90) + 0.1 * Math.abs(x);
          if (o.kind === "Bed" || o.kind === "Sofa")
            cost +=
              (rot === [90, 270, 180, 0][goal] ? 0 : 30) +
              3 * Math.abs(rot % 180 ? z : x);
          if (o.kind === "Bedside table" && bed) {
            const a = (bed.rotation * Math.PI) / 180,
              dx = candidate.x - bed.x,
              dz = candidate.z - bed.z;
            cost +=
              10 *
                Math.abs(
                  dx * Math.sin(a) + dz * Math.cos(a) + bed.d / 2 - o.d / 2,
                ) +
              8 *
                Math.abs(
                  Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) -
                    (bed.w + o.w) / 2 -
                    0.08,
                );
          }
          if (o.kind === "Desk")
            cost +=
              (goal === 1 || goal === 2 ? 8 : 1) * (Math.abs(x) + z + maxZ);
          if (o.kind === "Chair" && desk) {
            const a = (desk.rotation * Math.PI) / 180;
            cost +=
              25 *
              Math.hypot(
                candidate.x -
                  desk.x -
                  (Math.sin(a) * (desk.d + o.d + 0.25)) / 2,
                candidate.z -
                  desk.z -
                  (Math.cos(a) * (desk.d + o.d + 0.25)) / 2,
              );
          }
          if (goal === 0) cost -= Math.hypot(x, z);
          else if (goal === 3) cost += Math.abs(x + z) * 0.4;
          if (cost < score) {
            score = cost;
            best = { ...candidate };
          }
        }
    }
    if (!best)
      throw Error(
        o.name +
          " cannot fit this layout. Try another orientation, smaller dimensions or reduced clearance. No items were removed.",
      );
    Object.assign(o, best);
    if (o.kind === "Chair" && desk) o.rotation = (desk.rotation + 180) % 360;
    placed.push(o);
  }
  for (const rug of s.objects.filter((o) => o.kind === "Rug" && !o.locked)) {
    if (rug.w > r.w || rug.d > r.d) throw Error("Reduce the rug dimensions.");
    Object.assign(rug, { x: r.x, z: r.z, y: r.y });
  }
  return validate(s);
}
export function vehicle(name: string) {
  const idx = vehicles.indexOf(name);
  if (name === "Motorcycle") return item("Motorcycle");
  const car = item("Car", { name }),
    [l, h, w, base, roof] = [
      [4.4, 1.32, 1.9, 2.7, 0.47],
      [3.85, 1.48, 1.74, 2.48, 0.59],
      [4.7, 1.45, 1.82, 2.78, 0.55],
      [4.8, 1.8, 2, 2.89, 0.71],
      [4.63, 1.15, 2, 2.8, 0.38],
      [5.3, 1.82, 2.05, 3.25, 0.69],
      [5.4, 2.12, 2.07, 3.4, 0.91],
      [2, 1, 0.8, 1, 0.4],
      [4.52, 1.49, 1.9, 2.8, 0.55],
      [4.1, 1.3, 1.8, 2.5, 0.5],
    ][Math.max(0, idx)];
  Object.assign(car, { w: l, h, d: w });
  Object.assign(car.params, {
    wheelbase: base,
    roof,
    track: w - 0.26,
    shape: idx,
  });
  return car;
}
export const furnishing: Record<string, Kind[]> = {
  Bedroom: [
    "Bed",
    "Bedside table",
    "Bedside table",
    "Wardrobe",
    "Desk",
    "Chair",
    "Lamp",
    "Lamp",
    "Rug",
  ],
  "Living room": ["Sofa", "Armchair", "Table", "Television", "Plant", "Rug"],
  Kitchen: ["Cabinet", "Island", "Fridge", "Stove", "Sink"],
  Bathroom: ["Bathtub", "Sink", "Toilet"],
  "Dining room": ["Table", "Chair", "Chair", "Chair", "Chair"],
  "Home office": ["Desk", "Chair", "Bookshelf", "Lamp", "Plant"],
  "Gaming room": ["Desk", "Chair", "Speaker", "Lamp", "Television"],
  "Studio apartment": ["Bed", "Sofa", "Table", "Cabinet", "Chair"],
  Classroom: ["Desk", "Desk", "Desk", "Chair", "Chair", "Chair"],
  "Retail space": ["Cabinet", "Bookshelf", "Bookshelf", "Desk"],
  "Custom room": [],
};
export function template(studio: Studio, type: string) {
  const s = base(studio, type);
  if (studio === "Interior") {
    s.objects = [
      item("Room"),
      ...(furnishing[type] || []).map((k) =>
        item(k, k === "Bed" ? { name: "Queen bed" } : {}),
      ),
    ];
    return plan(s, 3);
  }
  if (studio === "Architecture") {
    s.objects = [
      item("Room", { params: { ...item("Room").params, exterior: 1 } }),
      item("Roof", { y: 2.8 }),
      item("Tree", { x: -3, z: 1 }),
      item("Driveway", { z: 5 }),
    ];
  } else if (studio === "Automotive") s.objects = [vehicle(type)];
  else {
    const obj = item(type as Kind);
    s.objects = [obj];
    if (obj.kind === "Bolt") s.objects.push(mate(obj));
  }
  return s;
}
export function theme(scene: Design, style: string) {
  const [wall, wood, accent] = styles[style];
  return {
    ...scene,
    objects: scene.objects.map((o) =>
      o.locked
        ? o
        : {
            ...o,
            color:
              o.kind === "Room"
                ? wall
                : ["Oak", "Walnut"].includes(o.material)
                  ? wood
                  : accent,
            slots: { ...o.slots, Floor: wood },
          },
    ),
  };
}
