"""Writes screenshots small enough for the public pages: `<base>.webp` (what a page shows) and `<base>.png` (the
fallback and the full-size link), each no bigger than the picture it replaces when there is one. Used by
tests/flows/help_shots.py (and every course flow, through its compress()) and tool/course_shots.py:

    echo '[["raw.png", "icons/help/settings--page", 1440, 900]]' | python3 tool/shot_fit.py

The painted app's paper has a grain no one can see at a picture's size, and it made a png four times as big: the grain
round each of a picture's own flat colors is taken as that one color. Then the webp steps down in quality, and the png
in colors, until it fits, never below what still looks right (its painted sky needs 96 colors, picked by MAXCOVERAGE: the others lost
the few that matter, a chosen chip's violet, to the sky's many blues).
A fifth item, [".png"], writes only that kind. RAW_DIR=<dir> also keeps each untouched picture there. Pillow only, as the other picture tools.
"""
import io
import json
import os
import sys

from PIL import Image, ImageChops, ImageFilter

QUALITY = (82, 78, 74, 70, 66, 62, 58, 54, 50, 46)
COLORS = (256, 192, 128, 96)
GRAIN = 9  # how far, in any channel, a pixel may be from its paper and still be the paper
PLAIN = 0.004  # the part of a picture a flat color covers to be a paper of its own


def plain(image):
    """The colors laid flat, with no grain, over a good part of `image` (a voice's strip in the studio): each is a paper of its own, however near another's."""
    least, most = image.filter(ImageFilter.MinFilter(5)), image.filter(ImageFilter.MaxFilter(5))
    red, green, blue = ImageChops.difference(least, most).split()
    still = ImageChops.lighter(ImageChops.lighter(red, green), blue).point(lambda v: 0 if v else 255)
    colors = Image.composite(image, Image.new("RGB", image.size, (255, 0, 255)), still).getcolors(1 << 24)
    own = []
    for n, color in sorted(colors, reverse=True):
        if n > image.width * image.height * PLAIN and color != (255, 0, 255) and all(max(abs(a - b) for a, b in zip(color, o)) > GRAIN // 2 for o in own):
            own.append(color)
    return own[:12]


def flat(image, count=4):
    """`image` with the grain round its `count` commonest colors taken as those colors, each pixel as the paper nearest to it."""
    sums = {}
    for n, color in image.resize((image.width // 4, image.height // 4), Image.Resampling.NEAREST).getcolors(1 << 24):
        total = sums.setdefault(tuple(v // 6 for v in color), [0, 0, 0, 0])
        for i, v in enumerate((1, *color)):
            total[i] += v * n
    papers = []
    for n, *rgb in sorted(sums.values(), reverse=True):
        color = tuple(round(v / n) for v in rgb)
        if all(max(abs(a - b) for a, b in zip(color, paper)) > GRAIN for paper in papers):
            papers.append(color)
        if len(papers) == count:
            break
    own = plain(image)
    papers = own + [p for p in papers if all(max(abs(a - b) for a, b in zip(p, o)) > GRAIN for o in own)]
    made, nearest = image, Image.new("L", image.size, GRAIN + 1)
    for paper in papers:
        sheet = Image.new("RGB", image.size, paper)
        red, green, blue = ImageChops.difference(image, sheet).split()
        away = ImageChops.lighter(ImageChops.lighter(red, green), blue)
        made = Image.composite(sheet, made, ImageChops.subtract(nearest, away).point(lambda v: 255 if v else 0))
        nearest = ImageChops.darker(nearest, away)
    return made


def data(image, **options):
    out = io.BytesIO()
    image.save(out, **options)
    return out.getvalue()


def few(image, count, own):
    """`image` in `count` colors, the flat ones it's laid in (`own`) among them just as they are."""
    way = {"dither": Image.Dither.NONE}
    made = image.quantize(colors=count - len(own), method=Image.Quantize.MAXCOVERAGE, kmeans=2, **way)
    if not own:
        return made
    colors = Image.new("P", (1, 1))
    colors.putpalette([v for color in own for v in color] + made.getpalette()[:3 * (count - len(own))])
    return image.quantize(palette=colors, **way)


def fit(raw, base, kinds=(".webp", ".png")):
    """Writes base.webp and base.png (or only one of the `kinds`) from the picture `raw`; each within the size of the file already there."""
    image = flat(raw.convert("RGB"))
    own = plain(image)
    ways = {
        ".webp": (data(image, format="WEBP", quality=q, method=6) for q in QUALITY),
        ".png": (data(few(image, c, own), format="PNG", optimize=True) for c in COLORS),
    }
    for ext in kinds:
        most = os.path.getsize(base + ext) if os.path.exists(base + ext) else 1 << 30
        for made in ways[ext]:
            if len(made) <= most:
                break
        with open(base + ext, "wb") as file:
            file.write(made)


def main():
    keep = os.environ.get("RAW_DIR")
    for raw, base, width, height, *kinds in json.load(sys.stdin):
        image = Image.open(raw).convert("RGB")
        if image.size != (width, height):
            sys.exit(f"{base}: {image.size}, not {width} x {height}")
        if keep:
            os.makedirs(keep, exist_ok=True)
            image.save(os.path.join(keep, os.path.basename(base) + ".png"), compress_level=1)
        fit(image, base, *kinds)
        os.unlink(raw)


if __name__ == "__main__":
    main()
