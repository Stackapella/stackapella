"""The two small things painted on Fly the Song's listening question (js/components/flight-listen.js): a pair of headphones, and a small loudspeaker with its sound coming out.
Watercolor as the game's own: a wet edge that isn't quite straight, paint that gathers at its rim and is uneven inside, a fine ink line a little off it, a pale wash behind.

    python3 web/tool/fly_objects.py

They go to web/icons/fly/things/, each as AVIF and WebP, 360 x 264, on nothing. Needs Pillow. The same every time it's run.
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / "icons" / "fly" / "things"
WIDE, TALL, MORE = 360, 264, 4  # its size, and how many times larger it's painted
INK, RED, CREAM, GOLD = (58, 43, 40), (178, 58, 38), (247, 234, 208), (208, 143, 31)


def noise(seed, grain):
    """Uneven gray, 0 to 255, in patches about `grain` px of the finished picture wide."""
    dice = random.Random(seed)
    small = (max(2, round(WIDE / grain)), max(2, round(TALL / grain)))
    spots = Image.new("L", small)
    spots.putdata([dice.randrange(256) for _ in range(small[0] * small[1])])
    return spots.resize((WIDE * MORE, TALL * MORE), Image.Resampling.BICUBIC)


class Sheet:
    def __init__(self):
        self.paper = Image.new("RGBA", (WIDE * MORE, TALL * MORE), (0, 0, 0, 0))
        self.seed = 7

    def mask(self, draw):
        flat = Image.new("L", self.paper.size, 0)
        draw(ImageDraw.Draw(flat))
        return flat

    def wet(self, flat, wander):
        """The same shape with the edge a brush leaves: it wanders by about `wander` px."""
        self.seed += 1
        soft = flat.filter(ImageFilter.GaussianBlur(wander * MORE))
        rough = Image.blend(noise(self.seed, 9), noise(self.seed + 100, 3), 0.35)
        return Image.blend(soft, rough, 0.3).point(lambda v: 255 if v > 0.7 * 128 + 0.3 * 128 else 0).filter(ImageFilter.GaussianBlur(0.35 * MORE))

    def lay(self, color, alpha):
        layer = Image.new("RGBA", self.paper.size, (*color, 0))
        layer.putalpha(alpha)
        self.paper = Image.alpha_composite(self.paper, layer)

    def paint(self, draw, color, wander=1.4, strength=0.94, rim=0.4, patchy=1.0):
        """A shape in one color: lighter and darker in patches, and darker at its rim, where the water dried."""
        shape = self.wet(self.mask(draw), wander)
        self.lay(color, shape.point(lambda v: round(v * strength)))
        patches = noise(self.seed + 200, 26)
        light = tuple(round(c + (255 - c) * 0.42) for c in color)
        dark = tuple(round(c * 0.72) for c in color)
        self.lay(light, ImageChops.multiply(shape, patches.point(lambda v: round(max(0, v - 118) * patchy))))
        self.lay(dark, ImageChops.multiply(shape, patches.point(lambda v: round(max(0, 104 - v) * patchy))))
        inside = shape.filter(ImageFilter.GaussianBlur(3.2 * MORE))
        edge = ImageChops.multiply(shape, ImageChops.invert(inside).point(lambda v: min(255, round(v * 2 * rim))))
        self.lay(dark, edge)

    def ink(self, points, wide=1.5, closed=False):
        """A pen's line through `points`: thinner and thicker, and not quite where the paint is."""
        dice = random.Random(self.seed)
        line = Image.new("L", self.paper.size, 0)
        pen = ImageDraw.Draw(line)
        points = [*points, points[0]] if closed else points
        turn = dice.random() * 6
        step = 0
        for (x0, y0), (x1, y1) in zip(points, points[1:]):
            for i in range(many := max(1, round(math.hypot(x1 - x0, y1 - y0) * 2))):
                k = i / many
                step += 1
                off = 0.7 * math.sin(step / 31 + turn)
                r = wide * (0.42 + 0.2 * math.sin(step / 47 + turn)) * MORE
                x, y = (x0 + (x1 - x0) * k + off) * MORE, (y0 + (y1 - y0) * k + off * 0.6) * MORE
                pen.ellipse((x - r, y - r, x + r, y + r), fill=235)
        self.lay(INK, line)

    def save(self, name):
        small = self.paper.resize((WIDE, TALL), Image.Resampling.LANCZOS)
        small.save(OUT / f"{name}.webp", quality=84, method=6)
        small.save(OUT / f"{name}.avif", quality=62)
        print(name, *(f"{path.suffix[1:]} {path.stat().st_size / 1024:.1f} KB" for path in sorted(OUT.glob(f"{name}.*"))))


def up(points):
    return [(x * MORE, y * MORE) for x, y in points]


def arc(cx, cy, rx, ry, start, end, many=60):
    return [(cx + rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a))) for a in (start + (end - start) * i / many for i in range(many + 1))]


def rounded(cx, cy, wide, tall, r, lean=0.0):
    """A box with round corners, leaning by `lean` degrees."""
    corners = [(cx + sx * (wide / 2 - r), cy + sy * (tall / 2 - r), at) for sx, sy, at in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270))]
    points = [p for x, y, at in corners for p in arc(x, y, r, r, at, at + 90, 12)]
    c, s = math.cos(math.radians(lean)), math.sin(math.radians(lean))
    return [(cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c) for x, y in points]


def wash(sheet, color):
    sheet.paint(lambda d: d.polygon(up(arc(180, 138, 150, 104, 0, 360)), fill=255), color, wander=7, strength=0.4, rim=0.1, patchy=0.3)


def headphones():
    sheet = Sheet()
    wash(sheet, (190, 212, 214))
    outer, inner = arc(180, 146, 92, 104, 186, 354), arc(180, 150, 74, 84, 186, 354)
    band = [*outer, *reversed(inner)]
    sheet.paint(lambda d: d.polygon(up(band), fill=255), RED)
    sheet.ink(outer)
    sheet.ink(inner, wide=1.2)
    for side in (-1, 1):
        cup = rounded(180 + side * 96, 170, 44, 88, 19, side * -5)
        pad = rounded(180 + side * 68, 172, 27, 78, 12, side * -5)
        sheet.paint(lambda d, p=pad: d.polygon(up(p), fill=255), CREAM, strength=1, rim=0.5)
        sheet.ink(pad, wide=1.2, closed=True)
        sheet.paint(lambda d, p=cup: d.polygon(up(p), fill=255), RED, strength=1)
        sheet.ink(cup, closed=True)
        shine = arc(180 + side * 100, 164, 9, 26, 200, 262) if side < 0 else arc(180 + side * 92, 164, 9, 26, 200, 262)
        sheet.paint(lambda d, p=shine: d.line(up(p), fill=255, width=4 * MORE), (246, 205, 176), wander=0.8, strength=0.8, rim=0)
    sheet.save("headphones")


def speaker():
    """A small round-cornered loudspeaker, as stands on a shelf or is held: for a phone and a computer alike."""
    sheet = Sheet()
    wash(sheet, (236, 214, 160))
    lean = -4
    box = rounded(140, 138, 118, 172, 24, lean)
    sheet.paint(lambda d: d.polygon(up(box), fill=255), RED, strength=1)
    sheet.ink(box, closed=True)
    for cy, r in ((172, 41), (96, 21)):  # the large cone and the small one, each with its cream ring
        cx = 140 + (cy - 138) * math.sin(math.radians(-lean))
        for wide, color in ((r, CREAM), (r * 0.76, (84, 66, 62)), (r * 0.3, CREAM)):
            ring = arc(cx, cy, wide, wide, 0, 360)
            sheet.paint(lambda d, p=ring: d.polygon(up(p), fill=255), color, wander=0.9, strength=1, rim=0.4)
        sheet.ink(arc(cx, cy, r, r, 0, 360), wide=1.2, closed=True)
    shine = arc(105, 84, 14, 22, 190, 262)
    sheet.paint(lambda d: d.line(up(shine), fill=255, width=4 * MORE), (246, 205, 176), wander=0.8, strength=0.8, rim=0)
    for i, r in enumerate((26, 48, 70)):
        wave = arc(214, 130, r, r * 1.12, -46, 46)
        sheet.paint(lambda d, p=wave, w=11 - i: d.line(up(p), fill=255, width=w * MORE, joint="curve"), GOLD, wander=1.1, strength=0.96, rim=0.5)
    sheet.save("speaker")


OUT.mkdir(parents=True, exist_ok=True)
headphones()
speaker()
