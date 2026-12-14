from backend.app.schema import Scene, Part, graph
from backend.app.vision import preprocess, detect, png
from backend.app.geometry import assembly, export, step
from backend.app.main import app
from fastapi.testclient import TestClient
import cv2 as cv, numpy as np, pytest, trimesh, io, time, pathlib

client = TestClient(app)


def sketch(x=510, y=390):
    a = np.full((520, 800), 255, np.uint8)
    cv.line(a, (315, 80), (x, y), 0, 5)
    cv.circle(a, (315, 80), 9, 0, -1)
    cv.circle(a, (x, y), 36, 0, 5)
    return a


def reconstruct(a):
    s = Scene(image=png(a))
    s.parts = detect(preprocess(s))
    return graph(s)


def test_sketch():
    a = sketch()
    cv.imwrite(str(pathlib.Path(__file__).with_name("sketch.png")), a)
    g = reconstruct(a)
    print([(p.kind, p.x, p.y, p.u, p.v) for p in g["scene"].parts])
    assert sorted(p.kind for p in g["scene"].parts) == ["anchor", "circle", "rod"]
    assert len(g["edges"]) == 2
    assert len(list(assembly(g["scene"]))) == 3


def test_input():
    def rod(x, y):
        return next(
            p for p in reconstruct(sketch(x, y))["scene"].parts if p.kind == "rod"
        )

    a, b = rod(510, 390), rod(190, 255)
    assert abs(a.length - b.length) > 80 and abs(a.rotation - b.rotation) > 0.4


def test_cross():
    a = np.full((520, 800), 255, np.uint8)
    cv.line(a, (150, 130), (650, 390), 0, 4)
    cv.line(a, (150, 390), (650, 130), 0, 4)
    g = reconstruct(a)
    assert any("Crossing" in w for w in g["warnings"])
    g["scene"].parts.append(Part(x=400, y=260, kind="joint"))
    assert len(graph(g["scene"])["edges"]) == 2


def test_blank():
    with pytest.raises(ValueError):
        reconstruct(np.full((300, 500), 255, np.uint8))


def test_solids():
    for kind in Part.model_fields["kind"].annotation.__args__:
        p = Part(kind=kind, x=50, y=50, u=250, v=50, r=60)
        meshes = next(assembly(Scene(parts=[p])))[2]
        for obj, m in meshes:
            assert obj.is_volume and obj.is_watertight and obj.is_winding_consistent
            assert obj.faces.min() >= 0 and obj.faces.max() < len(obj.vertices)
            assert np.allclose(np.linalg.norm(obj.face_normals, axis=1), 1)
        if kind == "rod":
            assert meshes[0][0].extents[0] == pytest.approx(320)
            assert meshes[2][0].centroid[0] == pytest.approx(-100)


def test_export():
    s = Scene(parts=[Part(kind="block", x=10, y=10)])
    for fmt in ["glb", "stl"]:
        obj = trimesh.load(io.BytesIO(export(s, fmt, "")), file_type=fmt)
        assert obj.bounds.shape == (2, 3)
    pytest.importorskip("OCP")
    assert step(s, "").startswith(b"ISO-10303-21")


def test_jobs():
    key = client.post("/api/compile", json={"image": png(sketch())}).json()["id"]
    with client.stream("GET", "/api/jobs/" + key + "/events") as r:
        assert "Preparing simulation" in r.read().decode()
    assert len(client.get("/api/jobs/" + key).json()["result"]["assembly"]) == 3


def test_scanned_gears():
    from ml.generate import sample

    s = reconstruct(sample(11)[0])
    assert [p.teeth for p in s["scene"].parts if p.kind == "gear"] == [20, 20]
    assert any(e["type"] == "mesh" for e in s["edges"])


def test_projects(tmp_path, monkeypatch):
    from backend.app import main

    monkeypatch.setattr(main, "db", str(tmp_path / "projects.db"))
    with main.sqlite3.connect(main.db) as c:
        c.execute("create table projects(id text primary key,data text,updated real)")
    s = Scene().model_dump()
    path = "/api/projects/" + s["id"]
    assert client.post("/api/projects", json=s).status_code == 200
    s["name"] = "Renamed"
    assert client.put(path, json=s).status_code == 200
    assert client.get(path).json()["name"] == "Renamed"
    assert client.delete(path).status_code == 200
    assert client.get(path).status_code == 404


def test_invalid():
    for data in [
        {"parts": [{"kind": "gear", "teeth": 0, "x": 0, "y": 0}]},
        {"scale": -1},
        {"version": 2},
    ]:
        assert client.post("/api/scene/import", json=data).status_code == 422


def test_pulley_tangent():
    wheel = Part(kind="pulley", x=400, y=135, r=95)
    rope = Part(kind="rope", x=306, y=134, u=305, v=320)
    load = Part(kind="block", x=305, y=320)
    compiled = graph(Scene(parts=[wheel, rope, load]))
    line = compiled["scene"].parts[1]
    assert line.x == line.u == wheel.x - wheel.r
    assert line.y == wheel.y and line.v == load.y


def test_gears():
    a, b = [
        Part(kind="gear", x=x, y=100, teeth=n, module=8)
        for x, n in [(100, 20), (338, 40)]
    ]
    g = graph(Scene(parts=[a, b]))
    assert g["edges"][0]["type"] == "mesh" and g["scene"].parts[1].x == 340
