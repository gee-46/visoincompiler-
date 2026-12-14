from pydantic import BaseModel, Field, ConfigDict, model_validator
from typing import Literal
from uuid import uuid4
from math import hypot, atan2
import networkx as nx
import numpy as np
from scipy.optimize import least_squares
from shapely.geometry import LineString, Point


class Model(BaseModel):
    model_config = ConfigDict(
        allow_inf_nan=False, str_max_length=12000000, extra="forbid"
    )


class Part(Model):
    id: str = Field(
        default_factory=lambda: uuid4().hex, pattern=r"^[a-zA-Z0-9_-]{1,64}$"
    )
    kind: Literal[
        "rod",
        "ground",
        "spring",
        "damper",
        "circle",
        "block",
        "anchor",
        "joint",
        "gear",
        "wheel",
        "pulley",
        "piston",
        "force",
        "rope",
        "bearing",
    ]
    x: float = Field(ge=-4000, le=4000)
    y: float = Field(ge=-4000, le=4000)
    u: float = Field(default=0, ge=-4000, le=4000)
    v: float = Field(default=0, ge=-4000, le=4000)
    r: float = Field(default=26, ge=2, le=600)
    h: float = Field(default=45, ge=2, le=1200)
    depth: float = Field(default=16, ge=1, le=200)
    name: str = Field(default="", max_length=80)
    material: Literal["Enamel", "Steel", "Brass", "Aluminum", "Copper", "Rubber"] = (
        "Enamel"
    )
    mass: float = Field(default=1, gt=0, le=10000)
    density: float = Field(default=7800, gt=0, le=50000)
    friction: float = Field(default=0.35, ge=0, le=2)
    bounce: float = Field(default=0.2, ge=0, le=1)
    k: float = Field(default=100, ge=0, le=10000)
    damping: float = Field(default=0.6, ge=0, le=100)
    rest: float = Field(default=180, ge=0, le=2000)
    coils: int = Field(default=10, ge=2, le=30)
    wire: float = Field(default=3, ge=0.5, le=12)
    teeth: int = Field(default=20, ge=12, le=120)
    module: float = Field(default=6, ge=1, le=20)
    pressure: float = Field(default=20, ge=14, le=30)
    backlash: float = Field(default=0.1, ge=0, le=1)
    bore: float = Field(default=12, ge=1, le=200)
    hub: float = Field(default=26, ge=2, le=400)
    angle: float = Field(default=0, ge=-360, le=360)
    motor: float = Field(default=0, ge=-30, le=30)
    force: float = Field(default=0, ge=-1000, le=1000)
    torque: float = Field(default=0, ge=-100, le=100)
    joint: Literal["pivot", "fixed", "slider", "free"] = "pivot"
    review: str = Field(default="", max_length=256)
    corrected: bool = False

    @property
    def length(self):
        return hypot(self.u - self.x, self.v - self.y)

    @property
    def line(self):
        return self.kind in ["rod", "ground", "spring", "damper", "force", "rope"]

    @property
    def center(self):
        return (
            ((self.x + self.u) / 2, (self.y + self.v) / 2)
            if self.line
            else (self.x, self.y)
        )

    @property
    def rotation(self):
        return (
            atan2(self.v - self.y, self.u - self.x)
            if self.line
            else np.deg2rad(self.angle)
        )


class Scene(Model):
    version: Literal[1] = 1
    id: str = Field(
        default_factory=lambda: uuid4().hex, pattern=r"^[a-zA-Z0-9_-]{1,64}$"
    )
    name: str = Field(default="Untitled", max_length=100)
    scale: float = Field(default=0.004, ge=0.00001, le=0.2)
    gravity: float = Field(default=9.81, ge=-50, le=50)
    parts: list[Part] = Field(default_factory=list, max_length=60)
    original: list[Part] = Field(default_factory=list, max_length=60)
    image: str = ""
    preview: str = ""
    transform: list[list[float]] = Field(default_factory=list, max_length=3)
    strokes: list[list[tuple[float, float]]] = Field(
        default_factory=list, max_length=500
    )
    quality: Literal["Draft", "Engineering", "High detail"] = "Engineering"

    @model_validator(mode="after")
    def unique(self):
        if len({p.id for p in self.parts}) != len(self.parts):
            raise ValueError("Duplicate part ID")
        return self


def graph(scene):
    s = scene.model_copy(deep=True)
    if not s.parts:
        raise ValueError(
            "Draw a rod from an anchor to a circle, or upload a clear diagram."
        )
    edges = []
    warnings = []
    nodes = []
    lines = []
    gears = []
    G = nx.MultiGraph()
    for p in s.parts:
        G.add_node(p.id)
        if p.kind == "gear":
            p.r = p.teeth * p.module / 2
            if not p.bore < p.hub < 2 * p.r - 2.5 * p.module:
                raise ValueError("Gear requires bore < hub < root diameter")
            gears.append(p)
        elif p.line:
            if p.length < 5:
                raise ValueError(
                    f"{p.name or p.kind} is too short. Extend or remove it."
                )
            lines.append(p)
        else:
            nodes.append(p)
        if p.review:
            warnings.append(p.kind + " • " + p.review)

    def edge(a, b, k, x, y, **more):
        G.add_edge(a.id, b.id)
        edges.append(dict(a=a.id, b=b.id, type=k, x=x, y=y, **more))

    ends = []
    original_lengths = {p.id: p.length for p in lines}
    pairs = []
    for p in lines:
        for first in (True, False):
            x, y = (p.x, p.y) if first else (p.u, p.v)
            near = sorted(
                [
                    (hypot(x - q.x, y - q.y), q.id, q)
                    for q in nodes
                    if hypot(x - q.x, y - q.y) <= max(13, q.r + 9)
                ],
                key=lambda t: t[0],
            )
            if near:
                _, _, q = near[0]
                if len(near) > 1:
                    warnings.append(
                        "Multiple attachment candidates at "
                        + str((round(x), round(y)))
                        + ". Move the unwanted target away."
                    )
                if p.kind == "rope" and q.kind == "pulley":
                    # A hanging rope leaves a vertical tangent at the rim.
                    x, y = q.x + (q.r if x >= q.x else -q.r), q.y
                else:
                    x, y = q.x, q.y
                edge(
                    p,
                    q,
                    (
                        p.kind
                        if p.kind in ["spring", "damper", "force", "rope"]
                        else q.joint
                    ),
                    x,
                    y,
                    end=int(not first),
                )
            else:
                for a, b, q, flag in ends:
                    if q != p and hypot(x - a, y - b) < 12:
                        pairs.append((p, first, q, flag, (x, y), (a, b)))
                        x, y = (x + a) / 2, (y + b) / 2
                        if flag:
                            q.x, q.y = x, y
                        else:
                            q.u, q.v = x, y
                        edge(p, q, "pivot", x, y)
                        break
                ends.append((x, y, p, first))
                if p.kind in ["spring", "damper", "rope"]:
                    warnings.append(
                        f"Add an anchor or mass at {round(x)}, {round(y)} for the {p.kind}."
                    )
            if first:
                p.x, p.y = x, y
            else:
                p.u, p.v = x, y
        if p.length < 5:
            raise ValueError(
                "Two ends snapped to the same point. Separate their targets."
            )
    # Share one variable between all endpoints in each unmarked pin cluster.
    if pairs:
        links = nx.Graph()
        samples = {}
        for p, first, q, flag, a, b in pairs:
            left = (p.id, first)
            right = (q.id, flag)
            links.add_edge(left, right)
            samples[left] = a
            samples[right] = b
        groups = list(nx.connected_components(links))
        index = {key: i for i, group in enumerate(groups) for key in group}
        initial = np.array(
            [np.mean([samples[k] for k in group], axis=0) for group in groups]
        )

        def fit(flat):
            z = flat.reshape(-1, 2)
            errors = [(z[index[k]] - samples[k]).tolist() for k in index]
            residual = list(np.ravel(errors))
            for line in lines:
                a = (
                    z[index[line.id, True]]
                    if (line.id, True) in index
                    else np.array([line.x, line.y])
                )
                b = (
                    z[index[line.id, False]]
                    if (line.id, False) in index
                    else np.array([line.u, line.v])
                )
                residual.append(
                    0.5 * (np.linalg.norm(a - b) - original_lengths[line.id])
                )
            return residual

        z = least_squares(fit, initial.ravel(), max_nfev=20).x.reshape(-1, 2)
        for p in lines:
            if (p.id, True) in index:
                p.x, p.y = z[index[p.id, True]].tolist()
            if (p.id, False) in index:
                p.u, p.v = z[index[p.id, False]].tolist()
        for e in edges:
            for p, first, q, flag, *_ in pairs:
                if e["a"] == p.id and e["b"] == q.id:
                    e["x"], e["y"] = z[index[p.id, first]].tolist()
    for i, p in enumerate(lines):
        l = LineString([(p.x, p.y), (p.u, p.v)])
        for q in nodes:
            if (
                q.kind in ["anchor", "joint"]
                and l.distance(Point(q.x, q.y)) < 8
                and not G.has_edge(p.id, q.id)
            ):
                edge(p, q, q.joint, q.x, q.y)
        for q in lines[:i]:
            m = LineString([(q.x, q.y), (q.u, q.v)])
            if l.crosses(m):
                pt = l.intersection(m)
                if not any(
                    pt.distance(Point(n.x, n.y)) < 9
                    for n in nodes
                    if n.kind in ["joint", "anchor"]
                ):
                    warnings.append(
                        f"Crossing at {pt.x:.0f}, {pt.y:.0f} left separate. Add a joint to connect."
                    )
    for p in lines:
        if p.kind == "rod" and p.motor:
            supports = [
                q for q in nodes if q.kind == "anchor" and G.has_edge(q.id, p.id)
            ]
            if len(supports) > 1:
                raise ValueError(
                    "Motor locked between two fixed supports. Change one anchor to a joint."
                )
            for q in lines:
                if (
                    q == p
                    or q.kind != "rod"
                    or not G.has_edge(p.id, q.id)
                    or not supports
                ):
                    continue
                for n in nodes:
                    if n.joint == "slider" and G.has_edge(n.id, q.id):
                        axis = np.array([-np.sin(n.rotation), np.cos(n.rotation)])
                        off = abs(axis @ np.subtract(supports[0].center, n.center))
                        if off + p.length > q.length + 1e-5:
                            raise ValueError(
                                "Connecting rod is too short for a full turn. Lengthen it or move the slider axis."
                            )
    for i, p in enumerate(gears):
        for q in gears[:i]:
            d = hypot(p.x - q.x, p.y - q.y)
            if abs(d - p.r - q.r) < 10:
                if p.module != q.module or p.pressure != q.pressure:
                    raise ValueError(
                        "Match module and pressure angle on adjacent gears."
                    )
                p.x = q.x + (p.x - q.x) * (p.r + q.r) / d
                p.y = q.y + (p.y - q.y) * (p.r + q.r) / d
                axis = atan2(p.y - q.y, p.x - q.x)
                p.angle = float(
                    np.rad2deg(
                        axis + np.pi + (np.pi + (axis - q.rotation) * q.teeth) / p.teeth
                    )
                    % 360
                )
                edge(q, p, "mesh", q.x, q.y)
            elif d < p.r + q.r:
                warnings.append(
                    "Overlapping gears. Set center spacing to the sum of pitch radii."
                )
    if gears and not any(p.motor for p in gears):
        warnings.append(
            "Stationary gears. Set motor speed on one driver to prescribe rotation."
        )
    if any(p.kind == "rope" for p in lines) and (
        sum(p.kind == "pulley" for p in nodes) != 1
        or sum(p.kind == "rope" for p in lines) != 2
    ):
        warnings.append("Only one ideal pulley with two hanging loads is supported.")
    if nx.number_connected_components(G) > 1:
        warnings.append(
            "Separate groups detected. Check alignment or allow free motion."
        )
    movable = sum(
        p.kind not in ["anchor", "ground", "force", "spring", "rope", "damper"]
        for p in s.parts
    )
    dof = (
        3 * movable
        - sum(
            (
                3
                if e["type"] == "fixed"
                else 2 if e["type"] in ["pivot", "slider"] else int(e["type"] == "mesh")
            )
            for e in edges
        )
        - 2 * len(gears)
        - 2 * sum(p.joint == "slider" for p in nodes)
    )
    if dof <= 0:
        warnings.append("Possible locked or redundant constraints. Check fixed points.")
    return dict(scene=s, edges=edges, warnings=warnings, dof=dof)
