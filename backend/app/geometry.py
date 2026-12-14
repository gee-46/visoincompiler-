import numpy as np, trimesh as tm
from math import *
from shapely.geometry import Point, Polygon, box, LineString
from functools import lru_cache
from .schema import Part
import tempfile, pathlib


def gear(p, n):
    r = p.r
    b = r * cos(radians(p.pressure))
    root = r - 1.25 * p.module

    def inv(t):
        a = acos(min(1, b / t))
        return tan(a) - a

    points = []
    for i in range(p.teeth):
        for sign in [-1, 1]:
            radii = [root, *np.linspace(max(b, root), r + p.module, n)]
            for t in radii[::-sign]:
                a = tau * i / p.teeth + sign * (
                    pi / (2 * p.teeth) - p.backlash / (2 * r) + inv(r) - inv(t)
                )
                points.append((t * cos(a), t * sin(a)))
    return Polygon(points).buffer(0)


def profiles(p, n):
    r = p.r
    d = p.depth
    L = p.length / 2

    def disk(r, x=0, y=0):
        return Point(x, y).buffer(r, quad_segs=n)

    def ring(r, h, x=0):
        return disk(r, x) - disk(h, x)

    def slab(shape, z=0, h=d, m=p.material):
        return shape, z - h / 2, h, m

    if p.kind == "gear":
        g = gear(p, n // 2) - disk(p.bore / 2)
        if r > p.hub * 1.6:
            for i in range(6):
                g -= disk(
                    0.135 * r, 0.59 * r * cos(i * pi / 3), 0.59 * r * sin(i * pi / 3)
                )
        yield slab(g)
        for sign in [-1, 1]:
            yield slab(ring(p.hub / 2, p.bore / 2), sign * d * 0.65, 0.3 * d, "Steel")
    elif p.kind in ["rod", "ground", "rope", "force", "damper"]:
        if p.kind != "rod":
            yield slab(box(-L, -r, L, r))
            if p.kind == "force":
                yield slab(Polygon([(L, -3 * r), (L, 3 * r), (L + 6 * r, 0)]))
            return
        r = min(r, L * 0.85)
        sh = LineString([(-L, 0), (L, 0)]).buffer(0.55 * r, quad_segs=n)
        for x in [-L, L]:
            sh = (sh | disk(r, x)) - disk(0.55 * r, x)
        if L > r * 2:
            pocket = LineString([(-L + 1.45 * r, 0), (L - 1.45 * r, 0)]).buffer(
                0.29 * r, quad_segs=n
            )
            yield slab(sh - pocket)
        else:
            yield slab(sh)
        for x in [-L, L]:
            yield slab(ring(0.54 * r, 0.32 * r, x), 0, d * 1.12, "Brass")
            yield slab(disk(0.3 * r, x), 0, d * 2.6, "Steel")
            yield slab(ring(0.52 * r, 0.31 * r, x), d * 0.66, d * 0.2, "Steel")
            nut = Polygon(
                [
                    (x + 0.49 * r * cos(i * pi / 3), 0.49 * r * sin(i * pi / 3))
                    for i in range(6)
                ]
            )
            yield slab(nut - disk(0.31 * r, x), d * 0.93, d * 0.34, "Brass")
            yield slab(disk(0.39 * r, x), d * 1.39, d * 0.18, "Steel")
        if L > r * 2:
            yield slab(pocket, 0, d * 0.6)
    elif p.kind == "block":
        yield slab(
            box(-r, -p.h / 2, r, p.h / 2)
            .buffer(-min(3, r / 5, p.h / 5))
            .buffer(min(3, r / 5, p.h / 5))
        )
    elif p.kind == "anchor":
        yield slab(
            (
                Polygon(
                    [
                        (-r * 1.5, -r * 1.6),
                        (r * 1.5, -r * 1.6),
                        (r * 0.72, r * 0.4),
                        (-r * 0.72, r * 0.4),
                    ]
                )
                | disk(0.85 * r)
            )
            - disk(r * 0.37),
            -d,
            d,
        )
        yield slab(box(-2 * r, -2 * r, 2 * r, -1.6 * r), -d, d * 2, "Steel")
        for x in [-1.64 * r, 1.64 * r]:
            yield slab(disk(0.16 * r, x, -1.8 * r), 0.1 * d, 0.2 * d, "Brass")
        yield slab(disk(0.35 * r), -d / 2, 2.4 * d, "Brass")
    elif p.kind == "bearing":
        yield slab(ring(r, r * 0.81))
        yield slab(ring(r * 0.55, r * 0.32))
        for i in range(12):
            yield slab(
                disk(0.12 * r, 0.68 * r * cos(i * pi / 6), 0.68 * r * sin(i * pi / 6)),
                0,
                d * 0.9,
                "Brass",
            )
    elif p.kind == "wheel":
        sh = ring(r, r * 0.82) | disk(r * 0.28)
        for i in range(6):
            sh |= LineString(
                [(0, 0), (0.86 * r * cos(i * pi / 3), 0.86 * r * sin(i * pi / 3))]
            ).buffer(r * 0.06)
        yield slab(sh - disk(0.13 * r))
    elif p.kind == "pulley":
        yield slab(ring(r, 0.16 * r))
        for sign in [-1, 1]:
            yield slab(ring(r * 1.09, 0.16 * r), sign * d * 0.6, 0.2 * d)
        yield slab(disk(0.15 * r), 0, 2 * d, "Brass")
    elif p.kind not in ["spring", "piston"]:
        yield slab(ring(r, r * 0.26))
        yield slab(disk(0.25 * r), 0, 1.4 * d, "Brass")
        yield slab(ring(0.42 * r, 0.26 * r), d * 0.6, d * 0.2, "Steel")
        if p.kind == "circle":
            yield slab(ring(0.91 * r, 0.87 * r), d * 0.54, d * 0.08, "Brass")
            for i in range(6):
                x, y = 0.65 * r * cos(i * pi / 3), 0.65 * r * sin(i * pi / 3)
                yield slab(
                    Polygon(
                        [
                            (
                                x + 0.078 * r * cos(j * pi / 3),
                                y + 0.078 * r * sin(j * pi / 3),
                            )
                            for j in range(6)
                        ]
                    ),
                    d * 0.55,
                    0.1 * d,
                    "Steel",
                )


def helix(p, n):
    t = np.linspace(0, tau * p.coils, n * p.coils * 2 + 1)
    center = np.stack(
        [
            np.linspace(-p.length / 2, p.length / 2, len(t)),
            p.r * np.cos(t),
            p.r * np.sin(t),
        ],
        axis=1,
    )
    normal = np.stack([t * 0, np.cos(t), np.sin(t)], axis=1)
    side = np.cross(normal, np.gradient(center, axis=0))
    side /= np.linalg.norm(side, axis=1)[:, None]
    a = np.arange(n) * tau / n
    v = center[:, None, :] + p.wire * (
        normal[:, None, :] * np.cos(a)[None, :, None]
        + side[:, None, :] * np.sin(a)[None, :, None]
    )
    f = []
    for j in range(len(t) - 1):
        for i in range(n):
            k = j * n + i
            l = j * n + (i + 1) % n
            f.extend([[k, l, k + n], [l, l + n, k + n]])
    for i in range(1, n - 1):
        f.extend([[0, i, i + 1], [-n, -n + i + 1, -n + i]])
    m = tm.Trimesh(v.reshape(-1, 3), np.array(f) % (len(t) * n))
    m.fix_normals()
    return m


@lru_cache(128)
def build(data, quality):
    p = Part.model_validate_json(data)
    n = {"Draft": 5, "Engineering": 10, "High detail": 18}[quality]
    out = []
    if p.kind == "spring":
        out.append((helix(p, n), p.material))
    if p.kind == "piston":
        for r, h, x, m in [
            (p.r, p.h, 0, p.material),
            (0.24 * p.r, p.h, -p.h, "Steel"),
            (1.1 * p.r, 2.8 * p.h, 1.69 * p.h, "Aluminum"),
        ]:
            mesh = (
                tm.creation.annulus(r_min=p.r * 1.02, r_max=r, height=h, sections=n * 4)
                if x > 0
                else tm.creation.cylinder(r, h, sections=n * 4)
            )
            mesh.apply_transform(tm.transformations.rotation_matrix(pi / 2, [0, 1, 0]))
            mesh.apply_translation([x, 0, 0])
            out.append((mesh, m))
        for x in [-0.35 * p.h, 0.35 * p.h]:
            collar = tm.creation.annulus(
                r_min=0.998 * p.r, r_max=1.015 * p.r, height=p.h * 0.07, sections=n * 4
            )
            collar.apply_transform(
                tm.transformations.rotation_matrix(pi / 2, [0, 1, 0])
            )
            collar.apply_translation([x, 0, 0])
            out.append((collar, "Steel"))
        out.append(
            (tm.creation.cylinder(0.18 * p.r, p.r * 2.3, sections=4 * n), "Brass")
        )
    for shape, z, h, m in profiles(p, n):
        if shape.geom_type != "Polygon" or shape.is_empty:
            raise ValueError(
                "Invalid profile for " + p.kind + ". Check bore and dimensions."
            )
        mesh = tm.creation.extrude_polygon(shape, h, engine="earcut")
        mesh.apply_translation([0, 0, z])
        out.append((mesh, m))
    for mesh, _ in out:
        if not mesh.is_volume or not np.isfinite(mesh.vertices).all():
            raise ValueError("Invalid solid for " + p.kind)
    return out


def assembly(s):
    layer = 0
    for p in s.parts:
        z = 0
        if p.kind == "rod":
            layer += p.depth / 2 + 2
            z = layer + 8
            layer += p.depth / 2
        key = p.model_copy(
            update=dict(id="local", x=0, y=0, u=round(p.length, 6), v=0)
        ).model_dump_json()
        yield p, z, build(key, s.quality)


def buffers(s):
    return [
        dict(
            id=p.id,
            z=z,
            meshes=[
                dict(
                    material=m,
                    vertices=obj.vertices.round(5).ravel().tolist(),
                    indices=obj.faces.ravel().tolist(),
                )
                for obj, m in meshes
            ],
        )
        for p, z, meshes in assembly(s)
    ]


colors = dict(
    Enamel="#cc3316",
    Steel="#81878a",
    Brass="#daac52",
    Aluminum="#ced1d1",
    Copper="#b86337",
    Rubber="#302c29",
)


def export(s, fmt, part):
    scene = tm.Scene()
    for p, z, meshes in assembly(s):
        if part and part != p.id:
            continue
        for obj, m in meshes:
            a = obj.copy()
            a.apply_transform(
                tm.transformations.rotation_matrix(-p.rotation, [0, 0, 1])
            )
            x, y = p.center
            a.apply_translation([x, -y, z])
            a.apply_scale(s.scale * (1000 if fmt == "stl" else 1))
            a.visual.face_colors = list(bytes.fromhex(colors[m][1:])) + [255]
            scene.add_geometry(a)
    if not scene.geometry:
        raise ValueError("Select a component first.")
    if fmt == "stl":
        return scene.to_geometry().export(file_type="stl")
    return scene.export(file_type="glb")


def step(s, part):
    from OCP.gp import gp_Pnt
    from OCP.gp import gp_Vec
    from OCP.BRepBuilderAPI import BRepBuilderAPI_MakePolygon, BRepBuilderAPI_MakeFace
    from OCP.BRepPrimAPI import BRepPrimAPI_MakePrism
    from OCP.STEPControl import STEPControl_Writer, STEPControl_AsIs
    from OCP.IFSelect import IFSelect_RetDone
    from OCP.BRepCheck import BRepCheck_Analyzer
    from shapely.geometry.polygon import orient

    writer = STEPControl_Writer()
    scale = s.scale * 1000
    count = 0
    for p, z, meshes in assembly(s):
        if part and part != p.id:
            continue
        if p.kind in ["spring", "piston"]:
            raise ValueError(
                "STEP supports extruded profiles only. Choose GLB or STL for this part."
            )

        def wire(path):
            poly = BRepBuilderAPI_MakePolygon()
            for x, y in list(path.coords)[:-1]:
                a = p.rotation
                poly.Add(
                    gp_Pnt(
                        (p.center[0] + x * cos(a) + y * sin(a)) * scale,
                        (-p.center[1] - x * sin(a) + y * cos(a)) * scale,
                        (base + z) * scale,
                    )
                )
            poly.Close()
            return poly.Wire()

        for sh, base, h, _ in profiles(p, 8):
            sh = orient(sh)
            face = BRepBuilderAPI_MakeFace(wire(sh.exterior))
            for hole in sh.interiors:
                face.Add(wire(hole))
            solid = BRepPrimAPI_MakePrism(face.Face(), gp_Vec(0, 0, h * scale)).Shape()
            if not BRepCheck_Analyzer(solid).IsValid():
                raise ValueError("OpenCascade rejected " + p.kind)
            writer.Transfer(solid, STEPControl_AsIs)
            count += 1
    with tempfile.TemporaryDirectory() as tmp:
        path = pathlib.Path(tmp) / "part.step"
        if not count or writer.Write(str(path)) != IFSelect_RetDone:
            raise ValueError("STEP transfer failed.")
        return path.read_bytes()
