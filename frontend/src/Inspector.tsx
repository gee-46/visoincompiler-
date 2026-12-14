import { useStore } from "./store";
import { kinds, line, length, type Part } from "./scene";
export function Inspector({
  settings,
  refresh,
}: {
  settings: boolean;
  refresh: () => void;
}) {
  const { scene: s, edit, selected, result, mode } = useStore(),
    p = s.parts.find((q) => q.id === selected);
  function patch(data: Partial<Part>) {
    if (!p) return;
    const changed = { ...p, ...data, corrected: true, review: "" };
    if (changed.kind === "gear")
      changed.r = (changed.teeth * changed.module) / 2;
    const attached = (x: number, y: number) =>
      x === p.x && y === p.y
        ? [changed.x, changed.y]
        : line(p) && x === p.u && y === p.v
          ? [changed.u, changed.v]
          : [x, y];
    edit({
      ...s,
      parts: s.parts.map((q) => {
        if (q === p) return changed;
        const [x, y] = attached(q.x, q.y),
          [u, v] = line(q) ? attached(q.u, q.v) : [q.u, q.v];
        return { ...q, x, y, u, v };
      }),
    });
  }
  function numeric(key: keyof Part, title: string) {
    if (!p) return null;
    return (
      <label key={key}>
        {title}
        <input
          type="number"
          step="any"
          value={Number(Number(p[key]).toFixed(4))}
          onChange={(e) => patch({ [key]: Number(e.target.value) })}
        />
      </label>
    );
  }
  return (
    <aside>
      <h4>{settings ? "Settings" : "Inspector"}</h4>
      {settings && (
        <>
          <label>
            Geometry
            <select
              value={s.quality}
              onChange={(e) => edit({ ...s, quality: e.target.value })}
            >
              {["Draft", "Engineering", "High detail"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            m / unit
            <input
              type="number"
              step=".001"
              value={s.scale}
              onChange={(e) => edit({ ...s, scale: +e.target.value })}
            />
          </label>
        </>
      )}
      <select
        aria-label="Selected component"
        value={selected}
        onChange={(e) => useStore.setState({ selected: e.target.value })}
      >
        <option value="">Assembly • {s.parts.length} parts</option>
        {s.parts.map((q, i) => (
          <option value={q.id} key={q.id}>
            {i + 1}. {q.name || q.kind}
          </option>
        ))}
      </select>
      {!result && s.parts.length > 0 && mode === 1 && (
        <button className="red" onClick={refresh}>
          Rebuild model
        </button>
      )}
      {result && (
        <details open={mode === 1}>
          <summary>Graph • {result.edges.length} constraints</summary>
          <p>Estimated mobility {result.dof} DOF</p>
          {result.edges.map((e, i) => (
            <p key={i}>
              {s.parts.findIndex((q) => q.id === e.a) + 1} →{" "}
              {s.parts.findIndex((q) => q.id === e.b) + 1} · {e.type}
            </p>
          ))}
          {result.warnings.map((w, i) => (
            <p key={i} className="warn">
              {w}
            </p>
          ))}
        </details>
      )}
      {p ? (
        <>
          <h5>Component</h5>
          {p.review && (
            <p className="warn">
              {p.review} <button onClick={() => patch({})}>Confirm</button>
            </p>
          )}
          <label>
            Name
            <input
              value={p.name}
              placeholder={p.kind}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <label>
            Type
            <select
              value={p.kind}
              onChange={(e) => patch({ kind: e.target.value as Part["kind"] })}
            >
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {numeric("x", "X")}
          {numeric("y", "Y")}
          {line(p) ? (
            <>
              {numeric("u", "End X")}
              {numeric("v", "End Y")}
              <label>
                Length (mm)
                <input
                  type="number"
                  value={+(length(p) * s.scale * 1000).toFixed(2)}
                  onChange={(e) => {
                    let k = +e.target.value / (length(p) * s.scale * 1000);
                    if (Number.isFinite(k) && k > 0)
                      patch({
                        u: p.x + (p.u - p.x) * k,
                        v: p.y + (p.v - p.y) * k,
                      });
                  }}
                />
              </label>
            </>
          ) : (
            numeric("angle", "Rotation °")
          )}
          {p.kind === "gear" ? (
            <>
              {numeric("teeth", "Teeth")}
              {numeric("module", "Module")}
              {numeric("pressure", "Pressure °")}
              {numeric("bore", "Bore Ø")}
              {numeric("hub", "Hub Ø")}
              {numeric("backlash", "Backlash")}
              <p>Pitch Ø {p.teeth * p.module} units</p>
            </>
          ) : (
            numeric(
              "r",
              p.kind === "block" || (line(p) && p.kind !== "spring")
                ? "Half width"
                : "Radius",
            )
          )}
          {["block", "piston"].includes(p.kind) && numeric("h", "Height")}
          {numeric("depth", "Depth")}
          <label>
            Material
            <select
              value={p.material}
              onChange={(e) => patch({ material: e.target.value })}
            >
              {["Enamel", "Brass", "Steel", "Aluminum", "Copper", "Rubber"].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
          </label>
          <p>
            1 unit = {+(s.scale * 1000).toFixed(4)} mm. Depth is assumed. Mass
            is explicit.
          </p>
          <h5>Mechanics</h5>
          <label>
            Joint
            <select
              value={p.joint}
              onChange={(e) => patch({ joint: e.target.value })}
            >
              {["pivot", "fixed", "slider", "free"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {numeric("mass", "Mass (kg)")}
          {numeric("density", "Density kg/m³")}
          {numeric("friction", "Friction")}
          {numeric("bounce", "Restitution")}
          {["spring", "damper"].includes(p.kind) && (
            <>
              {numeric("k", "Stiffness N/m")}
              {numeric("rest", "Rest length")}
              {numeric("damping", "Damping Ns/m")}
              {numeric("coils", "Coils")}
              {numeric("wire", "Wire radius")}
            </>
          )}
          {numeric("motor", "Motor rad/s")}
          {numeric("force", "Force N")}
          {numeric("torque", "Torque Nm")}
          <button
            onClick={() =>
              edit({ ...s, parts: s.parts.filter((q) => q !== p) })
            }
          >
            Delete component
          </button>
        </>
      ) : (
        <p>
          Select a component to edit its geometry and physics. Start with an
          anchor, draw a line from it and add a circular mass at the end.
        </p>
      )}
      <h5>Input</h5>
      <p>
        OpenCV + geometric rules
        <br />
        Review inferred symbols and joints.
      </p>
      {s.preview && <img src={s.preview} alt="Cleaned input" />}
      {s.original.length > 0 && (
        <button onClick={() => edit({ ...s, parts: s.original })}>
          Restore original parts
        </button>
      )}
    </aside>
  );
}
