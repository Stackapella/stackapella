"""The song part pages' pictures of Fly the Song (js/public/part-fly.js, after a part has been played through), cut from one still of the game:
the one its link cards and Home's card are cut from, so the whole site shows the same picture (1972 x 1320, the plane going into a
violet ring over a lake, at about 1035, 530, with no words and no note bars: flight 7, beat 15.15). Two cuts into icons/fly/, each as AVIF
and WebP: part-end, wide and for a phone. Run it again when that still changes, from /web (needs Pillow 11.3 or later, for AVIF):

    python3 tool/fly_part_pictures.py still.jpg
"""
import sys
from pathlib import Path

from PIL import Image

WEB = Path(__file__).resolve().parents[1]
OUT = WEB / "icons" / "fly"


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
    save(cut(still, 0, 235, 1972, 1088, 384, 2), "part-end")
    save(cut(still, 740, 375, 570, 328, 436, 3), "part-end-phone")
