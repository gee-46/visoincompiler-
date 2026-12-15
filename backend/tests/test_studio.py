import pytest, math, os
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.studio import Design
from backend.app.schema import Scene

client = TestClient(app)


@pytest.fixture
def design(tmp_path, monkeypatch):
    monkeypatch.setenv("VISION_DB", str(tmp_path / "versions.db"))
    obj = dict(
        id="bolt1",
        kind="Bolt",
        name="Threaded bolt",
        x=0.5,
        y=0,
        z=0.04,
        rotation=30,
        tilt=0,
        roll=0,
        w=0.01,
        d=0.01,
        h=0.05,
        material="Stainless steel",
        color="#90989f",
        rough=0.3,
        metal=0.8,
        opacity=1,
        coat=0,
        glow=0,
        texture=1,
        slots={},
        params=dict(
            pitch=0.0015,
            clearance=0.00018,
            head=0.017,
            detail=1,
            chamfer=0.00045,
            thread=0.04,
        ),
        path=[],
        locked=False,
        hidden=False,
        mirror=False,
        note="",
    )
    nut = {**obj, "kind": "Nut", "id": "m10", "h": 0.008, "y": 0.008, "mate": "bolt1"}
    return dict(
        id="fixture",
        version=2,
        name="Trial",
        studio="Mechanical",
        unit="mm",
        objects=[obj, nut],
        intent="Dimensioned",
        quality="Fine",
        grid=0.001,
        environment="Daylight",
        history=[],
        bookmarks=[],
        references={},
    )


def test_versions(design):
    path = "/api/studio/projects"
    design["legacy"] = Scene(id="source").model_dump_json()
    assert client.post(path, json=design).json()["rev"] == 1
    design["objects"][0]["color"] = "#312921"
    assert client.post(path, json=design).json()["rev"] == 2
    assert client.get(path + "/fixture").json() == design
    assert (
        client.get(path + "/fixture?rev=1").json()["objects"][0]["color"] == "#90989f"
    )
    assert client.get(path).json()[0]["rev"] == 2
    design["objects"].pop(0)
    assert client.post(path, json=design).status_code == 422
    assert client.delete(path + "/fixture").status_code == 200
    assert client.get(path + "/fixture").status_code == 404


def test_asset_roundtrip(design):
    path = "/api/studio/assets"
    item = design["objects"][0]
    assert client.post(path, json=item).is_success
    assert client.get(path).json() == [item]
    assert client.delete(path + "/" + item["id"]).is_success
    assert not client.get(path).json()


@pytest.mark.parametrize("kind", ["Bolt", "Nut", "Socket screw", "Threaded rod"])
def test_step(design, tmp_path, kind):
    pytest.importorskip("OCP")
    from OCP.STEPControl import STEPControl_Reader
    from OCP.IFSelect import IFSelect_RetDone
    from OCP.BRepCheck import BRepCheck_Analyzer
    from OCP.BRepGProp import BRepGProp
    from OCP.GProp import GProp_GProps

    obj = design["objects"][kind == "Nut"]
    obj["kind"] = kind
    res = client.post("/api/studio/step", json=obj)
    assert res.is_success and res.content.startswith(b"ISO-10303-21")
    file = tmp_path / "solid.step"
    file.write_bytes(res.content)
    reader = STEPControl_Reader()
    assert reader.ReadFile(str(file)) == IFSelect_RetDone
    reader.TransferRoots()
    shape = reader.OneShape()
    assert BRepCheck_Analyzer(shape).IsValid()
    props = GProp_GProps()
    BRepGProp.VolumeProperties_s(shape, props)
    assert props.Mass() > 0
    if kind == "Nut":
        assert props.Mass() == pytest.approx(
            8 * (17**2 * math.sqrt(3) / 2 - math.pi * 5.18**2)
        )


def test_missing_providers(monkeypatch):
    for key in ["VISION_TRIPOSR", "VISION_DRAFT_URL", "VISION_MESH_URL"]:
        monkeypatch.delenv(key, raising=False)
    for endpoint in ("draft", "mesh"):
        assert (
            client.post("/api/studio/" + endpoint, json={"text": "test"}).status_code
            == 503
        )
