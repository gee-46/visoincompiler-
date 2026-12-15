import { z } from "zod";
import {
  item,
  kinds,
  validate,
  finish,
  materials,
  assetCopy,
  type Design,
  type Item,
  type Kind,
  fasteners,
} from "./design";
import { plan, vehicle, footprint, overlap, fits } from "./planner";
import { uid } from "../scene";
const actions = [
  "create_object",
  "delete_object",
  "duplicate_object",
  "transform_object",
  "resize_object",
  "update_material",
  "update_parameter",
  "apply_constraint",
  "arrange_scene",
  "generate_variation",
  "replace_object",
  "group_objects",
  "align_objects",
] as const;
const n = z.number().min(-1000).max(1000);
const command = z
  .object({
    action: z.enum(actions),
    targets: z.array(z.string()).max(200),
    parameters: z
      .object({
        kind: z.enum(kinds).optional(),
        color: z
          .string()
          .regex(/^#[0-9a-f]{6}$/i)
          .optional(),
        material: z
          .enum(Object.keys(materials) as [string, ...string[]])
          .optional(),
        slot: z
          .string()
          .regex(/^[A-Z][a-zA-Z ]*$/)
          .optional(),
        x: n.optional(),
        y: n.optional(),
        z: n.optional(),
        rotation: n.optional(),
        w: n.positive().optional(),
        h: n.positive().optional(),
        d: n.positive().optional(),
        key: z
          .enum([
            "pitch",
            "head",
            "clearance",
            "thread",
            "roof",
            "wheelbase",
            "wheel",
            "door",
            "spin",
            "spokes",
            "nose",
            "ride",
            "round",
            "retro",
          ])
          .optional(),
        value: n.optional(),
        to: z.string().optional(),
        constraint: z
          .enum(["lock", "concentric", "next", "top", "coincident"])
          .optional(),
        count: z.number().int().min(1).max(20).optional(),
        goal: z.number().int().min(0).max(3).optional(),
      })
      .strict(),
  })
  .strict();
export type Command = z.infer<typeof command>;
export const batch = z.array(command).min(1).max(30);
export function transact(s: Design, raw: unknown) {
  let next = structuredClone(s);
  for (const cmd of batch.parse(raw)) {
    const { targets, action, parameters: p } = cmd;
    const found = next.objects.filter((o) => targets.includes(o.id));
    if (
      found.length !== targets.length ||
      (!found.length &&
        !["create_object", "arrange_scene", "generate_variation"].includes(
          action,
        ))
    )
      throw Error("Select an existing component first.");
    if (found.some((o) => o.locked))
      throw Error("Unlock the selected objects before editing.");
    const other = next.objects.find((o) => o.id === p.to),
      group = uid();
    if (action === "arrange_scene") {
      next = plan(next, p.goal);
      continue;
    }
    if (action === "create_object") {
      if (!p.kind) throw Error("Choose a component.");
      for (let i = 0; i < (p.count || 1); i++) {
        const a = item(p.kind);
        next.objects.push({
          ...a,
          x: p.x ?? i * (a.w + 0.1),
          z: p.z || 0,
          y: p.y || 0,
          ...(p.color ? { color: p.color } : {}),
        });
      }
      continue;
    }
    if (action === "generate_variation" && !found.length) {
      next = plan(next, p.goal || 1);
      continue;
    }
    for (const o of found) {
      switch (action) {
        case "delete_object":
          next.objects = next.objects.filter((q) => q.id !== o.id);
          break;
        case "duplicate_object":
          for (let i = 0; i < (p.count || 1); i++) {
            const copy = assetCopy(o),
              a = (i * 2 * Math.PI) / (p.count || 1);
            Object.assign(copy, {
              x: o.x + (i + 1) * (o.w + 0.05),
              y: o.y,
              z: o.z,
            });
            if (other)
              Object.assign(copy, {
                x: other.x + Math.cos(a) * (other.w / 2 + o.w),
                z: other.z + Math.sin(a) * (other.d / 2 + o.d),
                rotation: -90 - (a * 180) / Math.PI,
              });
            next.objects.push(copy);
          }
          break;
        case "transform_object":
        case "resize_object":
          for (const k of ["x", "y", "z", "rotation", "w", "h", "d"] as const)
            if (p[k] !== undefined) o[k] = p[k];
          break;
        case "update_material":
          if (p.slot && p.color) o.slots[p.slot] = p.color;
          else if (p.material) Object.assign(o, finish(p.material, p.color));
          else if (p.color) o.color = p.color;
          else throw Error("Specify a color or material.");
          if (o.kind === "Imported") o.params.repaint = 1;
          break;
        case "update_parameter":
          if (
            !p.key ||
            p.value === undefined ||
            !Object.hasOwn(o.params, p.key)
          )
            throw Error("Parameter unavailable on " + o.name);
          o.params[p.key] = p.value;
          break;
        case "align_objects":
          o.z = found[0].z;
          break;
        case "group_objects":
          o.group = group;
          break;
        case "replace_object":
          if (!p.kind) throw Error("Choose a replacement.");
          Object.assign(
            o,
            item(p.kind, {
              id: o.id,
              x: o.x,
              y: o.y,
              z: o.z,
              rotation: o.rotation,
            }),
          );
          break;
        case "generate_variation":
          if (o.kind === "Car") o.params.nose = ((o.params.nose || 0) + 1) % 3;
          else {
            o.w *= 1.08;
            o.h *= 0.94;
          }
          break;
        case "apply_constraint": {
          if (p.constraint === "lock") {
            o.locked = true;
            break;
          }
          if (!other || other === o)
            throw Error("Select a different attachment target.");
          if (p.constraint === "next") {
            const room = next.objects.find((q) => q.kind === "Room"),
              b = footprint(other),
              a = footprint(o);
            const offsets = [
              [0, (a.d + b.d) / 2 + 0.1],
              [(a.w + b.w) / 2 + 0.1, 0],
              [-(a.w + b.w) / 2 - 0.1, 0],
              [0, -(a.d + b.d) / 2 - 0.1],
            ];
            const options = offsets.map(([x, z]) => ({
                ...o,
                x: other.x + x,
                z: other.z + z,
              })),
              valid = options.find((q) =>
                room
                  ? fits(q, room, next.objects)
                  : !next.objects.some(
                      (t) =>
                        t.id !== q.id && overlap(footprint(q), footprint(t)),
                    ),
              );
            if (!valid) throw Error("No free space beside " + other.name);
            Object.assign(o, valid);
          } else {
            o.x = other.x;
            o.z = other.z;
            if (p.constraint === "top") {
              if (o.w > other.w || o.d > other.d)
                throw Error("Support is too small.");
              o.y = other.y + other.h;
              o.support = other.id;
            }
            if (p.constraint === "concentric") {
              o.mate = other.id;
              o.rotation = other.rotation;
            }
            if (p.constraint === "coincident") o.y = other.y;
          }
          break;
        }
      }
    }
  }
  return validate(next);
}
const colors: Record<string, string> = {
  "british racing green": "#004225",
  "dark green": "#184931",
  "olive green": "#717638",
  red: "#bb301b",
  blue: "#305786",
  white: "#f7f3eb",
  black: "#171819",
  green: "#42745c",
  orange: "#db6818",
  pink: "#d58998",
  yellow: "#dca839",
  gray: "#93928e",
  brown: "#794f39",
  purple: "#655283",
};
export function parse(text: string, s: Design, selected: string[]): Command[] {
  const t = text.toLowerCase().trim(),
    obj = s.objects.find((o) => o.id === selected[0]),
    cmds: Command[] = [];
  const of = (k: Kind) => s.objects.filter((o) => o.kind === k);
  const add = (
    action: Command["action"],
    parameters: Command["parameters"],
    targets = selected,
  ) => cmds.push({ action, parameters, targets });
  const color =
    t.match(/#[0-9a-f]{6}/)?.[0] ||
    Object.entries(colors).find(([k]) => t.includes(k))?.[1];
  const material = Object.keys(materials).find((m) =>
    t.includes(m.toLowerCase()),
  );
  const target = t.includes("wall")
    ? of("Room")
    : t.includes("car") || t.includes("vehicle")
      ? of("Car")
      : t.includes("chair")
        ? of("Chair")
        : t.includes("sofa")
          ? of("Sofa")
          : t.includes("metallic parts")
            ? s.objects.filter((o) => o.metal > 0.5)
            : [];
  const ids =
    target.length && !target.includes(obj!)
      ? target.map((o) => o.id)
      : selected;
  if (
    /^(add|create|insert|design|generate|build|place a )/.test(t) &&
    !t.includes("alternative") &&
    !t.includes("front-end")
  ) {
    for (const part of t.split(/ and |, /)) {
      const kind = [...kinds]
        .sort((a, b) => b.length - a.length)
        .find((k) => part.includes(k.toLowerCase()) && k !== "Imported");
      if (!kind)
        throw Error("Name a supported library part or use a profile sketch.");
      const count = part.includes("two ")
        ? 2
        : part.includes("three ")
          ? 3
          : Number(part.match(/\d+/)?.[0] || 1);
      add("create_object", { kind, count, color }, []);
    }
    if (of("Room").length) add("arrange_scene", { goal: 3 }, []);
    return cmds;
  }
  if (color || material) add("update_material", { color, material }, ids);
  if (t.includes("wheels black"))
    add("update_material", { slot: "Rims", color: "#191919" }, ids);
  if (t.includes("next to") || t.includes("beside")) {
    const q = of(t.includes("desk") ? "Desk" : "Table")[0];
    add("apply_constraint", { constraint: "next", to: q?.id }, ids);
  }
  if (/longer|shorter/.test(t) && obj) {
    const m = t.match(/([\d.]+)\s*(mm|millimeter|cm|centimeter|m|meter|inch)/);
    if (!m) throw Error("Specify a length and unit, for example 20 mm.");
    add("resize_object", {
      h:
        obj.h +
        (t.includes("longer") ? 1 : -1) *
          Number(m[1]) *
          (m[2].startsWith("c")
            ? 0.01
            : m[2] === "inch"
              ? 0.0254
              : m[2] === "m" || m[2] === "meter"
                ? 1
                : 0.001),
    });
  }
  if (/wider|lower|taller/.test(t) && obj)
    add("resize_object", {
      w: t.includes("wider") ? obj.w * 1.1 : obj.w,
      h: t.includes("lower")
        ? obj.h * 0.92
        : t.includes("taller")
          ? obj.h * 1.1
          : obj.h,
    });
  if (/round/.test(t) && t.includes("edge"))
    add("update_parameter", { key: "round", value: 0.075 });
  if (/retro|1970/.test(t))
    add("update_parameter", { key: "retro", value: 1 }, ids);
  if (/five.spoke/.test(t))
    add("update_parameter", { key: "spokes", value: 5 }, ids);
  if (t.includes("duplicate"))
    add("duplicate_object", {
      count: t.includes("four") ? 4 : Number(t.match(/\d+/)?.[0] || 1),
      to: t.includes("around") ? of("Table")[0]?.id : undefined,
    });
  if (t.includes("align")) add("align_objects", {});
  if (t.startsWith("delete")) add("delete_object", {});
  if (t.startsWith("group")) add("group_objects", {});
  if (t.includes("keep") && t.includes("wardrobe"))
    add(
      "apply_constraint",
      { constraint: "lock" },
      of("Wardrobe").map((o) => o.id),
    );
  if (/arrange|spacious|window|walking|longest wall/.test(t))
    add("arrange_scene", { goal: t.includes("window") ? 1 : 0 }, []);
  if (/variation|front.end|alternative/.test(t)) add("generate_variation", {});
  if (!cmds.length)
    throw Error(
      "Try “Make this chair dark green”, “Add two plants” or “Arrange my room”.",
    );
  return cmds;
}
