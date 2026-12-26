"""Draws the pictures shown when a link to Stackapella is shared (og:image), 1200 by 630, in the painting's style (Hillel, 2026-12-24,
layout A: "the torn paper card on the painting"): one river, a place and an hour of it for each family of pages, and a torn
sheet of paper in the middle, so every word is still there where an app crops to a square.

    cd server && python3 tool/link_cards.py papers          # the five finished sheets the server writes titles on, resources/link-cards/
    python3 tool/link_cards.py ready [name ...]             # home's picture and Fly the Song's, whole, web/icons/og/<name>.jpg
    python3 tool/link_cards.py square                       # Fly the Song's square and story, for posts, and the app's Home picture
    python3 tool/link_cards.py announce                     # Fly the Song's announcement: its card in the app and its email
    python3 tool/link_cards.py choir                        # Hear yourself as a choir's own two, web/icons/og/*ai-harmony-singing.png

The server draws every other page's picture itself, once, when it's first asked for (App\\Support\\Sharing\\LinkCards, PaperCard), and
keeps it in the media bucket. After `papers`, bump LinkCards::DESIGN, or the cards already drawn keep the old painting. The old
PNGs in web/icons/og stay: posts that show them ask for them by name.

The paintings are the game's own scenery with no plane (tool/fly/plates, painted by web/tool/fly_plates.py) and the torn edges
web/tool/torn_edges.py's, which take about ten seconds each. The words of `ready` and `choir` are the site's (`php artisan
app:site:link-cards`, with the content linked). Needs Google Chrome and Pillow (no npm).
"""
import base64
import functools
import html
import json
import math
import re
import subprocess
import sys
import tempfile
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

SERVER = Path(__file__).resolve().parents[1]
WEB = SERVER.parent / "web"
OUT = WEB / "icons" / "og"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
sys.path.insert(0, str(WEB / "tool"))
import torn_edges  # noqa: E402
from cdp import Chrome  # noqa: E402
from chrome_quiet import QUIET  # noqa: E402

PAPERS = SERVER / "resources" / "link-cards"
PLATES = Path(__file__).resolve().parent / "fly" / "plates"
READY_KB = 130

# Each place: its plate, the left, top and width of what's shown of it, and its sheet's torn edge.
PLACES = {
    "morning": ("morning", (126, 0, 1333), 12),
    "golden": ("golden", (200, 0, 1333), 21),
    "sunset": ("lake-sunset", (400, 60, 1505), 33),
    "night": ("night", (126, 0, 1333), 41),
    "lake": ("lake", (190, 0, 1486), 9),
}
FLIGHT = ("lake", (215, 0, 1486), 5)  # the game's own: a little further down the lake

# The sheet of paper, in px: PaperCard writes between its top and the mark (its TOP, FOOT and ROOM).
SHEET = {"left": 270, "width": 660, "top": 110, "height": 410}
# With the plane over it, the sheet is lower: its top and height, and the plane's own place and size over it, for a short title, for one more line
# (a long title's second, or a part's name) and for both.
FLIGHTS = [(336, 258, 162, 0.98), (300, 296, 142, 0.9), (262, 338, 118, 0.78)]

def mark():
    """The brand mark from its one source (web/tool/icons.py writes web/icons/icon.svg), rounded."""
    svg = (SERVER.parent / "web" / "icons" / "icon.svg").read_text()
    return svg.replace('<rect width="512" height="512"', '<rect width="512" height="512" rx="86"', 1)


PAPER = """<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Alegreya;font-weight:800;src:url({alegreya})}
@font-face{font-family:Figtree;font-weight:300 900;src:url({figtree})}
*{box-sizing:border-box}html,body{margin:0}
body{width:1200px;height:630px;position:relative;overflow:hidden;background:#F8F1E3;color:#3A2B28}
.art{position:absolute;max-width:none}
.shade{position:absolute;inset:0;filter:drop-shadow(0 10px 16px rgb(30 15 25/.42))}
.sheet{position:absolute;background:#F8F1E3;left:{left}px;top:{top}px;width:{width}px;height:{height}px;-webkit-mask:url("{torn}") 0 0/100% 100%}
.words{position:absolute;left:317px;width:566px;top:{wordstop}px;height:{wordsheight}px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px}
.label{font:800 38px/1 Alegreya;color:#8E2414}
h1{margin:0;font:800 100px/.94 Alegreya;padding-bottom:.09em;letter-spacing:-.012em;text-wrap:balance}h1 em{font-style:normal;color:#8E2414;white-space:nowrap}
.under{font:800 44px/1.02 Alegreya;color:#8E2414;text-wrap:balance}.home .under{font:600 30px/1.25 Figtree;color:inherit}
.brand{position:absolute;left:0;right:0;top:{brandtop}px;display:flex;justify-content:center;align-items:center;gap:13px;font:800 34px/1 Figtree;letter-spacing:-.01em}
.brand svg{width:46px;height:46px;display:block}
.fly{position:absolute;inset:0}
</style></head><body class="{kind}">
<img class="art" src="{art}" style="left:{artleft}px;top:{arttop}px;width:{artwidth}px">
<div class="shade"><div class="sheet"></div></div>{plane}
{words}<div class="brand">{mark}<span>Stackapella</span></div>
<script>
// The title as large as it fits, and on one line where that costs it a fifth at most (PaperCard does the same).
document.fonts.ready.then(async () => {
    await Promise.all([...document.images].map((i) => i.decode()));
    const [w, h] = [document.querySelector('.words'), document.querySelector('h1')];
    const fit = (wrap) => {
        h.style.whiteSpace = wrap ? '' : 'nowrap';
        for (let s = 126; s >= 40; s -= 2) { h.style.fontSize = s + 'px'; if (h.scrollWidth <= w.clientWidth && w.scrollHeight <= w.clientHeight) return s; }
        return 0;
    };
    if (h) { const one = h.querySelector('em') ? 0 : fit(false); const more = fit(true); if (one >= more * 0.8) fit(false); }
    document.title = 'drawn';
});
</script></body></html>"""


def _lake():
    """Night opening into sunset (Hillel's pick, 2026-12-24): the lake's two hours, the one laid over the other along a slope."""
    day, night = (Image.open(PLATES / f"lake-{hour}.jpg").convert("RGB").crop((0, 40, 1905, 820)) for hour in ("sunset", "night"))
    (width, height), top = day.size, 39
    tall = round(width * 0.36)
    s, c = math.sin(math.radians(96)), -math.cos(math.radians(96))
    length = width * abs(s) + tall * abs(c)
    mask = Image.new("L", (width // 2, height // 2))
    mask.putdata([int(255 * max(0, min(1, (0.621 - (((2 * x - width / 2) * s + (2 * y - top - tall / 2) * c) / length + 0.5)) / 0.2))) for y in range(height // 2) for x in range(width // 2)])
    return Image.composite(night, day, mask.resize(day.size, Image.BICUBIC))


@functools.cache
def _plate(name):
    """A plate as a data address, for the page."""
    image = _lake() if name == "lake" else Image.open(PLATES / f"{name}.jpg").convert("RGB")
    kept = BytesIO()
    image.save(kept, "PNG", compress_level=1)
    return image.size, "data:image/png;base64," + base64.b64encode(kept.getvalue()).decode()


@functools.cache
def _torn(width, height, seed):
    return torn_edges.mask(width, height, {"left": 13, "right": 13, "top": 13, "bottom": 14}, seed)


def _plane(x, y, k):
    """The game's own view: the plane from behind (its drawing, tool/fly/plane-behind.png) into its painted ring, two more to come, its ribbon after it."""
    plane, ring = Path(__file__).resolve().parent / "fly" / "plane-behind.png", WEB / "icons" / "fly" / "ring.webp"
    circle = lambda dx, dy, d, o: f'<image href="{ring.as_uri()}" x="{x + (dx - d / 2) * k}" y="{y + (dy - d / 2) * k}" width="{d * k}" height="{d * k}" opacity="{o}"/>'  # noqa: E731
    at = lambda dx, dy: f"{x + dx * k:.1f} {y + dy * k:.1f}"  # noqa: E731
    ribbon = f"M{at(-8, 92)}C{at(-14, 132)} {at(-62, 112)} {at(-92, 134)}S{at(-142, 166)} {at(-178, 136)}"
    strokes = "".join(f'<path d="{ribbon}" stroke="{color}" stroke-width="{wide * k}" transform="translate({right * k} {down * k})" opacity="{o}"/>'
                      for color, wide, right, down, o in (("#461414", 15, 0, 4, 0.3), ("#D93A26", 13, 0, 0, 1), ("#ff9678", 3, -3, 0, 0.7)))
    return (f'<svg class="fly" width="1200" height="630">{circle(-196, -66, 58, 0.8)}{circle(-122, -38, 86, 0.9)}{circle(28, -52, 176, 1)}'
            f'<g fill="none" stroke-linecap="round">{strokes}</g><image href="{plane.as_uri()}" x="{x - 130 * k}" y="{y - 60 * k}" width="{250 * k}" height="{250 * k}"/></svg>')


def _curled(text):
    return html.escape(text.replace("'", "\u2019"), quote=False)


def _paper(chrome, tmp, place, sheet, words="", plane="", kind=""):
    """A finished sheet, as an image: the painting, the torn paper, the mark, and `words` between its top and the mark."""
    plate, (left, top, wide), seed = place
    (width, height), art = _plate(plate)
    k = 1200 / wide
    assert left + wide <= width and top + 630 / k <= height + 1, f"{plate} has no such part"
    foot = sheet["top"] + sheet["height"]
    fills = {
        "alegreya": (WEB / "fonts" / "alegreya-latin-800.woff2").as_uri(), "figtree": (WEB / "fonts" / "figtree-latin.woff2").as_uri(),
        **sheet, "torn": _torn(sheet["width"], sheet["height"], seed), "art": art, "artleft": -left * k, "arttop": -top * k, "artwidth": width * k,
        "wordstop": sheet["top"] + 22, "wordsheight": sheet["height"] - 98, "brandtop": foot - 66, "plane": plane, "words": words, "kind": kind, "mark": mark(),
    }
    text = re.sub(r"\{([a-z]+)\}", lambda m: str(fills[m[1]]) if m[1] in fills else m[0], PAPER)
    page = Path(tmp) / "paper.html"
    page.write_text(text, encoding="utf-8")
    chrome.goto(page.as_uri(), "document.title === 'drawn'")
    return Image.open(BytesIO(base64.b64decode(chrome.send("Page.captureScreenshot", {"format": "png"})["data"]))).convert("RGB")


def _jpeg(image, out, qualities, most):
    """Kept as a JPEG in full color (the red letters stay sharp), at the best of `qualities` that's `most` KB or less."""
    for quality in qualities:
        kept = BytesIO()
        image.save(kept, "JPEG", quality=quality, subsampling=0, optimize=True, progressive=True)
        if len(kept.getvalue()) <= most * 1024:
            out.write_bytes(kept.getvalue())
            print("drew", out.relative_to(SERVER.parent), f"{len(kept.getvalue()) // 1024} KB")
            return
    sys.exit(f"{out.name} stayed over {most} KB")


def _browser():
    chrome = Chrome(None, 1200, 630, False)
    chrome.send("Emulation.setDeviceMetricsOverride", {"width": 1200, "height": 630, "deviceScaleFactor": 1, "mobile": False})
    return chrome


def papers(_):
    """The sheets the server writes on: everything but the words. Kept nearly whole, as each card is saved once more from them."""
    PAPERS.mkdir(parents=True, exist_ok=True)
    chrome = _browser()
    try:
        with tempfile.TemporaryDirectory() as tmp:
            for name, place in PLACES.items():
                _jpeg(_paper(chrome, tmp, place, SHEET), PAPERS / f"{name}.jpg", (92, 90, 88), 300)
    finally:
        chrome.close()


def ready(names):
    """Home's picture and the game's, whole, so the most shared links never wait for a drawing: English, and Spanish as es-<name>."""
    cards = _cards()["ready"]
    unknown = set(names) - {card["name"] for card in cards}
    if unknown or not cards:
        sys.exit(f"no such picture: {', '.join(sorted(unknown))} (there are {', '.join(card['name'] for card in cards)})")
    chrome = _browser()
    try:
        with tempfile.TemporaryDirectory() as tmp:
            for card in cards:
                if names and card["name"] not in names:
                    continue
                words = "".join([f'<div class="label">{_curled(card["label"])}</div>' if card["label"] else "",
                                 f'<h1>{_curled(card["title"])}' + (f' <em>{_curled(card["em"])}</em>' if card["em"] else "") + "</h1>",
                                 f'<div class="under">{_curled(card["line"])}</div>' if card["line"] else ""])
                sheet, plane = SHEET, ""
                if card["plane"]:
                    top, height, y, k = FLIGHTS[(len(card["title"]) > 16) + bool(card["line"])]
                    sheet, plane = SHEET | {"top": top, "height": height}, _plane(596, y, k)
                image = _paper(chrome, tmp, FLIGHT if card["plane"] else PLACES["lake"], sheet, f'<div class="words">{words}</div>', plane, "flight" if card["plane"] else "home")
                _jpeg(image, OUT / f"{card['name']}.jpg", (84, 80, 76, 72, 68), READY_KB)
    finally:
        chrome.close()


def _cards():
    return json.loads(subprocess.check_output(["php", "artisan", "app:site:link-cards"], cwd=SERVER))


# Hear yourself as a choir's card (YourChoirStage::cards; the coordinator, 2026-11-20: "in the stage's look, glass lanes of
# one real voice becoming two"): the page's own dark ground and voice light, the mark, the eyebrow, the headline with its
# accent words, the Play line; at right her real lane on top ("Really singing") and the two AI lanes it opens into, the
# tune and the harmony ("AI"), each lane's opening notes from the songs as the app's glass gems (css/glass.css, the one
# recipe, inlined). No people, no photos.
CHOIR = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400..900&display=swap">
<style>
{glass}
html,body{margin:0}
body{width:1200px;height:630px;position:relative;overflow:hidden;background:#050403;color:#f8f1e7;font-family:'Figtree',sans-serif;--gem-lane-tint:.18}
.light{position:absolute;border-radius:50%;background:radial-gradient(closest-side,var(--c),transparent);pointer-events:none}
.brand{position:absolute;left:72px;top:64px;display:flex;align-items:center;gap:14px;font:800 30px/1 Figtree;letter-spacing:-.01em}
.brand svg{width:48px;height:48px;border-radius:9px}
.words{position:absolute;left:72px;top:170px;width:470px}
.eyebrow{display:flex;align-items:center;gap:12px;font:800 17px/1 Figtree;letter-spacing:.16em;text-transform:uppercase;color:#ff9139}
.eyebrow i{width:9px;height:9px;border-radius:9px;display:inline-block}
h1{margin:22px 0 0;font:800 88px/.93 Figtree;letter-spacing:-.045em;text-wrap:balance}
h1 span{display:block}h1 em{display:block;font-style:normal;color:#e8b479}
.line{display:flex;align-items:center;gap:14px;margin-top:34px;font:700 24px/1.2 Figtree;color:#f8f1e7}
.line .bubble{width:46px;height:46px;--bubble:#e8b479;--bubble-ink:#1b1206;display:inline-grid;place-items:center}
.deck{position:absolute;right:0;top:118px;width:610px;display:grid;gap:12px;perspective:1300px}
.ln{--c:#ff9139;position:relative;height:118px;container-type:size;overflow:hidden;border-block:1px solid color-mix(in srgb,var(--c) 62%,transparent);background:linear-gradient(180deg,color-mix(in srgb,var(--c) 20%,transparent),color-mix(in srgb,var(--c) 9%,transparent));box-shadow:0 0 60px -8px color-mix(in srgb,var(--c) 55%,transparent),inset 0 1px 0 color-mix(in srgb,var(--c) 40%,transparent);transform:rotateX(5deg);transform-origin:50% 100%}
.ln.v2{--c:#ffea6b}
.ln.real{height:120px;margin-bottom:22px}
.ln.ai{height:116px}
.lb{position:absolute;left:24px;top:14px;display:flex;align-items:center;gap:10px;font:800 21px/1 Figtree;color:var(--c);z-index:3}
.lb .bubble{width:28px;height:28px;font-size:12px;--bubble:var(--c);--bubble-ink:#1b1206;display:inline-grid;place-items:center}
.chip{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:99px;background:rgba(248,241,231,.1);border:1px solid rgba(248,241,231,.22);color:#f8f1e7;font:800 11.5px/1 Figtree;letter-spacing:.06em;text-transform:uppercase}
.song{position:absolute;left:24px;bottom:12px;font:500 15px/1 Figtree;color:#b9ad9e;z-index:3}
.tr{position:absolute;left:230px;right:-20px;top:0;bottom:0}
.tr .gem-note{position:absolute;left:calc(var(--b) * var(--ppb));width:calc(var(--l) * var(--ppb) - 6px);top:calc(18% + var(--y) * 52%);--gem-c:var(--c);--gem-hl:30px;--gem-surf:color-mix(in srgb,var(--c) calc(var(--gem-lane-tint) * 100%),#050403);--gem-ring:#f8f1e7;--gem-text:#f8f1e7;--gem-ink:var(--gem-ink-dark)}
.split{position:absolute;right:300px;top:240px;width:2px;height:24px}
</style></head><body>
<i class="light" style="--c:rgba(232,180,121,.32);width:900px;height:640px;left:-300px;top:-260px"></i>
<i class="light" style="--c:rgba(255,145,57,.30);width:1100px;height:700px;left:200px;top:120px"></i>
<i class="light" style="--c:rgba(255,234,107,.18);width:800px;height:500px;left:600px;top:330px"></i>
<div class="brand">{mark}Stackapella</div>
<div class="words">
<div class="eyebrow"><span style="display:inline-flex;gap:5px"><i style="background:#ff9139"></i><i style="background:#ffea6b"></i><i style="background:#45eca4"></i><i style="background:#968dfd"></i></span>{eyebrow}</div>
<h1><span>{headline}</span><em>{em}</em></h1>
<div class="line"><span class="bubble"><svg width="18" height="18" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="#1b1206"/></svg></span>{line}</div>
</div>
<div class="deck">{lanes}</div>
</body></html>"""


def choir(card, tmp):
    data = card["choir"]
    glass = (SERVER.parent / "web" / "css" / "glass.css").read_text()
    glass = glass[glass.index("/* gem-spec:start */"):]
    lanes = []
    for lane in data["lanes"]:
        tune = lane["tune"]
        ppb = 380 / max(1.0, float(tune["beats"]))
        gems = "".join(f'<span class="gem-note" style="--b:{n["beat"]};--l:{n["length"]};--y:{n["y"]}"></span>' for n in tune["notes"])
        lanes.append(
            f'<div class="ln {lane["seg"]} v{lane["n"]}" style="--ppb:{ppb:.2f}px">'
            f'<div class="lb"><span class="bubble">{html.escape(lane["name"][0])}</span>{html.escape(lane["name"])}<span class="chip">{html.escape(lane["chip"])}</span></div>'
            f'<div class="song">{html.escape(lane["song"])}</div><div class="tr">{gems}</div></div>'
        )
    page = Path(tmp) / f"{card['key']}.html"
    page.write_text(CHOIR.replace("{glass}", glass).replace("{mark}", mark())
                    .replace("{eyebrow}", html.escape(data["eyebrow"])).replace("{headline}", html.escape(data["headline"]))
                    .replace("{em}", html.escape(data["em"])).replace("{line}", html.escape(data["line"])).replace("{lanes}", "".join(lanes)))
    shoot(page, OUT / f"{card['key']}.png", tmp, card["key"], colors=0)


def shoot(page, out, tmp, name, colors=96, size=(1200, 630)):
    """A page drawn at 1200 by 630 (or `size`) in headless Chrome, kept as a small PNG (a designed card, colors=0, in full color)."""
    shot = Path(tmp) / f"{name}.png"
    # Each run its own profile, so one Chrome never waits on the last one's lock.
    subprocess.run([CHROME, "--headless=new", *QUIET, "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--virtual-time-budget=4000",
                    f"--user-data-dir={Path(tmp) / ('profile-' + name)}", f"--screenshot={shot}", f"--window-size={size[0]},{size[1]}", page.as_uri()],
                   check=True, capture_output=True)
    image = Image.open(shot)
    # A designed card keeps every colour (colors=0): its motif's lights would otherwise take the mark's palette entries.
    (image.convert("RGB") if colors == 0 else image.convert("P", palette=Image.ADAPTIVE, colors=colors)).save(out, optimize=True)


# Fly the Song's square and story, for posts (docs/marketing/fly-the-song-kit.md): the game's own picture, a still of a flight
# over its daytime valley (tool/fly/valley.jpg: Amazing Grace over the valley, flight 7, beat 15.15, without the words or the
# notes at the edge), beside cream paper with the words dark on it. No photos, no people. After a change to the game's look: a new
# still, then `square` again.
FLY_OUT = OUT / "fly"
FLY_STILL = Path(__file__).resolve().parent / "fly" / "valley.jpg"

# Each layout, in its own pixels: the words' box (left, top, width), the paper's box, the picture's box, and the part of the
# still it shows (left, top, right, bottom), the plane and its ring near the middle; `ring` is where those two are on the card
# (_fly_png), and `calm` smooths the paper's grain round them, to keep a big picture light.
FLY_LAYOUTS = {
    "square": {"size": (1080, 1080), "words": (80, 58, 900), "h1": 126, "paper": (0, 0, 1080, 570), "picture": (0, 530, 1080, 550), "still": (369, 225, 1494, 798), "ring": (430, 660, 630, 1030)},
    "story": {"size": (1080, 1920), "words": (88, 280, 904), "h1": 152, "paper": (0, 0, 1080, 930), "picture": (0, 890, 1080, 1030), "still": (450, 117, 1422, 1044), "ring": (410, 1150, 640, 1580), "calm": True},
}

FLY_WORDS = {"headline": "Fly the Song", "eyebrow": "A free singing game", "lead": "Your voice flies a paper airplane. Sing in tune to fly through every ring.", "free_words": "Free, in your browser"}

# The headline is in the game's own lettering (web/js/flight-paper.js; Hillel, 2026-12-22: "go with font A"), the rest in Figtree.
FLY_FACE = SERVER.parent / "web" / "fonts" / "alegreya-latin-800.woff2"

FLY_PAGE = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@500;600;700;800&display=swap">
<style>
@font-face{font-family:Alegreya;font-weight:800;src:url({face}) format('woff2')}
html,body{margin:0}
body{width:{w}px;height:{h}px;position:relative;overflow:hidden;background:#f8f1e2;font-family:'Figtree',sans-serif;color:#3b2c2a}
svg{position:absolute;inset:0}
.words{position:absolute;left:{wx}px;top:{wy}px;width:{ww}px;display:flex;flex-direction:column;gap:{gap}px}
.brand{display:flex;align-items:center;gap:14px;font:800 {brand}px/1 Figtree;letter-spacing:-.01em;margin-bottom:{brandgap}px}
.brand svg{position:static;width:{mark}px;height:{mark}px;border-radius:{markr}px}
h1{margin:0;font:800 {h1}px/1 Alegreya,Figtree;letter-spacing:-.005em;text-wrap:balance}
.eyebrow{font:700 {eye}px/1.2 Figtree;color:#b4472e}
.line{font:600 {line}px/1.34 Figtree;text-wrap:pretty}
.free{font:600 {free}px/1.2 Figtree;color:#6b5a55}
</style></head><body>
<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs>
<filter id="torn" filterUnits="userSpaceOnUse" x="-60" y="-60" width="{fw}" height="{fh}"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="4" seed="8"/><feDisplacementMap in="SourceGraphic" scale="26" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="soft" filterUnits="userSpaceOnUse" x="-60" y="-60" width="{fw}" height="{fh}"><feGaussianBlur stdDeviation="7"/></filter></defs>
<image href="{still}" x="{px}" y="{py}" width="{pw}" height="{ph}" preserveAspectRatio="xMidYMid slice"/>
<g filter="url(#soft)" opacity=".32"><rect x="-50" y="-50" width="{rw}" height="{rh}" fill="#3b2c2a" filter="url(#torn)"/></g>
<rect x="-50" y="-50" width="{rw}" height="{rh}" fill="#f8f1e2" filter="url(#torn)"/></svg>
<div class="words">
<div class="brand">{mark_svg}Stackapella</div>
<h1>{headline}</h1>
<div class="eyebrow">{eyebrow}</div>
<div class="line">{lead}</div>
<div class="free">{free_words}</div>
</div>
</body></html>"""


def _fly_png(image, out, layout):
    """Kept small in 200 colors, chosen with the ring and the plane counted again and again: they're a hundredth of the picture, and left
    to their share the violet ring comes out blue."""
    image = image.convert("RGB")
    ring = image.crop(layout["ring"])
    if layout.get("calm"):
        px, py, pw, ph = layout["picture"]
        under = (px, py + 55, px + pw, py + ph)  # past the torn edge, so the words and it stay crisp
        image.paste(image.crop(under).filter(ImageFilter.MedianFilter(3)), under[:2])
        image.paste(ring, layout["ring"][:2])
    counted = Image.new("RGB", (image.width, image.height + ring.height), "#f8f1e2")
    counted.paste(image)
    for i in range(4):
        counted.paste(ring, (i * ring.width, image.height))
    palette = counted.quantize(200, method=Image.Quantize.MEDIANCUT, kmeans=2)
    image.quantize(palette=palette, dither=Image.Dither.NONE).save(out, optimize=True)


def _fly_card(layout_name, out, tmp):
    layout = FLY_LAYOUTS[layout_name]
    w, h = layout["size"]
    wx, wy, ww = layout["words"]
    scale = 1.35
    still = Path(tmp) / f"{layout_name}-still.png"
    Image.open(FLY_STILL).crop(layout["still"]).save(still)
    (px, py, pw, ph), (_, _, rw, rh) = layout["picture"], layout["paper"]
    fills = {
        "w": w, "h": h, "fw": w + 120, "fh": h + 120, "wx": wx, "wy": wy, "ww": ww, "px": px, "py": py, "pw": pw, "ph": ph,
        # The paper runs off the card on every side but the one it meets the picture on.
        "rw": rw + (50 if rw < w else 100), "rh": rh + (50 if rh < h else 100), "still": still.as_uri(), "face": FLY_FACE.as_uri(),
        "gap": round(18 * scale), "brand": round(28 * scale), "brandgap": round(30 * scale), "mark": round(44 * scale), "markr": round(9 * scale),
        "eye": round(24 * scale), "h1": layout["h1"], "line": round(28 * scale), "free": round(21 * scale), "mark_svg": mark(), **FLY_WORDS,
    }
    text = FLY_PAGE
    for key in sorted(fills, key=len, reverse=True):
        text = text.replace("{" + key + "}", str(fills[key]))
    page = Path(tmp) / f"{layout_name}.html"
    page.write_text(text)
    full = Path(tmp) / f"{layout_name}-full.png"
    shoot(page, full, tmp, layout_name, colors=0, size=(w, h))
    _fly_png(Image.open(full), out, layout)


def _fly_picture():
    """The app's Home card's picture (web/js/components/fly-card.js): the plane flying into its ring, with no words."""
    Image.open(FLY_STILL).crop((392, 207, 1472, 747)).resize((800, 400), Image.LANCZOS).save(FLY_OUT / "fly-the-song-home.jpg", quality=84, optimize=True, progressive=True)
    print("drew", "fly/fly-the-song-home")


def square(_):
    with tempfile.TemporaryDirectory() as tmp:
        for layout in FLY_LAYOUTS:
            _fly_card(layout, FLY_OUT / f"fly-the-song-{layout}.png", tmp)
            print("drew", f"fly/fly-the-song-{layout}")
    _fly_picture()


def choirs(_):
    with tempfile.TemporaryDirectory() as tmp:
        for card in _cards()["choir"]:
            choir(card, tmp)
            print("drew", card["key"])


# The announcement of Fly the Song (its card in the app and its email): each picture's plate, the left, top and width of what's shown of it, its
# size, and where the plane is and how large.
ANNOUNCE = {
    "announce-wide": ("golden", (330, 0, 933), (960, 720), (400, 372, 1.25)),
    "announce-phone": ("golden", (190, 0, 1241), (780, 440), (302, 222, 0.86)),
}


def _flight(plate, part, size, flying):
    """A painting with the plane over it, seen as the game is: a ring behind it turned gold, two violet ones ahead, its ribbon after it. No words."""
    left, top, wide = part
    (width, height), (x, y, k), big = size, flying, 3
    scene = Image.open(PLATES / f"{plate}.jpg").convert("RGB")
    assert left + wide <= scene.width and top + wide * height / width <= scene.height + 1, f"{plate} has no such part"
    scene = scene.crop((left, top, left + wide, top + round(wide * height / width))).resize(size, Image.LANCZOS).convert("RGBA")
    icons = WEB / "icons" / "fly"

    def lay(name, dx, dy, d, opacity=1.0, share=1.0):
        d = round(d * k)
        drawn = Image.open(name).convert("RGBA").resize((d, d), Image.LANCZOS).crop((0, 0, round(d * share), d))
        drawn.putalpha(drawn.getchannel("A").point(lambda a: round(a * opacity)))
        scene.alpha_composite(drawn, (round(x + dx * k - d / 2), round(y + dy * k - d / 2)))

    lay(icons / "pitch-ring.webp", 318, -150, 74, 0.9)
    lay(icons / "pitch-ring.webp", 212, -128, 112, 0.95)
    lay(icons / "ring.webp", 62, -62, 196)
    lay(icons / "pitch-ring-gold.webp", -196, 118, 150)
    curve = [((-8, 92), (-30, 150), (-86, 96), (-122, 118)), ((-122, 118), (-160, 140), (-214, 178), (-300, 128))]
    dots = [tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in zip(*part)) for part in curve for t in (i / 160 for i in range(161))]
    for color, across, right, down, opacity in (("#461414", 15, 0, 4, 0.3), ("#D93A26", 13, 0, 0, 1), ("#ff9678", 3, -3, 0, 0.7)):
        drawn = Image.new("L", (width * big, height * big))
        pen = ImageDraw.Draw(drawn)
        for i, (dx, dy) in enumerate(dots):  # thinner to its end
            r, cx, cy = across * k * big / 2 * (1 - 0.72 * (i / len(dots)) ** 1.6), (x + (dx + right) * k) * big, (y + (dy + down) * k) * big
            pen.ellipse((cx - r, cy - r, cx + r, cy + r), fill=round(255 * opacity))
        scene.paste(color, (0, 0), drawn.resize(size, Image.LANCZOS))
    lay(icons / "pitch-ring-gold.webp", -196, 118, 150, share=0.5)  # the ribbon goes through it
    lay(Path(__file__).resolve().parent / "fly" / "plane-behind.png", -5, 65, 250)
    return scene.convert("RGB")


def announce(_):
    """The announcement card's pictures, a computer's and a phone's (web/icons/fly/announce-*)."""
    for name, (plate, part, size, flying) in ANNOUNCE.items():
        image = _flight(plate, part, size, flying)
        image.save(WEB / "icons" / "fly" / f"{name}.avif", quality=62, speed=2)
        image.save(WEB / "icons" / "fly" / f"{name}.webp", quality=78, method=6)
        print("drew", name, *(f"{(WEB / 'icons' / 'fly' / f'{name}.{kind}').stat().st_size // 1024} KB" for kind in ("avif", "webp")))


RUNS = {"papers": papers, "ready": ready, "square": square, "choir": choirs, "announce": announce}

if __name__ == "__main__":
    if sys.argv[1:2] == [] or sys.argv[1] not in RUNS:
        sys.exit(f"link_cards.py {' | '.join(RUNS)}")
    RUNS[sys.argv[1]](sys.argv[2:])
