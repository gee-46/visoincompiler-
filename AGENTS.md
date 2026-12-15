# VisionCompiler development guide

## Architecture

- Run commands from the repository root. The browser uses Vite, React and strict TypeScript. FastAPI serves localhost API requests on port 8000. Vite proxies `/api`. Run a single API process because compile jobs are in memory.
- Keep source images, recognition candidates, graph edges, local geometry, display transforms, physics state and measurement history distinct. Pydantic owns the serialized contract. Update `shared/scene.schema.json` and `frontend/src/scene.ts` together.
- Drawing coordinates are X right and Y down. Use SI units inside Planck. Three.js flips Y and rotation signs. CAD profiles have their local X axis along the link. Keep export and viewer dimensions consistent.
- Maintain the eleven examples through the same geometry and solver paths as user input. Use the backend solver checks for impossible assemblies. Never silently substitute an example, manufacture confidence scores or use illustration motion for graphs.
- Keep all processing local. Never bundle user images, databases, credentials, unrelated weights, generated training data or the virtual environment.

## Interface

Keep the warm ivory, espresso and vermilion palette, locally hosted type, fine mechanical linework and printed rules. The landing engine is original SVG with constrained crank geometry. Respect reduced motion and keyboard navigation. Verify legibility at 390, 1100 and 1440 pixels. Keep CAD and experimental ML limitations visible.

## Commands

Follow README for startup. Run `.venv/Scripts/python -m pytest backend/tests -q` and, with both servers live, `npm.cmd --prefix frontend test`, `npm.cmd --prefix frontend run e2e` and `npm.cmd --prefix frontend run build`. Inspect the screenshots under `docs`. Format Python with Black and TypeScript with Prettier. Use deterministic seed ranges for ML tests and evaluate on held-out seeds.

## Studio editor

Preserve the v1 graph and simulator. For studio documents keep backend/app/studio.py, shared/design.schema.json and frontend/src/studio/design.ts in sync. Use metres and Y up. Test changes against both editors. Leave model endpoints unset by default and never put credentials in frontend configuration. Read docs/studios.md before enabling optional providers.

## Mechanical release

The first local release implements drawing, geometric scanning, compilation jobs, parametric meshes, partial STEP support, planar motion, examples, analytics, persistence, downloads and optional ML scripts. See `docs/verification.md` for measured results and `docs/architecture.md` for open issues. Next priorities are recognition on real photos, full assembly interference checks, stronger constraint diagnostics, and broader CAD profile support.
