import * as T from "three";
import type { Item } from "./design";
const tau = Math.PI * 2;
// A single indexed boundary. Loops run up the outside, across the cap,
// down the bore and back to the bottom. A solid uses two center fans.
export function fastener(o: Item, fine = false) {
  const nut = o.kind === "Nut",
    screw = o.kind === "Socket screw",
    head = o.kind !== "Threaded rod" && !nut;
  const { pitch, clearance, chamfer, thread, detail } = o.params;
  const r = o.w / 2,
    H = o.h,
    headH = r * 1.25,
    N = fine ? 96 : 48;
  const step = pitch / (fine ? 32 : 16),
    offset = nut ? o.params.phase || 0 : 0;
  const levels = [0];
  if (detail)
    for (
      let j = Math.floor(offset / step) + 1;
      j * step < offset + H - 1e-10;
      j++
    ) {
      const local = j * step - offset;
      if (local > 1e-10) levels.push(local);
    }
  levels.push(H);
  const verts: number[] = [],
    idx: number[] = [];
  const flat = (t: number, width: number) =>
    width / 2 / Math.cos(((t + Math.PI / 6) % (Math.PI / 3)) - Math.PI / 6);
  const profile = (t: number, y: number) => {
    if (!detail || (!nut && y > thread)) return r + (nut ? clearance : 0);
    const phase = (y + (nut ? o.params.phase || 0 : 0)) / pitch - t / tau;
    return (
      r -
      Math.min(0.57 * pitch, r * 0.25) *
        Math.min(
          1,
          Math.max(0, Math.abs(phase - Math.round(phase)) * 2.6 - 0.14),
        ) +
      (nut ? clearance : 0)
    );
  };
  function loop(y: number, fn: (t: number) => number) {
    const start = verts.length / 3;
    for (let i = 0; i < N; i++) {
      const t = (i * tau) / N,
        rad = fn(t);
      verts.push(rad * Math.cos(t), y, rad * Math.sin(t));
      if (start) {
        const a = start + i,
          b = start + ((i + 1) % N);
        idx.push(a - N, a, b, b, b - N, a - N);
      }
    }
    return start;
  }
  const c = Math.min(chamfer, r * 0.2, H * 0.12);
  if (nut) {
    loop(0, (t) => flat(t, o.params.head) - c);
    loop(c || H * 0.02, (t) => flat(t, o.params.head));
    loop(H - (c || H * 0.02), (t) => flat(t, o.params.head));
    loop(H, (t) => flat(t, o.params.head) - c);
    for (const y of levels.reverse()) loop(y, (t) => profile(t, y));
    const end = verts.length / 3 - N;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      idx.push(end + i, i, j, j, end + j, end + i);
    }
  } else {
    for (const y of levels) loop(y, (t) => profile(t, y) - Math.max(0, c - y));
    let top = H;
    if (head) {
      const radial = (t: number) =>
        screw ? o.params.head / 2 : flat(t, o.params.head);
      loop(H, radial);
      top += headH;
      loop(top - (c || headH * 0.05), radial);
      loop(top, (t) => radial(t) - c);
      if (screw) {
        loop(top, (t) => flat(t, r));
        top -= headH * 0.6;
        loop(top, (t) => flat(t, r));
      }
    }
    const center = verts.length / 3,
      last = center - N;
    verts.push(0, 0, 0, 0, top, 0);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      idx.push(center, i, j, center + 1, last + j, last + i);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
