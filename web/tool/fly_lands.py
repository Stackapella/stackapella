"""Cuts the small pictures of Fly the Song's lands, web/icons/fly/lands/<world>.webp, for the end card's tiles (js/components/flight-ways.js): the
middle of each world's own picture (icons/og/fly/worlds/<world>.jpg), 168 px square, 3 to 7 KB. Needs Pillow; run it again when those are taken again.

    python3 web/tool/fly_lands.py
"""
from pathlib import Path

from PIL import Image

ICONS = Path(__file__).resolve().parents[1] / "icons"
OUT = ICONS / "fly/lands"

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for source in sorted((ICONS / "og/fly/worlds").glob("*.jpg")):
        if source.stem.endswith("-tall"):
            continue
        with Image.open(source) as image:
            side = round(image.height * 0.8)
            left, top = (image.width - side) // 2, (image.height - side) // 2
            small = image.convert("RGB").crop((left, top, left + side, top + side)).resize((168, 168), Image.LANCZOS)
        small.save(OUT / f"{source.stem}.webp", quality=72, method=6)
        print(source.stem, (OUT / f"{source.stem}.webp").stat().st_size)
