"""The song part pages' pictures of Fly the Song (site/_part-fly.blade.php, js/public/part-fly.js), cut from one still of the game:
the one its link cards and Home's card are cut from, so the whole site shows the same picture (1972 x 1320, the plane going into a
violet ring over a lake, at about 1035, 530, with no words and no note bars: flight 7, beat 15.15). Four cuts into icons/fly/, each as AVIF and WebP:
part-card (a small sheet of torn paper) and part-end (the whole picture), wide and for a phone. Run it again when that still
changes, from /web (needs Pillow 11.3 or later, for AVIF):

    python3 tool/fly_part_pictures.py still.jpg
"""
import math
import random
import sys
from pathlib import Path

from PIL import Image

WEB = Path(__file__).resolve().parents[1]
OUT = WEB / "icons" / "fly"
PAPER = (255, 250, 241)


def noise(hand, w, h, lump):
    """Soft noise, 0 to 1, in lumps of so many pixels, as rows."""
    small = Image.new("L", (int(w / lump) + 4, int(h / lump) + 4))
    small.putdata([int(hand.random() * 255) for _ in range(small.width * small.height)])
    big = small.resize((round(small.width * lump), round(small.height * lump)), Image.BICUBIC).crop((0, 0, w, h)).tobytes()
    return [[v / 255 for v in big[y * w:(y + 1) * w]] for y in range(h)]


def rough(hand, w, h, lump):
    layers = [(0.55, noise(hand, w, h, lump)), (0.3, noise(hand, w, h, lump / 2.4)), (0.15, noise(hand, w, h, max(2, lump / 6)))]
    return [[sum(k * n[y][x] for k, n in layers) for x in range(w)] for y in range(h)]


def rise(x, a, b):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def sheet(picture, k, border):
    """The picture as a small sheet of paper: torn at its edge, bare round the paint, the pigment darker where the wash stopped. `k`: pixels a CSS px."""
    hand = random.Random(7)
    w, h = picture.size
    tear, wash, bristle = rough(hand, w, h, 9 * k), rough(hand, w, h, 34 * k), rough(hand, w, h, 7 * k)
    grain = noise(hand, w, h, 3 * k)
    paint_, out = picture.load(), Image.new("RGBA", (w, h))
    put = out.load()
    for y in range(h):
        for x in range(w):
            edge = min(x, y, w - 1 - x, h - 1 - y)
            torn = edge - (1.2 + 3.2 * tear[y][x]) * k
            inside = edge - (border + 10 * (wash[y][x] - 0.5) + 4 * (bristle[y][x] - 0.5)) * k
            kept, rim = rise(inside, 0, 1.6 * k), 1 - 0.22 * math.exp(-(((inside - 1.5 * k) / (1.6 * k)) ** 2))
            shade = (0.98 + 0.02 * grain[y][x], 1 - 0.1 * math.exp(-((torn / (1.4 * k)) ** 2)))
            put[x, y] = (*(min(255, int((PAPER[c] * shade[0] * (1 - kept) + paint_[x, y][c] * rim * kept) * shade[1])) for c in range(3)), int(255 * rise(torn, -0.5 * k, 0.5 * k)))
    return out


def cut(still, x, y, width, w, h, k):
    """`width` pixels of the still from x, y, drawn w by h CSS px at k pixels each."""
    return still.crop((x, y, x + width, round(y + width * h / w))).resize((w * k, h * k), Image.LANCZOS)


def save(picture, name):
    picture.save(OUT / f"{name}.webp", quality=70, method=6, alpha_quality=80)
    picture.save(OUT / f"{name}.avif", quality=55, speed=3)
    print(name, picture.size, *(f"{end} {(OUT / f'{name}.{end}').stat().st_size / 1024:.0f} KB" for end in ("avif", "webp")))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    still = Image.open(sys.argv[1]).convert("RGB")
    save(sheet(cut(still, 655, 388, 750, 300, 190, 2), 2, 9), "part-card")
    save(sheet(cut(still, 840, 392, 372, 124, 164, 3), 3, 6), "part-card-phone")
    save(cut(still, 0, 235, 1972, 1088, 384, 2), "part-end")
    save(cut(still, 740, 375, 570, 328, 436, 3), "part-end-phone")
