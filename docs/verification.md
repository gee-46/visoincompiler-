# Local verification

Windows with Node 24.8, Python 3.13.7, local CPU processing and headless Edge. Tests exercised the working tree and live development servers. The Python virtual environment uses installed system packages plus project-specific geometry and CAD packages. The production frontend compiled with strict TypeScript and Vite. Large JavaScript chunks remain, especially Three.js and the viewer.

## Studio upgrade, 15 December 2026

Run from the repository root with the local servers active for Playwright.

```powershell
.venv/Scripts/python -m pytest backend/tests -q
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run e2e -- --workers=1
npm.cmd --prefix frontend run build
```

| Check | Result and evidence |
| --- | --- |
| Backend | 19 passed. Added snapshot and asset persistence, missing-provider behavior and STEP round trips for bolt, nut, socket screw and threaded rod. OpenCascade reopened each nominal solid. |
| TypeScript | 13 passed. Added helical mesh and phase checks, furniture placement, product proportions, asset transfer, vehicle geometry, command validation, migration and bounds checks across the component catalog. |
| Browser | 5 passed in 1.5 minutes in headless Edge with one worker. The suite covers three studio workflows and both original mechanical workflows. An earlier run exceeded the nine-second canvas wait during a concurrent build. The final run allowed 30 seconds for canvas startup and ran separately from the build. |
| Production | Strict TypeScript and Vite built successfully. Vite warned about bundle size, mixed GLTFLoader imports and ignored dependency directives. |

### Acceptance exercises

- The threaded assembly tests check indexed boundaries, pitch matching and radial separation at sampled heights. The browser changed the bolt from 50 to 70 mm and downloaded STL. STEP omits modeled thread detail.
- Bedroom tests cover four arrangements, fixed placements, separated footprints, doorway reservations and lamp supports. Browser checks exercise manual bed movement, undo, locking, replanning and individual wall colors.
- The browser uploaded two table drawings at a known 1400 mm width. They produced heights of approximately 476 and 753 mm. After editing width to 1100 mm, the table transferred into the room at 1.1 m with walnut finish. GLB was downloaded and loaded back into the workspace. The lamp transfer also checked yaw, size and finish.
- Vehicle tests change wheelbase, wheel dimensions, roof and paint. The browser checked the editor and another camera angle. Appearance from every possible angle has not been evaluated.
- The chair command was previewed, applied, undone and redone with the local parser. A saved bedroom reopened after reload. A new wall was drawn in Plan and undone. These tests do not exercise live hosted inference.
- Reviewed [landing](home-1100.png), [mobile landing](home-390.png), [studio index](studios.png), [mobile index](studios-mobile.png), [mobile editor](studio-mobile.png), [fastener](studio-Mechanical.png), [room](studio-Interior.png), [vehicle](studio-Automotive.png), [building](studio-Architecture.png), [product](studio-Product.png), [freeform](studio-Freeform.png), [materials](material-editor.png) and [Draft](draft.png) screenshots. No reference video accompanied the supplied text. Mobile checks used a resized browser viewport.

### Unverified and limited behavior

No TripoSR checkpoint, CUDA-enabled PyTorch runtime or external credentials were used. The optional model paths were checked for missing configuration only. The [studio guide](studios.md) covers the hardware assessment, data sent to workers, file limits and unsupported formats. The editor provides procedural concepts and approximate sketch-derived geometry. General photo reconstruction, photorealistic path tracing, arbitrary CAD feature recognition, full building constraints, physical vehicle simulation and manufacturing verification remain outside the tested functionality.

## Original mechanical release measurements

| Suite | Result | Coverage |
| --- | --- | --- |
| pytest | 12 passed | Sketch extraction, topology, different inputs, crossings and corrections, blank rejection, scanned teeth, pulley tangency, volume checks, GLB and STL loading, STEP signature, jobs, project CRUD and invalid parameters |
| TypeScript integration | 6 passed | Image-dependent trajectories, ideal benchmarks, hinge drift, slider axis, rebound, suspension attachment, gears and a one-second run of every curated scene |
| Playwright | 2 passed | Landing navigation, demo switching, structured drawing, image import, compiling, inspector edits, orbit presets, rendering modes, playback, charts, saving and reopening, CSV, SVG and GLB downloads, mobile sizing |

The [long](../backend/tests/sketch.png) and [short](../backend/tests/short.png) input sketches generate different lengths and orientations. The masses move in opposite horizontal directions by the half-second sample. Mesh checks cover valid indices, finite coordinates, winding, unit normals, watertight volume and selected rod dimensions. The tests do not certify all edited parameter combinations.

## Measurements

| Benchmark | Result |
| --- | --- |
| One-metre pendulum, 9.81 m/s², small angle, 0.01 kg link and 1 kg bob | 2.00417 s against 2.006 s, about 0.09% error |
| Undamped 1 kg oscillator, 100 N/m, zero gravity | 0.625 s against 0.628 s, about 0.48% error |
| Double pendulum | 0.635 mm maximum joint drift over five simulated seconds |
| Motorized slider crank | 0.030 mm maximum tested joint drift over five seconds, slider Y within 0.1 drawing unit |
| Four-bar linkage | 0.021 mm maximum tested joint drift over five seconds |
| External gear pair | 20 / 40 teeth, module 8 drawing units, 240-unit center distance, signed angular speed ratio −2 |

Periods use consecutive descending crossings at 240 Hz. One 2.5-second headless Edge sample at 1440 × 920 reported about 112 Three.js frame-counter increments per second and 114 browser animation callbacks per second during the two-gear simulation. This is a local throughput sample, not a sustained display or hardware guarantee.

## ML experiment

The generator ran with seed 1300 for 120 scenes, 108 training and 12 held-out. Three CPU epochs completed. Held-out pixel intersection over union was 0.968 for background, 0.354 for anchors, 0.348 for rods, 0.235 for springs, 0.113 for circles, 0.288 for blocks and 0.300 for gears. The optional detector returned boxes and a mask in a separate API check. This small synthetic experiment produced false positives and is unsuitable for automatic correction. No accuracy claim is made for real-world photographs.

## Visual review

Reviewed the [desktop](home-1440.png), [laptop](home-1100.png), [phone](home-390.png), [model](model.png), [mobile model](mobile.png), [gear pair](gears.png) and [analytics](analytics.png) captures. The attachment contained the text brief only. The visual comparison used that description. No reference video, live camera device, GPU training or Docker deployment was verified. The SVG demonstration is a stylized vector drawing. The interactive result uses generated solids.
