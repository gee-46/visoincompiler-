import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { fasteners, type Item } from "./design";
import { fastener } from "./hardware";
import { automobile } from "./vehicle";
const PI = Math.PI,
  tau = 2 * PI;
export const imported = new Map<string, T.Object3D>();
export function decode(url: string) {
  return new Promise<T.Group>((resolve, reject) => {
    const loader = new GLTFLoader(
      new T.LoadingManager().setURLModifier((u) => {
        if (/^(blob:|data:)/.test(u)) return u;
        throw Error("Embed all glTF resources before import.");
      }),
    );
    loader.parse(
      Uint8Array.from(atob(url.split(",").pop()!), (c) => c.charCodeAt(0))
        .buffer,
      "",
      (g) => resolve(g.scene),
      reject,
    );
  });
}
function grain(color: string, scale: number, wood: boolean) {
  const pixels = new Uint8Array(128 * 128 * 4);
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 128; i++) {
      const k = 4 * (j * 128 + i),
        n = wood
          ? Math.sin(j * 0.81 + Math.sin(i * 0.08) * 1.5 + Math.sin(j * 0.36)) *
              12 +
            Math.sin(j * 2 + i * 0.07) * 9
          : ((i % 3) + (j % 3)) * 9 - 18;
      pixels[k] = pixels[k + 1] = pixels[k + 2] = 228 + n;
      pixels[k + 3] = 255;
    }
  const t = new T.DataTexture(pixels, 128, 128);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(scale, scale);
  t.needsUpdate = true;
  return t;
}
export function build(o: Item, fine = false) {
  const root = new T.Group();
  root.name = o.name;
  root.userData.id = o.id;
  const { w, h, d, params: p, kind: k } = o;
  const dark = "#272725",
    silver = "#b1b3b1",
    brass = "#ba873b",
    white = "#fff4dc",
    wood = "#ba8556";
  const cache = new Map<string, T.MeshPhysicalMaterial>();
  function mat(slot: string, c?: string) {
    const key = slot + (c || "");
    if (!cache.has(key)) {
      const color = o.slots[slot] || c || o.color,
        metal = c === silver || c === brass,
        glass = slot === "Glass" || (!c && o.material.includes("Glass")),
        timber =
          !c &&
          ["Oak", "Teak", "Pine", "Ash", "Walnut", "Mahogany"].includes(
            o.material,
          ),
        fabric = !c && ["Cotton", "Linen", "Velvet"].includes(o.material);
      const opacity = glass ? p.glass || 0.48 : c ? 1 : o.opacity;
      cache.set(
        key,
        new T.MeshPhysicalMaterial({
          color,
          roughness: metal ? 0.26 : c ? 0.45 : o.rough,
          metalness: metal ? 0.92 : c ? 0.04 : o.metal,
          clearcoat: c ? 0 : o.coat,
          transparent: opacity < 1,
          opacity,
          depthWrite: opacity === 1,
          transmission: glass ? 0.28 : 0,
          side: T.DoubleSide,
          emissive:
            slot === "Light" ? new T.Color("#ffb55d") : new T.Color(color),
          emissiveIntensity: slot === "Light" ? 0.55 : o.glow,
          map: timber || fabric ? grain(color, o.texture, timber) : null,
        }),
      );
    }
    return cache.get(key)!;
  }
  function mesh(
    g: T.BufferGeometry,
    x = 0,
    y = 0,
    z = 0,
    slot = "Body",
    c?: string,
  ) {
    const m = new T.Mesh(g, mat(slot, c));
    m.name = slot;
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    return m;
  }
  function box(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    slot = "Body",
    color?: string,
    round = 0,
  ) {
    return mesh(
      round
        ? new RoundedBoxGeometry(
            a,
            b,
            c,
            fine ? 4 : 2,
            Math.min(a / 2, b / 2, c / 2, round),
          )
        : new T.BoxGeometry(a, b, c),
      x,
      y,
      z,
      slot,
      color,
    );
  }
  function cyl(
    x: number,
    y: number,
    z: number,
    r: number,
    l: number,
    slot = "Body",
    color?: string,
    top = r,
    n = fine ? 64 : 36,
  ) {
    return mesh(new T.CylinderGeometry(top, r, l, n), x, y, z, slot, color);
  }
  function ring(
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
    slot = "Trim",
    c?: string,
  ) {
    return mesh(new T.TorusGeometry(r, t, 12, 56), x, y, z, slot, c);
  }
  function ball(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    slot = "Body",
    color?: string,
  ) {
    const m = mesh(new T.SphereGeometry(1, 32, 20), x, y, z, slot, color);
    m.scale.set(a, b, c);
    return m;
  }
  function tube(path: T.Vector3[], r: number, slot = "Body", c?: string) {
    return mesh(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(path),
        Math.max(64, path.length * 2),
        r,
        10,
      ),
      0,
      0,
      0,
      slot,
      c,
    );
  }
  function plank(
    x: number,
    z: number,
    y: number,
    a: number,
    b: number,
    l: number,
    slot = "Body",
    color?: string,
  ) {
    return box(x, y, z, a, b, l, slot, color);
  }
  const sides = [-1, 1],
    r = w / 2;
  const table = (height: number, thick: number) => {
    box(0, height - thick / 2, 0, w, thick, d, "Body", undefined, thick * 0.24);
    for (const sx of sides)
      for (const sz of sides)
        box(
          sx * w * 0.42,
          height * 0.5,
          sz * d * 0.4,
          0.055,
          height,
          0.055,
          "Legs",
          dark,
        );
  };
  function glass(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
  ) {
    box(x, y, z, width, height, 0.035, "Glass", "#91b5c4");
    for (const i of [-1, 0, 1])
      box(x + (i * width) / 2, y, z, 0.045, height, 0.085, "Frame", white);
    for (const i of sides)
      box(x, y + (i * height) / 2, z, width + 0.09, 0.05, 0.1, "Frame", white);
  }
  if (k === "Imported") {
    const original = imported.get(o.mesh || "");
    if (original) {
      const copy = original.clone(true);
      copy.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.geometry = m.geometry.clone();
          m.material = p.repaint
            ? mat("Body")
            : Array.isArray(m.material)
              ? m.material.map((a) => a.clone())
              : m.material.clone();
          m.castShadow = true;
        }
      });
      const b = new T.Box3().setFromObject(copy),
        v = b.getSize(new T.Vector3()),
        mid = b.getCenter(new T.Vector3());
      copy.position.sub(new T.Vector3(mid.x, b.min.y, mid.z));
      const norm = new T.Group();
      norm.add(copy);
      norm.scale.set(w / (v.x || 1), h / (v.y || 1), d / (v.z || 1));
      root.add(norm);
    }
  } else if (fasteners.includes(k)) mesh(fastener(o, fine));
  else if (k === "Room") {
    const t = p.thickness,
      win = Math.min(p.window, w - 0.45),
      door = Math.min(w - 0.45, p.door),
      doorH = Math.min(2.1, h - 0.1),
      base = Math.min(0.88, h * 0.32),
      top = Math.min(h - 0.12, base + 1.32);
    if (o.path.length) {
      const pts = o.path.map(([a, b]) => new T.Vector2(a * w, -b * d));
      const floor = mesh(
        new T.ExtrudeGeometry(new T.Shape(pts), {
          depth: t,
          bevelEnabled: false,
        }),
        0,
        -t,
        0,
        "Floor",
        wood,
      );
      floor.rotation.x = -PI / 2;
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length];
        const wall = box(
          (a.x + b.x) / 2,
          h / 2,
          -(a.y + b.y) / 2,
          a.distanceTo(b),
          h,
          t,
          "Wall " + i,
        );
        wall.rotation.y = Math.atan2(b.y - a.y, b.x - a.x);
      });
    } else {
      box(0, -t / 2, 0, w + 2 * t, t, d + 2 * t, "Floor", wood);
      for (let i = 1; i < Math.floor(d / 0.22); i++)
        box(0, 0.001, -d / 2 + i * 0.22, w, 0.001, 0.002, "Seams", "#7f5a3c");
      for (const sign of sides) {
        box(
          sign * (w / 2 + t / 2),
          h / 2,
          0,
          t,
          h,
          d,
          "Wall " + (sign < 0 ? "west" : "east"),
        );
        box(
          (sign * (w + win)) / 4,
          h / 2,
          -d / 2 - t / 2,
          (w - win) / 2,
          h,
          t,
          "Wall north",
        );
      }
      box(0, base / 2, -d / 2 - t / 2, win, base, t, "Wall north");
      box(0, (h + top) / 2, -d / 2 - t / 2, win, h - top, t, "Wall north");
      if (win > 0) glass(0, (base + top) / 2, -d / 2 - t / 2, win, top - base);
      const dz = d / 2 + t / 2;
      box(-w / 2 + 0.15, h / 2, dz, 0.3, h, t, "Wall south");
      if (p.exterior) {
        const start = -w / 2 + 0.3 + door,
          mid = w * 0.18,
          span = w * 0.34;
        const wallPart = (a: number, b: number) => {
          if (b > a) box((a + b) / 2, h / 2, dz, b - a, h, t, "Wall south");
        };
        if (start < mid - span / 2) {
          wallPart(start, mid - span / 2);
          wallPart(mid + span / 2, w / 2);
          box(mid, base / 2, dz, span, base, t, "Wall south");
          box(mid, (h + top) / 2, dz, span, h - top, t, "Wall south");
          glass(mid, (base + top) / 2, dz + t * 0.38, span, top - base);
          box(mid, base, dz + t * 0.6, span + 0.19, 0.08, 0.26, "Sill", wood);
        } else wallPart(start, w / 2);
        box(
          -w / 2 + 0.3 + door / 2,
          doorH / 2,
          dz,
          door,
          doorH,
          0.07,
          "Door",
          wood,
        );
        ball(
          -w / 2 + 0.22 + door,
          doorH / 2,
          dz + 0.05,
          0.04,
          0.04,
          0.04,
          "Knob",
          brass,
        );
      } else
        box(0.15 + door / 2, h / 2, dz, w - 0.3 - door, h, t, "Wall south");
      box(
        -w / 2 + 0.3 + door / 2,
        (h + doorH) / 2,
        dz,
        door,
        h - doorH,
        t,
        "Wall south",
      );
      if (door > 0) {
        if (!p.exterior)
          box(
            -w / 2 + 0.31,
            doorH / 2,
            d / 2 - door / 2,
            0.05,
            doorH,
            door,
            "Door",
            wood,
          );
        for (const i of [0, 1])
          box(
            -w / 2 + 0.3 + i * door,
            doorH / 2,
            dz,
            0.06,
            doorH,
            t + 0.02,
            "Wall south frame",
            white,
          );
      }
      if (p.ceiling) box(0, h + t / 2, 0, w, t, d, "Ceiling", white);
    }
  } else if (k === "Window") glass(0, h / 2, 0, w, h);
  else if (k === "Stairs") {
    for (let i = 0; i < 14; i++)
      box(
        0,
        (h * (i + 0.5)) / 14,
        d * (0.5 - (i + 0.5) / 14),
        w,
        h / 14,
        d / 14,
      );
  } else if (k === "Roof") {
    const shape = new T.Shape([
      new T.Vector2(-r, 0),
      new T.Vector2(0, h),
      new T.Vector2(r, 0),
    ]);
    mesh(
      new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }),
      0,
      0,
      -d / 2,
    );
  } else if (k === "Balcony") {
    box(0, 0.05, 0, w, 0.1, d);
    box(0, h, 0.5 * d, w, 0.05, 0.05, "Rail", dark);
    for (let i = 0; i <= 15; i++)
      box(w * (i / 15 - 0.5), h / 2, d / 2, 0.026, h, 0.026, "Rail", dark);
  } else if (k === "Bed") {
    box(0, h * 0.18, 0, w, h * 0.32, d, "Frame", wood, 0.035);
    box(0, h / 2, 0, w, h * 0.32, d, "Body", undefined, 0.08);
    box(
      0,
      h * 0.52,
      -d * 0.47,
      w,
      h * 0.96,
      d * 0.06,
      "Headboard",
      undefined,
      0.055,
    );
    for (const sign of sides)
      box(
        sign * w * 0.23,
        h * 0.73,
        -d * 0.3,
        w * 0.42,
        0.15,
        d * 0.23,
        "Pillow",
        white,
        0.072,
      );
    box(
      0,
      h * 0.68,
      d * 0.2,
      w * 0.99,
      0.105,
      d * 0.6,
      "Throw",
      "#9f522e",
      0.04,
    );
    for (let i = 0; i < 4; i++)
      box(
        0,
        h * 0.68 + 0.055,
        d * (0.02 + i * 0.021),
        w,
        0.004,
        0.012,
        "Stripe",
        white,
      );
  } else if (["Table", "Desk", "Island"].includes(k)) {
    table(h, 0.065);
    if (k === "Island")
      box(0, h * 0.46, 0, w * 0.97, h * 0.92, d * 0.95, "Cabinet", wood);
    if (k === "Desk") box(-w * 0.32, h - 0.15, 0, w * 0.3, 0.19, d * 0.9);
  } else if (["Chair", "Sofa", "Armchair"].includes(k)) {
    table(h * 0.43, 0.085);
    box(0, h * 0.48, 0, w, 0.16, d, "Body", undefined, 0.06);
    box(0, h * 0.74, -d * 0.39, w, h * 0.52, d * 0.22, "Back", undefined, 0.08);
    if (k !== "Chair") {
      for (const i of sides) {
        box(
          i * w * 0.45,
          h * 0.51,
          0,
          w * 0.1,
          0.43,
          d,
          "Arm",
          undefined,
          0.065,
        );
        box(
          i * w * 0.2,
          h * 0.55,
          0,
          w * 0.39,
          0.15,
          d * 0.72,
          "Seat",
          undefined,
          0.06,
        );
      }
    }
  } else if (
    [
      "Wardrobe",
      "Cabinet",
      "Bedside table",
      "Bookshelf",
      "Fridge",
      "Stove",
      "Sink",
    ].includes(k)
  ) {
    box(0, h / 2, 0, w, h, d * 0.91, "Body", undefined, 0.015);
    const n = k === "Wardrobe" ? 3 : k === "Bookshelf" ? 5 : 2;
    for (let i = 0; i < n; i++) {
      const vert = k === "Wardrobe",
        x = vert ? w * ((i + 0.5) / n - 0.5) : 0,
        y = vert ? h / 2 : (h * (i + 0.5)) / n;
      box(
        x,
        y,
        d * 0.47,
        vert ? w / n - 0.013 : w * 0.96,
        vert ? h * 0.98 : h / n - 0.016,
        d * 0.06,
        "Panels",
        k === "Bookshelf" ? dark : undefined,
      );
      if (k === "Bookshelf") {
        for (let j = 0; j < 8; j++)
          box(
            w * (j / 10 - 0.39),
            y - 0.02,
            d * 0.5,
            w * 0.08,
            h * (0.1 + (j % 3) * 0.02),
            0.04,
            "Books " + j,
            ["#ad4320", "#e2c891", "#85968b"][j % 3],
          );
      } else
        cyl(x, y, d * 0.51, 0.018, 0.035, "Pull", brass).rotation.x = PI / 2;
    }
    if (k === "Sink") ball(0, h, 0, w * 0.38, 0.02, d * 0.36, "Bowl", silver);
    if (k === "Stove")
      for (const x of sides)
        for (const z of sides)
          cyl(x * w * 0.23, h, z * d * 0.24, 0.118, 0.02, "Burner", silver);
  } else if (k === "Lamp") {
    cyl(0, h * 0.06, 0, r * 0.68, 0.1 * h);
    cyl(0, h * 0.45, 0, w * 0.035, h * 0.8);
    cyl(0, h * 0.8, 0, r, h * 0.4, "Light", white, r * 0.64);
    ring(0, h * 0.6, 0, r, 0.004).rotation.x = PI / 2;
  } else if (["Tree", "Plant"].includes(k)) {
    cyl(0, h * 0.19, 0, w * 0.3, h * 0.38, "Body", undefined, r * 0.82);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const leaf = ball(
        Math.sin(a) * w * 0.26,
        h * (0.54 + i * 0.015),
        Math.cos(a) * d * 0.26,
        w * 0.1,
        h * 0.24,
        d * 0.12,
        "Leaf " + i,
        i % 2 ? "#416340" : "#76904f",
      );
      leaf.rotation.z = -Math.sin(a) * 0.62;
      leaf.rotation.x = Math.cos(a) * 0.55;
    }
  } else if (["Television", "Mirror", "Art", "Door"].includes(k)) {
    box(0, h / 2, 0, w, h, d);
    box(
      0,
      h / 2,
      d * 0.51,
      w * 0.92,
      h * 0.92,
      0.008,
      "Panel",
      k === "Art"
        ? "#bd4325"
        : k === "Television"
          ? "#212530"
          : k === "Mirror"
            ? silver
            : wood,
    );
    if (k === "Door")
      ball(w * 0.36, h / 2, d * 0.65, 0.035, 0.035, 0.035, "Knob", brass);
  } else if (k === "Curtains") {
    for (let j = 0; j < 22; j++)
      cyl(w * ((j + 0.5) / 22 - 0.5), h / 2, 0, w / 39, h);
  } else if (k === "Car" || k === "Motorcycle")
    automobile(o, { box, mesh, cyl, ring, ball });
  else if (
    k === "Extrusion" ||
    k === "Revolve" ||
    k === "Sweep" ||
    k === "Sculpture" ||
    k === "Bottle"
  ) {
    const profile = o.path.length
      ? o.path
      : [
          [0, 0.5],
          [0.42, 0.5],
          [0.5, 0.38],
          [0.37, 0.14],
          [0.46, -0.2],
          [0.21, -0.32],
          [0.21, -0.5],
          [0, -0.5],
        ];
    if (k === "Extrusion") {
      const shape = new T.Shape(
        profile.map(([x, y]) => new T.Vector2(w * x, h * (0.5 - y))),
      );
      mesh(
        new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }),
        0,
        0,
        -d / 2,
      );
    } else if (k === "Sweep")
      tube(
        profile.map(
          ([x, y], i) =>
            new T.Vector3(x * w, (0.5 - y) * h, d * (i / profile.length - 0.5)),
        ),
        Math.min(w, h, d) * 0.1,
      );
    else if (k === "Sculpture" && !o.path.length) {
      for (let i = 0; i < 26; i++) {
        const a = i / 25;
        const m = ring(
          0.08 * w * Math.sin(7 * a),
          h * a,
          0,
          w * (0.28 + 0.12 * Math.sin(7 * a)),
          w * 0.045,
          "Body",
        );
        m.rotation.set(PI / 2, 0.3 * Math.sin(5 * a), 0);
        m.scale.y = d / w;
      }
    } else {
      const pts = profile.map(
        ([x, y]) => new T.Vector2(Math.abs(x) * w, h * (0.5 - y)),
      );
      const m = mesh(new T.LatheGeometry(pts, 64));
      m.scale.z = d / w;
    }
  } else if (k === "Camera" || k === "Speaker" || k === "Enclosure") {
    box(
      0,
      h / 2,
      0,
      w,
      h,
      d * 0.72,
      "Body",
      undefined,
      Math.min(w * 0.08, p.round),
    );
    if (k === "Enclosure") {
      for (let i = 0; i < 7; i++)
        box(
          w * (i * 0.07 - 0.2),
          h,
          d * 0.1,
          0.005,
          0.002,
          d * 0.44,
          "Vent",
          dark,
        );
    } else
      for (const y of k === "Camera" ? [0.48] : [0.32, 0.77]) {
        const rad = Math.min(w, h) * (y > 0.6 ? 0.19 : 0.32);
        cyl(0, y * h, d * 0.42, rad, d * 0.26, "Lens", dark).rotation.x =
          PI / 2;
        ring(0, y * h, d * 0.55, rad, 0.003, "Edge", silver);
        ball(
          0,
          y * h,
          d * 0.56,
          rad * 0.78,
          rad * 0.78,
          0.009,
          "Glass",
          "#344445",
        );
      }
  } else if (k === "Headphones") {
    tube(
      Array.from(
        { length: 24 },
        (_, i) =>
          new T.Vector3(
            -w * 0.42 * Math.cos((i * PI) / 23),
            h * (0.36 + 0.6 * Math.sin((i * PI) / 23)),
            0,
          ),
      ),
      w * 0.045,
    );
    for (const sign of sides) {
      cyl(sign * w * 0.4, h * 0.26, 0, d / 2, w * 0.23, "Cushion").rotation.z =
        PI / 2;
      cyl(
        sign * w * 0.48,
        h * 0.26,
        0,
        d * 0.41,
        w * 0.08,
        "Shell",
        silver,
      ).rotation.z = PI / 2;
    }
  } else if (k === "Watch") {
    box(0, h * 0.26, 0, w * 0.6, h * 0.24, d);
    cyl(0, h * 0.55, 0, r, h * 0.85, "Case", silver);
    cyl(0, h, 0, r * 0.86, h * 0.05, "Dial", dark);
    box(0.005, h * 1.04, 0, 0.012, 0.001, 0.001, "Hand", white);
  } else if (k === "Sphere" || k === "Bathtub" || k === "Toilet")
    ball(0, h / 2, 0, r, h / 2, d / 2);
  else if (
    ["Bearing", "Bushing", "Washer", "Gear", "Flywheel", "Pulley"].includes(k)
  ) {
    const shape = new T.Shape(),
      n = k === "Gear" ? Math.round(Math.max(8, Math.min(100, p.teeth))) : 48;
    for (let i = 0; i < n * 4; i++) {
      const a = (tau * i) / n / 4,
        rad = k === "Gear" && i % 4 < 2 ? r * 0.88 : r;
      if (i === 0) shape.moveTo(rad, 0);
      else shape.lineTo(rad * Math.cos(a), rad * Math.sin(a));
    }
    const hole = new T.Path();
    hole.absarc(0, 0, Math.min(r * 0.72, p.bore / 2), 0, tau, true);
    shape.holes.push(hole);
    if (["Gear", "Flywheel"].includes(k))
      for (let i = 0; i < 6; i++) {
        const cut = new T.Path();
        cut.absarc(
          r * 0.6 * Math.cos((tau * i) / 6),
          r * 0.6 * Math.sin((tau * i) / 6),
          r * 0.15,
          0,
          tau,
          true,
        );
        shape.holes.push(cut);
      }
    const m = mesh(
      new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }),
    );
    m.rotation.x = -PI / 2;
    if (k === "Bearing")
      for (let i = 0; i < 12; i++)
        ball(
          0.67 * r * Math.cos((i * PI) / 6),
          h,
          0.67 * r * Math.sin((i * PI) / 6),
          r * 0.127,
          r * 0.127,
          r * 0.127,
          "Rollers",
          brass,
        );
    if (k === "Pulley")
      for (const y of [0, h]) ring(0, y, 0, r, 0.09 * r).rotation.x = PI / 2;
  } else if (k === "Spring")
    tube(
      Array.from({ length: 280 }, (_, i) => {
        const a = (tau * i * Math.max(1, Math.min(22, p.turns))) / 279;
        return new T.Vector3(
          0.88 * r * Math.cos(a),
          (h * i) / 279,
          0.88 * r * Math.sin(a),
        );
      }),
      0.1 * r,
    );
  else if (k === "Screwdriver") {
    cyl(0, h * 0.73, 0, r, h * 0.54, "Handle", redColor, r * 0.8, 8);
    cyl(0, h * 0.26, 0, 0.22 * r, h * 0.52);
    box(0, 0, 0, r * 0.7, h * 0.05, 0.12 * r);
  } else if (k === "Piston" || k === "Pin" || k === "Shaft") {
    cyl(0, h / 2, 0, r, h);
    if (k === "Piston")
      for (let j = 1; j < 4; j++)
        ring(0, h * (1 - j * 0.09), 0, r, r * 0.045, "Seal", dark).rotation.x =
          PI / 2;
  } else if (
    k === "Hinge" ||
    k === "Bracket" ||
    k === "Support" ||
    k === "Clamp"
  ) {
    box(0, h * 0.08, 0, w, h * 0.16, d);
    box(-r * 0.85, h / 2, 0, w * 0.15, h, d);
    if (k === "Clamp") {
      box(0, h, 0, w, h * 0.14, d);
      cyl(r * 0.6, 0.25 * h, 0, w * 0.09, h * 0.6);
    }
    if (k === "Hinge")
      cyl(-r * 0.7, h * 0.16, 0, w * 0.12, d, "Pin", brass).rotation.x = PI / 2;
  } else if (k === "Connecting rod" || k === "Spanner") {
    box(0, h / 2, 0, w * 0.42, h, d * 0.22);
    for (const y of [0, h]) ring(0, y, 0, 0.76 * r, r * 0.23, "Body");
  } else box(0, h / 2, 0, w, h, d, "Body", undefined, p.round || 0);
  return root;
}
const redColor = "#be3420";
export type Tools = {
  box: (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    s?: string,
    c?: string,
    r?: number,
  ) => T.Mesh;
  mesh: (
    g: T.BufferGeometry,
    x?: number,
    y?: number,
    z?: number,
    s?: string,
    c?: string,
  ) => T.Mesh;
  cyl: (
    x: number,
    y: number,
    z: number,
    r: number,
    l: number,
    s?: string,
    c?: string,
    top?: number,
    n?: number,
  ) => T.Mesh;
  ring: (
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
    s?: string,
    c?: string,
  ) => T.Mesh;
  ball: (
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    s?: string,
    color?: string,
  ) => T.Mesh;
};
export function pose(group: T.Object3D, o: Item) {
  group.position.set(o.x, o.y, o.z);
  group.rotation.set(
    (o.tilt * PI) / 180,
    (o.rotation * PI) / 180,
    (o.roll * PI) / 180,
    "YXZ",
  );
  group.scale.x = o.mirror ? -1 : 1;
}
