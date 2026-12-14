import test from "node:test";
import assert from "node:assert/strict";
import { solver, dt } from "../src/physics";
import { example, length, type Scene, type Result } from "../src/scene";
async function compile(s: Scene) {
  const r = await fetch("http://127.0.0.1:8000/api/geometry/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(s),
  });
  assert.ok(
    r.ok,
    await r
      .clone()
      .text()
      .then((t) => t.slice(0, 128)),
  );
  return solver((await r.json()) as Result);
}
import { readFileSync } from "node:fs";
test("images change simulated trajectories", async () => {
  const positions = [];
  for (const file of ["sketch", "short"]) {
    const image =
      "data:image/png;base64," +
      readFileSync("../backend/tests/" + file + ".png").toString("base64");
    const res = await fetch("http://127.0.0.1:8000/api/vision/reconstruct", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ image }),
    });
    const { scene } = await res.json();
    const sim = await compile(scene),
      mass = scene.parts.find((p: { kind: string }) => p.kind === "circle");
    for (let j = 0; j < 120; j++) sim.step();
    positions.push(sim.frame()[mass.id].x - mass.x);
  }
  assert.ok(positions[0] < 0 && positions[1] > 0);
});
test("period benchmarks", async () => {
  for (const i of [0, 2]) {
    const s = structuredClone(example(i)),
      [a, b, c] = s.parts;
    if (i === 0) {
      c.x = b.u = a.x + 12;
      c.y = b.v = a.y + Math.sqrt(250 ** 2 - 12 ** 2);
      b.mass = 0.01;
    } else {
      b.damping = 0;
      s.gravity = 0;
    }
    const sim = await compile(s);
    const crossings: number[] = [];
    let prev = 1;
    for (let j = 0; j < 1440; j++) {
      sim.step();
      const v = sim.frame()[c.id],
        u = i === 0 ? v.x - a.x : v.y - a.y - b.rest;
      if (prev > 0 && u <= 0) crossings.push(sim.time);
      prev = u;
    }
    const period = crossings[1] - crossings[0];
    console.log(s.name, period);
    assert.ok(Math.abs(period / (i === 0 ? 2.006 : 0.628) - 1) < 0.05);
  }
});
test("link closure and slider axis", async () => {
  for (const i of [1, 3, 4]) {
    const s = example(i),
      sim = await compile(s);
    let max = 0;
    for (let j = 0; j < 5 / dt; j++) {
      sim.step();
      const f = sim.frame();
      for (const p of s.parts.filter((p) => p.kind === "rod")) {
        const v = f[p.id];
        for (const sign of [-1, 1]) {
          const x = v.x + ((sign * length(p)) / 2) * Math.cos(v.a),
            y = v.y + ((sign * length(p)) / 2) * Math.sin(v.a);
          for (const q of s.parts.filter(
            (q) =>
              q.kind !== "rod" &&
              q.x === (sign < 0 ? p.x : p.u) &&
              q.y === (sign < 0 ? p.y : p.v),
          )) {
            max = Math.max(
              max,
              Math.hypot(x - f[q.id].x, y - f[q.id].y) * s.scale,
            );
          }
        }
      }
      if (i === 3 || i === 4) {
        const arms = s.parts.filter((p) => p.kind === "rod");
        for (let k = 1; k < arms.length; k++) {
          const a = f[arms[k - 1].id],
            b = f[arms[k].id];
          const drift = Math.hypot(
            a.x +
              (a.len * Math.cos(a.a)) / 2 -
              b.x +
              (b.len * Math.cos(b.a)) / 2,
            a.y +
              (a.len * Math.sin(a.a)) / 2 -
              b.y +
              (b.len * Math.sin(b.a)) / 2,
          );
          max = Math.max(max, drift * s.scale);
        }
      }
      if (i === 3) assert.ok(Math.abs(f[s.parts[3].id].y - 265) < 0.1);
    }
    console.log(s.name, "max drift m", max);
    assert.ok(max < 0.004);
  }
});
test("collision rebounds and suspension stays connected", async () => {
  const s = example(10),
    sim = await compile(s);
  let rebound = false;
  for (let i = 0; i < 360; i++) {
    sim.step();
    if (sim.frame()[s.parts[0].id].vy < 0) rebound = true;
  }
  assert.ok(rebound);
  const q = example(9),
    susp = await compile(q);
  for (let i = 0; i < 360; i++) {
    susp.step();
    const f = susp.frame(),
      load = f[q.parts[4].id];
    for (const spring of q.parts.slice(2, 4)) {
      const a = f[spring.id];
      assert.ok(
        Math.hypot(
          a.x + (a.len * Math.cos(a.a)) / 2 - load.x,
          a.y + (a.len * Math.sin(a.a)) / 2 - load.y,
        ) < 0.001,
      );
    }
  }
});
test("gears", async () => {
  const s = example(5),
    sim = await compile(s);
  sim.step();
  const [a, b] = s.parts,
    f = sim.frame();
  assert.equal(b.x - a.x, a.r + b.r);
  assert.equal(f[a.id].w / f[b.id].w, -2);
});
test("all curated projects simulate", async () => {
  for (let i = 0; i < 11; i++) {
    const s = example(i),
      sim = await compile(s);
    const start = sim.frame();
    for (let j = 0; j < 240; j++) sim.step();
    const end = sim.frame();
    assert.notDeepEqual(end, start, s.name);
  }
});
