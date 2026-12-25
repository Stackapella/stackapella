"""Draws the sheets that the picture of a shared flight is written on (App\\Services\\Sharing\\SongCard), 1200 by 630: the song's own
watercolor, the game's plane in the free part of it with a ring it has caught, and a torn sheet of paper low in the middle. All of it is inside the middle square, where some apps cut a link's picture.

    cd server && python3 tool/song_cards.py CONTENT [song ...]      # CONTENT: the content repo; writes <n>-wc-card.jpg beside each painting
    python3 tool/song_cards.py plane                                # the plane and ring alone, web/icons/fly/cover-plane.webp, for a video's first picture

The server writes the rest once for each flight: the song's name, who sang it, and the stars won, on the paper's top edge. A painting whose license asks for a
credit (CC BY) gets no sheet, since a picture on its own can't carry one: its flights keep the land's picture. A song whose page keeps a thing has a
place painted for the game (places.json, web/tool/fly_places.py), and the sheet is that one's, place-wc-card.jpg. Needs Pillow, no browser.
"""
import json
import sys
from functools import cache
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

SERVER = Path(__file__).resolve().parents[1]
WEB = SERVER.parent / "web"
sys.path.insert(0, str(WEB / "tool"))
import torn_edges  # noqa: E402

WIDTH, HEIGHT = 1200, 630
SHEET = (300, 344, 600, 270)  # left, top, width, height: SongCard writes in it
SUBJECT = (715, 165)  # where the painting's own middle goes: over the paper, beside the plane
PLANE = (448, 146, 0.78)  # where the plane is, and its size
# Where a painting's middle isn't what to show over the paper: a spire's tip, a cake's candles.
OVER = {"amazing-grace": "62% 15%", "blow-the-man-down": "40% 64%", "drunken-sailor": "52% 74%", "it-is-well": "55% 64%", "the-twelve-days-of-christmas": "58% 66%", "haul-away-joe": "60% 72%", "three-blind-mice": "60% 60%", "row-row-row": "66% 72%"}
# Where what's to show lies too low to clear the paper: this much more water or snow under it (of the painting's height), its own lowest part turned round.
UNDER = {"blow-the-man-down": 0.16, "drunken-sailor": 0.05, "it-is-well": 0.06, "the-twelve-days-of-christmas": 0.09, "row-row-row": 0.14}
PAPER, INK, SHADE = "#fbf5e8", "#3A2B28", (52, 38, 50)
MOST = 105  # KB: there are over a hundred of them, and the server saves it once more


def share(text):
    return [int(part.rstrip("%")) / 100 for part in text.split()]


def painting(song, folder, its):
    """The painting filling the card, its subject at SUBJECT as nearly as its edges allow: a little larger where that's what it takes."""
    if "cut" in its:  # told outright: how much larger than the card's width, and where its left and top are
        zoom, left, top = its["cut"]
        art = Image.open(folder / f"{its['picture']}-wc-1440.webp").convert("RGB")
        k = WIDTH / art.width * zoom
        return art.resize((WIDTH, HEIGHT), Image.LANCZOS, box=(left / k, top / k, (left + WIDTH) / k, (top + HEIGHT) / k))
    best = None
    for name, at in (("wc", OVER[song]),) if song in OVER else (("wc-wide", its.get("wide")), ("wc", its["focus"])):
        if not at:
            continue
        art = Image.open(folder / f"{its['picture']}-{name}-1440.webp").convert("RGB")
        at = share(at)
        more = round(art.height * UNDER.get(song, 0))
        if more:
            foot = round(art.height * 0.985)  # its very edge is left out
            seam = round(art.height * 0.06)
            strip = art.crop((0, foot - more - seam, art.width, foot)).transpose(Image.Transpose.ROTATE_180)
            fades = Image.linear_gradient("L").resize((art.width, seam))
            mask = Image.new("L", strip.size, 255)
            mask.paste(fades, (0, 0))
            whole = Image.new("RGB", (art.width, foot + more))
            whole.paste(art, (0, 0))
            whole.paste(strip, (0, foot - seam), mask)
            at[1] *= art.height / whole.height
            art = whole
        for zoom in (1, 1.06, 1.12, 1.18, 1.25, 1.32, 1.4):
            k = max(WIDTH / art.width, HEIGHT / art.height) * zoom
            left, top = (min(max(at[i] * art.size[i] * k - SUBJECT[i], 0), art.size[i] * k - (WIDTH, HEIGHT)[i]) for i in (0, 1))
            off = [abs(at[i] * art.size[i] * k - (left, top)[i] - SUBJECT[i]) for i in (0, 1)]
            away = max(0, off[0] - 60) * 3 + off[1] + 420 * (zoom - 1)
            if best is None or away < best[0]:
                best = (away, art, (left / k, top / k, (left + WIDTH) / k, (top + HEIGHT) / k))
    return best[1].resize((WIDTH, HEIGHT), Image.LANCZOS, box=best[2])


def shadow(card, shape, down, soft, much):
    under = Image.new("L", card.size, 0)
    under.paste(shape, (0, down))
    card.paste(SHADE, (0, 0), under.filter(ImageFilter.GaussianBlur(soft)).point(lambda v: round(v * much)))


@cache
def flying(size, x, y, k):
    """The plane from behind and its tail, a ring caught round it, the game's own drawings, on a clear layer."""
    times = 3
    layer = Image.new("RGBA", (size[0] * times, size[1] * times), (0, 0, 0, 0))
    at = lambda dx, dy: ((x + dx * k) * times, (y + dy * k) * times)  # noqa: E731
    ring = Image.open(WEB / "icons" / "fly" / "pitch-ring-gold.webp").convert("RGBA")
    ring = ring.resize([round(262 * k * times)] * 2, Image.LANCZOS)
    layer.alpha_composite(ring, tuple(round(v - ring.width / 2) for v in at(-4, 50)))
    line = []
    for a, b, c, d in (((-8, 92), (-14, 132), (-62, 112), (-92, 134)), ((-92, 134), (-122, 156), (-142, 166), (-178, 136))):
        for i in range(61):
            t = i / 60
            line.append(at(*((1 - t) ** 3 * a[j] + 3 * (1 - t) ** 2 * t * b[j] + 3 * (1 - t) * t * t * c[j] + t**3 * d[j] for j in (0, 1))))
    draw = ImageDraw.Draw(layer)
    for color, wide, right in (("#46141466", 17, 0), ("#D93A26", 13, 0), ("#ee6a50", 3, -3)):
        for px, py in line:
            r = wide * k * times / 2
            draw.ellipse((px + right * k * times - r, py - r, px + right * k * times + r, py + r), fill=color)
    drawn = Image.open(Path(__file__).resolve().parent / "fly" / "plane-behind.png").convert("RGBA").resize([round(250 * k * times)] * 2, Image.LANCZOS)
    layer.alpha_composite(drawn, tuple(round(v) for v in at(-130, -60)))
    return layer.resize(size, Image.LANCZOS)


def plane(card):
    layer = flying(card.size, *PLANE)
    shadow(card, layer.getchannel("A"), 5, 5, 0.35)
    card.paste(layer, (0, 0), layer)


def cover_plane():
    """The same, for the first picture of a flight's video (web/js/flight-cover.js)."""
    layer = flying((640, 470), 350, 160, 1.7)
    drawn = Image.new("RGBA", layer.size, (*SHADE, 0))
    under = Image.new("L", layer.size, 0)
    under.paste(layer.getchannel("A"), (0, 9))
    drawn.putalpha(under.filter(ImageFilter.GaussianBlur(8)).point(lambda v: round(v * 0.35)))
    drawn.alpha_composite(layer)
    drawn.save(WEB / "icons" / "fly" / "cover-plane.webp", quality=84, method=6)


@cache
def torn(size):
    """The paper's own shape, the same on every card."""
    left, top, width, height = SHEET
    times = 3
    shape = Image.new("L", (WIDTH * times, HEIGHT * times), 0)
    grid = torn_edges.field(width, height, {"left": 11, "right": 11, "top": 11, "bottom": 12}, 5)
    for line in torn_edges.outlines(grid, 0):
        if len(line) > 40:
            ImageDraw.Draw(shape).polygon([((left + x) * times, (top + y) * times) for x, y in line], fill=255)
    return shape.resize(size, Image.LANCZOS)


def sheet(card):
    left, top, width, height = SHEET
    shape = torn(card.size)
    shadow(card, shape, 8, 12, 0.42)
    card.paste(PAPER, (0, 0), shape)
    ours = ImageFont.truetype(str(SERVER / "resources" / "fonts" / "Figtree-Bold.ttf"), 25)
    ImageDraw.Draw(card).text((left + width / 2, top + height - 27), "Fly the Song \u00b7 Stackapella", font=ours, fill=INK, anchor="ms")


def draw(song, folder, its):
    card = painting(song, folder, its)
    plane(card)
    sheet(card)
    return card


def main():
    if sys.argv[1:] == ["plane"]:
        return cover_plane()
    content = Path(sys.argv[1]) / "templates" / "library" / "stories"
    paintings = json.loads((content / "paintings.json").read_text(encoding="utf-8"))
    places = json.loads((content / "places.json").read_text(encoding="utf-8"))
    paintings |= {song: {**its, "picture": "place", "focus": its.get("card", its["focus"]), "credit": ""} for song, its in places.items()}
    for song in sys.argv[2:] or sorted(paintings):
        its, folder = paintings[song], content / "media" / song
        if "CC BY" in its["credit"]:
            print("left out, it needs its credit:", song)
            continue
        card = draw(song, folder, its)
        for quality in (90, 86, 82, 78, 74, 70, 66):
            kept = BytesIO()
            card.save(kept, "JPEG", quality=quality, subsampling=2, optimize=True, progressive=True)
            if len(kept.getvalue()) <= MOST * 1024:
                break
        (folder / f"{its['picture']}-wc-card.jpg").write_bytes(kept.getvalue())
        print("drew", song, f"{len(kept.getvalue()) // 1024} KB", flush=True)


if __name__ == "__main__":
    main()
