"""Cuts the places on the horizon of Fly the Song (js/flight-world/scenery.js, far-places.js) out of the songs' watercolors, along their skylines:
web/icons/fly/far/<song>.webp, 16 KB at most each.

    /usr/bin/python3 tool/fly_far_places.py CONTENT [song ...]      # from /web, CONTENT the content repo's folder

Each song's marks, in shares of its painting: `crop` is left, top, right and the foot, where the world's horizon goes; above `sky` is surely sky and below `land`
surely land, and the skyline is found between the two, `on` the photo the painting was made from (its sky is plain) or on the painting itself. `slope` is how much of
each side slopes away to the horizon, carved out of the painting, so nothing ends in an upright edge. `wide` is the picture's width. It prints each size and horizon
for far-places.js. Look at every cut on a computer and a phone, by day, at sunset and by night. Amazing Grace's and Loch Lomond's, the first two, were marked by hand
and aren't here. A painting whose license asks for a credit is never cut: a saved video shows the horizon. Needs OpenCV, NumPy and Pillow.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / "icons/fly/far"
MOST = 16500  # bytes
MARKS = {
    "row-row-row": {"crop": (0.03, 0.39, 0.57, 0.56), "on": "painting", "wide": 900, "slope": 0.12,
        "sky": [(0, 0.405), (0.1, 0.41), (0.15, 0.425), (0.2, 0.455), (0.25, 0.47), (0.33, 0.468), (0.4, 0.44), (0.5, 0.465), (0.57, 0.485)],
        "land": [(0, 0.45), (0.1, 0.45), (0.15, 0.46), (0.2, 0.485), (0.25, 0.495), (0.33, 0.495), (0.4, 0.475), (0.5, 0.5), (0.57, 0.51)]},
    "michael-row": {"crop": (0, 0.33, 1, 0.445), "on": "photo", "wide": 1100, "slope": 0.12,
        "sky": [(0, 0.36), (0.2, 0.365), (0.35, 0.34), (0.5, 0.345), (0.65, 0.365), (0.75, 0.37), (1, 0.39)],
        "land": [(0, 0.4), (0.2, 0.4), (0.35, 0.375), (0.5, 0.385), (0.65, 0.41), (0.75, 0.405), (1, 0.425)]},
    "danny-boy": {"crop": (0, 0.08, 1, 0.56), "on": "painting", "wide": 900, "slope": 0.3,
        "sky": [(0, 0.21), (0.1, 0.22), (0.2, 0.29), (0.25, 0.35), (0.4, 0.33), (0.5, 0.28), (0.6, 0.17), (0.7, 0.15), (0.8, 0.14), (1, 0.08)],
        "land": [(0, 0.27), (0.1, 0.28), (0.2, 0.35), (0.27, 0.41), (0.4, 0.39), (0.5, 0.36), (0.6, 0.29), (0.7, 0.26), (0.78, 0.23), (1, 0.14)]},
    "greensleeves": {"crop": (0.27, 0.37, 0.97, 0.655), "on": "painting", "wide": 660, "slope": 0.1,
        "sky": [(0, 0.5), (0.12, 0.45), (0.3, 0.4), (0.32, 0.375), (0.38, 0.4), (0.45, 0.44), (0.6, 0.42), (0.7, 0.4), (0.75, 0.42), (0.8, 0.38), (0.83, 0.37), (0.87, 0.42), (0.93, 0.46), (1, 0.49)],
        "land": [(0, 0.58), (0.13, 0.53), (0.31, 0.48), (0.4, 0.5), (0.5, 0.49), (0.6, 0.47), (0.7, 0.47), (0.75, 0.49), (0.8, 0.47), (0.87, 0.47), (0.93, 0.52), (1, 0.54)]},
    "silent-night": {"crop": (0.45, 0.3, 0.84, 0.468), "on": "photo", "wide": 1120, "slope": 0.16,
        "sky": [(0.45, 0.355), (0.57, 0.375), (0.585, 0.3), (0.6, 0.3), (0.61, 0.375), (0.7, 0.38), (0.8, 0.375), (0.9, 0.365), (1, 0.37)],
        "land": [(0.45, 0.41), (0.58, 0.42), (0.592, 0.375), (0.6, 0.4), (0.7, 0.41), (0.8, 0.405), (0.9, 0.395), (1, 0.4)]},
    "deck-the-halls": {"crop": (0, 0.165, 1, 0.4), "on": "painting", "wide": 1000, "slope": 0.18,
        "sky": [(0, 0.225), (0.1, 0.24), (0.2, 0.255), (0.3, 0.23), (0.4, 0.2), (0.48, 0.165), (0.55, 0.18), (0.6, 0.2), (0.8, 0.205), (0.9, 0.215), (1, 0.235)],
        "land": [(0, 0.3), (0.1, 0.3), (0.2, 0.3), (0.3, 0.275), (0.4, 0.245), (0.48, 0.21), (0.6, 0.25), (0.8, 0.25), (0.9, 0.26), (1, 0.28)]},
    "good-king-wenceslas": {"crop": (0.15, 0.05, 0.93, 0.6), "on": "photo", "wide": 460, "slope": 0.06,
        "sky": [(0.15, 0.45), (0.18, 0.45), (0.2, 0.28), (0.21, 0.22), (0.24, 0.21), (0.255, 0.13), (0.275, 0.05), (0.29, 0.05), (0.3, 0.13), (0.32, 0.21), (0.35, 0.23), (0.365, 0.28), (0.37, 0.42), (0.42, 0.4), (0.5, 0.36), (0.52, 0.33), (0.595, 0.25), (0.61, 0.25), (0.67, 0.36), (0.72, 0.36), (0.75, 0.42), (0.85, 0.43), (0.9, 0.48), (0.93, 0.53)],
        "land": [(0.15, 0.62), (0.18, 0.56), (0.21, 0.36), (0.22, 0.31), (0.26, 0.26), (0.268, 0.17), (0.281, 0.13), (0.29, 0.17), (0.3, 0.26), (0.34, 0.31), (0.35, 0.5), (0.42, 0.5), (0.47, 0.46), (0.53, 0.42), (0.6, 0.31), (0.65, 0.42), (0.7, 0.45), (0.78, 0.54), (0.86, 0.56), (0.9, 0.58), (0.93, 0.6)]},
    "ding-dong-merrily-on-high": {"crop": (0.5, 0.18, 1, 0.445), "on": "painting", "wide": 700, "slope": 0.1,
        "sky": [(0.42, 0.345), (0.55, 0.355), (0.583, 0.37), (0.586, 0.28), (0.63, 0.28), (0.635, 0.355), (0.79, 0.34), (0.85, 0.32), (0.865, 0.18), (0.895, 0.18), (0.91, 0.33), (1, 0.345)],
        "land": [(0.42, 0.4), (0.55, 0.41), (0.59, 0.34), (0.625, 0.33), (0.63, 0.4), (0.79, 0.4), (0.855, 0.36), (0.873, 0.24), (0.882, 0.24), (0.9, 0.38), (1, 0.4)]},
    "brahms-lullaby": {"crop": (0.3, 0.375, 0.74, 0.475), "on": "photo", "wide": 634, "slope": 0.14,
        "sky": [(0.2, 0.41), (0.37, 0.395), (0.42, 0.37), (0.45, 0.37), (0.46, 0.41), (0.62, 0.4), (0.64, 0.37), (0.66, 0.37), (0.67, 0.41), (1, 0.41)],
        "land": [(0.2, 0.45), (0.42, 0.45), (0.441, 0.41), (0.45, 0.45), (0.64, 0.45), (0.648, 0.41), (0.655, 0.45), (1, 0.45)]},
    "hallelujah-chorus": {"crop": (0.03, 0.03, 0.99, 0.68), "on": "photo", "wide": 560, "slope": 0.05,
        "sky": [(0.03, 0.5), (0.1, 0.42), (0.15, 0.24), (0.22, 0.23), (0.27, 0.24), (0.285, 0.03), (0.315, 0.03), (0.335, 0.25), (0.45, 0.33), (0.62, 0.26), (0.66, 0.24), (0.74, 0.27), (0.75, 0.4), (0.97, 0.35), (0.99, 0.36)],
        "land": [(0.03, 0.62), (0.13, 0.6), (0.17, 0.46), (0.2, 0.4), (0.25, 0.34), (0.283, 0.22), (0.3, 0.1), (0.318, 0.22), (0.34, 0.36), (0.45, 0.42), (0.62, 0.33), (0.68, 0.33), (0.72, 0.46), (0.76, 0.46), (0.96, 0.41), (0.99, 0.45)]},
    "holy-holy-holy": {"crop": (0.0, 0.2, 0.535, 0.7), "on": "photo", "wide": 470, "slope": 0.05,
        "sky": [(0, 0.44), (0.08, 0.4), (0.135, 0.41), (0.15, 0.45), (0.156, 0.2), (0.33, 0.2), (0.335, 0.45), (0.5, 0.53), (0.54, 0.52), (0.6, 0.47), (0.67, 0.51)],
        "land": [(0, 0.62), (0.05, 0.56), (0.1, 0.5), (0.15, 0.56), (0.162, 0.25), (0.312, 0.25), (0.315, 0.5), (0.35, 0.55), (0.46, 0.57), (0.5, 0.64), (0.53, 0.67), (0.57, 0.58), (0.62, 0.56), (0.65, 0.66), (0.67, 0.68)]},
    "skye-boat-song": {"crop": (0, 0.02, 0.88, 0.65), "on": "photo", "wide": 520, "slope": 0.22,
        "sky": [(0, 0.02), (0.1, 0.02), (0.3, 0.05), (0.42, 0.11), (0.45, 0.12), (0.5, 0.13), (0.51, 0.21), (0.6, 0.19), (0.77, 0.21), (0.8, 0.33), (0.84, 0.36), (0.865, 0.5), (0.88, 0.62)],
        "land": [(0, 0.08), (0.1, 0.08), (0.3, 0.12), (0.43, 0.19), (0.46, 0.17), (0.49, 0.18), (0.51, 0.27), (0.6, 0.25), (0.76, 0.28), (0.79, 0.38), (0.82, 0.4), (0.845, 0.55), (0.85, 0.65), (0.88, 0.66)]},
    "the-water-is-wide": {"crop": (0.03, 0.03, 1, 0.55), "on": "photo", "wide": 520, "slope": 0.2,
        "sky": [(0, 0.58), (0.1, 0.51), (0.2, 0.425), (0.35, 0.375), (0.358, 0.24), (0.45, 0.23), (0.48, 0.26), (0.6, 0.27), (0.66, 0.27), (0.72, 0.19), (0.85, 0.08), (0.95, 0.03), (1, 0.03)],
        "land": [(0, 0.64), (0.1, 0.545), (0.2, 0.47), (0.355, 0.41), (0.375, 0.28), (0.4, 0.3), (0.43, 0.35), (0.5, 0.33), (0.6, 0.32), (0.67, 0.32), (0.74, 0.24), (0.86, 0.13), (0.96, 0.07), (1, 0.07)]},
    "all-through-the-night": {"crop": (0, 0.21, 1, 0.42), "on": "painting", "wide": 1000, "slope": 0.4,
        "sky": [(0, 0.285), (0.2, 0.275), (0.4, 0.26), (0.6, 0.265), (0.85, 0.27), (0.92, 0.22), (1, 0.22)],
        "land": [(0, 0.34), (0.2, 0.33), (0.4, 0.31), (0.6, 0.31), (0.85, 0.315), (0.92, 0.28), (1, 0.27)]},
    "thine-be-the-glory": {"crop": (0, 0.2, 1, 0.41), "on": "painting", "wide": 1000, "slope": 0.14,
        "sky": [(0, 0.2), (0.2, 0.22), (0.3, 0.27), (0.4, 0.36), (0.45, 0.385), (0.55, 0.36), (0.65, 0.29), (0.77, 0.25), (0.85, 0.23), (1, 0.2)],
        "land": [(0, 0.27), (0.2, 0.27), (0.3, 0.33), (0.4, 0.395), (0.5, 0.405), (0.58, 0.395), (0.65, 0.345), (0.77, 0.32), (0.88, 0.27), (1, 0.25)]},
    "now-thank-we-all-our-god": {"crop": (0.13, 0.33, 0.95, 0.84), "on": "photo", "wide": 580, "slope": 0.1,
        "sky": [(0.13, 0.57), (0.2, 0.53), (0.26, 0.47), (0.29, 0.43), (0.36, 0.43), (0.41, 0.34), (0.43, 0.33), (0.45, 0.37), (0.48, 0.38), (0.51, 0.42), (0.52, 0.52), (0.63, 0.52), (0.7, 0.52), (0.77, 0.57), (0.84, 0.62), (0.95, 0.75)],
        "land": [(0.13, 0.68), (0.2, 0.66), (0.27, 0.58), (0.3, 0.5), (0.39, 0.5), (0.41, 0.42), (0.425, 0.37), (0.45, 0.44), (0.49, 0.43), (0.5, 0.55), (0.55, 0.62), (0.62, 0.62), (0.65, 0.57), (0.73, 0.58), (0.8, 0.66), (0.88, 0.76), (0.95, 0.86)]},
    "coventry-carol": {"crop": (0.2, 0.29, 0.76, 0.6), "on": "painting", "wide": 680, "slope": 0.16,
        "sky": [(0, 0.49), (0.1, 0.49), (0.35, 0.48), (0.385, 0.33), (0.405, 0.33), (0.42, 0.45), (0.432, 0.29), (0.45, 0.29), (0.465, 0.48), (0.56, 0.49), (0.8, 0.485), (1, 0.47)],
        "land": [(0, 0.55), (0.1, 0.55), (0.38, 0.54), (0.392, 0.42), (0.4, 0.42), (0.41, 0.53), (0.425, 0.53), (0.436, 0.38), (0.446, 0.38), (0.46, 0.53), (0.58, 0.55), (0.8, 0.53), (1, 0.53)]},
}


def pictures(media: Path, song: str, name: str):
    """The painting, and the photo it was made from laid exactly over it."""
    painting, photo = (cv2.imread(str(media / song / f"{name}{end}-1440.webp")) for end in ("-wc", ""))
    finder = cv2.SIFT_create(4000)
    (at, a), (to, b) = (finder.detectAndCompute(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), None) for im in (photo, painting))
    pairs = [m for m, n in cv2.BFMatcher().knnMatch(a, b, k=2) if m.distance < 0.75 * n.distance]
    move, _ = cv2.estimateAffinePartial2D(np.float32([at[m.queryIdx].pt for m in pairs]), np.float32([to[m.trainIdx].pt for m in pairs]), ransacReprojThreshold=4)
    return painting, cv2.warpAffine(photo, move, painting.shape[1::-1], borderMode=cv2.BORDER_REPLICATE)


def land(look, high, low):
    """Where the land is: 255, and 0 for the sky."""
    rows = np.arange(look.shape[0])[:, None]
    seeds = np.where(rows < (high + low)[None] / 2, cv2.GC_PR_BGD, cv2.GC_PR_FGD).astype("uint8")
    seeds[rows <= high[None]] = cv2.GC_BGD
    seeds[rows >= low[None]] = cv2.GC_FGD
    cv2.grabCut(look, seeds, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    cut = np.where((seeds == cv2.GC_FGD) | (seeds == cv2.GC_PR_FGD), 255, 0).astype("uint8")
    cut = cv2.morphologyEx(cut, cv2.MORPH_CLOSE, np.ones((3, 3)))
    _, parts, sizes, _ = cv2.connectedComponentsWithStats(cut, connectivity=4)
    cut = np.where(parts == 1 + np.argmax(sizes[1:, 4]), 255, 0).astype("uint8")  # one piece: nothing hangs in the sky
    count, parts, sizes, _ = cv2.connectedComponentsWithStats(255 - cut)
    for i in range(1, count):
        if sizes[i, 4] < 600 or sizes[i, 1] > 2:
            cut[parts == i] = 255
    return cv2.erode(cut, cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3)))


def bled(paint, cut):
    """The land's color run out past its edge, so no sky shows along it."""
    paint, known = paint.copy(), cut.copy()
    mean = paint[cut > 0].mean(0)
    for _ in range(16):
        wider = cv2.dilate(known, np.ones((3, 3)))
        ring = (wider > 0) & (known == 0)
        total = cv2.blur((paint * (known[..., None] > 0)).astype("float32"), (3, 3))
        share = cv2.blur((known > 0).astype("float32"), (3, 3))
        paint[ring] = (total / np.maximum(share, 1e-3)[..., None])[ring].clip(0, 255)
        known = wider
    paint[known == 0] = mean
    return paint


def finer(paint, cut, size):
    """A small place in a large painting, drawn larger: its washes keep their edges, and so does its skyline."""
    paint = cv2.bilateralFilter(cv2.resize(paint, size, interpolation=cv2.INTER_CUBIC), 9, 28, 5)
    paint = cv2.addWeighted(paint, 1.9, cv2.GaussianBlur(paint, (0, 0), 2.6), -0.9, 0)
    cut = cv2.GaussianBlur(cv2.resize(cut, size, interpolation=cv2.INTER_CUBIC), (0, 0), 1.2).astype("float32")
    return paint, ((cut - 128) * 3 + 128).clip(0, 255).astype("uint8")


def sloped(cut, foot, share):
    """The sides carved down to the horizon, a little rough, as a hill's are."""
    tall, wide = cut.shape
    x = np.arange(wide)
    top = np.where(cut.any(0), cut.argmax(0), foot).astype("float32")
    side = np.clip(1 - np.minimum(x, wide - 1 - x) / (wide * share), 0, 1)
    side = side * side * (3 - 2 * side)
    over = int(wide * 0.06) | 1
    smooth = cv2.GaussianBlur(cv2.erode(top[None], np.ones((1, over))), (over, 1), 0)[0]
    roll = np.random.default_rng(7)
    rough = sum(np.interp(x, np.arange(0, wide + step, step), roll.uniform(-1, 1, len(np.arange(0, wide + step, step)))) * much for step, much in ((24, 0.02), (7, 0.008)))
    edge = np.where(side > 0, smooth + side * (foot + 4 - smooth).clip(0) + rough * tall * np.minimum(1, side * 6), -9)
    return np.minimum(cut, (np.clip((np.arange(tall)[:, None] - edge[None]) / 2.2 + 0.5, 0, 1) * 255).astype("uint8"))


def make(media: Path, song: str, name: str) -> None:
    marks = MARKS[song]
    painting, photo = pictures(media, song, name)
    tall, wide = painting.shape[:2]
    left, top, right, foot = marks["crop"]
    x0, x1, y0, y1 = int(left * wide), int(right * wide), max(0, int(top * tall) - 6), int(min(1, foot + 0.12 * (foot - top)) * tall)
    paint = painting[y0:y1, x0:x1]
    look = cv2.bilateralFilter(photo if marks["on"] == "photo" else painting, 7, 30, 5)[y0:y1, x0:x1]
    across = (np.arange(x1 - x0) + x0) / wide
    high, low = (np.interp(across, [x for x, _ in marks[line]], [y for _, y in marks[line]]) * tall - y0 for line in ("sky", "land"))
    cut = land(look, high, low)
    paint = bled(paint, cut)
    foot = foot * tall - y0
    if marks["slope"]:
        cut = sloped(cut, foot, marks["slope"])
    first = max(0, int(np.where(cut.any(1))[0][0]) - 4)
    paint, cut, foot = paint[first:], cut[first:], foot - first
    level = foot / cut.shape[0]
    size = (marks["wide"], round(cut.shape[0] * marks["wide"] / cut.shape[1]))
    paint, cut = finer(paint, cut, size) if size[0] > cut.shape[1] else (cv2.resize(paint, size, interpolation=cv2.INTER_AREA), cv2.resize(cv2.GaussianBlur(cut, (3, 3), 0), size, interpolation=cv2.INTER_AREA))
    done = np.dstack([paint[..., ::-1], cut])
    file = OUT / f"{song}.webp"
    for quality in range(80, 30, -4):
        Image.fromarray(done, "RGBA").save(file, quality=quality, alpha_quality=80, method=6)
        if file.stat().st_size <= MOST:
            break
    print(f"{song}: size: [{size[0]}, {size[1]}], horizon: {level:.3f}, {file.stat().st_size} bytes at quality {quality}")


if __name__ == "__main__":
    stories = Path(sys.argv[1]) / "templates/library/stories"
    paintings = json.loads((stories / "paintings.json").read_text())
    for song in sys.argv[2:] or MARKS:
        make(stories / "media", song, paintings[song]["picture"])
