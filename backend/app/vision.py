import cv2 as cv, numpy as np, base64, io
from skimage.morphology import skeletonize
from PIL import Image, ImageOps
from .schema import Part
from math import hypot


def png(img):
    return (
        "data:image/png;base64,"
        + base64.b64encode(cv.imencode(".png", img)[1]).decode()
    )


def preprocess(s):
    try:
        im = Image.open(
            io.BytesIO(base64.b64decode(s.image.split(",")[-1], validate=True))
        )
        if (
            im.format not in ["PNG", "JPEG", "WEBP"]
            or max(im.size) > 6000
            or im.width * im.height > 16000000
        ):
            raise ValueError()
        im = ImageOps.exif_transpose(im).convert("L")
    except Exception:
        raise ValueError(
            "Use a PNG, JPEG or WebP under 16 MP and 6000 pixels per side."
        )
    a = np.array(im)
    h, w = a.shape
    corners = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    small = (
        cv.resize(a, (600, max(1, int(600 * h / w))))
        if h / w < 3
        else cv.resize(a, (300, 900))
    )
    for c in sorted(
        cv.findContours(
            cv.Canny(cv.GaussianBlur(small, (5, 5), 0), 40, 130),
            cv.RETR_EXTERNAL,
            cv.CHAIN_APPROX_SIMPLE,
        )[0],
        key=cv.contourArea,
        reverse=True,
    )[:3]:
        q = cv.approxPolyDP(c, 0.025 * cv.arcLength(c, True), True)
        if (
            len(q) == 4
            and cv.isContourConvex(q)
            and cv.contourArea(q) > 0.42 * small.size
        ):
            pts = q[:, 0, :].astype("float32") * [
                w / small.shape[1],
                h / small.shape[0],
            ]
            if cv.contourArea(q, oriented=True) < 0:
                pts = pts[::-1]
            corners = np.float32(np.roll(pts, -pts.sum(axis=1).argmin(), axis=0))
            break
    scale = min(770 / w, 490 / h)
    dest = (np.float32([[0, 0], [w, 0], [w, h], [0, h]]) - [w / 2, h / 2]) * scale + [
        400,
        260,
    ]
    H = cv.getPerspectiveTransform(corners, np.float32(dest))
    s.transform = H.tolist()
    gray = cv.warpPerspective(a, H, (800, 520), borderMode=cv.BORDER_REPLICATE)
    mask = np.zeros_like(gray)
    cv.fillConvexPoly(mask, np.int32(dest), 255)

    flat = cv.divide(gray, cv.GaussianBlur(gray, (0, 0), 16), scale=255)
    bw = cv.adaptiveThreshold(
        cv.medianBlur(flat, 3),
        255,
        cv.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv.THRESH_BINARY_INV,
        41,
        10,
    )
    bw[cv.erode(mask, np.ones((17, 17), np.uint8)) == 0] = 0
    bw = cv.morphologyEx(bw, cv.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    s.preview = png(255 - bw)
    return bw


def detect(bw):
    if not 0.00025 < np.mean(bw > 0) < 0.12:
        raise ValueError(
            "No clean diagram found. Use dark ink on plain paper and crop away the surroundings."
        )
    skeleton = skeletonize(bw > 0)
    dist = cv.distanceTransform(bw, cv.DIST_L2, 5)
    width = max(2, float(np.median(dist[skeleton]) * 2))
    parts = []
    work = bw.copy()
    # Local maxima recover solid pin symbols even when joined to a shaft.
    peaks = np.uint8(
        (dist == cv.dilate(dist, np.ones((13, 13), np.uint8)))
        & (dist > max(5, width * 1.05))
    )
    for region in cv.findContours(peaks, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)[0]:
        x, y = map(int, region[0, 0])
        r = float(dist[y, x])
        if r < 16 and not any(
            hypot(p.x - x, p.y - y) < max(p.r, r) * 1.8 for p in parts
        ):
            parts.append(
                Part(kind="anchor", x=x, y=y, r=r, review="Check support or pin")
            )
            cv.circle(work, (x, y), round(r + 3), 0, -1)
    contours, tree = cv.findContours(bw, cv.RETR_TREE, cv.CHAIN_APPROX_SIMPLE)
    if len(contours) > 140:
        raise ValueError("Too many contours. Crop to one mechanism and reduce shadows.")
    # Inner loops remain distinct when the outer tooth contours touch.
    gears = []
    for i, c in enumerate(contours):
        if tree[0, i, 3] < 0 or cv.contourArea(c) < 2500 or len(c) < 45:
            continue
        (x, y), r = cv.minEnclosingCircle(c)
        if r > 290:
            continue
        dx, dy = c[:, 0, 0] - x, c[:, 0, 1] - y
        radii = np.hypot(dx, dy)
        if radii.std() / radii.mean() > 0.12:
            continue
        t = np.linspace(-np.pi, np.pi, 360, endpoint=False)
        profile = np.interp(t, np.arctan2(dy, dx), radii, period=2 * np.pi)
        spectrum = abs(np.fft.rfft(profile)) / 180
        n = int(np.argmax(spectrum[12:55]) + 12)
        if spectrum[n] < max(1.4, 0.021 * r) or spectrum[n] < 3.5 * np.median(
            spectrum[8:55]
        ):
            continue
        pitch = float(radii.mean() + width / 2)
        gears.append(
            Part(
                kind="gear",
                x=x,
                y=y,
                r=pitch,
                teeth=n,
                module=2 * pitch / n,
                review="Verify periodic teeth, pitch and motor",
            )
        )
        cv.circle(work, (round(x), round(y)), round(r + width * 2), 0, -1)
    if len(gears) == 2:
        a, b = gears
        d = hypot(a.x - b.x, a.y - b.y)
        if abs(d - a.r - b.r) < 0.16 * d:
            a.module = b.module = 2 * d / (a.teeth + b.teeth)
            a.r = a.teeth * a.module / 2
            b.r = b.teeth * b.module / 2
    parts.extend(gears)
    for i, c in sorted(enumerate(contours), key=lambda pair: -cv.contourArea(pair[1])):
        area = cv.contourArea(c)
        per = cv.arcLength(c, True)
        if area < 45 or area > 70000:
            continue
        (x, y), radius = cv.minEnclosingCircle(c)
        if any(
            hypot(p.x - x, p.y - y)
            < max(p.r, radius) * (1.14 if p.kind == "gear" else 0.7)
            for p in parts
        ):
            continue
        q = cv.approxPolyDP(c, 0.035 * per, True)
        hull = cv.convexHull(c)
        circ = (
            4 * np.pi * cv.contourArea(hull) / cv.arcLength(hull, True) ** 2
            if area > 0.66 * cv.contourArea(hull)
            else 0
        )
        filled = tree[0, i, 2] < 0 and tree[0, i, 3] < 0
        rect = cv.minAreaRect(hull)
        box_area = rect[1][0] * rect[1][1]
        rectangular = (
            box_area > 0
            and cv.contourArea(hull) / box_area > 0.9
            and area > 0.62 * box_area
        )
        w_ratio = cv.boundingRect(c)
        if max(w_ratio[2:]) > 1.45 * min(w_ratio[2:]):
            circ = 0
        if not rectangular and (circ > 0.85 or (circ > 0.76 and len(q) >= 6)):
            kind = (
                "anchor"
                if radius < 14 and filled
                else "joint" if radius < 13 else "circle"
            )
            p = Part(
                kind=kind,
                x=x,
                y=y,
                r=radius,
                review="Check support or pin" if radius < 14 else "Check mass or wheel",
            )
            cv.circle(work, (round(x), round(y)), round(radius + width + 2), 0, -1)
        elif rectangular or (len(q) in [3, 4] and cv.isContourConvex(q)):
            a, b, w, h = cv.boundingRect(c)
            if area < 0.35 * w * h or min(w, h) < 15 or max(w, h) > 6 * min(w, h):
                continue
            p = Part(
                kind="anchor" if len(q) == 3 and not rectangular else "block",
                x=a + w / 2,
                y=b + h / 2,
                r=w / 2,
                h=h,
                review="Check support or slider",
            )
            cv.rectangle(work, (a - 5, b - 5), (a + w + 5, b + h + 5), 0, -1)
        elif len(c) >= 5 and area > 300 and tree[0, i, 3] >= 0:
            (x, y), (w, h), angle = cv.fitEllipse(c)
            if abs(area - np.pi * w * h / 4) > 0.12 * area or h / w > 3:
                continue
            p = Part(
                kind="wheel",
                x=x,
                y=y,
                r=(w + h) / 4,
                review="Ellipse interpreted as wheel",
            )
            cv.ellipse(work, ((x, y), (w + width * 3, h + width * 3), angle), 0, -1)
        else:
            continue
        parts.append(p)
    # Alternating extrema along the long axis of an isolated coil
    for c in cv.findContours(work, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)[0]:
        a, b, w, h = cv.boundingRect(c)
        if h < 80 or w > h * 0.65 or w < 12:
            continue
        mid = np.array(
            [
                np.flatnonzero(row).mean() if row.any() else 0
                for row in work[b : b + h, a : a + w]
            ]
        )
        if (
            5 <= np.count_nonzero(np.diff(np.sign(mid - w / 2))) <= 40
            and np.std(mid) > w * 0.18
        ):
            parts.append(
                Part(
                    kind="spring",
                    x=a + w / 2,
                    y=b,
                    u=a + w / 2,
                    v=b + h,
                    r=w / 2,
                    rest=0.82 * h,
                    review="Verify zigzag",
                )
            )
            work[b : b + h, a : a + w] = 0
    sk = np.uint8(skeletonize(work > 0)) * 255
    lines = cv.HoughLinesP(sk, 1, np.pi / 360, 20, minLineLength=32, maxLineGap=13)
    merged = []
    for seg in sorted(
        [] if lines is None else lines[:, 0],
        key=lambda l: -hypot(l[0] - l[2], l[1] - l[3]),
    ):
        a, b = seg.reshape(2, 2).astype(float)
        for pair in merged:
            start, end = pair
            v = end - start
            length = np.linalg.norm(v)
            v /= length
            if max(abs((t - start) @ [-v[1], v[0]]) for t in (a, b)) < max(width, 7):
                lo, hi = sorted([(t - start) @ v for t in (a, b)])
                if hi >= -20 and lo <= length + 20:
                    pair[:] = [start + v * min(0, lo), start + v * max(length, hi)]
                    break
        else:
            merged.append([a, b])
    if len(merged) > 18:
        raise ValueError(
            "Too many line candidates. Simplify the sketch or trace the main links."
        )
    for a, b in merged:
        for point in (a, b):
            for p in parts:
                if (
                    not p.line
                    and hypot(point[0] - p.x, point[1] - p.y)
                    < max(p.r, p.h * 0.65 if p.kind == "block" else 0) + width + 18
                ):
                    point[:] = p.x, p.y
                    break
        if np.linalg.norm(a - b) > 18:
            ground = abs(a[1] - b[1]) < 4 and max(a[1], b[1]) > 380
            parts.append(
                Part(
                    kind="ground" if ground else "rod",
                    x=a[0],
                    y=a[1],
                    u=b[0],
                    v=b[1],
                    r=10,
                    material="Steel",
                    mass=0.02,
                    review="Check ground or link" if ground else "",
                )
            )
    if not parts or len(parts) > 45:
        raise ValueError(
            "No reliable links or masses. Close the circles and draw continuous, high-contrast rods."
        )
    return parts
