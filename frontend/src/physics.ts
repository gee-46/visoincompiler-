import {
  Settings,
  World,
  Vec2,
  Box,
  Circle,
  RevoluteJoint,
  WeldJoint,
  PrismaticJoint,
  type Body,
  type Joint,
} from "planck";
import { angle, center, length, type Part, type Result } from "./scene";
Settings.linearSlop = 0.00005;
export const dt = 1 / 240;
export type Pose = {
  x: number;
  y: number;
  a: number;
  len: number;
  vx: number;
  vy: number;
  w: number;
};
export const initial = (p: Part): Pose => ({
  x: center(p)[0],
  y: center(p)[1],
  a: angle(p),
  len: length(p),
  vx: 0,
  vy: 0,
  w: 0,
});
export type Frame = Record<string, Pose>;
export type Sample = Record<string, number>;
export function solver({ scene, edges }: Result) {
  const { parts, scale: s, gravity: g } = scene;
  const world = new World(Vec2(0, g)),
    base = world.createBody(),
    bodies = new Map<string, Body>(),
    joints = new Map<string, Joint>();
  const gear = parts.filter((p) => p.kind === "gear"),
    pulley = parts.find((p) => p.kind === "pulley"),
    ropes = parts.filter((p) => p.kind === "rope").sort((a, b) => a.x - b.x);
  const wheelLoads = ropes.map((r) =>
    parts.find((p) => p.id === edges.find((e) => e.a === r.id && e.end)?.b),
  );
  const atwood =
    pulley &&
    ropes.length === 2 &&
    wheelLoads.every(Boolean) &&
    wheelLoads[0] !== wheelLoads[1] &&
    ropes.every((r) => Math.abs(r.x - r.u) < 1 && r.v - r.y > 30);

  const dyn = parts.filter(
    (p) =>
      !["force", "spring", "damper", "gear", "rope", "pulley"].includes(
        p.kind,
      ) && !(atwood && wheelLoads.includes(p)),
  );
  const fixed = (p: Part) => ["ground", "anchor"].includes(p.kind);
  for (const p of dyn) {
    const [x, y] = center(p),
      b = world.createBody({
        type: fixed(p) ? "static" : "dynamic",
        position: Vec2(x * s, y * s),
        angle: angle(p),
        allowSleep: false,
      });
    const L = length(p),
      rod = ["ground", "rod"].includes(p.kind),
      rect = ["block", "piston"].includes(p.kind);
    const shape = rod
      ? Box((s * L) / 2, s * p.r * 0.52)
      : rect
        ? Box(s * p.r, (s * p.h) / 2)
        : Circle(s * p.r);
    const area = rod
      ? L * p.r * 1.04
      : rect
        ? 2 * p.r * p.h
        : Math.PI * p.r ** 2;
    b.createFixture(shape, {
      density: p.mass / (area * s * s),
      friction: p.friction,
      restitution: p.bounce,
      filterMaskBits: ["anchor", "joint", "rod"].includes(p.kind) ? 0 : 65535,
    });
    bodies.set(p.id, b);
    if (p.joint === "slider" && !fixed(p))
      world.createJoint(
        new PrismaticJoint(
          {},
          base,
          b,
          b.getPosition(),
          Vec2(Math.cos(angle(p)), Math.sin(angle(p))),
        ),
      );
  }
  for (const e of edges) {
    const a = bodies.get(e.a),
      b = bodies.get(e.b);
    if (!a || !b || e.type === "free" || (a.isStatic() && b.isStatic()))
      continue;
    const pivot = Vec2(e.x * s, e.y * s);
    const motor = parts.find((p) => p.id === e.a)!.motor;
    const j =
      e.type === "fixed"
        ? new WeldJoint({}, b, a, pivot)
        : new RevoluteJoint(
            {
              enableMotor: !!motor && b.isStatic(),
              motorSpeed: motor,
              maxMotorTorque: 200,
            },
            b,
            a,
            pivot,
          );
    world.createJoint(j);
    joints.set(e.a, j);
  }
  const connectors = parts
    .filter((p) => ["spring", "damper"].includes(p.kind))
    .map((p) => ({
      p,
      pair: [0, 1].map((i) =>
        bodies.get(edges.find((e) => e.a === p.id && e.end === i)?.b || ""),
      ),
    }));
  const drives = new Map<string, [number, number]>();
  for (const p of [...gear].sort(
    (a, b) => Math.abs(b.motor) - Math.abs(a.motor),
  )) {
    if (drives.has(p.id)) continue;
    drives.set(p.id, [angle(p), p.motor]);
    for (let i = 0; i < gear.length; i++)
      for (const e of edges.filter((e) => e.type === "mesh")) {
        const [a, b] = [e.a, e.b].sort((id) => (drives.has(id) ? -1 : 1));
        if (!drives.has(a) || drives.has(b)) continue;
        const q = gear.find((x) => x.id === a)!,
          r = gear.find((x) => x.id === b)!,
          axis = Math.atan2(r.y - q.y, r.x - q.x),
          [phase, w] = drives.get(a)!;
        drives.set(b, [
          axis + Math.PI + (Math.PI + (axis - phase) * q.teeth) / r.teeth,
          (-w * q.teeth) / r.teeth,
        ]);
      }
  }
  let t = 0;
  function step() {
    if (ropes.length && !atwood)
      throw Error(
        "Use two vertical ropes, drawn from the pulley down to separate masses.",
      );
    for (const p of dyn) {
      const b = bodies.get(p.id)!;
      if (p.force) b.applyForceToCenter(Vec2(p.force, 0));
      if (p.torque) b.applyTorque(p.torque);
    }
    for (const p of parts.filter((p) => p.kind === "force")) {
      const b = bodies.get(edges.find((e) => e.a === p.id)?.b || "");
      b?.applyForceToCenter(
        Vec2(p.force * Math.cos(angle(p)), p.force * Math.sin(angle(p))),
      );
    }
    for (const {
      p,
      pair: [a, b],
    } of connectors) {
      if (!a || !b)
        throw Error(
          "Connect both " +
            p.kind +
            " ends to bodies or anchors before playing.",
        );
      const dir = Vec2.sub(b.getPosition(), a.getPosition()),
        l = dir.normalize();
      const F =
        (p.kind === "spring" ? p.k * (l - s * p.rest) : 0) +
        p.damping *
          Vec2.dot(Vec2.sub(b.getLinearVelocity(), a.getLinearVelocity()), dir);
      a.applyForceToCenter(Vec2.mul(F, dir));
      b.applyForceToCenter(Vec2.mul(-F, dir));
    }
    world.step(dt, 48, 40);
    t += dt;
    for (const j of joints.values())
      if (Vec2.distance(j.getAnchorA(), j.getAnchorB()) > 0.025)
        throw Error(
          "Constraint drift. Reduce motor speed or check link lengths.",
        );
  }
  function frame() {
    const f: Frame = {};
    for (const p of parts) {
      const b = bodies.get(p.id);
      let v = initial(p);
      if (b) {
        let pos = b.getPosition(),
          vel = b.getLinearVelocity();
        v = {
          ...v,
          x: pos.x / s,
          y: pos.y / s,
          a: b.getAngle(),
          vx: vel.x,
          vy: vel.y,
          w: b.getAngularVelocity(),
        };
      }
      const drive = drives.get(p.id);
      if (drive) {
        v.a = drive[0] + t * drive[1];
        v.w = drive[1];
      }
      if (!Number.isFinite(v.x + v.y + v.a))
        throw Error("Solver diverged. Check masses and stiffness.");
      f[p.id] = v;
    }
    if (atwood && pulley) {
      const [a, b] = wheelLoads as Part[];
      const acc = (g * (a.mass - b.mass)) / (a.mass + b.mass),
        d = (acc * t * t) / 2 / s;
      if (Math.abs(d) > Math.min(...ropes.map(length)) - 30)
        throw Error("Pulley travel limit reached. Reset to run again.");
      f[pulley.id].a = -d / pulley.r;
      f[pulley.id].w = (-acc * t) / (s * pulley.r);
      [a, b].forEach((p, i) => {
        let sign = i ? -1 : 1;
        f[p.id].y += sign * d;
        f[p.id].vy = sign * acc * t;
        const r = f[ropes[i].id];
        r.len += sign * d;
        r.y += (sign * d) / 2;
      });
    }
    for (const {
      p,
      pair: [a, b],
    } of connectors) {
      if (!a || !b) continue;
      const A = a.getPosition(),
        B = b.getPosition();
      Object.assign(f[p.id], {
        x: (A.x + B.x) / 2 / s,
        y: (A.y + B.y) / 2 / s,
        len: Vec2.distance(A, B) / s,
        a: Math.atan2(B.y - A.y, B.x - A.x),
        w:
          ((B.x - A.x) * (b.getLinearVelocity().y - a.getLinearVelocity().y) -
            (B.y - A.y) * (b.getLinearVelocity().x - a.getLinearVelocity().x)) /
          Math.max(1e-12, Vec2.distance(A, B) ** 2),
      });
    }
    return f;
  }
  function measure(f: Frame, p: Part, last?: Sample): Sample {
    const v = f[p.id],
      b = bodies.get(p.id);
    const row: Sample = {
      "Time (s)": t,
      "X (m)": v.x * s,
      "Y (m)": v.y * s,
      "Angle (rad)": v.a,
      "ω (rad/s)": v.w,
    };
    if ((b && !b.isStatic()) || (atwood && wheelLoads.includes(p))) {
      const K =
          0.5 *
          (p.mass * (v.vx ** 2 + v.vy ** 2) +
            (b?.getInertia() || 0) * v.w ** 2),
        U = -p.mass * g * v.y * s;
      Object.assign(row, {
        "Vy (m/s)": v.vy,
        "Vx (m/s)": v.vx,
        "Speed (m/s)": Math.hypot(v.vx, v.vy),
        "Kinetic (J)": K,
        "Potential (J)": U,
        "Total (J)": K + U,
      });
      if (last && t > last["Time (s)"])
        row["Ay (m/s²)"] = (v.vy - last["Vy (m/s)"]) / (t - last["Time (s)"]);
      const j = joints.get(p.id);
      if (j) row["Reaction (N)"] = j.getReactionForce(1 / dt).length();
    }
    if (p.kind === "spring") {
      row["Extension (m)"] = (v.len - p.rest) * s;
      row["Elastic (J)"] = 0.5 * p.k * row["Extension (m)"] ** 2;
    }
    return row;
  }
  return {
    step,
    frame,
    measure,
    mode: gear.length
      ? "Prescribed gears"
      : atwood
        ? "Ideal pulley dynamics"
        : "Rigid-body dynamics",
    get time() {
      return t;
    },
  };
}
