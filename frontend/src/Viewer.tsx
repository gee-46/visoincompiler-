import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { OrbitControls, Edges, Line } from "@react-three/drei";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import * as T from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useEffect, useMemo, useState } from "react";
import { initial, type Frame } from "./physics";
import { length, type Result } from "./scene";
const palette: Record<string, string> = {
  Enamel: "#c73519",
  Steel: "#989797",
  Brass: "#d59c42",
  Aluminum: "#c6c4bc",
  Copper: "#b35427",
  Rubber: "#332d28",
};
function Studio() {
  const { scene, gl } = useThree();
  useFrame(() => {
    gl.domElement.dataset.frame = String(gl.info.render.frame);
  });
  useEffect(() => {
    let room = new RoomEnvironment(),
      gen = new T.PMREMGenerator(gl),
      env = gen.fromScene(room, 0.04);
    scene.environment = env.texture;
    return () => {
      scene.environment = null;
      env.dispose();
      gen.dispose();
      room.dispose();
    };
  }, [scene, gl]);
  return null;
}
function Solid({
  data,
  style,
  active,
  ghost,
  section,
}: {
  data: Result["assembly"][number]["meshes"][number];
  style: string;
  active: boolean;
  ghost: boolean;
  section: boolean;
}) {
  const geo = useMemo(() => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(data.vertices, 3));
    g.setIndex(data.indices);
    const flat = toCreasedNormals(g, Math.PI / 5);
    g.dispose();
    return flat;
  }, [data]);
  useEffect(() => () => geo.dispose(), [geo]);
  const mat = data.material,
    tech = style === "Illustration",
    wire = style === "Engineering";
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial
        color={tech && mat !== "Enamel" ? "#ffe7bd" : palette[mat]}
        metalness={
          tech ? 0.02 : mat === "Rubber" ? 0 : mat === "Enamel" ? 0.36 : 0.83
        }
        roughness={mat === "Rubber" ? 0.8 : 0.32}
        clippingPlanes={
          section ? [new T.Plane(new T.Vector3(0, 0, -1), 0)] : []
        }
        transparent={ghost}
        opacity={ghost ? 0.4 : 1}
        side={T.DoubleSide}
      />
      {(active || tech || wire) && (
        <Edges
          threshold={wire ? 1 : 24}
          color={active && !tech ? "#ed591e" : "#301d11"}
        />
      )}
    </mesh>
  );
}
export function Viewer({
  result,
  frame,
  select,
  selected,
  mini = false,
  trail = [],
}: {
  result: Result;
  frame?: Frame;
  select?: (id: string) => void;
  selected?: string;
  mini?: boolean;
  trail?: [number, number, number][];
}) {
  const [style, set] = useState(mini ? "Illustration" : "Studio"),
    [view, rotate] = useState("Iso"),
    [ortho, toggle] = useState(true),
    [explode, spread] = useState(false),
    [isolated, isolate] = useState(false),
    [ghost, hide] = useState(false),
    [section, cut] = useState(false),
    [reset, fit] = useState(0);
  const { scene, assembly } = result;
  const bounds = useMemo(() => {
    const box = new T.Box3();
    for (const p of scene.parts) {
      const v = initial(p),
        r = Math.max(p.r, p.h / 2),
        dx = (Math.abs(Math.cos(v.a)) * v.len) / 2,
        dy = (Math.abs(Math.sin(v.a)) * v.len) / 2;
      if (p.kind === "piston")
        box.expandByPoint(
          new T.Vector3(
            v.x + 3.1 * p.h * Math.cos(v.a),
            -v.y - 3.1 * p.h * Math.sin(v.a),
            0,
          ),
        );
      for (const sign of [-1, 1])
        box.expandByPoint(
          new T.Vector3(v.x + sign * (r + dx), -v.y + sign * (r + dy), 0),
        );
    }
    return box;
  }, [scene]);
  const target = useMemo(() => bounds.getCenter(new T.Vector3()), [bounds]),
    size = useMemo(() => bounds.getSize(new T.Vector3()), [bounds]);
  const offset: Record<string, [number, number, number]> = {
    Iso: [0.46, 0.34, 1],
    Front: [0, 0, 1],
    Side: [1, 0, 0],
    Top: [0, 1, 0.0001],
  };
  const dist = Math.max(size.x, size.y, 180) * 1.65;
  return (
    <div
      className="viewer"
      style={{ background: style === "Engineering" ? "#e7e6df" : undefined }}
    >
      {!mini && (
        <div className="viewtools">
          <select
            aria-label="Rendering"
            value={style}
            onChange={(e) => set(e.target.value)}
          >
            {["Studio", "Illustration", "Engineering"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <select
            aria-label="Camera"
            value={view}
            onChange={(e) => rotate(e.target.value)}
          >
            {Object.keys(offset).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button onClick={() => fit(reset + 1)}>Fit</button>
          <button onClick={() => toggle(!ortho)}>
            {ortho ? "Ortho" : "Perspective"}
          </button>
          {[
            [explode, spread, "Explode"],
            [isolated, isolate, "Isolate"],
            [ghost, hide, "Ghost"],
            [section, cut, "Section"],
          ].map(([on, fn, label]) => (
            <button
              key={String(label)}
              className={on ? "active" : ""}
              onClick={() => typeof fn === "function" && fn(!on)}
            >
              {String(label)}
            </button>
          ))}
        </div>
      )}
      <Canvas
        key={view + ortho + reset}
        orthographic={ortho}
        shadows={!mini}
        dpr={[1, scene.quality === "Draft" ? 1 : 1.75]}
        gl={{
          preserveDrawingBuffer: true,
          antialias: true,
          localClippingEnabled: true,
        }}
        camera={{
          position: target
            .clone()
            .addScaledVector(new T.Vector3(...offset[view]), dist),
          near: 0.1,
          far: 50000,
          fov: 42,
        }}
        frameloop="demand"
      >
        <Fit size={size} ortho={ortho} />
        <Studio />
        <ambientLight intensity={0.46} />
        <directionalLight
          position={[360, 90, 950]}
          intensity={2.4}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-1200}
          shadow-camera-right={1200}
          shadow-camera-bottom={-1200}
          shadow-camera-top={1200}
          shadow-camera-far={3000}
        />
        <mesh receiveShadow position={[400, -260, -50]}>
          <planeGeometry args={[4000, 4000]} />
          <shadowMaterial transparent opacity={0.1} />
        </mesh>
        <OrbitControls
          makeDefault
          target={target}
          enableZoom={!mini}
          enablePan={!mini}
        />
        {assembly.map(({ id, meshes, z }, i) => {
          const p = scene.parts.find((p) => p.id === id)!,
            v = frame?.[id] || initial(p);
          if (isolated && selected && selected !== id) return null;
          return (
            <group
              key={id}
              position={[v.x, -v.y, z + (explode ? i * 50 : 0)]}
              rotation={[0, 0, -v.a]}
              scale={[
                ["spring", "rope", "damper"].includes(p.kind)
                  ? v.len / length(p)
                  : 1,
                1,
                1,
              ]}
              onClick={(e) => {
                e.stopPropagation();
                select?.(id);
              }}
            >
              {meshes.map((m, j) => (
                <group
                  key={j}
                  position-x={
                    j === 2 && p.kind === "piston"
                      ? (p.x - v.x) * Math.cos(v.a) +
                        (p.y - v.y) * Math.sin(v.a)
                      : 0
                  }
                >
                  <Solid
                    data={m}
                    active={selected === id}
                    style={style}
                    ghost={ghost}
                    section={section}
                  />
                </group>
              ))}
              {style === "Engineering" && (
                <>
                  <axesHelper args={[45]} />
                  <mesh position-z={p.depth + 4}>
                    <sphereGeometry args={[3, 12, 8]} />
                    <meshBasicMaterial color="#a7220f" />
                  </mesh>
                  {selected === id && (
                    <group position-z={p.depth + 8}>
                      <Line
                        points={[
                          [-v.len / 2 || -p.r, -p.r - 18, 0],
                          [-v.len / 2 || -p.r, -p.r - 28, 0],
                          [v.len / 2 || p.r, -p.r - 28, 0],
                          [v.len / 2 || p.r, -p.r - 18, 0],
                        ]}
                        color="#381b12"
                      />
                      <Dimension
                        y={-p.r - 42}
                        value={(v.len || 2 * p.r) * scene.scale * 1000}
                      />
                    </group>
                  )}
                  {p.force !== 0 && p.kind !== "force" && (
                    <arrowHelper
                      args={[
                        new T.Vector3(
                          Math.sign(p.force) * Math.cos(v.a),
                          Math.sign(p.force) * Math.sin(v.a),
                          0,
                        ),
                        new T.Vector3(0, 0, p.depth + 6),
                        Math.min(150, 40 + Math.abs(p.force) * 3),
                        0xc53218,
                      ]}
                    />
                  )}
                </>
              )}
            </group>
          );
        })}
        {trail.length > 1 && (
          <Line points={trail} color="#b52a10" lineWidth={2} />
        )}
        {style === "Engineering" &&
          result.edges.map((e, i) => {
            const p = scene.parts.find((p) => p.id === e.b)!,
              ref = initial(p),
              v = frame?.[p.id] || ref,
              delta = v.a - ref.a;
            const x =
              v.x +
              (e.x - ref.x) * Math.cos(delta) -
              (e.y - ref.y) * Math.sin(delta);
            const y =
              v.y +
              (e.x - ref.x) * Math.sin(delta) +
              (e.y - ref.y) * Math.cos(delta);
            return (
              <Line
                key={i}
                points={[
                  [x, -y, -50],
                  [x, -y, 100],
                ]}
                color="red"
                dashed
              />
            );
          })}
      </Canvas>
    </div>
  );
}
function Dimension({ y, value }: { y: number; value: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    return new T.CanvasTexture(canvas);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const label = value.toFixed(1) + " mm";
  useEffect(() => {
    const ctx = texture.image.getContext("2d")!;
    ctx.fillStyle = "#fffaf2";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#291810";
    ctx.font = "28px monospace";
    ctx.textAlign = "center";
    ctx.fillText(label, 128, 42);
    texture.needsUpdate = true;
  }, [texture, label]);
  return (
    <sprite position={[0, y, 0]} scale={[72, 18, 1]} renderOrder={2}>
      <spriteMaterial map={texture} depthTest={false} />
    </sprite>
  );
}
function Fit({ size, ortho }: { size: T.Vector3; ortho: boolean }) {
  const { camera, size: screen, invalidate } = useThree();
  useEffect(() => {
    camera.zoom = ortho
      ? 0.73 *
        Math.min(
          screen.width / Math.max(120, size.x),
          screen.height / Math.max(120, size.y),
        )
      : Math.min(1, screen.width / screen.height);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, ortho, screen, invalidate]);
  return null;
}
