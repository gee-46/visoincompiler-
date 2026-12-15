import { useEffect, useState, lazy, Suspense, useRef } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  MonitorCheck,
  PackageOpen,
  PencilLine,
  Cog,
  Menu,
  ScanLine,
  Orbit,
  PenTool,
  Play,
  Pause,
} from "lucide-react";
import { Evolution, Collection } from "./studio/Plates";
import { api, example, examples, type Result } from "./scene";
import { Diagram } from "./Drawing";
const Viewer = lazy(() =>
  import("./Viewer").then((m) => ({ default: m.Viewer })),
);
import { solver, type Frame } from "./physics";
export function Brand() {
  return (
    <a className="brand" href="#home">
      <svg
        width="36"
        height="36"
        viewBox="-20 -20 40 40"
        fill="currentColor"
        aria-hidden="true"
      >
        <circle r="15" />
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + 36 * i + ")"}
            d="M-4 -12L-3 -19H3L4 -12Z"
          />
        ))}
        <path fill="#fff8e8" d="M-11 -8H-5L0 3L5 -8H11L3 10H-3Z" />
      </svg>
      VisionCompiler
    </a>
  );
}
function Demo() {
  const ref = useRef<HTMLElement>(null),
    [visible, display] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver((items) =>
      display(items[0].isIntersecting),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const [i, set] = useState(3),
    [data, load] = useState<Result>(),
    [error, fail] = useState(""),
    [frame, show] = useState<Frame>(),
    [play, run] = useState(
      !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  useEffect(() => {
    let live = true;
    load(undefined);
    fail("");
    show(undefined);
    api("geometry/generate", example(i))
      .then((d) => live && load(d))
      .catch((e) => live && fail(e.message));
    return () => {
      live = false;
    };
  }, [i]);
  useEffect(() => {
    if (!data || !play || !visible) return;
    const sim = solver(data);
    let id = 0,
      last = performance.now(),
      carry = 0;
    function animate(t: number) {
      carry += Math.min(0.05, (t - last) / 1000);
      last = t;
      while (carry >= 1 / 240) {
        sim.step();
        carry -= 1 / 240;
      }
      show(sim.frame());
      id = requestAnimationFrame(animate);
    }
    id = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(id);
  }, [data, play, visible]);
  return (
    <section ref={ref} id="playground">
      <small>01 &nbsp; / &nbsp; Interactive playground</small>
      <h2>From a sketch to a working machine.</h2>
      <div className="tabs">
        {[0, 3, 9, 4, 5].map((j) => (
          <button
            key={j}
            className={i === j ? "active" : ""}
            onClick={() => set(j)}
          >
            {examples[j][0]}
          </button>
        ))}
      </div>
      <div className="spread">
        <Diagram parts={examples[i][2]} rough />
        <ArrowRight />
        {data ? (
          <Suspense fallback={<span>Opening viewer…</span>}>
            {visible && <Viewer mini result={data} frame={frame} />}
          </Suspense>
        ) : (
          <span>{error || "Building geometry…"}</span>
        )}
        <button aria-label="Toggle demo" onClick={() => run(!play)}>
          {play ? <Pause /> : <Play />}
        </button>
      </div>
      <a className="btn red" href={"#workspace/" + i}>
        Try this mechanism <ArrowUpRight />
      </a>
    </section>
  );
}
export default function Home() {
  const [menu, toggle] = useState(false);
  useEffect(() => {
    document.getElementById(location.hash.slice(1) || "home")?.scrollIntoView();
  }, []);
  return (
    <div className="home" id="home">
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter id="rough">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".055"
            numOctaves="3"
            result="n"
          />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="8" />
        </filter>
      </svg>
      <header>
        <Brand />
        <nav className={menu ? "open" : ""} onClick={() => toggle(false)}>
          <a href="#studios">Studios</a>
          <a href="#explore">Explore</a>
          <a href="#how">How it works</a>
          <a href="#docs">Learn</a>
          <a href="#projects">My projects</a>
        </nav>
        <a className="btn red" href="#studios">
          Open studio <ArrowUpRight />
        </a>
        <button
          className="menu"
          aria-label="Menu"
          onClick={() => toggle(!menu)}
        >
          <Menu />
        </button>
      </header>
      <main className="hero">
        <div>
          <small>
            <span className="rule" /> Anything you imagine. Everything you can
            build.
          </small>
          <h1>
            If you can sketch it,
            <br />
            you can <em>shape it.</em>
          </h1>
          <p>
            From the smallest mechanical part to the spaces we live in. Turn
            your ideas into editable three-dimensional designs with an
            intelligent creative workspace.
          </p>
          <div className="actions">
            <a className="btn red" href="#studios">
              <PencilLine />
              Start creating
            </a>
            <a className="btn" href="#explore">
              Explore designs <ArrowRight />
            </a>
          </div>
          <div className="benefits">
            <MonitorCheck />
            Local workspace <i />
            <PackageOpen />
            No subscription required
          </div>
        </div>
        <Evolution />
      </main>
      <section id="explore">
        <small>Design collection / 01 — 06</small>
        <h2>Six studios. One workbench.</h2>
        <Collection />
      </section>
      <nav className="legacyLinks">
        <a href="#playground">Playground</a>
        <a href="#workspace/new">Start drawing</a>
        <a href="#examples">Mechanical examples ↘</a>
      </nav>
      <Demo />
      <section id="how">
        <small>02 &nbsp; / &nbsp; How it works</small>
        <h2>Sketch. Compile. Simulate.</h2>
        <div className="steps">
          {[PenTool, ScanLine, Orbit].map((Icon, i) => (
            <article key={i}>
              <Icon />
              <Diagram parts={examples[[0, 4, 5][i]][2]} rough={i === 0} />
              <h3>
                0{i + 1}. {["Sketch", "Compile", "Simulate"][i]}
              </h3>
              <p>
                {
                  [
                    "Draw with the drafting tools or import a photo of your diagram.",
                    "Review the detected parts, correct their connections and set the scale.",
                    "Orbit the assembly, run the solver and inspect measurements over time.",
                  ][i]
                }
              </p>
            </article>
          ))}
        </div>
      </section>
      <section id="examples">
        <small>03 &nbsp; / &nbsp; Curated examples</small>
        <h2>Mechanism library.</h2>
        <div className="steps">
          {examples.map(([name, desc, parts], i) => (
            <a href={"#workspace/" + i} key={i}>
              <Diagram parts={parts} />
              <small>{parts.length} components</small>
              <h3>{name}</h3>
              <p>{desc}</p>
              <b>Open simulation ↗</b>
            </a>
          ))}
        </div>
      </section>
      <section id="docs">
        <small>04 &nbsp; / &nbsp; Documentation</small>
        <h2>Field notes.</h2>
        {Object.entries({
          "How do I draw a mechanism?":
            "Place an anchor, drag a line from it and draw a circle centered at the free end. Select a tool for each new shape. Drag the red handles to move endpoints. Use a joint to connect crossing rods.",
          "What can I scan?":
            "Use a high-contrast diagram with dots for anchors, simple links and closed circles or rectangles. Freehand and photos use experimental geometric recognition. Check every symbol before running. Trace complex machinery with the structured tools.",
          "How do I set real dimensions?":
            "Choose Calibrate and drag between two known points. Enter the distance in metres. The inspector uses drawing units for dimensions and SI for physics. Depth is assumed.",
          "Where is my work saved?":
            "Save writes to the local VisionCompiler server. Open workspace resumes browser recovery. Export JSON for a portable copy. Measurements use a downward positive Y axis.",
        }).map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <footer>
        <div>VisionCompiler</div>
        <svg
          viewBox="0 0 300 140"
          stroke="#251a12"
          strokeWidth="3"
          fill="#ca3518"
        >
          <path
            d="M10 108H290V120H10ZM25 120V140M275 120V140M33 107L67 25L180 41L149 107Z"
            fill="#fff2d5"
          />
          <path d="M48 93L167 55M120 106L67 26M95 86L193 17L200 24L101 93Z" />
          <circle cx="98" cy="88" r="8" />
          <path d="M228 106V41q-18 -11 -3 -33v20h14V8q16 18 0 33v65Z" />
          <foreignObject x="154" y="45" width="70" height="70">
            <Cog size={64} />
          </foreignObject>
        </svg>
        <nav>
          <a href="#home">Back to top ↑</a>
          <a href="#examples">Examples</a>
          <a href="#docs">Documentation</a>
          <a href="#workspace">Workspace</a>
        </nav>
        <small>
          VisionCompiler &nbsp; / &nbsp; Anything you imagine. Everything you
          can build. &nbsp; • &nbsp; Vol. 01
        </small>
      </footer>
    </div>
  );
}
