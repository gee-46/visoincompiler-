# Architecture and engineering limits

## Shared 3D editor

The [pre-upgrade audit](upgrade-audit.md) records the original services. The browser keeps two independent editing paths. The hash routes #studios and #projects open the catalog, #create/Studio opens setup and #design/id restores a saved design. The original #workspace route continues to load the planar application. Both use the same API process.

| Layer | Ownership |
| --- | --- |
| [Design graph](../frontend/src/studio/design.ts) | Zod validation, stable IDs, display units, materials, asset copies, fastener mate updates and legacy import |
| [Editor](../frontend/src/studio/Editor.tsx) | Selection, history, commit boundaries, revision loading, import and provider orchestration |
| [Draft](../frontend/src/studio/draft.ts) | Command parsing, strict batch validation and transactional scene previews |
| [Planner](../frontend/src/studio/planner.ts) | Templates, footprint tests, goal-dependent candidate ordering, fixed objects and support placement |
| [Geometry](../frontend/src/studio/geometry.ts) | Three.js mesh construction and material regions. Special builders handle vehicles and helical fasteners. |
| [Viewport](../frontend/src/studio/Viewport.tsx) | Cameras, lights, interaction and display transforms. File conversion lives in [io.ts](../frontend/src/studio/io.ts). |
| [Studio API](../backend/app/studio.py) | Pydantic document checks, separate SQLite tables, optional providers and hardware reporting |
| [Solid export](../backend/app/solids.py) | OpenCascade solid geometry for selected parts |

### Documents and revisions

[Version 2](../shared/design.schema.json) uses metres, Y up and X/Z floor coordinates. Pose angles are in degrees. Display units convert at the UI boundary. A node carries a local size, pose, parameters, finish, optional region colors, optional profile or embedded mesh and relationship IDs. A project can hold up to 200 nodes. Project references and retained v1 JSON can contain source images. Legacy migration preserves the original payload and creates approximate geometry for display. Planar constraints still execute only in the original workspace.

The client validates edits before replacing the current document. Draft performs operations on a clone. The preview becomes one undo step on acceptance. Server validation checks shape, IDs and references. The client adds domain-specific sizing and mating checks. The designs table stores complete snapshots by ID and revision. A SQLite immediate transaction serializes revision allocation. Independent tabs can save divergent snapshots. There is no merge or collaboration protocol. Personal assets have a separate table. Favorites are browser-local.

### Studio API

All endpoints below use the /api/studio prefix. Keep the service on loopback.

| Method and path | Result |
| --- | --- |
| POST /projects | Append a validated design and return its ID and revision |
| GET /projects | Latest revision summaries |
| GET /projects/{id}?rev=N | One snapshot, defaulting to latest |
| DELETE /projects/{id} | Remove all revisions of one design |
| GET or POST /assets | List or store reusable nodes |
| DELETE /assets/{id} | Remove a saved asset |
| GET /hardware | CPU, GPU report, optional runtime and provider indicators |
| POST /step | Binary nominal STEP for a supported node |
| POST /draft or /mesh | Configured provider bridge. See [payloads and privacy](studios.md#optional-models). |

### Geometry and planning boundaries

Helical profiles sample a common axial pitch grid. Fastener validation projects the nut offset along the rotated bolt axis and updates thread phase. Mesh closure and radial clearance are sampled in tests. STEP follows a separate nominal solid path. Neither path certifies a tolerance class.

The planner considers furniture footprints, wall limits, doorway clearance and existing fixed objects. It tries candidates in a goal-dependent order. Rugs and supported lamps have separate placement logic. Failure to find a candidate does not prove infeasibility. Goal names describe placement heuristics. They do not quantify illumination, egress or accessibility. Manual editing can create collisions. Rooms with irregular outlines, multiple rooms and arbitrary imported geometry need visual review. Camera cuts, exploded views and display lighting are presentation aids.

## Planar data flow

The Vite application uses React, strict TypeScript, Tailwind, local font packages, SVG and Zustand. `scene.ts` defines constructors for structured tools and examples. `Drawing.tsx` uses SVG pointer capture, inverse screen transforms and a calibrated view box. `store.ts` handles project edits, browser recovery and output. `Workspace.tsx` consumes the server event stream. `shared/scene.schema.json` is the schema generated from the Pydantic model.

A scene stores source image, preview, orientation-corrected image transform, freehand samples, the first compiled parts, current parameters, correction flags, quality, metres per unit and gravitational acceleration. Units are consistent across a project. Each part has a stable string ID. Lines use two endpoints. Other parts have centers and angles. A compile result adds graph edges, a mobility estimate, warnings and meshes keyed by part ID. Graphs and meshes are derived again on project reopen. Simulation coordinates and history are transient.

The FastAPI service has an embedded two-worker compile queue. A browser submits `POST /api/compile`, subscribes to `GET /api/jobs/{id}/events` and fetches the result from `GET /api/jobs/{id}`. DELETE requests signal cancellation between processing stages. Native geometry calls already running can finish. The in-memory queue is bounded and entries expire on subsequent submissions. Use one API process. Project documents live in `VISION_DB` or `vision.db`. The application has no account system, tenant separation or public-service hardening. Bind to loopback and only load trusted local projects. Embedded images are retained with saved documents.

## Vision and graph

`vision.py` uses EXIF correction, candidate paper quadrilaterals, a homography to the 800 × 520 plane, background division, adaptive thresholding, morphology, skeletons and stroke widths. Solid dot peaks, contours, polar spectra, ellipse fits, alternating extrema and merged line segments provide symbol candidates. A graph associates endpoints with nearby bodies. Shared endpoint clusters use SciPy nonlinear least squares with a length penalty. Shapely detects unmarked crossings. NetworkX records connectivity. Ambiguous symbols and competing attachment locations carry review messages. There are no probabilistic confidence scores. Pins are normal to the drawing plane. A slider's angle sets its travel axis.

The recognizer targets simple diagrams. Clutter, overlapping strokes, broken loops, strong perspective, glare and arbitrary photographs can cause missed or spurious detections. Dots can be confused with pins. The homography starts after EXIF rotation, and paper aspect ratio is approximate. Some high-contrast unrelated images may yield primitive shapes. No general scene understanding, exhaustive arc, arrow, damper or hatch recognition, or ranked global topology search is implemented. The optional PyTorch segmentation API is isolated from the rule-based compiler. The library has no generic YOLO dependency.

## Geometry and visualization

`geometry.py` builds planar Shapely profiles, earcut triangulations, extrusions, revolved parts and helical tubes in local coordinates. The gear generator samples involute flanks using a base circle, pressure angle, backlash and pitch radius. Root transitions are simplified. Rods include annular seats, bushings, shafts, hexagonal hardware and recessed webs. Piston assemblies include a stationary sleeve in the viewer. Rod layers are offset in depth. Quality controls tessellation. An LRU cache reuses local solids. Every mesh is checked for volume and finite vertices. STEP independently extrudes faceted profiles with OpenCascade, checks solid validity and uses a temporary directory for transfer.

React Three Fiber renders Three.js buffers and Drei orbit controls. Studio uses a procedurally lit room and material presets. Illustration adds edge contours. Engineering shows axes, initial or moving constraints, dimensions and supported force indicators. The section tool clips through the assembly plane without capping the cut. The viewer stretches a helical mesh along the spring axis. The mesh can self-intersect under extreme compression. Detail settings do not add manufacturing fillets or machining allowances. There is no comprehensive tolerance analysis, interference solver or boolean fusion of all subparts. Simplified pins, bearings, overlapping shells, inferred thicknesses and depth ordering need engineering review. GLB uses the compiled pose. The simulation viewer alone animates the parts.

## Mechanics and analytics

`physics.ts` uses Planck for planar rigid-body integration with 1/240 s steps, revolute and weld constraints, sliders, motor torque limits, forces, torques and damped Hooke springs. SI coordinates have positive Y down. Render meshes are independent of shape proxies. Mass is explicit, inertia comes from the proxy and rod collision masks exclude internal contacts. Unconnected masses can fall out of view. Reset to restore them. Density is metadata. Gear pairs use a prescribed angular relationship. They do not exchange loads with the dynamic solver. The two-load pulley uses the ideal Atwood equations with a travel limit. There is no general rope solver or 3D rigid-body simulation.

The graph reports a planar degree-of-freedom estimate. Passive pin spins, redundancy and special analytical mechanisms can skew the count. Checks catch selected locked motors, short cranks, incompatible gears, drift and divergence. Arbitrary loops are only approximately constrained and may stall. The four-bar sample uses iterative constraints. Watch for missing links and impossible configurations.

`Simulation.tsx` stores up to 1,800 snapshots. Recharts displays selected-body quantities. Y velocity and acceleration are signed. Acceleration is a finite difference at sample times. Potential energy uses the drawing origin and decreases as Y grows. Total energy is for the selected body, excluding elastic energy reported separately for springs. Joint reaction is the last tracked joint on that link. Angles are body orientations. The comparison plot shares one numeric axis. Scrubbing is read-only. Only the positions and angles of supported prescribed systems are used for their motion plots.

## Repository checks

Use the commands in the root README. The screenshot suite needs WebGL and a running API and Vite server. Regenerate the schema after model changes with `.venv/Scripts/python -c "import json,pathlib; from backend.app.schema import Scene; pathlib.Path('shared/scene.schema.json').write_text(json.dumps(Scene.model_json_schema(),indent=2))"`. Browser and Python models should be reviewed together.
