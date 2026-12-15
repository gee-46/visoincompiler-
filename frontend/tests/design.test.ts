import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  base,
  migrate,
  validate,
  item,
  assetCopy,
  finish,
  kinds,
  roomTypes,
  vehicles,
} from "../src/studio/design";
import {
  plan,
  template,
  footprint,
  fits,
  fixture,
  area,
} from "../src/studio/planner";
import { fastener } from "../src/studio/hardware";
import { build } from "../src/studio/geometry";
import { parse, transact } from "../src/studio/draft";
import { fromStroke } from "../src/studio/io";
import { example } from "../src/scene";

test("M10-style screw and nut have closed indexed boundaries and synchronized helical phases", () => {
  const s = validate(template("Mechanical", "Bolt")),
    [b, n] = s.objects;
  assert.equal(n.params.phase, n.y - b.y);
  assert.equal(n.w, 0.01);
  assert.equal(n.params.pitch, 0.0015);
  const vertices = fastener(b).getAttribute("position");
  for (const obj of [b, n]) {
    const mesh = fastener(obj),
      index = mesh.index!.array,
      edges = new Map<string, number>();
    for (let i = 0; i < index.length; i++) {
      const a = index[i],
        c = index[i % 3 === 2 ? i - 2 : i + 1],
        key = [a, c].sort((x, y) => x - y).join("/");
      edges.set(key, (edges.get(key) || 0) + 1);
    }
    assert.ok([...edges.values()].every((v) => v === 2));
  }
  const bore = fastener(n).getAttribute("position");
  // Compare every internal bore sample with the bolt at the same axial position.
  for (let k = 5 * 48; k < bore.count - 48; k++) {
    const ring = Math.round(((n.y + bore.getY(k)) * 16) / b.params.pitch);
    const i = ring * 48 + (k % 48);
    assert.ok(Math.abs(vertices.getY(i) - n.y - bore.getY(k)) < 1e-8);
    const clearance =
      Math.hypot(bore.getX(k), bore.getZ(k)) -
      Math.hypot(vertices.getX(i), vertices.getZ(i));
    assert.ok(Math.abs(clearance - n.params.clearance) < 1e-8);
  }
  const next = transact(s, [
    ...parse("Make this bolt 20 mm longer.", s, [b.id]),
    {
      action: "update_parameter",
      targets: [b.id],
      parameters: { key: "pitch", value: 0.002 },
    },
  ]);
  assert.equal(next.objects[1].params.pitch, 0.002);
  const mesh = fastener(next.objects[0]);
  mesh.computeBoundingBox();
  assert.ok(Math.abs(mesh.boundingBox!.max.y - 0.07625) < 1e-6);
  assert.notEqual(mesh.attributes.position.count, vertices.count);
});
test("four constrained bedroom layouts with supports, door clearance and locked placements", () => {
  const s = template("Interior", "Bedroom"),
    r = s.objects[0];
  assert.equal(area(r), 20);
  assert.equal(s.objects.length, 10);
  const layouts = [0, 1, 2, 3].map((g) => plan(s, g));
  assert.ok(
    new Set(
      layouts.map((a) => JSON.stringify(a.objects.map((o) => [o.x, o.z]))),
    ).size >= 3,
  );
  for (const a of layouts) {
    const solids = a.objects.filter((o) => !fixture(o) && !o.support);
    for (const o of solids) assert.ok(fits(o, r, solids, 0), o.name);
    const lamps = a.objects.filter((o) => o.kind === "Lamp");
    assert.equal(new Set(lamps.map((q) => q.support)).size, 2);
    for (const l of lamps) {
      const support = a.objects.find((t) => t.id === l.support)!;
      assert.equal(l.y, support.y + support.h);
      assert.equal(l.x, support.x);
    }
  }
  const bed = s.objects[1];
  bed.locked = true;
  assert.deepEqual(plan(s, 1).objects[1], bed);
  s.objects[4].w = 12;
  s.objects[4].d = 14;
  assert.throws(() => plan(s, 2), /cannot fit/);
});
test("profile dimensions change table meshes and assets preserve scale and finish", () => {
  const a = fromStroke(
    "Table",
    [
      [0, 0],
      [200, 0],
      [200, 100],
      [0, 100],
    ],
    1.6,
  );
  const b = fromStroke(
    "Table",
    [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ],
    1.6,
  );
  const size = (o: typeof a) =>
    new T.Box3().setFromObject(build(o)).getSize(new T.Vector3());
  assert.ok(size(b).y > 1.9 * size(a).y);
  Object.assign(a, finish("Walnut"));
  const room = template("Interior", "Bedroom");
  for (const o of [a, item("Lamp", { rotation: 41 })]) {
    const copy = assetCopy(o);
    room.objects.push(copy);
    const restored = validate(JSON.parse(JSON.stringify(room))).objects.at(-1)!;
    assert.equal(restored.material, o.material);
    assert.equal(restored.rotation, o.rotation);
    assert.deepEqual(size(o), size(restored));
  }
  assert.throws(() => fromStroke("Table", [], 1));
});
test("vehicle wheelbase, wheel diameter, roof and paint modify corresponding mesh regions", () => {
  const s = template("Automotive", "Sports car"),
    o = s.objects[0],
    before = build(o);
  o.params.wheelbase = 2.86;
  o.params.wheel = 0.73;
  o.params.roof = 0.52;
  o.color = "#004225";
  const after = build(o);
  assert.notEqual(
    before.getObjectByName("Tire")!.position.x,
    after.getObjectByName("Tire")!.position.x,
  );
  const mesh = (g: T.Group, name: string) => g.getObjectByName(name) as T.Mesh;
  for (const name of ["Glass", "Tire"])
    assert.notDeepEqual(
      mesh(before, name).geometry.attributes.position.array,
      mesh(after, name).geometry.attributes.position.array,
    );
  assert.equal(
    (
      mesh(after, "Body").material as T.MeshStandardMaterial
    ).color.getHexString(),
    "004225",
  );
});
test("Draft previews are immutable and commands validate identifiers and bounds", () => {
  const scene = template("Interior", "Bedroom"),
    chair = scene.objects.find((o) => o.kind === "Chair")!,
    desk = scene.objects.find((o) => o.kind === "Desk")!;
  const prev = structuredClone(scene);
  const changed = transact(
    scene,
    parse("Make this chair dark green and place it next to the desk.", scene, [
      chair.id,
    ]),
  );
  const updated = changed.objects.find((q) => q.id === chair.id)!;
  assert.equal(updated.color, "#184931");
  assert.ok(Math.hypot(updated.x - desk.x, updated.z - desk.z) < 1.3);
  assert.deepEqual(scene, prev);
  for (const cmd of [
    { action: "delete_object", targets: ["bad"], parameters: {} },
    { action: "resize_object", targets: [chair.id], parameters: { w: -1 } },
    { action: "eval", targets: [], parameters: {} },
  ])
    assert.throws(() => transact(scene, [cmd]));
});
test("v1 migrations retain source, part identity and calibration", () => {
  for (let i = 0; i < 11; i++) {
    const source = example(i),
      scene = migrate(source);
    assert.deepEqual(JSON.parse(scene.legacy!), source);
    assert.deepEqual(
      scene.objects.map((o) => o.id),
      source.parts.map((p) => p.id),
    );
  }
});
test("template and library geometry has finite extents", () => {
  for (const kind of kinds.filter((k) => k !== "Imported")) {
    const m = build(item(kind));
    const box = new T.Box3().setFromObject(m);
    assert.ok(!box.isEmpty() && Number.isFinite(box.max.length()), kind);
  }
  for (const name of vehicles) validate(template("Automotive", name));
  for (const name of roomTypes) validate(template("Interior", name));
});
