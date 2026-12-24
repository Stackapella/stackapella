"""The pictures of Fly the Song's card on the public pages (server/resources/views/site/_fly-pitch.blade.php): one spot of Twinkle's own land,
its night at the left joined to its sunset at the right (Hillel, 2026-12-24), and the ring of web/icons/fly/ring.webp small, in its violet and in the
gold of a ring flown through. Four stills of the game with no plane, ring, note or word go in, at flight 2, 0.93 of the way:

    python3 tool/fly_pitch_pictures.py wide-sunset.png wide-night.png tall-sunset.png tall-night.png        1905 x 860 and 945 x 1180

Out, into icons/fly/: pitch-wide and pitch-tall as AVIF and WebP, pitch-ring and pitch-ring-gold as WebP. js/public/fly-pitch.js knows where the
houses and the boats are in them (PAINTINGS), so look at its mic again when they change. Needs Pillow 11.3 or later, for AVIF.
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / "icons" / "fly"


def patch(still, box, down):
    """Paints over `box` with the sky `down` px below it, soft at its edges: two shooting stars cut in half by the tall night's edge."""
    x0, y0, x1, y1 = box
    sky = still.crop((x0, y0 + down, x1, y1 + down))
    soft = Image.new("L", sky.size, 0)
    ImageDraw.Draw(soft).rectangle((-40, 14 if y0 else -40, x1 - x0 - 24, y1 - y0 - 14), fill=255)
    still.paste(sky, (x0, y0), soft.filter(ImageFilter.GaussianBlur(9)))


def join(day, night, at, view):
    """The night over the day up to `at` of the way across `view` (x, y, width, height: what the page shows), washed out over a fifth of it at 96 degrees."""
    width, height = day.size
    x0, y0, w, h = view
    s, c = math.sin(math.radians(96)), -math.cos(math.radians(96))
    long = w * abs(s) + h * abs(c)
    wash = Image.new("L", (width // 2, height // 2))
    wash.putdata([int(255 * max(0, min(1, (at + 0.07 - (((2 * x - x0 - w / 2) * s + (2 * y - y0 - h / 2) * c) / long + 0.5)) / 0.2))) for y in range(height // 2) for x in range(width // 2)])
    return Image.composite(night, day, wash.resize((width, height), Image.BICUBIC))


def save(picture, size, name):
    picture = picture.resize(size, Image.LANCZOS)
    picture.save(OUT / f"{name}.avif", quality=50, speed=3)
    picture.save(OUT / f"{name}.webp", quality=70, method=6)


def rings():
    ring = Image.open(OUT / "ring.webp").convert("RGBA").resize((220, 220), Image.LANCZOS)
    ring.save(OUT / "pitch-ring.webp", quality=70, method=6)
    light, dark, bright = ring.convert("L"), (232, 150, 18), (255, 214, 92)
    tone = [max(0, min(1, (v - 60) / 90)) for v in range(256)]
    gold = [light.point([int(dark[k] + (bright[k] - dark[k]) * t) for t in tone]) for k in range(3)]
    Image.merge("RGBA", [*gold, ring.getchannel("A")]).save(OUT / "pitch-ring-gold.webp", quality=70, method=6)


def main():
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    wide_day, wide_night, tall_day, tall_night = (Image.open(name).convert("RGB") for name in sys.argv[1:])
    day, night = (still.crop((0, 40, 1905, 820)) for still in (wide_day, wide_night))
    save(join(day, night, 0.551, (0, 780 * 33 / 655, 1905, 1905 * 513 / 1425)), (1600, 655), "pitch-wide")
    day, night = (still.crop((0, 100, 945, 1100)) for still in (tall_day, tall_night))
    patch(night, (0, 235, 165, 335), -96)
    patch(night, (0, 0, 165, 62), 66)
    seen = 945 * 372 / 390
    save(join(day, night, 0.253, (0, (1000 - seen) * 0.3, 945, seen)), (780, 825), "pitch-tall")
    rings()
    for name in ("pitch-wide.avif", "pitch-wide.webp", "pitch-tall.avif", "pitch-tall.webp", "pitch-ring.webp", "pitch-ring-gold.webp"):
        print(f"{name}  {(OUT / name).stat().st_size:,} bytes")


main()
