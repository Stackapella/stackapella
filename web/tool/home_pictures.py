"""The painted home's pictures (web/css/landing-paper.css), made small from Hillel's own drawing of 2026-12-24:

    python3 web/tool/home_pictures.py DRAWING [name ...]

DRAWING is the folder the drawing came in, with assets-home/ and assets-evening/. The sunrise, the afternoon and the sunset, each for
visitors who come then, are the game's own scenery (server/tool/fly/plates/, web/tool/fly_plates.py) in the frame of the drawing's morning. They go to web/icons/home/: paintings as AVIF with a WebP
beside it, torn paper and tears the same way (both keep see-through edges). The night's sheets are the day's, dyed: the same tears, so nothing moves
between light and dark. The public pages' headers (`head-*`, css/paper-kit.css) need no drawing, only the plates: `x` for DRAWING will do. Each is a
plate whole at its foot, with sky painted on above it that ends in the paper's color (or the night's), so a header can be any height. Needs Pillow.
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter, ImageOps

OUT = Path(__file__).resolve().parent.parent / 'icons/home'
PLATES = OUT.parents[2] / 'server/tool/fly/plates'
HOME, EVENING = 'assets-home/', 'assets-evening/'
# name: (file, crop or None). A phone gets the middle of the painting, not the whole of it made small; the evening's is cut so the moon stands under
# the headline, never behind it.
PAINTINGS = {
    'evening': (EVENING + 'd1d70812.jpg', None), 'evening-phone': (EVENING + 'd1d70812.jpg', (638, 0, 1198, 727)),
    'golden': (HOME + 'eb398857.jpg', None), 'golden-phone': (HOME + 'eb398857.jpg', (360, 0, 1080, 636)), 'night': (HOME + '3d05f9dc.jpg', None),
    'path-learn': (HOME + '376036d4.jpg', None), 'path-make': (HOME + '89415101.jpg', None), 'path-lead': (HOME + '08b68dfc.jpg', None),
}
# The day's skies, in the frame of the drawing's morning: its size, and its soft fade into the paper. The sunrise is painted to that frame, a phone's on its own.
FRAME, PHONE = HOME + 'ddbc9ee0.webp', (376, 0, 1064, 1129)
LATE = 'late'  # the night's last painting for who comes at night, as it is (home-late.jpg)
SUNRISE = {'sunrise': 'home-sunrise.jpg', 'sunrise-phone': 'home-sunrise-phone.jpg'}
# name: (plate, how far down it stands, where birds fly behind the words). The sunset stands lower, so its sun sets under the buttons, not behind them.
HOURS = {'afternoon': ('home-afternoon.jpg', 0, []), 'sunset': ('home-sunset.jpg', 36, [(598, 306, 770, 384), (390, 330, 640, 390)])}
# name: (plate, scale, where a computer's 1440 px begin, where a phone's 780 begin at full size, the sky added on a computer, on a phone, the color it ends in)
PAPER, NIGHT = (248, 241, 227), (20, 26, 64)
HEADS = {
    'morning': ('morning.jpg', 1, 0, 480, 289, 300, PAPER), 'golden': ('golden.jpg', 1, 0, 470, 230, 300, PAPER),
    'lake': ('lake-sunset.jpg', 1440 / 1905, 0, 600, 268, 200, PAPER), 'dusk': ('lake-sunset.jpg', 1440 / 1905, 0, 600, 268, 200, NIGHT),
    'night': ('lake-night.jpg', 1440 / 1905, 0, 600, 268, 200, NIGHT),
}
PAPERS = {'tear-1': 'eb2b9500', 'tear-2': '772d4d2e', 'tear-night': 'a8155873', 'sheet': '3bb4ede2', 'sheet-white': '6b99044b', 'sheet-lilac': '8434038e'}
# name: (the sheet it's dyed from, its paper: Plus's gold, and the night's)
DYED = {'sheet-gold': ('sheet', (246, 231, 194)), 'sheet-night': ('sheet-white', (35, 43, 97)), 'sheet-night-lilac': ('sheet-lilac', (44, 42, 110)),
        # The app's dark, Graphite (css/painted.css): the site keeps the night's.
        'sheet-graphite': ('sheet-white', (34, 35, 38)), 'sheet-graphite-lilac': ('sheet-lilac', (45, 43, 54)), 'tear-graphite': ('tear-night', (21, 22, 23))}


def no_birds(im: Image.Image, box: tuple[int, int, int, int]) -> None:
    """The dark specks in a piece of bright sky taken out: they stand behind the words. The sky's own grain stays."""
    sky = im.crop(box)
    clean = sky.filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.MinFilter(17)).filter(ImageFilter.GaussianBlur(3))
    dark = ImageChops.subtract(clean.convert('L'), sky.convert('L')).point(lambda v: 255 if v > 13 else 0)
    im.paste(Image.composite(clean, sky, dark.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(2))), box[:2])


def hour(name: str, morning: Image.Image) -> Image.Image:
    """A plate in the drawing's frame: its foot at the foot, its own sky carried on above it, and the drawing's soft fade into the paper."""
    plate, down, birds = HOURS[name]
    im = Image.open(PLATES / plate).convert('RGB')
    for box in birds:
        no_birds(im, box)
    im = im.crop((0, 0, morning.width, 900 - down))
    above = morning.height - im.height
    sky = ImageOps.flip(im.crop((0, 0, im.width, above))).filter(ImageFilter.GaussianBlur(14))
    whole = Image.new('RGB', morning.size)
    whole.paste(sky, (0, 0))
    whole.paste(im, (0, above))
    # The two meet softly: the blurred sky lets go over the painting's first 60 pixels.
    soft = Image.linear_gradient('L').resize((im.width, 60))
    top = im.crop((0, 0, im.width, 60))
    whole.paste(Image.composite(top, top.filter(ImageFilter.GaussianBlur(14)), soft), (0, above))
    whole.putalpha(morning.getchannel('A'))
    return whole


def head(name: str, phone: bool) -> Image.Image:
    """A header's painting: its plate at the foot, never blurred, and above it a sky made from the plate's own top row and grain."""
    plate, scale, left, phone_left, more, phone_more, end = HEADS[name]
    im = Image.open(PLATES / plate).convert('RGB')
    if name == 'morning':
        no_birds(im, (915, 235, 965, 280))  # a butterfly that reads as a speck beside the words
    if end == NIGHT:
        im = whole_moons(im if name == 'night' else Image.open(PLATES / 'lake-night.jpg').convert('RGB'))
    if name == 'dusk':
        # The same lake at two hours: the night's sky over the last of the sun.
        night, im, soft = im, Image.open(PLATES / plate).convert('RGB'), Image.new('L', (1, im.height))
        soft.putdata([round(255 * (1 - ease((y - 120) / 260))) for y in range(im.height)])
        im = Image.composite(night, im, soft.resize(im.size))
    above = phone_more if phone else round(more / scale)
    whole = Image.new('RGB', (im.width, im.height + above))
    whole.paste(sky_above(im, above, end, (664, 53) if name == 'morning' else None), (0, 0))
    whole.paste(im, (0, above))
    if phone:
        return whole.crop((phone_left, 0, phone_left + 780, whole.height))
    whole = whole.resize((round(whole.width * scale), round(whole.height * scale)), Image.LANCZOS) if scale != 1 else whole
    return whole.crop((left, 0, left + 1440, whole.height))


def whole_moons(im: Image.Image) -> Image.Image:
    """The night's plate without the two moons its top edge cuts through: the sky beside them, laid over softly."""
    for x, wide in ((1560, 150), (1760, 140)):
        soft = Image.new('L', (wide, 70), 0)
        soft.paste(255, (24, 0, wide - 24, 40))
        im.paste(im.crop((x - 420, 0, x - 420 + wide, 70)), (x, 0), soft.filter(ImageFilter.GaussianBlur(10)))
    return im


def ease(v: float) -> float:
    v = max(0.0, min(1.0, v))
    return v * v * (3 - 2 * v)


def sky_above(im: Image.Image, height: int, end: tuple[int, int, int], sun: tuple[int, int] | None) -> Image.Image:
    """More sky for a plate: the color of its top row carried up into `end`, with the plate's own fine grain and small stars. A sun near the top keeps
    its glow round, not cut: what it adds to the sky beside it, by how far away it is, is taken out of the row and put back around it."""
    width = im.width
    dark = end == NIGHT
    calm = im.crop((0, 0, width, 40)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(4)) if dark else im
    row = list(calm.crop((0, 0, width, 6)).resize((width, 1), Image.BOX).get_flattened_data())
    glow: list[tuple[float, float, float]] = []
    if sun:
        x0, y0 = sun
        ring = [im.crop((x0 + sign * r - 2, y0 - 4, x0 + sign * r + 3, y0 + 5)).resize((1, 1), Image.BOX).getpixel((0, 0)) for r in range(0, 330) for sign in (-1, 1)]
        far = [sum(p[c] for p in ring[-60:]) / 60 for c in range(3)]
        glow = [tuple((ring[2 * r][c] + ring[2 * r + 1][c]) / 2 - far[c] for c in range(3)) for r in range(330)]
        glow = [tuple(g * (1 - ease((r - 200) / 130)) for g in glow[r]) for r in range(330)]
        row = [tuple(v - (glow[d][c] if (d := round(((x - x0) ** 2 + y0 ** 2) ** .5)) < 330 else 0) for c, v in enumerate(p)) for x, p in enumerate(row)]
    # The row, smoothed along its length, so no streak runs up.
    reach, sums = 45, [[0.0], [0.0], [0.0]]
    for p in row:
        for c in range(3):
            sums[c].append(sums[c][-1] + p[c])
    flat = [tuple((sums[c][min(width, x + reach)] - sums[c][max(0, x - reach)]) / (min(width, x + reach) - max(0, x - reach)) for c in range(3)) for x in range(width)]
    mirror = ImageOps.flip(im.crop((0, 0, width, min(height, im.height))))
    mirror = mirror if mirror.height == height else mirror.resize((width, height))
    # By night the small stars only, the moons left out; by day the paper's grain, near the plate.
    smooth = mirror.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(11)) if dark else mirror.filter(ImageFilter.GaussianBlur(5))
    grain = list(ImageChops.subtract(mirror, smooth, 1, 0 if dark else 128).get_flattened_data())
    out, first = [], list(calm.crop((0, 0, width, 6)).resize((width, 1), Image.BOX).filter(ImageFilter.GaussianBlur(3)).get_flattened_data())
    for y in range(height):
        up = height - y  # how far above the plate
        t = ease(up / (height * .86))
        near = max(0.0, 1 - up / 46)
        for x in range(width):
            d = round(((x - sun[0]) ** 2 + (up + sun[1]) ** 2) ** .5) if sun else 999
            px = []
            for c in range(3):
                v = flat[x][c] + (glow[d][c] if d < 330 else 0) + (first[x][c] - row[x][c] - (glow[round(((x - sun[0]) ** 2 + sun[1] ** 2) ** .5)][c] if sun and round(((x - sun[0]) ** 2 + sun[1] ** 2) ** .5) < 330 else 0)) * near
                v += (end[c] - v) * t
                if dark:
                    v += min(150, grain[y * width + x][c]) * .8 * (1 - t) ** 1.5
                elif up < 72 and (d > 260 or not sun):
                    v += (grain[y * width + x][c] - 128) * (1 - ease(up / 72))
                px.append(max(0, min(255, round(v))))
            out.append(tuple(px))
    sky = Image.new('RGB', (width, height))
    sky.putdata(out)
    return sky


def painting(source: Path, name: str) -> None:
    if name.startswith('head-'):
        im, crop = head(name.split('-')[1], name.endswith('-phone')), None
    elif name in PAINTINGS:
        file, crop = PAINTINGS[name]
        im = Image.open(source / file)
        im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
    elif name == LATE:
        im, crop = Image.open(PLATES / 'home-late.jpg').convert('RGB').resize((1440, 878), Image.LANCZOS), None
    else:
        im, crop = Image.open(source / FRAME).convert('RGBA'), PHONE if name.endswith('-phone') else None
        if name in SUNRISE:
            fade, crop = (im.crop(crop) if crop else im).getchannel('A'), None
            im = Image.open(PLATES / SUNRISE[name]).convert('RGB').resize(fade.size, Image.LANCZOS)
            im.putalpha(fade)
        else:
            im = hour(name.removesuffix('-phone'), im)
    im = im.crop(crop) if crop else im
    im.save(OUT / f'{name}.avif', quality=48, speed=3)
    im.save(OUT / f'{name}.webp', quality=68, method=6, alpha_quality=70)


def paper(source: Path, name: str) -> None:
    im = Image.open(source / HOME / f'{PAPERS[DYED[name][0] if name in DYED else name]}.png').convert('RGBA')
    if name in DYED:
        # Each channel scaled from the day's paper to the night's: the lip stays lighter, the shadow stays a shadow.
        if name == 'tear-graphite':  # from the night's blue its light edge would turn yellow: its blue is taken out first
            im = Image.merge('RGBA', [im.convert('L')] * 3 + [im.getchannel('A')])
        base = im.getpixel((im.width // 2, im.height // 2))
        *rgb, alpha = im.split()
        im = Image.merge('RGBA', [c.point([min(255, round(v * to / of)) for v in range(256)]) for c, to, of in zip(rgb, DYED[name][1], base)] + [alpha])
    im.save(OUT / f'{name}.avif', quality=38, speed=2)
    im.save(OUT / f'{name}.webp', quality=60, method=6, alpha_quality=60)


def main() -> None:
    source, names = Path(sys.argv[1]), sys.argv[2:]
    OUT.mkdir(parents=True, exist_ok=True)
    hours = [LATE, *SUNRISE, *(n + end for n in HOURS for end in ('', '-phone'))]
    heads = [f'head-{n}{end}' for n in HEADS for end in ('', '-phone')]
    for name in [*PAINTINGS, *hours, *heads, *PAPERS, *DYED, 'paper']:
        if names and name not in names:
            continue
        if name == 'paper':
            Image.open(source / HOME / '947ce4c9.png').convert('RGB').quantize(6, dither=Image.Dither.NONE).save(OUT / 'paper.webp', lossless=True, quality=100, method=6)
            Image.open(OUT / 'paper.webp').convert('RGB').save(OUT / 'paper.avif', quality=92, speed=2)  # a fifth of its size
        elif name in PAINTINGS or name in hours or name in heads:
            painting(source, name)
        else:
            paper(source, name)
        print(name, *(f'{(OUT / (name + e)).stat().st_size / 1024:.1f} KB{e}' for e in ('.avif', '.webp') if (OUT / (name + e)).exists()))


if __name__ == '__main__':
    main()
