import { createRoot } from "react-dom/client";
import Home from "./Home";
import { lazy, Suspense } from "react";
const Workspace = lazy(() => import("./Workspace"));
import { restore } from "./store";
import "./base.css";
import "./workspace.css";
import "./studio/styles.css";
import { Studios } from "./studio/Plates";
import { studios, type Studio } from "./studio/design";
const Editor = lazy(() => import("./studio/Editor"));
const root = createRoot(document.getElementById("root")!);
function render() {
  const hash = location.hash;
  if (["#studios", "#projects"].includes(hash)) {
    window.scrollTo(0, 0);
    root.render(<Studios key={hash} />);
    return;
  }
  if (/^#(create|design)\//.test(hash)) {
    const target = hash.split("/")[1];
    window.scrollTo(0, 0);
    root.render(
      <Suspense fallback={<p>Opening studio…</p>}>
        <Editor
          key={hash}
          studio={studios.find((t) => t === target) || "Freeform"}
          project={hash.startsWith("#design/") ? target : undefined}
        />
      </Suspense>,
    );
    return;
  }
  if (hash.startsWith("#workspace")) {
    restore(hash);
    root.render(
      <Suspense fallback={<p>Opening drafting table…</p>}>
        <Workspace key={hash} />
      </Suspense>,
    );
    history.replaceState(null, "", "#workspace");
  } else {
    root.render(<Home />);
    requestAnimationFrame(() =>
      document.getElementById(hash.slice(1) || "home")?.scrollIntoView(),
    );
  }
}
window.addEventListener("hashchange", render);
render();
