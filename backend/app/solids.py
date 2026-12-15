"""OpenCascade export for nominal, unthreaded fastener envelopes, in mm."""

import math
import tempfile
from pathlib import Path


def nominal_step(o):
    from OCP.BRepPrimAPI import BRepPrimAPI_MakeCylinder, BRepPrimAPI_MakePrism
    from OCP.BRepBuilderAPI import BRepBuilderAPI_MakePolygon, BRepBuilderAPI_MakeFace
    from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut, BRepAlgoAPI_Fuse
    from OCP.BRepCheck import BRepCheck_Analyzer
    from OCP.gp import gp_Ax2, gp_Dir, gp_Pnt, gp_Vec
    from OCP.STEPControl import STEPControl_Writer, STEPControl_AsIs
    from OCP.IFSelect import IFSelect_RetDone

    if o.kind not in {
        "Bolt",
        "Socket screw",
        "Nut",
        "Threaded rod",
        "Shaft",
        "Pin",
        "Washer",
        "Bushing",
    }:
        raise ValueError("Unsupported solid. Export the procedural geometry as a mesh.")
    r = o.w * 500
    h = o.h * 1000
    head = o.params.get("head", 0) * 1000
    if min(r, h) < 0.01 or max(r, h, head) > 10000:
        raise ValueError("Invalid part dimensions.")

    def cylinder(radius, z, height):
        return BRepPrimAPI_MakeCylinder(
            gp_Ax2(gp_Pnt(0, 0, z), gp_Dir(0, 0, 1)), radius, height
        ).Shape()

    def hexagon(width, z, height):
        poly = BRepBuilderAPI_MakePolygon()
        for i in range(6):
            angle = (i + 0.5) * math.pi / 3
            poly.Add(
                gp_Pnt(
                    width / math.sqrt(3) * math.cos(angle),
                    width / math.sqrt(3) * math.sin(angle),
                    z,
                )
            )
        poly.Close()
        face = BRepBuilderAPI_MakeFace(poly.Wire()).Face()
        return BRepPrimAPI_MakePrism(face, gp_Vec(0, 0, height)).Shape()

    if o.kind in ("Nut", "Bolt", "Socket screw") and head <= 2 * r:
        raise ValueError("Head must be larger than the shaft.")
    solid = cylinder(r, 0, h)
    if o.kind in ("Nut", "Washer", "Bushing"):
        bore = o.params.get("bore", 0) * 500
        if o.kind == "Nut":
            bore = r + o.params.get("clearance", 0) * 1000
            solid = hexagon(head, 0, h)
        if not 0 < bore < (head / 2 if o.kind == "Nut" else r):
            raise ValueError("Check bore clearance.")
        solid = BRepAlgoAPI_Cut(solid, cylinder(bore, -1, h + 2)).Shape()
    elif o.kind in ("Bolt", "Socket screw"):
        cap = (
            hexagon(head, h, 1.25 * r)
            if o.kind == "Bolt"
            else cylinder(head / 2, h, 1.25 * r)
        )
        solid = BRepAlgoAPI_Fuse(solid, cap).Shape()
        if o.kind == "Socket screw":
            solid = BRepAlgoAPI_Cut(solid, hexagon(r, h + 0.5 * r, r)).Shape()
    if not BRepCheck_Analyzer(solid).IsValid():
        raise ValueError("Invalid solid after machining.")
    writer = STEPControl_Writer()
    writer.Transfer(solid, STEPControl_AsIs)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "nominal.step"
        if writer.Write(str(path)) != IFSelect_RetDone:
            raise ValueError("STEP transfer failed.")
        return path.read_bytes()
