# VisionCompiler

**Anything you imagine. Everything you can build.**

VisionCompiler is a local design workspace with six 3D studios and a planar mechanism simulator. Start with an editable template, draw a profile, import a model or turn a sketch into a dimensioned object. Save versions locally and reuse individual designs across studios. Core tools work without an account, model weights or API keys.

![Studio selection](docs/studios.png)

[Studio walkthrough](docs/studios.md) · [Model setup and privacy](docs/studios.md#optional-models) · [Verification report](docs/verification.md) · [Architecture](docs/architecture.md)

[Setup](#run-locally) · [First mechanism](#first-mechanism) · [Example library](#example-library) · [Architecture](#how-it-works) · [API](#local-api) · [Exports](#output) · [Tests](#verification) · [Troubleshooting](#troubleshooting)

## What you can build

Choose **Start creating**, select a studio and use **Create project** to open its default template. Select an object to change its dimensions or material. Save before leaving the editor.

| Studio | First exercise |
| --- | --- |
| [Mechanical](docs/studio-Mechanical.png) | Edit a bolt's pitch and length. Select its matching nut to inspect the concentric mate. |
| [Automotive](docs/studio-Automotive.png) | Adjust wheelbase, wheels and roof, inspect from the side and compare paint finishes. |
| [Interior](docs/studio-Interior.png) | Compare arrangements for a furnished bedroom. Move furniture in Plan and lock the pieces you want to keep. |
| [Architecture](docs/studio-Architecture.png) | Change room dimensions and opening sizes. Drag a wall in Plan and inspect it in 3D. |
| [Product](docs/studio-Product.png) | Build a table from a drawing, finish it in walnut and save it to Assets. |
| [Freeform](docs/studio-Freeform.png) | Extrude a silhouette or import a mesh. Optional model providers are configured separately. |

| Interior layout | Material editing |
| --- | --- |
| ![Bedroom in dollhouse view](docs/studio-Interior.png) | ![Vehicle material controls](docs/material-editor.png) |

Draft can preview a supported instruction such as “Make this chair dark green and place it next to the desk.” The default parser uses local rules. Optional model endpoints require explicit configuration. See the [studio guide](docs/studios.md) for the exact import, export, storage and inference boundaries.

## Mechanical playground

Start with a paper sketch, freehand strokes or structured parts. Correct the detected joints, choose a scale and inspect the assembly in 3D. Run the mechanism to see how a change in length, mass, gravity or spring stiffness affects its motion.

| Sketch and edit | Inspect the assembly |
| --- | --- |
| ![Pendulum on the drafting grid](docs/drawing.png) | ![Exploded pendulum with machined rod ends](docs/model.png) |

![Illustration view of a gear pair with an angular position plot](docs/analytics.png)

**Scope.** The viewer renders 3D geometry. The physics engine solves planar motion. Image recognition is designed for simple diagrams and needs review, particularly for cluttered photos or intersecting strokes. The optional neural detector is experimental. See [engineering limits](docs/architecture.md) before using the measurements.

## Run locally

Extract the source archive and open the folder containing this README, or clone the repository with Git.

```sh
git clone https://github.com/gee-46/visoincompiler-.git
cd visoincompiler-
```

### Windows setup

Use Python 3.13, Node 24 and a browser with WebGL 2. Run these PowerShell commands in the directory containing this README. Install the dependencies once. Skip the CAD requirements line if you only need mesh exports.

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r backend/requirements.txt
.venv/Scripts/python -m pip install -r backend/requirements-cad.txt
npm.cmd --prefix frontend ci
```

Start the backend in one terminal.

```powershell
.venv/Scripts/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Start the frontend in a second terminal.

```powershell
npm.cmd --prefix frontend run dev
```

Open [VisionCompiler](http://localhost:5173) and [the interactive API reference](http://127.0.0.1:8000/docs). On macOS or Linux use `.venv/bin/python` and `npm`. The optional CAD package depends on available OpenCascade wheels. Without it the app still generates meshes and disables STEP. Docker Compose is an alternative for the base application via `docker compose up --build`. It uses a named data volume and omits CAD and ML. Only the local Windows setup was run end to end.

### Linux and macOS setup

Use an environment with Python 3.13 and Node 24. Run both terminals from the cloned directory.

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
# Optional STEP support
.venv/bin/python -m pip install -r backend/requirements-cad.txt
# Terminal 1
.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

```sh
# Terminal 2
npm --prefix frontend run dev
```

### Configuration and storage

Set environment variables in the shell before starting the relevant process. [The example environment file](.env.example) lists the backend defaults. The API reads the process environment directly.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VISION_DB` | `vision.db` | SQLite file relative to the API working directory |
| `VISION_WEIGHTS` | `symbols.pth` | Local checkpoint for the separate segmentation endpoint |
| `VISION_BACKEND` | `http://127.0.0.1:8000` | Vite proxy destination for `/api` |

For Docker, run `docker compose up --build` from the project root. Open [the browser app](http://localhost:5173) and use `docker compose down` to stop the services. The named `projects` volume retains saved projects.

Keep the API on loopback. There are no user accounts or access controls. Images can be embedded in saved projects and exported JSON. Review those files before sharing. Back up the database with the service stopped.

## First mechanism

Open **Mechanical playground** from the studio index or go directly to [the planar workspace](http://localhost:5173/#workspace). The sections below describe this original compiler and solver.

1. Choose **Start drawing**. Select the anchor tool and click near the upper center. Select the line tool and drag from the anchor to a point below and to one side. Choose the circle and drag outward from that endpoint.
2. Choose **Compile drawing**. Inspect the rods, bushings, pins and mass. Orbit by dragging, pan with the right mouse button and scroll to zoom. Switch rendering modes in the viewer. Use **Fit** to reset.
3. Select **Simulation**, press play, then open the chart. Choose the bob in the inspector for translational measurements. Y increases downwards. Scrubbing reviews history. Play resumes from the latest state. Reset starts a fresh run. The chart retains up to 1,800 sampled frames.
4. Change a parameter in the inspector and recompile. Inspector coordinate edits move coincident endpoints. Canvas dragging can detach them. **Recognition** displays inferred attachment points and warnings. Insert a joint at a crossing to connect the links. Change a component type or move it to revise the interpretation.
5. **Settings** exposes geometry quality and metres per drawing unit. With **Calibrate**, drag between known locations and enter their distance in metres. The default scale is 4 mm per unit. Geometry fields use drawing units unless labeled otherwise. Mass is explicit. Density is descriptive. Depth starts from a preset.
6. Click **Save** to persist in SQLite. **Projects** shows recent projects, duplication and deletion. The browser keeps one recovery snapshot when storage permits. Save before opening another project or scanning. Use JSON for backup.

## Scanning and examples

Try [this sketch](backend/tests/sketch.png) with **Image upload**. Use a white page, continuous dark links, a filled support dot and closed masses. Camera permission is requested only on opening Camera. Keep one clearly framed mechanism per photo. PNG, JPEG and WebP uploads are limited to 8 MB in the browser, 6,000 pixels on either side and 16 megapixels. Freehand traces are rasterized. Structured drawing tools bypass image recognition.

Review the cleaned image and the component list. Geometry rules identify some simple links, supports, circles, blocks, wheels, repeating gear contours and vertical springs. Unmarked crossings remain separate. Some sketches need manual correction. Use **More parts** for symbols that are difficult to scan. Re-select the tool for each structured shape. Pencil stays active across strokes. Use middle drag or the hand for panning and Ctrl+Z / Ctrl+Y to undo or redo.

The library contains eleven editable scenes. Open **Piston and crank** or **Four-bar linkage** for motor-driven motion. Use **Gear transmission** to explore prescribed rotation. For custom gears, set matching module and pressure angle, spacing equal to half the sum of pitch diameters and a nonzero motor speed in rad/s on one gear. For a spring, attach both endpoints to bodies and set rest length, stiffness and damping. For the pulley example use two vertical ropes and two separate loads. Simulation stops at the travel limit.

## Example library

The links below open editable examples on your **running local server**. Save any open work first.

| Example | What to try |
| --- | --- |
| [Simple pendulum](http://localhost:5173/#workspace/0) | Lengthen the arm and compare the time between peaks. |
| [Double pendulum](http://localhost:5173/#workspace/1) | Change the lower mass and watch the exchange of energy. |
| [Spring oscillator](http://localhost:5173/#workspace/2) | Set damping to zero, then increase it and compare the decay. |
| [Piston and crank](http://localhost:5173/#workspace/3) | Change crank speed and track piston X position. |
| [Four-bar linkage](http://localhost:5173/#workspace/4) | Compare the driven crank and rocker angles over one turn. |
| [Gear transmission](http://localhost:5173/#workspace/5) | Compare the angular velocities of the 20- and 40-tooth gears. |
| [Lever and fulcrum](http://localhost:5173/#workspace/6) | Change one load or move the pivot along the beam. |
| [Pulley system](http://localhost:5173/#workspace/7) | Balance the two loads, then increase one mass. |
| [Inclined plane](http://localhost:5173/#workspace/8) | Increase friction and compare travel down the slope. |
| [Mechanical suspension](http://localhost:5173/#workspace/9) | Vary the two springs and inspect load displacement. |
| [Collision](http://localhost:5173/#workspace/10) | Change restitution and compare rebound heights. |

### Reading the model and charts

- **Studio** shows materials and shadows. **Illustration** adds technical outlines. **Engineering** shows axes, pivot guides and selected dimensions. Choose a camera preset, toggle projection, isolate a component or explode the assembly. Section view clips the mesh without filling the cut.
- Choose **Draft**, **Engineering** or **High detail** in Settings to change mesh resolution. Geometry quality and rendering style are independent.
- Use the speed selector, pause, single step or reset. The solver advances in 1/240 s increments. Chart samples follow the display update rate. The time column gives each sample's simulation time.
- Position and velocity use metres and metres per second. Angles in plots use radians. Y points down, so gravitational potential decreases as Y increases. The selected body's total energy includes kinetic and gravitational energy. Spring energy is tracked on the spring. The comparison plot shares a numeric axis.
- Gear speeds are prescribed by tooth ratios. The ideal pulley calculation assumes two hanging masses and a massless rope. Neither model measures tooth or rope contact forces.

## How it works

```mermaid
flowchart TD
    A[Photo or pencil strokes] --> B[OpenCV preprocessing and symbol detection]
    B --> C[Editable scene]
    D[Structured tools or examples] --> C
    C --> E[Graph reconstruction and constraint checks]
    E --> F[Parametric geometry]
    E --> G[Planar solver]
    F --> H[Three.js viewer]
    G --> H
    G --> I[Measurements and CSV]
    C --> J[SQLite and JSON]
    F --> K[GLB, STL and supported STEP profiles]
```

| Source | Responsibility |
| --- | --- |
| [Frontend](frontend/src) | React 19, strict TypeScript, Vite, Tailwind, local fonts, SVG tools, Zustand state and Zod checks |
| [Vision](backend/app/vision.py) | EXIF normalization, perspective correction, thresholding, skeletonization, contour and line extraction, gear tooth pattern analysis |
| [Scene and graph](backend/app/schema.py) | Pydantic validation, endpoint matching, SciPy fitting, Shapely intersections and NetworkX connectivity |
| [Geometry](backend/app/geometry.py) | Local profiles, involute teeth, helices, Trimesh solids, mesh caching and optional OpenCascade export |
| [API](backend/app/main.py) | FastAPI routes, compile workers, server-sent events, SQLite and binary downloads |
| [Viewer](frontend/src/Viewer.tsx) | Three.js, React Three Fiber, Drei, lights, camera controls and component transforms |
| [Dynamics](frontend/src/physics.ts) and [charts](frontend/src/Simulation.tsx) | Planck bodies and joints, coupled rotation, ideal pulley motion, recorded samples and Recharts |
| [Shared schema](shared/scene.schema.json) | Version 1 scene contract for tools and imports |
| [ML tools](ml) | Reproducible synthetic scenes, masks, training and held-out evaluation |

A scene contains up to 60 parts with unique IDs. Line-like parts use endpoints `(x, y)` and `(u, v)`. Other parts use a center and rotation in degrees. The normalized image plane is 800 × 520. Multiply drawing distances by `scale` to get metres. Joints use `pivot`, `fixed`, `slider` or `free`. Reloading a saved project regenerates the graph and meshes on compilation. Simulation history is transient.

**Supported part types** include anchors, joints, circular masses, blocks, rods, ground, springs, gears, wheels, pulleys, ropes, pistons, dampers, bearings and force arrows. The structured editor covers more symbols than image recognition. Materials include enamel, steel, brass, aluminum, copper and rubber.

## Local API

Open [Swagger UI](http://127.0.0.1:8000/docs) or [the OpenAPI schema](http://127.0.0.1:8000/openapi.json) while the backend is running. All routes below start with `/api`. Send JSON request bodies. The API caps POST and PUT requests at 13,000,000 bytes including encoded images.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/health` | Active recognition method and STEP and ML availability |
| POST | `/vision/preprocess` | Cleaned preview and image transform |
| POST | `/vision/detect` | Candidate parts from the input image |
| POST | `/vision/reconstruct` | Scene, edges, warnings and estimated mobility |
| POST | `/vision-ml/detect` | Experimental local segmentation mask and boxes |
| POST | `/scene/import` | Validated scene with defaults |
| POST | `/scene/validate` | Graph and constraint diagnostics |
| POST | `/geometry/generate` | Synchronous assembly with vertex and index buffers |
| POST | `/compile` | Background job ID |
| GET | `/jobs/{id}/events` | Server-sent progress events |
| GET, DELETE | `/jobs/{id}` | Read job state and result or request cancellation |
| GET, POST | `/projects` | List up to 50 recent projects or save a scene |
| GET, PUT, DELETE | `/projects/{id}` | Retrieve, update or delete one saved project |
| POST | `/export/glb`, `/export/stl`, `/export/step` | Binary files. Use `?part=ID` to select a component. |

### Compile an image from Python

Run this example from the repository root with the backend running. It uses the standard library and the included test image. The returned scene can be sent back to the export routes.

```python
import base64
import json
import time
from pathlib import Path
from urllib.request import Request, urlopen

def api(path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = Request("http://127.0.0.1:8000/api/" + path, data=data,
                  headers={"Content-Type": "application/json"})
    with urlopen(req, timeout=30) as response:
        return json.load(response)

image = base64.b64encode(Path("backend/tests/sketch.png").read_bytes()).decode()
job = api("compile", {"name": "Scanned pendulum", "image": "data:image/png;base64," + image})
for _ in range(120):
    status = api("jobs/" + job["id"])
    if status["state"] != "running":
        break
    time.sleep(0.25)
if status["state"] != "done":
    raise RuntimeError(status.get("error") or status["state"])
result = status["result"]
print([part["kind"] for part in result["scene"]["parts"]])
print(len(result["edges"]), "connections")
print(result["warnings"])
```

Expect an anchor, a circle and a rod with two connections. Review the warnings before simulation. Run one API process because the two compilation workers share an in-memory job queue. Fetch results promptly. Completed jobs can expire or be evicted when the queue fills.

## Output

| Format | Where to use it | Contents |
| --- | --- | --- |
| JSON | Export in any mode, Import to reopen | Versioned editable scene and embedded source when available |
| SVG | Sketch or Recognition | Current vector diagram, including visible guides and any raster underlay |
| GLB | After compilation | Assembled meshes at the compiled pose, metres |
| STL | After selecting a part | Component meshes, millimetres. Multiple closed shells may overlap |
| STEP | Select a supported component with CAD installed | OpenCascade extrusions in millimetres with polygonal boundaries. Springs and pistons excluded |
| PNG | 3D or Simulation | WebGL canvas at the displayed pose |
| CSV | Analytics | Available measurements for the selected part and retained history |

## Verification

Keep both servers running for integration and browser tests. The Playwright configuration uses locally installed Edge. Use `npx playwright install chromium` in the frontend directory and change the channel to `chromium` if Edge is unavailable.

```powershell
.venv/Scripts/python -m pytest backend/tests -q
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run e2e -- --workers=1
npm.cmd --prefix frontend run build
```

The browser suite creates local test projects and writes captures under `docs`. See [verification results](docs/verification.md) and [architecture and limitations](docs/architecture.md).

## Optional synthetic segmentation experiment

```powershell
.venv/Scripts/python -m pip install -r ml/requirements.txt
.venv/Scripts/python -m ml.generate --count 1000 --seed 1300
.venv/Scripts/python -m ml.train --epochs 10
.venv/Scripts/python -m ml.train --eval
```

The generator writes paired JPGs, PNG semantic masks and JSON metadata under `data/train` and `data/test`. Holdout membership depends on the seed. Generate into an empty directory for a new experiment. The trainer checks for shared seed IDs and uses CUDA when available. Set `VISION_WEIGHTS` to the local weights path before starting the API, or save `symbols.pth` at the repository root. POST a scene containing a base64 image to `/api/vision-ml/detect` for an experimental mask and boxes. The standard compiler uses classical recognition. No experimental checkpoint is shipped in the source archive.

## Troubleshooting

| Symptom | Suggested check |
| --- | --- |
| Interface loads but compilation fails | Open [health](http://127.0.0.1:8000/api/health), verify port 8000 and restart Vite if the proxy target changed. |
| Blank viewer | Check WebGL 2 availability, try Draft quality and click Fit. |
| Missing rod or false joint | Inspect Recognition, crop the paper more tightly, close mass outlines and edit the detected parts. |
| Unexpected motion | Check the scale, anchor placement and gravity. Confirm that links share endpoints and that the slider axis matches the desired motion. |
| Gear pair stays still | Set a motor speed on one gear. Check the module, pressure angle and center distance. |
| STEP unavailable | Install the optional CAD requirements in the API environment, restart the server and choose a supported profile. |
| Job expired | Compile again. The in-memory queue is cleared when the API restarts. |
| Camera unavailable | Open the application on localhost or HTTPS, allow camera access, or upload an image instead. |
| Storage full | Use Save or export JSON. Browser recovery depends on available local storage. |

## Results and limitations

**37 tests passed** in the local studio upgrade run on 15 December 2026. The production build also succeeded.

| Suite | Passed | Selected checks |
| --- | ---: | --- |
| Python | 19 | Project revisions, personal assets, computer vision and STEP round trips |
| TypeScript | 13 | Thread clearance, room layouts, vehicle geometry, scene edits and planar simulation |
| Playwright in Edge | 5 | All six studios, sketch import, material editing, cross-studio transfers and the original simulator |

The [verification report](docs/verification.md) includes the test environment, coverage limits and original mechanical benchmarks. The one-metre pendulum measured 2.00417 s and the undamped 1 kg, 100 N/m oscillator measured 0.625 s.

Live neural inference was untested because the required weights and credentials were unavailable. Studio STEP exports use nominal solids with smooth thread surfaces. Choose a mesh export for modeled helical threads.

The [architecture notes](docs/architecture.md) cover assumptions about depth, joint alignment, contacts, mesh intersections and solver limits. The optional segmentation model produced false positives in the small synthetic experiment. Camera hardware, GPU training and container deployment were not verified. For development conventions and schema maintenance, see [AGENTS.md](AGENTS.md).

The application is intended for local, educational exploration. Verify dimensions, loads, clearances and manufacturing suitability independently.
