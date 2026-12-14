import { createRoot } from "react-dom/client";
import Home from "./Home";
import { lazy, Suspense } from "react";
const Workspace = lazy(() => import("./Workspace"));
import { restore } from "./store";
import "./base.css";
import "./workspace.css";
const root = createRoot(document.getElementById("root")!);
function render() {
  const hash = location.hash;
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
