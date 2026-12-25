"""The painted app's pictures (web/css/painted.css), made small from Hillel's own drawings of 2026-12-24:

    python3 web/tool/app_pictures.py SCREENS HOME LANDS [name ...]

SCREENS is the folder with the pictures of his learning screens, HOME the drawing of the home page (tool/home_pictures.py), and LANDS the
countries painted by the game with nothing of the game in them (tool/app_lands.py). They go to web/icons/app/, AVIF with a WebP beside each. A strip is cut to the rows a screen shows, and a phone gets its own cut round the sun or the moon.
The sheets, tears and paper are the home page's own (web/icons/home). Needs Pillow.
"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from home_pictures import mend  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / 'icons/app'
MORNING, EVENING = 'assets-home/ddbc9ee0.webp', 'assets-evening/d1d70812.jpg'
LANDS = ('blossom', 'evening', 'fair', 'harvest', 'highlands', 'hills', 'mountains', 'prairie', 'river', 'sea', 'spring', 'starlit', 'town', 'valley', 'winter')
# name: (which folder, file, cut or None, widest)
PICTURES = {
    'morning': ('home', MORNING, (0, 196, 1440, 836), 1440), 'morning-phone': ('home', MORNING, (420, 130, 1020, 730), 600),
    'evening': ('home', EVENING, (0, 90, 1440, 730), 1440), 'night': ('home', EVENING, (170, 235, 1440, 703), 1270), 'evening-phone': ('home', EVENING, (615, 60, 1215, 660), 600),
    'golden': ('screens', '40a38c48.jpeg', (0, 60, 1440, 562), 1440), 'golden-phone': ('screens', '40a38c48.jpeg', (330, 20, 930, 460), 600),
    # The lake at dusk and by night (Fly the Song's own plates, server/tool/fly/plates), behind a choir group's name; the golden hour's sky over Settings.
    'dusk': ('plates', 'lake-sunset.jpg', (0, 340, 1905, 800), 1440), 'dusk-phone': ('plates', 'lake-sunset.jpg', (330, 260, 1130, 780), 620),
    'dusk-night': ('plates', 'lake-night.jpg', (0, 340, 1905, 800), 1440),
    'sky': ('home', MORNING, (388, 123, 1014, 486), 626), 'sky-night': ('home', EVENING, (602, 0, 1228, 363), 626),
    'meadow': ('lands', 'meadow.png', None, 1440), 'meadow-phone': ('lands', 'meadow.png', (430, 0, 952, 900), 390),
    'village': ('screens', '6508e6bc.jpeg', None, 560), 'fly': ('screens', 'fe5dfcc3.jpeg', (80, 290, 1360, 762), 1280),
    # The lesson that's up next, a hillside postcard, and the same scenes by night: the village, the lake a flight crosses, the AI choir's.
    'next': ('lands', 'next.png', (180, 60, 1240, 756), 560), 'next-night': ('home', EVENING, (540, 180, 1320, 692), 560),
    'village-night': ('home', EVENING, (190, 496, 660, 798), 560), 'fly-night': ('home', EVENING, (60, 330, 1340, 802), 1040), 'choir-night': ('home', EVENING, (560, 330, 1360, 710), 800),
    'postcard': ('home-made', 'path-learn.webp', None, 480), 'postcard-night': ('home', EVENING, (850, 520, 1170, 712), 480),
    **{f'land-{world}': ('lands', f'{world}.png', (120, 0, 1080, 605), 480) for world in LANDS},
    'plane': ('screens', '6651a1c0.png', None, 220), 'ring': ('screens', 'ed396805.png', None, 220),
}


def framed(land: Image.Image, drawing: Image.Image) -> Image.Image:
    """Sign in's painting on the sheet of paper it has in the drawing (both 1440 x 900): the sheet is the drawing's own, the land the game's, torn in along its edge."""
    paper, disc = drawing.copy(), Image.new('L', (52, 52), 0)
    ImageDraw.Draw(disc).ellipse((2, 2, 49, 49), fill=255)
    paper.paste(drawing.crop((66, 9, 118, 61)), (12, 8), disc.filter(ImageFilter.GaussianBlur(1.2)))  # the game's back button goes under more of that paper
    rough = random.Random(7)
    waves = [(rough.uniform(0.004, 0.05), rough.uniform(0, 6.3)) for _ in range(9)]
    tear = lambda at, side: sum(math.sin(at * f + p + side * 2.1) / (1 + f * 40) for f, p in waves) * 3.2 + rough.uniform(-0.8, 0.8)  # noqa: E731
    (left, top, right, bottom), step = (60, 38, 1383, 862), 5
    edge = [(x, top + tear(x, 0)) for x in range(left, right, step)] + [(right + tear(y, 1), y) for y in range(top, bottom, step)]
    edge += [(x, bottom + tear(x, 2)) for x in range(right, left, -step)] + [(left + tear(y, 3), y) for y in range(bottom, top, -step)]
    hole = Image.new('L', (land.width * 2, land.height * 2), 0)
    ImageDraw.Draw(hole).polygon([(x * 2, y * 2) for x, y in edge], fill=255)
    hole = hole.resize(land.size, Image.LANCZOS)
    paper.paste(land, (0, 0), hole)
    return paper


def main() -> None:
    folders, names = {'screens': Path(sys.argv[1]), 'home': Path(sys.argv[2]), 'lands': Path(sys.argv[3]), 'plates': OUT.parents[2] / 'server/tool/fly/plates', 'home-made': OUT.parent / 'home'}, sys.argv[4:]
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (folder, file, cut, widest) in PICTURES.items():
        if names and name not in names:
            continue
        im = Image.open(folders[folder] / file)
        clear = im.mode in ('RGBA', 'LA', 'P')
        im = im.convert('RGBA' if clear else 'RGB')
        im = mend(im, 370) if file == MORNING else im
        if clear and not cut:
            im = im.crop(im.getchannel('A').getbbox())
        im = im.crop(cut) if cut else im
        if name == 'meadow':
            im = framed(im, Image.open(folders['screens'] / 'fe5dfcc3.jpeg').convert('RGB'))
        if im.width > widest:
            im = im.resize((widest, round(im.height * widest / im.width)), Image.LANCZOS)
        im.save(OUT / f'{name}.avif', quality=44 if name == 'meadow' else 46, speed=3)  # the meadow fills Sign in's whole page: lighter
        im.save(OUT / f'{name}.webp', quality=66, method=6, alpha_quality=80)
        print(name, im.size, *(f'{(OUT / (name + e)).stat().st_size / 1024:.1f} KB{e}' for e in ('.avif', '.webp')))


if __name__ == '__main__':
    main()
