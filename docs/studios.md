# Working in the six studios

Follow the [installation guide](../README.md#run-locally), then open the [studio index](http://localhost:5173/#studios). Use a WebGL 2 browser. A desktop mouse and a wide window make precise editing easier. At phone widths, open the scene and properties panels from the toolbar. The editor, OpenCV pipeline and room planner work without a CUDA runtime.

## First project

1. Choose a studio. Pick a starting method, name, unit and quality. Start from a template for editable objects with preset dimensions. Use the library for additional items.
2. Select an object in the scene list or viewport. Shift-click to select multiple objects. Drag the transform handles or enter dimensions and a pose in Properties. Measure reports object dimensions or the distance between two selected origins. The grid uses the project unit selector for display.
3. Open **Materials & finish**. Choose a preset, then tune the color, roughness, metalness, opacity, clearcoat, emission and texture scale. Region colors override the component color. For example, select the room and change **Wall north** independently. Procedural textures approximate grain and fabric. Some materials are plain colors.
4. Use the view selector to inspect the front, sides, back or top. Use Dollhouse for interiors. Walk and Cabin provide perspective views. The rendering modes use WebGL rasterization, including High realism. PNG captures the current 3D viewport. Hardware and browser limits affect large captures.
5. Save with Ctrl/Cmd+S. Go to [Projects](http://localhost:5173/#projects) to reopen a design. Each save adds a revision. Restore an earlier revision and save to make another version. Undo and redo operate on the current editing session. Use Ctrl/Cmd+Z, Ctrl/Cmd+Y and Ctrl/Cmd+D for undo, redo and duplicate.

## Six exercises

**Mechanical.** Open Bolt. The sample uses a 10 mm diameter, 50 mm length and 1.5 mm pitch. Change the length to 70 mm and vary the pitch. The linked nut follows the shaft axis and thread phase. Select the existing nut or add one to a standalone bolt. Detach it before moving it independently. The modeled thread is an approximate helical profile. Clearance is geometric. It does not predict torque, strength, printed fit or standards compliance. Open Mechanical playground for working planar linkages, gear ratios and charting.

**Interior.** Start with Bedroom. The 4 × 5 m room comes with a queen bed, two bedside tables, two lamps, a wardrobe, a desk, a chair and a rug. Choose **Arrange my room** to compare Open space, Natural light, Productivity and Balanced. Each option proposes a layout or explains why placement failed. In Plan, drag furniture and lock the bed in Scene before arranging again. The planner reserves a doorway and approach, checks furniture footprints and can put lamps on separate tables. Manual edits can intersect. Check the layout from above before accepting it.

**Architecture.** Choose a room or house. Edit the room width, depth, wall thickness and openings. In Plan choose **Draw wall**, then drag from one endpoint to the other. The new wall takes the room height and thickness. Edit its dimensions or undo it. Inspect the result in Iso. The floor plan works relative to the first room. Added walls are independent objects. Openings on a room and separately placed door or window components have different geometry. Inserting a component does not cut arbitrary walls.

**Automotive.** Open Sports car. Change wheelbase, wheel diameter, roof rise and paint. Inspect all four elevations and use turntable to check the silhouette. Proportions are procedural. Wheel and door controls illustrate articulation. The project has no vehicle dynamics, aerodynamics, crash analysis or certified body surfaces.

**Product.** Choose Upload a sketch, set the profile type to Table and supply a dark side outline on a clean white background. Enter a known overall width and try “walnut table”. Build the profile and adjust the dimensions. Save to personal library. Create an Interior project, open Assets and insert the table. The same procedure works for lamps. Inserted copies retain scale, orientation and finish, start at the origin and need positioning. An ordinary copy receives its own ID and drops source placement relationships. Linked copies share selected properties within the design.

**Freeform.** Draw a continuous outline or use a clean image. The extraction algorithm samples the upper and lower extent of the foreground in each column. A profile can drive a mesh or proportions of the selected family. Depth and hidden surfaces are assumptions. Holes, disconnected strokes, shadows and perspective can produce inaccurate results. Stored views are references. The editor does not triangulate calibrated multi-camera photographs.

## Draft

![Draft preview in the editor](draft.png)

Select a chair in Bedroom and type “Make this chair dark green and place it next to the desk.” Choose Preview. Inspect the result, then apply it or cancel. Undo restores both changes together. For the sample bolt, try “Make the selected bolt 20 millimeters longer.”

Local commands use a limited rule parser. Unknown phrasing can fail. Provider commands are validated against the [command schema](../frontend/src/studio/draft.ts) and applied to a copy. Check the preview before committing. Neither path provides a general engineering solver.

## File handling

| Format | Behavior |
| --- | --- |
| Studio JSON | Editable project including parameters, references, embedded assets and relationships. Export this for a portable backup. |
| Version 1 JSON | An approximate 3D preview retains the original source. Use Mechanical playground for original joints, simulation and exports. |
| GLB / glTF | Import self-contained files. Export GLB for meshes with materials. Imported objects have overall sizing and finish controls. |
| STL / OBJ | Import geometry using the selected unit. Export STL in millimetres for the selection and OBJ in metres. Separate texture files and feature history are excluded. |
| SVG | Import filled geometry. Export a diagram of plan footprints. |
| PNG | Render a viewport image at the chosen resolution multiplier. |
| STEP | Requires optional OpenCascade dependencies. Supported studio parts export individual nominal solids with smooth thread surfaces. Use mesh export for modeled helices. No general scene STEP conversion or STEP import. |

Model imports have a 10 MB limit. Embedding and base64 expansion can make the resulting project considerably larger. Keep a separate copy of original media. Large scenes can exceed request or GPU memory limits. Use JSON before switching projects. The API stores revisions and personal assets in SQLite. Deleting a project deletes its revisions.

## Optional models

Core features need no provider. The hardware panel reports detected hardware, files and configured endpoints. Presence does not establish runtime compatibility. Settings are backend process environment variables. Restart the API after changing them. Leave them unset to use only the default local tools.

- **Local image to mesh.** Install [TripoSR](https://github.com/VAST-AI-Research/TripoSR) in a separate environment following its upstream instructions. Set `VISION_TRIPOSR` to its checkout with `run.py`, `weights/config.yaml` and `weights/model.ckpt`. Set `VISION_TRIPO_PYTHON` to that environment's absolute Python executable. Prepare any other runtime caches in advance. The adapter requests offline loading, uses an isolated temporary directory, disables background removal and converts the resulting OBJ to GLB. Use a pre-isolated subject. Keep an image in Sketch and choose TripoSR in Draft. A local job is stopped on disconnect or after ten minutes. No checkpoint ships with this repository.
- **Mesh worker.** `VISION_MESH_URL` receives JSON `{"text":"...","image":"..."}` and returns `{"glb":"base64-encoded binary GLB"}`. The image can contain user reference data.
- **Draft worker.** `VISION_DRAFT_URL` receives `text` and `context` with the studio, selection and scene objects excluding embedded mesh payloads. Return a JSON array of 1–30 commands, for example `[{"action":"update_material","targets":["actual-object-id"],"parameters":{"color":"#184931"}}]`. Replace the example ID with one from the request.
- **Privacy.** Configured HTTP services receive the above data when selected. Use trusted endpoints only. Both use the same optional `VISION_PROVIDER_TOKEN` bearer credential. Keep it on the server and out of source control. Remote cancellation may stop the browser request while the worker continues processing.

The test laptop reported 6 GiB of NVIDIA memory and CPU-only PyTorch. [TripoSR](https://github.com/VAST-AI-Research/TripoSR) documents about 6 GB at default settings, leaving little headroom. [TRELLIS](https://github.com/microsoft/TRELLIS) targets more GPU memory. [Hunyuan3D 2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2) distinguishes shape and higher-memory texture generation. [Stable Fast 3D](https://github.com/Stability-AI/stable-fast-3d) describes experimental Windows support. These alternatives require a separately implemented worker. Review each model's code and weight licenses before use. No inference benchmark was performed.
