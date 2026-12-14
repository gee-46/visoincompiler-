"""Generate aligned scene, semantic mask and instance records."""

import argparse, json
from pathlib import Path
import numpy as np
import cv2 as cv
from backend.app.schema import Part, Scene, graph

labels = ["background", "anchor", "rod", "spring", "circle", "block", "gear"]


def sample(seed):
    rng = np.random.default_rng(seed)
    rand = rng.uniform
    W, H = 800, 520
    paper = np.full((H, W, 3), rand(210, 255), np.float32)
    paper[:, :, 0] -= rand(0, 30)
    yy, xx = np.indices((H, W))
    paper *= np.clip(
        1
        + rand(-0.25, 0.25) * (xx / W - 0.5)
        - rand(0, 0.22)
        * np.exp(-(((yy - 0.35 * xx - rand(-120, 320)) / rand(28, 120)) ** 2)),
        0.3,
        1.2,
    )[:, :, None]
    mask = np.zeros((H, W), np.uint8)
    corners = np.float32([[0, 0], [W, 0], [W, H], [0, H]])
    T = cv.getPerspectiveTransform(
        corners, np.float32(corners + rng.normal(0, 14, (4, 2)))
    )

    def project(points):
        return cv.perspectiveTransform(np.float32([points]), T)[0]

    nodes = []
    annotations = []

    def add(k, x, y, r=14, end=None):
        radius = r
        u, v = end or (0, 0)
        pts = []
        if k in ["gear", "circle", "anchor"]:
            for i, t in enumerate(np.arange(80) * np.pi / 40):
                rr = r * (1.1 if k == "gear" and i % 4 < 2 else 1)
                pts.append([x + rr * np.cos(t), y + rr * np.sin(t)])
        if k == "block":
            pts = [
                [x - r, y - r * 0.75],
                [x + r, y - r * 0.75],
                [x + r, y + r * 0.75],
                [x - r, y + r * 0.75],
            ]
        if k == "rod":
            pts = np.linspace((x, y), (u, v), 14)
        if k == "spring":
            pts = [
                [x if i in (0, 20) else x + (-1) ** i * r, y + (v - y) * i / 20]
                for i in range(21)
            ]
        xy = np.int32(project(pts) + rng.normal(0, rand(0.25, 2), np.shape(pts)))
        layer = np.zeros_like(mask)
        cv.polylines(layer, [xy], end is None, 255, int(rand(3, 9)), cv.LINE_AA)
        if k == "anchor":
            cv.fillPoly(layer, [xy], 255)
        if rng.random() < 0.18:
            cv.circle(layer, tuple(xy[2]), int(rand(4, 13)), 0, -1)
        mask[layer > 90] = labels.index(k)
        a, b, c, d = cv.boundingRect(layer)
        pos, tip = project([(x, y), (u, v)])
        p = Part(
            id=f"p{len(nodes)}",
            kind=k,
            x=pos[0],
            y=pos[1],
            u=tip[0],
            v=tip[1],
            r=radius,
            h=1.5 * radius,
            module=radius / 10 if k == "gear" else 6,
            mass=0.02 if k == "rod" else 1,
        )
        nodes.append(p)
        annotations.append(
            dict(
                id=p.id,
                label=k,
                bbox_xywh=[a, b, c, d],
                points=[pos.tolist(), tip.tolist()] if end else [pos.tolist()],
            )
        )

    if rng.random() < 0.22:
        r = int(rand(50, 100))
        x = rand(220, 450)
        y = rand(160, 320)
        add("gear", x, y, r)
        add("gear", x + 2 * r, y, r)
    else:
        x = rand(280, 510)
        y = rand(55, 136)
        v = rand(300, 425)
        spring = rng.random() < 0.36
        u = x if spring else x + rand(-195, 195)
        add("spring" if spring else "rod", x, y, 18 if spring else 10, (u, v))
        add("anchor", x, y, rand(7, 13))
        add(rng.choice(["circle", "block"]), u, v, rand(25, 65))
    paper[mask > 0] = rand(0, 90)
    paper = cv.GaussianBlur(paper, (7, 7), rand(0.25, 1.8))
    paper += rng.normal(0, rand(0, 10), paper.shape)
    s = Scene(id=f"s{seed}", name=f"Synthetic {seed}", parts=nodes)
    return (
        np.uint8(np.clip(paper, 0, 255)),
        mask,
        dict(
            seed=int(seed),
            annotations=annotations,
            edges=graph(s)["edges"],
            scene=s.model_dump(),
            projection=T.tolist(),
        ),
    )


def generate(root, n, seed):
    for i in range(n):
        folder = Path(root) / ("test" if (seed + i) % 10 == 0 else "train")
        folder.mkdir(parents=True, exist_ok=True)
        img, mask, meta = sample(seed + i)
        path = folder / str(seed + i)
        cv.imwrite(str(path) + ".jpg", img)
        cv.imwrite(str(path) + ".png", mask)
        path.with_suffix(".json").write_text(json.dumps(meta))


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--count", type=int, default=1000)
    cli.add_argument("--seed", type=int, default=1300)
    cli.add_argument("--out", default="data")
    args = cli.parse_args()
    generate(args.out, args.count, args.seed)
