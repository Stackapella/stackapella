"""The painted home's pictures (web/css/landing-paper.css), made small from Hillel's own drawing of 2026-12-24:

    python3 web/tool/home_pictures.py DRAWING [name ...]

DRAWING is the folder the drawing came in, with assets-home/ and assets-evening/. The sunrise, the afternoon and the sunset, each for
visitors who come then, are the game's own scenery (server/tool/fly/plates/, web/tool/fly_plates.py) in the frame of the drawing's morning. They go to web/icons/home/: paintings as AVIF with a WebP
beside it, torn paper and tears the same way (both keep see-through edges). The night's sheets are the day's, dyed: the same tears, so nothing moves
between light and dark. Needs Pillow.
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
PAPERS = {'tear-1': 'eb2b9500', 'tear-2': '772d4d2e', 'tear-night': 'a8155873', 'sheet': '3bb4ede2', 'sheet-white': '6b99044b', 'sheet-lilac': '8434038e'}
# name: (the day's sheet, the night's paper)
DYED = {'sheet-night': ('sheet-white', (35, 43, 97)), 'sheet-night-lilac': ('sheet-lilac', (44, 42, 110))}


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


def painting(source: Path, name: str) -> None:
    if name in PAINTINGS:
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
        base = im.getpixel((im.width // 2, im.height // 2))
        *rgb, alpha = im.split()
        im = Image.merge('RGBA', [c.point([min(255, round(v * to / of)) for v in range(256)]) for c, to, of in zip(rgb, DYED[name][1], base)] + [alpha])
    im.save(OUT / f'{name}.avif', quality=38, speed=2)
    im.save(OUT / f'{name}.webp', quality=60, method=6, alpha_quality=60)


def main() -> None:
    source, names = Path(sys.argv[1]), sys.argv[2:]
    OUT.mkdir(parents=True, exist_ok=True)
    hours = [LATE, *SUNRISE, *(n + end for n in HOURS for end in ('', '-phone'))]
    for name in [*PAINTINGS, *hours, *PAPERS, *DYED, 'paper']:
        if names and name not in names:
            continue
        if name == 'paper':
            Image.open(source / HOME / '947ce4c9.png').convert('RGB').quantize(6, dither=Image.Dither.NONE).save(OUT / 'paper.webp', lossless=True, quality=100, method=6)
        elif name in PAINTINGS or name in hours:
            painting(source, name)
        else:
            paper(source, name)
        print(name, *(f'{(OUT / (name + e)).stat().st_size / 1024:.1f} KB{e}' for e in ('.avif', '.webp') if (OUT / (name + e)).exists()))


if __name__ == '__main__':
    main()
