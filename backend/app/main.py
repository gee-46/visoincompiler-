import json, sqlite3, time, logging, os, asyncio
from contextlib import closing
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4
from fastapi import FastAPI, HTTPException, Response, Request
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.encoders import jsonable_encoder
from typing import Literal
from . import vision, geometry, studio
from .schema import Scene, Part, Model, graph


class ProjectItem(Model):
    id: str
    name: str
    parts: list[Part]


class Capabilities(Model):
    method: str
    step: bool
    ml: bool


class Constraints(Model):
    scene: Scene
    edges: list[dict]
    warnings: list[str]
    dof: int


class Generated(Constraints):
    assembly: list[dict]


app = FastAPI(title="VisionCompiler")
app.include_router(studio.router)
db = os.getenv("VISION_DB", "vision.db")
with closing(sqlite3.connect(db)) as c:
    c.execute(
        "create table if not exists projects(id text primary key,data text,updated real)"
    )
pool = ThreadPoolExecutor(2)
jobs = {}


@app.middleware("http")
async def limit(request: Request, call_next):
    if (
        request.method in ("PUT", "POST")
        and int(request.headers.get("content-length", 13000001)) > 13000000
    ):
        return JSONResponse({"detail": "Request exceeds 13 MB"}, 413)
    return await call_next(request)


@app.exception_handler(ValueError)
async def invalid(req, exc):
    return JSONResponse({"detail": str(exc)}, 422)


@app.get("/api/health")
def health() -> Capabilities:
    import importlib.util

    return dict(
        method="OpenCV + geometric rules",
        ml=os.path.isfile(os.getenv("VISION_WEIGHTS", "symbols.pth")),
        step=bool(importlib.util.find_spec("OCP")),
    )


@app.post("/api/vision/{stage}")
def vision_api(stage: Literal["preprocess", "detect", "reconstruct"], s: Scene):
    bw = vision.preprocess(s)
    if stage != "preprocess":
        s.parts = vision.detect(bw)
    return graph(s) if stage == "reconstruct" else s


@app.post("/api/scene/import")
def import_scene(s: Scene) -> Scene:
    return s


@app.post("/api/vision-ml/detect")
def ml_detect(s: Scene):
    from pathlib import Path

    weights = Path(os.getenv("VISION_WEIGHTS", "symbols.pth"))
    if not weights.is_file():
        raise HTTPException(503, "No local segmentation weights configured.")
    import torch, numpy as np, cv2 as cv
    from ml.train import network, tensor, labels

    bw = vision.preprocess(s)
    model = network()
    model.load_state_dict(torch.load(weights, map_location="cpu", weights_only=True))
    model.eval()
    with torch.no_grad():
        mask = model(tensor(255 - bw)[None]).argmax(1)[0].numpy().astype(np.uint8)
    mask = cv.resize(mask, (800, 520), interpolation=cv.INTER_NEAREST)
    items = []
    for i, label in enumerate(labels[1:], 1):
        for c in cv.findContours(
            np.uint8(mask == i), cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE
        )[0]:
            x, y, w, h = cv.boundingRect(c)
            if w * h > 120:
                items.append(dict(kind=label, bbox=[x, y, w, h]))
    return dict(
        method="Experimental PyTorch segmentation",
        detections=items,
        mask=vision.png(mask * 40),
    )


@app.post("/api/scene/validate")
def validate(s: Scene) -> Constraints:
    return graph(s)


@app.post("/api/geometry/generate")
def generate(s: Scene) -> Generated:
    result = graph(s)
    return dict(**result, assembly=geometry.buffers(result["scene"]))


def work(j, s):
    def emit(label, **data):
        if j["state"] == "cancelled":
            raise InterruptedError()
        j["events"].append(dict(label=label, **data))

    try:
        if s.image and not s.parts:
            emit("Cleaning your sketch")
            bw = vision.preprocess(s)
            emit("Locating mechanical components", preview=s.preview)
            s.parts = vision.detect(bw)
        if not s.original:
            s.original = s.parts
        emit("Resolving connections", parts=s.parts)
        g = graph(s)
        emit(
            "Checking mechanical constraints", edges=g["edges"], warnings=g["warnings"]
        )
        emit("Generating solid geometry")
        meshes = geometry.buffers(g["scene"])
        emit("Assembling your mechanism")
        j["result"] = dict(**g, assembly=meshes)
        emit("Preparing simulation")
        j["state"] = "done"
    except InterruptedError:
        pass
    except Exception as exc:
        logging.exception("Compilation failed")
        j.update(state="error", error=str(exc))


@app.post("/api/compile")
def compile_job(s: Scene) -> dict[str, str]:
    for key, j in list(jobs.items()):
        if j["state"] != "running" and time.time() - j["start"] > 300:
            jobs.pop(key, None)
    if len(jobs) >= 14:
        old = next((k for k, v in jobs.items() if v["state"] != "running"), None)
        if not old:
            raise HTTPException(429, "Job queue full")
        jobs.pop(old, None)
    key = uuid4().hex
    jobs[key] = dict(state="running", events=[], start=time.time())
    pool.submit(work, jobs[key], s)
    return dict(id=key)


def find(key):
    if key not in jobs:
        raise HTTPException(404, "Job expired. Compile again.")
    return jobs[key]


@app.get("/api/jobs/{key}")
def job(key: str):
    j = find(key)
    if j["state"] == "done":
        return dict(state="done", result=j["result"])
    return dict(state=j["state"], error=j.get("error"))


@app.delete("/api/jobs/{key}")
def cancel(key: str):
    j = find(key)
    j["state"] = "cancelled"
    return {"state": j["state"]}


@app.get("/api/jobs/{key}/events")
async def events(key: str):
    j = find(key)

    async def stream():
        i = 0
        while True:
            while i < len(j["events"]):
                yield "data: " + json.dumps(jsonable_encoder(j["events"][i])) + "\n\n"
                i += 1
            if j["state"] != "running":
                yield "data: " + json.dumps(
                    dict(state=j["state"], error=j.get("error"))
                ) + "\n\n"
                return
            await asyncio.sleep(0.025)

    return StreamingResponse(stream(), media_type="text/event-stream")


@app.get("/api/projects")
def projects() -> list[ProjectItem]:
    with closing(sqlite3.connect(db)) as c:
        return [
            dict(id=i, name=d["name"], parts=d["parts"])
            for i, data in c.execute(
                "select id,data from projects order by updated desc limit 50"
            )
            for d in [json.loads(data)]
        ]


@app.post("/api/projects")
def save(s: Scene) -> dict[str, str]:
    with closing(sqlite3.connect(db)) as c:
        c.execute(
            "insert or replace into projects values(?,?,?)",
            (s.id, s.model_dump_json(), time.time()),
        )
        c.commit()
    return dict(id=s.id)


@app.put("/api/projects/{key}")
def update(key: str, s: Scene):
    if key != s.id:
        raise HTTPException(409, "Mismatched ID")
    return save(s)


@app.get("/api/projects/{key}")
def read(key: str) -> Scene:
    with closing(sqlite3.connect(db)) as c:
        row = c.execute("select data from projects where id=?", (key,)).fetchone()
        if not row:
            raise HTTPException(404, "Project missing")
        return Scene.model_validate_json(row[0])


@app.delete("/api/projects/{key}")
def delete(key: str):
    with closing(sqlite3.connect(db)) as c:
        c.execute("delete from projects where id=?", (key,))
        c.commit()
    return dict(id=key)


@app.post("/api/export/{fmt}")
def export(fmt: Literal["glb", "stl", "step"], s: Scene, part: str = ""):
    s = graph(s)["scene"]
    if fmt == "step" and not health()["step"]:
        raise HTTPException(501, "Install cadquery-ocp-novtk for STEP.")
    payload = geometry.step(s, part) if fmt == "step" else geometry.export(s, fmt, part)
    return Response(payload, media_type="application/octet-stream")
