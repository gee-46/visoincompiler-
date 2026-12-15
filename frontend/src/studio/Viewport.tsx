import { Canvas, useThree, useFrame } from "@react-three/fiber";
import {
  Grid,
  OrbitControls,
  TransformControls,
  Edges,
} from "@react-three/drei";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { build, pose } from "./geometry";
import { dispose } from "./io";
import type { Design, Item } from "./design";
import { download } from "../store";
export const cameras = [
  "Iso",
  "Front",
  "Back",
  "Left",
  "Right",
  "Top",
  "Dollhouse",
  "Furniture",
  "Walk",
  "Cabin",
];
export const presets = [
  "Studio",
  "Illustration",
  "Draft",
  "Wireframe",
  "High realism",
];
export const environments = [
  "Warm studio",
  "White studio",
  "Industrial",
  "Daylight",
  "Sunset",
  "Architectural",
  "Evening",
];
export type Handle = {
  bookmark: () => Design["bookmarks"][number];
  png: (n: number) => void;
};
type Props = {
  s: Design;
  selected: string[];
  pick: (id: string, shift: boolean, slot: string) => void;
  edit: (id: string, q: Partial<Item>) => void;
  mode: string;
  view: string;
  style: string;
  snap: boolean;
  spin: boolean;
  iso: boolean;
  section: boolean;
  explode: boolean;
  solo: boolean;
  fit: number;
  handle: MutableRefObject<Handle | null>;
};
function Piece({
  o,
  index,
  opts,
  extent,
}: {
  o: Item;
  index: number;
  opts: Props;
  extent: number;
}) {
  const { s, mode, selected, pick, edit, view, style } = opts;
  const active = selected.includes(o.id),
    focus = selected[0] === o.id;
  const token = JSON.stringify({
    ...o,
    x: 0,
    y: 0,
    z: 0,
    rotation: 0,
    roll: 0,
    tilt: 0,
    mesh: o.mesh?.length,
  });
  const group = useMemo(
    () => build(o, s.quality === "Fine"),
    [token, s.quality],
  );
  const [object, ref] = useState<T.Group | null>(null);
  const { invalidate } = useThree();
  useEffect(() => () => dispose(group), [group]);
  useEffect(() => {
    pose(group, o);
    if (opts.explode) group.position.y += index * extent * 0.12;
    group.traverse((m) => {
      if (!(m instanceof T.Mesh)) return;
      if (o.kind === "Room") {
        m.visible = !(
          (view === "Dollhouse" || view === "Top") &&
          ["Wall south", "Wall south frame", "Ceiling", "Wall east"].includes(
            m.name,
          )
        );
      }
      for (const mat of [m.material].flat()) {
        mat.wireframe = style === "Wireframe";
        mat.clippingPlanes = opts.section
          ? [new T.Plane(new T.Vector3(-1, 0, 0), o.x)]
          : [];
        if (!mat.userData.nativeColor && mat.color)
          mat.userData.nativeColor = mat.color.getHexString();
        if (mat.color && mat.userData.nativeColor)
          mat.color.set(
            style === "Illustration"
              ? mat.userData.nativeColor === o.color.slice(1)
                ? "#c43b20"
                : "#f9e6bd"
              : "#" + mat.userData.nativeColor,
          );
        mat.needsUpdate = true;
      }
    });
    invalidate();
  }, [group, o, style, opts.section, opts.explode, index, extent, view]);

  if (
    o.hidden ||
    (opts.solo && !active) ||
    (view === "Dollhouse" && o.kind === "Roof") ||
    (view === "Furniture" &&
      ["Room", "Wall", "Window", "Door", "Roof"].includes(o.kind))
  )
    return null;
  return (
    <>
      <primitive
        object={group}
        ref={ref}
        onClick={(e: {
          stopPropagation: () => void;
          shiftKey: boolean;
          object: T.Object3D;
          delta: number;
        }) => {
          if (e.delta > 4) return;
          e.stopPropagation();
          pick(o.id, e.shiftKey, e.object.name);
        }}
      />
      {active && mode !== "select" && o.kind !== "Room" && (
        <boxHelper
          args={[group, 0xb64119]}
          key={
            group.uuid +
            JSON.stringify([o.x, o.y, o.z, o.rotation, opts.explode])
          }
        />
      )}
      {style === "Illustration" && (
        <group
          position={[
            o.x,
            o.y + (opts.explode ? index * extent * 0.12 : 0),
            o.z,
          ]}
          rotation={[
            (o.tilt * Math.PI) / 180,
            (o.rotation * Math.PI) / 180,
            (o.roll * Math.PI) / 180,
            "YXZ",
          ]}
          scale-x={o.mirror ? -1 : 1}
        >
          {group.children
            .filter((m) => m instanceof T.Mesh && m.visible)
            .slice(0, 65)
            .map((m) => (
              <group
                key={m.uuid}
                position={m.position}
                rotation={m.rotation}
                scale={m.scale}
              >
                <Edges
                  geometry={(m as T.Mesh).geometry}
                  color="#341b12"
                  threshold={28}
                />
              </group>
            ))}
        </group>
      )}
      {object &&
        focus &&
        !o.locked &&
        !opts.explode &&
        ["translate", "rotate", "scale"].includes(mode) && (
          <TransformControls
            object={object}
            mode={mode as "translate" | "rotate" | "scale"}
            size={0.68}
            translationSnap={opts.snap ? s.grid : null}
            rotationSnap={opts.snap ? Math.PI / 12 : null}
            onMouseUp={() => {
              const q = {
                x: object.position.x,
                y: object.position.y,
                z: object.position.z,
                rotation: (object.rotation.y * 180) / Math.PI,
                tilt: (object.rotation.x * 180) / Math.PI,
                roll: (object.rotation.z * 180) / Math.PI,
                w: o.w * Math.abs(object.scale.x),
                h: o.h * Math.abs(object.scale.y),
                d: o.d * Math.abs(object.scale.z),
              };
              object.scale.set(1, 1, 1);
              pose(object, o);
              edit(o.id, q);
            }}
          />
        )}
    </>
  );
}
const views: Record<string, number[]> = {
  Iso: [0.95, 0.76, 1.35],
  Front: [0, 0, 1],
  Back: [0, 0, -1],
  Left: [-1, 0, 0],
  Right: [1, 0, 0],
  Top: [0, 1, 0.00001],
  Dollhouse: [0.78, 1.2, 1.12],
};
function Stage(opts: Props) {
  const { gl, camera, scene, size, invalidate } = useThree();
  const { s, view, iso, fit, handle } = opts;
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const bounds = new T.Box3();
  for (const o of s.objects.filter(
    (q) => !q.hidden && (!opts.solo || opts.selected.includes(q.id)),
  )) {
    bounds.expandByPoint(new T.Vector3(o.x - o.w / 2, o.y, o.z - o.d / 2));
    bounds.expandByPoint(
      new T.Vector3(
        o.x + o.w / 2,
        o.y +
          o.h +
          (["Bolt", "Socket screw"].includes(o.kind) ? o.w * 0.625 : 0),
        o.z + o.d / 2,
      ),
    );
  }
  const center = bounds.getCenter(new T.Vector3()),
    span = bounds.getSize(new T.Vector3());
  const extent = Math.max(0.005, span.x, span.y, span.z);
  const idx = environments.indexOf(s.environment),
    light =
      [
        "#ffe6cc",
        "#ffffff",
        "#bad4f2",
        "#fff9d8",
        "#ff9960",
        "#fffaed",
        "#ffa862",
      ][idx] || "#fff";
  useEffect(() => {
    const env = new RoomEnvironment(),
      gen = new T.PMREMGenerator(gl),
      map = gen.fromScene(env, 0.04);
    scene.environment = map.texture;
    scene.environmentIntensity = idx === 6 ? 0.38 : 1;
    invalidate();
    return () => {
      scene.environment = null;
      map.dispose();
      gen.dispose();
      env.dispose();
    };
  }, [gl, scene, idx]);
  useEffect(() => {
    const ctrl = controls.current;
    if (!ctrl) return;
    const a = views[view] || views.Iso;
    const bookmark = s.bookmarks[Number(view.split(" ")[1]) - 1];
    const distance =
      extent *
      (s.studio === "Mechanical" ? 2.22 : 1.96) *
      Math.max(1, size.height / size.width);
    camera.position
      .copy(center)
      .addScaledVector(new T.Vector3(...a).normalize(), distance);
    camera.near = extent * 0.0008;
    camera.far = Math.max(50, extent * 400);
    camera.zoom = iso ? (Math.min(size.width, size.height) * 0.68) / extent : 1;
    ctrl.target.copy(center);
    if (view === "Walk" || view === "Cabin") {
      camera.position.set(
        center.x,
        view === "Walk" ? 1.58 : 0.95,
        view === "Walk" ? center.z + span.z * 0.29 : 0.35,
      );
      ctrl.target
        .copy(camera.position)
        .add(
          view === "Walk"
            ? new T.Vector3(0, -0.18, -1)
            : new T.Vector3(1, 0, 0),
        );
    }
    if (bookmark) {
      camera.position.set(...bookmark.eye);
      ctrl.target.set(...bookmark.target);
    }
    camera.updateProjectionMatrix();
    ctrl.update();
    invalidate();
  }, [view, fit, camera, size.width, size.height, iso, opts.solo, s.id]);
  useEffect(() => {
    handle.current = {
      bookmark: () => ({
        eye: camera.position.toArray(),
        target: controls.current!.target.toArray(),
      }),
      png: (mult) => {
        const ratio = gl.getPixelRatio();
        gl.setPixelRatio(mult);
        gl.render(scene, camera);
        gl.domElement.toBlob((blob) => {
          if (blob) download(blob, s.name + ".png");
        });
        gl.setPixelRatio(ratio);
        invalidate();
      },
    };
    return () => {
      handle.current = null;
    };
  }, [camera, gl, s.name]);
  useEffect(() => {
    function move(e: KeyboardEvent) {
      if (
        (view !== "Walk" && view !== "Cabin") ||
        (e.target as HTMLElement).matches("input,select,textarea")
      )
        return;
      const key = e.key.toLowerCase(),
        ctrl = controls.current;
      if (!ctrl || !["w", "a", "s", "d"].includes(key)) return;
      const dir = camera.getWorldDirection(new T.Vector3());
      dir.y = 0;
      dir.normalize();
      if (key === "a" || key === "d") dir.cross(camera.up);
      dir.multiplyScalar(key === "w" || key === "d" ? 0.14 : -0.14);
      camera.position.add(dir);
      ctrl.target.add(dir);
      ctrl.update();
      invalidate();
    }
    window.addEventListener("keydown", move);
    return () => window.removeEventListener("keydown", move);
  }, [view, camera]);
  return (
    <>
      <ambientLight color={light} intensity={idx === 6 ? 0.35 : 0.58} />
      <directionalLight
        position={[
          center.x + extent * (idx === 4 ? -1 : 1),
          extent * 1.85,
          extent * 0.82,
        ]}
        color={light}
        intensity={idx === 6 ? 1 : 2.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={0.0001}
        shadow-camera-far={extent * 10 + 10}
        shadow-bias={-0.00025}
      />
      <OrbitControls
        makeDefault
        ref={controls}
        autoRotate={opts.spin}
        autoRotateSpeed={1.4}
        enableDamping
        enabled
      />
      {opts.style !== "High realism" && (
        <Grid
          position={[0, -extent * 0.002, 0]}
          args={[extent * 6, extent * 6]}
          cellSize={Math.max(s.grid, extent / 65)}
          sectionSize={Math.max(5 * s.grid, extent / 8)}
          cellColor="#b8b1a6"
          sectionColor="#958470"
          fadeDistance={extent * 5}
          infiniteGrid
        />
      )}
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={-extent * 0.001}
        receiveShadow
      >
        <planeGeometry args={[extent * 10, extent * 10]} />
        <shadowMaterial opacity={0.18} />
      </mesh>
      {s.objects.map((o, i) => (
        <Piece key={o.id} o={o} index={i} opts={opts} extent={extent} />
      ))}
    </>
  );
}
export function Viewport(props: Props) {
  const { style, s } = props;
  return (
    <Canvas
      key={String(props.iso)}
      orthographic={props.iso}
      camera={{ fov: 42, position: [1, 1, 2], near: 0.0001, far: 2000 }}
      gl={{
        antialias: true,
        localClippingEnabled: true,
        preserveDrawingBuffer: true,
        toneMapping: T.ACESFilmicToneMapping,
      }}
      dpr={style === "Draft" ? 1 : [1, 2]}
      shadows={style !== "Draft"}
      frameloop={props.spin ? "always" : "demand"}
      style={{
        background:
          s.environment === "Evening"
            ? "#756359"
            : s.environment === "White studio"
              ? "#fff"
              : "radial-gradient(ellipse at 45% 35%,#fffdf5,#ded5c5)",
      }}
    >
      <Stage {...props} />
    </Canvas>
  );
}
