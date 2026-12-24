"""The painted home's pictures (web/css/landing-paper.css), made small from Hillel's own drawing of 2026-12-24:

    python3 web/tool/home_pictures.py DRAWING [name ...]

DRAWING is the folder the drawing came in, with assets-home/ and assets-evening/. They go to web/icons/home/: paintings as AVIF with a WebP
beside it, torn paper and tears the same way (both keep see-through edges). The night's sheets are the day's, dyed: the same tears, so nothing moves
between light and dark. Needs Pillow.
"""
import sys
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'icons/home'
HOME, EVENING = 'assets-home/', 'assets-evening/'
# name: (file, crop or None). A phone gets the middle of the painting, not the whole of it made small; the evening's is cut so the moon stands under
# the headline, never behind it.
PAINTINGS = {
    'morning': (HOME + 'ddbc9ee0.webp', None), 'morning-phone': (HOME + 'ddbc9ee0.webp', (376, 0, 1064, 1129)),
    'evening': (EVENING + 'd1d70812.jpg', None), 'evening-phone': (EVENING + 'd1d70812.jpg', (638, 0, 1198, 727)),
    'golden': (HOME + 'eb398857.jpg', None), 'night': (HOME + '3d05f9dc.jpg', None),
    'path-learn': (HOME + '376036d4.jpg', None), 'path-make': (HOME + '89415101.jpg', None), 'path-lead': (HOME + '08b68dfc.jpg', None),
}
SEAMS = {HOME + 'ddbc9ee0.webp': 370}
PAPERS = {'tear-1': 'eb2b9500', 'tear-2': '772d4d2e', 'tear-night': 'a8155873', 'sheet': '3bb4ede2', 'sheet-white': '6b99044b', 'sheet-lilac': '8434038e'}
# name: (the day's sheet, the night's paper)
DYED = {'sheet-night': ('sheet-white', (35, 43, 97)), 'sheet-night-lilac': ('sheet-lilac', (44, 42, 110))}


def mend(im: Image.Image, row: int, reach: int = 130) -> Image.Image:
    """The sky was painted in two pieces that meet in a straight line at `row`: the step there (measured along it, the brushwork smoothed out) is
    shared by the two sides and let go over `reach` pixels each way, so the blue runs through (Hillel's first screen, 2026-12-24)."""
    w, px, soft = im.width, im.load(), 40
    line = [im.crop((0, y, w, y + 6)).convert('RGB').resize((w, 1), Image.BOX) for y in (row - 6, row)]
    step = [[line[1].getpixel((x, 0))[c] - line[0].getpixel((x, 0))[c] for c in range(3)] for x in range(w)]
    step = [[sum(s[c] for s in near) / len(near) for c in range(3)] for near in (step[max(0, x - soft):x + soft + 1] for x in range(w))]
    for y in range(max(0, row - reach), min(im.height, row + reach)):
        away = (row - y - .5) / reach  # above the line it's positive
        part = (1 - abs(away)) ** 2 * (3 - 2 * (1 - abs(away))) / 2 * (1 if away > 0 else -1)
        for x in range(w):
            old = px[x, y]
            # A dither of half a level, so a slow change of blue never stands in bands.
            px[x, y] = tuple(max(0, min(255, int(v + part * d + ((x * 7 + y * 13) % 16) / 16))) for v, d in zip(old[:3], step[x])) + tuple(old[3:])
    return im


def painting(source: Path, name: str) -> None:
    file, crop = PAINTINGS[name]
    im = Image.open(source / file)
    im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
    im = mend(im, SEAMS[file]) if file in SEAMS else im
    im = im.crop(crop) if crop else im
    im.save(OUT / f'{name}.avif', quality=48, speed=3)
    im.save(OUT / f'{name}.webp', quality=68, method=6, alpha_quality=70)


def paper(source: Path, name: str) -> None:
    im = Image.open(source / HOME / f'{PAPERS[DYED[name][0] if name in DYED else name]}.png').convert('RGBA')
    if name in DYED:
        # Each channel scaled from the day's paper to the night's: the lip stays lighter, the shadow stays a shadow.
        base = im.getpixel((im.width // 2, im.height // 2))
        *rgb, alpha = im.split()
        im = Image.merge('RGBA', [c.point([min(255, round(v * to / of)) for v in range(256)]) for c, to, of in zip(rgb, DYED[name][1], base)] + [alpha])
    im.save(OUT / f'{name}.avif', quality=38, speed=2)
    im.save(OUT / f'{name}.webp', quality=60, method=6, alpha_quality=60)


def main() -> None:
    source, names = Path(sys.argv[1]), sys.argv[2:]
    OUT.mkdir(parents=True, exist_ok=True)
    for name in [*PAINTINGS, *PAPERS, *DYED, 'paper']:
        if names and name not in names:
            continue
        if name == 'paper':
            Image.open(source / HOME / '947ce4c9.png').convert('RGB').quantize(6, dither=Image.Dither.NONE).save(OUT / 'paper.webp', lossless=True, quality=100, method=6)
        elif name in PAINTINGS:
            painting(source, name)
        else:
            paper(source, name)
        print(name, *(f'{(OUT / (name + e)).stat().st_size / 1024:.1f} KB{e}' for e in ('.avif', '.webp') if (OUT / (name + e)).exists()))


if __name__ == '__main__':
    main()
