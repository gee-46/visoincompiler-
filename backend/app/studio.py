"""Separate revision store. The v1 projects table is never rewritten."""

import os, json, sqlite3, time, platform, subprocess, base64, tempfile, sys, asyncio
from contextlib import closing, contextmanager
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, HTTPException, Request, Response
import importlib.util
from .solids import nominal_step
from pydantic import Field, model_validator
from .schema import Model
import httpx

router = APIRouter(prefix="/api/studio")
key = r"^[\w-]{1,80}$"


class Node(Model):
    id: str = Field(pattern=key)
    kind: str = Field(max_length=60)
    name: str = Field(max_length=100)
    x: float
    y: float
    z: float
    rotation: float
    tilt: float
    roll: float
    w: float = Field(gt=0, le=1000)
    h: float = Field(gt=0, le=1000)
    d: float = Field(gt=0, le=1000)
    material: str
    color: str = Field(pattern="^#[0-9a-fA-F]{6}$")
    rough: float
    metal: float
    opacity: float
    coat: float
    glow: float
    texture: float
    params: dict[str, float]
    slots: dict[str, str]
    path: list[tuple[float, float]] = Field(max_length=1024)
    mesh: str | None = None
    group: str | None = None
    support: str | None = None
    mate: str | None = None
    linked: str | None = None
    locked: bool
    hidden: bool
    mirror: bool
    note: str


class Design(Model):
    version: Literal[2]
    id: str = Field(pattern=key)
    name: str = Field(max_length=100, min_length=1)
    studio: Literal[
        "Mechanical", "Automotive", "Interior", "Architecture", "Product", "Freeform"
    ]
    unit: Literal["mm", "cm", "m", "ft", "in"]
    objects: list[Node] = Field(max_length=200)
    intent: Literal["Concept", "Dimensioned"]
    quality: Literal["Draft", "Standard", "Fine"]
    environment: str
    grid: float = Field(gt=0)
    history: list[str] = Field(max_length=100)
    bookmarks: list[dict[str, tuple[float, float, float]]]
    references: dict[str, str]
    legacy: str | None = None

    @model_validator(mode="after")
    def references_check(self):
        ids = {o.id for o in self.objects}
        if len(ids) != len(self.objects) or any(
            t and (t not in ids or t == o.id)
            for o in self.objects
            for t in (o.mate, o.support)
        ):
            raise ValueError("Invalid object references")
        return self


@contextmanager
def connection():
    with closing(sqlite3.connect(os.getenv("VISION_DB", "vision.db"))) as c, c:
        c.execute(
            "create table if not exists designs(id text, rev integer,name text,studio text,stamp real,data text,primary key(id,rev))"
        )
        c.execute(
            "create table if not exists assets(id text primary key,data text,stamp real)"
        )
        yield c


@router.post("/projects")
def save(s: Design):
    with connection() as c:
        c.execute("begin immediate")
        rev = c.execute(
            "select coalesce(max(rev),0)+1 from designs where id=?", (s.id,)
        ).fetchone()[0]
        c.execute(
            "insert into designs values(?,?,?,?,?,?)",
            (
                s.id,
                rev,
                s.name,
                s.studio,
                time.time(),
                s.model_dump_json(exclude_none=True),
            ),
        )
        return {"id": s.id, "rev": rev}


@router.get("/projects")
def recent():
    with connection() as c:
        return [
            dict(id=i, name=n, studio=s, rev=r, stamp=t)
            for i, n, s, r, t in c.execute(
                "select id,name,studio,max(rev),stamp from designs group by id order by stamp desc"
            )
        ]


@router.get("/projects/{id}")
def read(id: str, rev: int | None = None):
    with connection() as c:
        row = c.execute(
            "select data from designs where id=? and (? is null or rev=?) order by rev desc limit 1",
            (id, rev, rev),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Unknown project revision")
        return json.loads(row[0])


@router.delete("/projects/{id}")
def remove(id: str):
    with connection() as c:
        c.execute("delete from designs where id=?", (id,))
    return {"id": id}


@router.post("/assets")
def store(node: Node):
    with connection() as c:
        c.execute(
            "insert or replace into assets values (?,?,?)",
            (node.id, node.model_dump_json(exclude_none=True), time.time()),
        )
    return {"id": node.id}


@router.get("/assets")
def library():
    with connection() as c:
        return [
            json.loads(row[0])
            for row in c.execute("select data from assets order by stamp desc")
        ]


@router.delete("/assets/{id}")
def forget(id: str):
    with connection() as c:
        c.execute("delete from assets where id=?", (id,))
    return {"id": id}


def tripo():
    path = os.getenv("VISION_TRIPOSR")
    if not path:
        return None
    root = Path(path).resolve()
    if all(
        (root / f).is_file()
        for f in ["run.py", "weights/config.yaml", "weights/model.ckpt"]
    ):
        return root


@router.post("/step")
def step(node: Node):
    if not importlib.util.find_spec("OCP"):
        raise HTTPException(503, "OpenCascade is not installed")
    return Response(nominal_step(node), media_type="application/step")


@router.get("/hardware")
def hardware():
    gpu = "Unavailable"
    try:
        gpu = subprocess.check_output(
            ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"],
            timeout=4,
            text=True,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        ).strip()
    except (OSError, subprocess.SubprocessError):
        pass
    root = tripo()
    return dict(
        step=bool(importlib.util.find_spec("OCP")),
        cpu=platform.processor() or platform.machine(),
        cores=os.cpu_count(),
        gpu=gpu,
        local=bool(root),
        size=(root / "weights/model.ckpt").stat().st_size if root else 0,
        worker=bool(os.getenv("VISION_MESH_URL")),
        draft=bool(os.getenv("VISION_DRAFT_URL")),
        segmentation=os.path.isfile(os.getenv("VISION_WEIGHTS", "symbols.pth")),
    )


class Prompt(Model):
    text: str = Field(max_length=800)
    context: dict = {}
    image: str = ""
    engine: Literal["worker", "local"] = "local"


async def provider(url, data):
    token = os.getenv("VISION_PROVIDER_TOKEN")
    async with httpx.AsyncClient(
        timeout=180, headers={"Authorization": f"Bearer {token}"} if token else {}
    ) as client:
        try:
            r = await client.post(url, json=data)
            r.raise_for_status()
            return r.json()
        except (ValueError, httpx.HTTPError):
            raise HTTPException(502, "Provider unavailable or invalid response")


@router.post("/draft")
async def draft(p: Prompt):
    url = os.getenv("VISION_DRAFT_URL")
    if not url:
        raise HTTPException(503, "Configure a Draft endpoint first")
    return await provider(url, dict(text=p.text, context=p.context))


@router.post("/mesh")
async def generate(p: Prompt, request: Request):
    if p.engine == "worker":
        url = os.getenv("VISION_MESH_URL")
        if not url:
            raise HTTPException(503, "No remote worker configured")
        return await provider(url, dict(text=p.text, image=p.image))
    root = tripo()
    if not root:
        raise HTTPException(503, "TripoSR code and local weights required")
    from PIL import Image
    import io, trimesh

    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "input.png"
        im = Image.open(
            io.BytesIO(base64.b64decode(p.image.split(",")[-1], validate=True))
        )
        if im.width * im.height > 16000000:
            raise ValueError("Image exceeds 16 MP")
        im.convert("RGBA").save(path)
        proc = await asyncio.create_subprocess_exec(
            os.getenv("VISION_TRIPO_PYTHON", sys.executable),
            "run.py",
            str(path),
            "--pretrained-model-name-or-path",
            str(root / "weights"),
            "--output-dir",
            tmp,
            "--no-remove-bg",
            "--chunk-size",
            "2048",
            cwd=root,
            env={**os.environ, "HF_HUB_OFFLINE": "1"},
        )
        try:
            start = time.monotonic()
            while proc.returncode is None:
                if await request.is_disconnected() or time.monotonic() - start > 600:
                    raise HTTPException(408, "Generation stopped")
                await asyncio.sleep(0.3)
            out = Path(tmp) / "0/mesh.obj"
            if proc.returncode or not out.is_file():
                raise HTTPException(
                    502, "TripoSR failed. Check the local runtime and memory."
                )
            data = trimesh.load(out, force="scene").export(file_type="glb")
            return dict(glb=base64.b64encode(data).decode())
        finally:
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
