"""Draws each public page's link card (web/icons/og/<key>.png, 1200 by 630) from one template:
the mark (web/icons/icon.svg), the page's eyebrow and headline in Figtree (`php artisan app:site:link-cards`, the pages' own words),
and the four part colours stacked, as the mark has them. Warm dark behind. Then the landing's own card
(web/icons/og-landing.png): the mark, the headline and its line, and the hero song's four parts as the
mixer draws them. Run it again when a headline or the mark changes:

    cd server && python3 tool/link_cards.py
    ONLY=tools-tuner python3 tool/link_cards.py   # just the named cards
    python3 tool/link_cards.py fly [slug[:part] ...]  # Fly the Song's cards, in web/icons/og/fly/ (see fly())

Needs Google Chrome and Pillow (no npm). The cards are committed; the site uses one when it's there.
"""
import html
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageFilter

SERVER = Path(__file__).resolve().parents[1]
OUT = SERVER.parent / "web" / "icons" / "og"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
sys.path.insert(0, str(SERVER.parent / "web" / "tool"))
from chrome_quiet import QUIET  # noqa: E402

TEMPLATE = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400..900&display=swap">
<style>
html,body{{margin:0}}
body{{width:1200px;height:630px;box-sizing:border-box;padding:72px 80px;background:#17120f;color:#f4eee6;font-family:'Figtree',sans-serif;display:flex;flex-direction:column;overflow:hidden;position:relative}}
.brand{{display:flex;align-items:center;gap:16px;font-weight:800;font-size:34px}}
.brand svg{{width:56px;height:56px}}
.eyebrow{{margin-top:56px;font-size:24px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#4ccfb0}}
h1{{margin:18px 0 0;font-size:{size}px;line-height:1.06;letter-spacing:-.02em;font-weight:800;max-width:900px}}
.stack{{position:absolute;right:80px;bottom:72px;display:grid;gap:12px;width:220px}}
.stack b{{display:block;height:20px;border-radius:12px}}
</style></head><body>
<div class="brand">{mark}Stackapella</div>
<div class="eyebrow">{eyebrow}</div>
<h1>{headline}</h1>
<div class="stack"><b style="width:100%;background:#ff9139"></b><b style="width:74%;background:#ffea6b"></b><b style="width:88%;background:#45eca4"></b><b style="width:62%;background:#968dfd"></b></div>
</body></html>"""


def size_for(headline):
    n = len(headline)
    return 84 if n <= 40 else 72 if n <= 60 else 60 if n <= 80 else 52


def mark():
    """The brand mark from its one source (web/tool/icons.py writes web/icons/icon.svg), rounded."""
    svg = (SERVER.parent / "web" / "icons" / "icon.svg").read_text()
    return svg.replace('<rect width="512" height="512"', '<rect width="512" height="512" rx="86"', 1).replace("{", "{{").replace("}", "}}")


LANDING = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400..900&display=swap">
<style>
html,body{margin:0}
body{width:1200px;height:630px;box-sizing:border-box;padding:0 0 0 72px;background:#17120f;color:#f4eee6;font-family:'Figtree',sans-serif;display:grid;grid-template-columns:600px 1fr;align-items:center;overflow:hidden}
.brand{display:flex;align-items:center;gap:16px;font-weight:800;font-size:34px}
.brand svg{width:56px;height:56px}
h1{margin:44px 0 0;font-size:92px;line-height:.94;letter-spacing:-.045em;font-weight:800}
h1 span{display:block}h1 span+span{color:#ffea6b}
p{margin:30px 0 0;font-size:26px;color:#a59c92}
.rows{display:grid;gap:16px}
.row{display:grid;grid-template-columns:60px 120px 1fr;gap:18px;align-items:center;height:94px;padding:0 0 0 20px;border-radius:24px 0 0 24px;background:#211b17;border:1px solid #2e2621;border-right:0}
.disc{display:grid;place-items:center;width:60px;height:60px;border-radius:50%;font-weight:800;font-size:24px;color:#17120f}
.name{font-weight:800;font-size:22px}
.roll svg{display:block;width:100%;height:60px}.roll .b{fill:currentColor}
</style></head><body>
<div><div class="brand">{mark}Stackapella</div><h1><span>{headline}</span><span>{headline_em}</span></h1><p>{lead}</p></div>
<div class="rows">{rows}</div>
</body></html>"""

# A song collection's card (SitePages::linkCards, a card with a `theme`), in Hillel's "Genre banners redesign"
# (2026-11-11: "1200x630 · shared grid, shared part lanes motif, genre accent kept small"): one grid for every card, the
# mark (in Hillel's Santa hat, hat3e, on the carols' card, the season's), the eyebrow, a big headline with its serif
# words in gold, the page's one promise and "Pick your part" with what's free; at right the part lanes, a real song's
# opening from its file's notes (LinkCardLanes), one part lit; the genre's own mark kept small. No count, so no card goes stale.
COLLECTION = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@500;600;800&family=Newsreader:ital,opsz,wght@1,6..72,500&family=JetBrains+Mono:wght@500&display=swap">
<style>
html,body{margin:0}
body{width:1200px;height:630px;position:relative;overflow:hidden;background:var(--bg);color:#f6efe2;font-family:'Figtree',sans-serif}
.accent{position:absolute;inset:0;pointer-events:none}
.brand{position:absolute;left:80px;top:72px;display:flex;align-items:center;gap:14px;font:800 30px/1 Figtree;letter-spacing:-.01em;z-index:2}
.mark{position:relative;width:48px;height:48px}.mark svg{width:48px;height:48px;display:block}
.hat{position:absolute;left:-14px;top:-19px;width:62px;height:67px;max-width:none;filter:drop-shadow(0 1px 1px rgba(0,0,0,.3))}
.words{position:absolute;left:80px;top:150px;bottom:64px;width:580px;display:flex;flex-direction:column;justify-content:center;gap:18px;z-index:2}
.eyebrow{font:800 17px/1 Figtree;letter-spacing:.16em;text-transform:uppercase;color:var(--ac)}
h1{margin:0;font:800 {size}px/1.02 Figtree;letter-spacing:-.025em;text-wrap:balance}
h1 em{display:block;font:italic 500 {emsize}px/1.06 Newsreader,Georgia,serif;letter-spacing:0;color:var(--ac)}
.promise{font:500 24px/1.4 Figtree;color:var(--mu);text-wrap:pretty}
.cta{display:flex;align-items:center;gap:18px;margin-top:4px}
.pill{background:var(--ac);color:var(--bg);font:800 20px/1 Figtree;padding:16px 26px;border-radius:999px;white-space:nowrap}
.free{font:600 18px/1.2 Figtree;color:var(--mu)}
.lanes{position:absolute;right:72px;top:50%;transform:translateY(-50%);width:420px;padding:28px 28px 24px;box-sizing:border-box;border-radius:20px;background:rgba(0,0,0,.2);border:1px solid rgba(246,239,226,.1);display:flex;flex-direction:column;gap:14px;z-index:2}
.lane{display:flex;align-items:center;gap:14px}
.lane .k{width:22px;font:500 16px/1 'JetBrains Mono',monospace}
.lane .track{position:relative;flex:1;height:34px;border-radius:8px;background:rgba(246,239,226,.06)}
.lane .track i{position:absolute;height:10px;border-radius:4px}
.cap{display:flex;justify-content:space-between;gap:16px;font:500 14px/1 'JetBrains Mono',monospace;color:var(--mu);margin-top:6px}
{css}
</style></head><body style="--bg:{bg};--ac:{ac};--mu:{mu}">
<div class="accent">{motif}</div>
<div class="brand"><span class="mark">{hat}{mark}</span>Stackapella</div>
<div class="words">
<div class="eyebrow">{eyebrow}</div>
<h1>{headline}<em>{em}</em></h1>
<div class="promise">{promise}</div>
<div class="cta"><div class="pill">{pick} &#8594;</div><div class="free">{free}</div></div>
</div>
{lanes}
</body></html>"""

# The card's two fixed lines (the site's own: every part page plays for guests and the courses are free; Hillel, 2026-11-08).
PICK = "Pick your part"
# Only what a guest gets: hearing needs no account, learning a library song needs a free one (the coordinator, 2026-11-13).
FREE = "Free · In your browser"


def _lights():
    # The carols' string of lights along the top edge, small (Hillel: "genre accent kept small").
    colours = ["#E2513B", "#E9C46A", "#2BA58A", "#7FA6E8", "#F7F1E6"]
    return '<div class="lights">' + "".join(f'<i style="--b:{colours[i % 5]};margin-top:{round(8 + 6 * __import__("math").sin(i / 21 * 3.1416 * 3))}px"></i>' for i in range(22)) + "</div>"


def _stars():
    # The spirituals' few stars, top right.
    return "".join(f'<span class="star" style="left:{x}px;top:{y}px;width:{r}px;height:{r}px"></span>' for x, y, r in [(760, 70, 6), (812, 92, 5), (868, 104, 6), (926, 124, 7), (986, 168, 6), (1050, 150, 5), (1100, 96, 5)])


def _arches():
    # The hymns' arches, a small row at the top right, outline only.
    return '<svg width="1200" height="630" viewBox="0 0 1200 630">' + "".join(f'<path d="M{x} 130 V84 Q{x} 58 {x + 22} 46 Q{x + 44} 58 {x + 44} 84 V130" fill="none" stroke="#E9C46A" stroke-opacity=".4" stroke-width="2.5"/>' for x in (900, 960, 1020, 1080)) + "</svg>"


def _waves():
    # The shanties' waves, two faint lines at the foot.
    return '<svg width="1200" height="630" viewBox="0 0 1200 630">' + "".join(f'<path d="M-40 {y} ' + " ".join(f"Q {-40 + 75 + j * 150} {y - 14} {-40 + 150 + j * 150} {y} T {-40 + 300 + j * 150} {y}" for j in range(0, 10, 2)) + f'" fill="none" stroke="#7FD3C4" stroke-opacity="{o}" stroke-width="3"/>' for y, o in [(596, .25), (616, .35)]) + "</svg>"


def _rings():
    # The rounds' four voices entering, small rings at the top right.
    colours = ["#ff9139", "#ffea6b", "#45eca4", "#968dfd"]
    return '<svg width="1200" height="630" viewBox="0 0 1200 630">' + "".join(f'<circle cx="{1060 + k * 14}" cy="{70 + k * 8}" r="{40 - k * 3}" fill="none" stroke="{colours[k]}" stroke-opacity=".45" stroke-width="5" stroke-dasharray="{round((40 - k * 3) * 6.283 * (0.95 - k * 0.18))} 400"/>' for k in range(4)) + "</svg>"


def _flames():
    # The Jewish songs' hanukkiah at the top right, the page's own drawing (App\Support\Pages\Hanukkiah, its serious
    # skin), every candle lit: a card has no night to count.
    lamp = subprocess.check_output(["php", "artisan", "tinker", "--execute", "echo App\\Support\\Pages\\Hanukkiah::svg('hk', false);"], cwd=SERVER).decode().strip().splitlines()[-1]
    return f'<div style="position:absolute;right:76px;top:38px;width:204px">{lamp}</div>'


def _motif(key):
    # A collection's whole-object motif (the thistle, the star lantern) at the top right, the page's own serious drawing
    # (App\Support\Pages\Motif), clear of the lanes below it.
    svg = subprocess.check_output(["php", "artisan", "tinker", "--execute", f"echo App\\Support\\Pages\\Motif::svg('{key}', 'mo', false);"], cwd=SERVER).decode().strip().splitlines()[-1]
    return f'<div style="position:absolute;right:84px;top:28px;height:140px">{svg}</div>'


def _hills():
    # The folk songs' hills and a winding path, faint lines at the top right.
    return ('<svg width="1200" height="630" viewBox="0 0 1200 630">'
            '<path d="M760 120 C 840 82, 910 86, 980 106 S 1120 126, 1200 96" fill="none" stroke="#E9A27A" stroke-opacity=".45" stroke-width="3"/>'
            '<path d="M840 150 C 920 112, 1000 116, 1070 132 S 1170 142, 1200 132" fill="none" stroke="#E9A27A" stroke-opacity=".35" stroke-width="3"/>'
            '<path d="M1040 150 C 1048 136, 1074 130, 1068 118 S 1084 104, 1106 98" fill="none" stroke="#E9A27A" stroke-opacity=".45" stroke-width="2.5" stroke-dasharray="6 6"/></svg>')


def _stripes():
    # Barbershop's pole stripes, a short diagonal band at the top right.
    return '<svg width="1200" height="630" viewBox="0 0 1200 630">' + "".join(f'<path d="M{930 + i * 26} 52 l 20 0 l -18 28 l -20 0 z" fill="#E8C26A" fill-opacity="{.5 if i % 2 == 0 else .25}"/>' for i in range(9)) + "</svg>"


# Each collection's ground, gold and muted line, its small accent and that accent's CSS.
THEMES = {
    "carols": {"bg": "#163D2D", "ac": "#F2C46B", "mu": "#C8D3C6", "motif": _lights, "hat": True,
               "css": ".lights{position:absolute;inset:0 0 auto;height:44px;display:flex;justify-content:space-between;padding:0 40px}"
                      ".lights i{width:12px;height:16px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:var(--b);box-shadow:0 0 14px var(--b)}"},
    "hymns": {"bg": "#2B1B35", "ac": "#F2C46B", "mu": "#D3C6D9", "motif": _arches, "css": ""},
    "spirituals": {"bg": "#14223F", "ac": "#F2C46B", "mu": "#C3CEE3", "motif": _stars, "css": ".star{position:absolute;border-radius:50%;background:#F2C46B}"},
    "sea-shanties": {"bg": "#0E3440", "ac": "#F2C46B", "mu": "#BAD7D1", "motif": _waves, "css": ""},
    "rounds": {"bg": "#3A2416", "ac": "#FFB45C", "mu": "#E3D1C1", "motif": _rings, "css": ""},
    "jewish-songs": {"bg": "#1B2D63", "ac": "#F3D27A", "mu": "#CDD6EF", "motif": _flames, "css": ".hk{display:block;width:100%;height:auto}.s-hk-game{display:none}"},
    "folk-songs": {"bg": "#2F3B21", "ac": "#E9A27A", "mu": "#D6DCC8", "motif": _hills, "css": ""},
    "barbershop-songs": {"bg": "#3A1420", "ac": "#E8C26A", "mu": "#EAD3D7", "motif": _stripes, "css": ""},
    "scottish-songs": {"bg": "#3F3159", "ac": "#E9B9E6", "mu": "#DCD2E6", "motif": lambda: _motif("scottish-songs"), "css": ".mo{display:block;height:100%;width:auto}"},
    "villancicos": {"bg": "#551D08", "ac": "#F7C24A", "mu": "#EED5C6", "motif": lambda: _motif("villancicos"), "css": ".mo{display:block;height:100%;width:auto}"},
    "shaker-songs": {"bg": "#35485A", "ac": "#F4CF8A", "mu": "#DCE3EA", "motif": lambda: _motif("shaker-songs"), "css": ".mo{display:block;height:100%;width:auto}"},
    # Choral classics: its own palette, no motif (the coordinator, 2026-11-13).
    "choral-classics": {"bg": "#3F2433", "ac": "#EBC77E", "mu": "#E6D6DD", "motif": lambda: "", "css": ""},
    # Lent and Easter: Lent's violet with Easter's gold, no motif (2026-12-20: song pictures, never a drawn motif).
    "easter-songs": {"bg": "#2D2147", "ac": "#F2D58A", "mu": "#DAD2EA", "motif": lambda: "", "css": ""},
    "thanksgiving-hymns": {"bg": "#4A3006", "ac": "#F6A75E", "mu": "#EBDCC2", "motif": lambda: _motif("thanksgiving-hymns"), "css": ".mo{display:block;height:100%;width:auto}"},
}

# The lanes' part colours, soprano to bass (the mark's own, as the songs colour their parts).
LANE_COLOURS = ["#ff9139", "#ffea6b", "#45eca4", "#968dfd"]
LANE_KEYS = ["S", "A", "T", "B"]


def _lanes(lanes):
    if not lanes:
        return ""
    rows = []
    for i, notes in enumerate(lanes["lanes"]):
        colour = LANE_COLOURS[i % 4]
        opacity = 1 if i == lanes["lit"] else 0.32
        bars = "".join(f'<i style="left:{n["x"] * 100:.2f}%;width:{max(n["w"] * 100 - 0.8, 0.8):.2f}%;top:{round(4 + (1 - n["y"]) * 20)}px;background:{colour}"></i>' for n in notes)
        rows.append(f'<div class="lane" style="opacity:{opacity}"><div class="k" style="color:{colour}">{html.escape(lanes.get("keys", LANE_KEYS)[i % 4])}</div><div class="track">{bars}</div></div>')
    caption = f'<div class="cap"><div>{html.escape(lanes["song"])} · {html.escape(lanes["part"])}</div><div>{html.escape(lanes["length"])}</div></div>'
    return '<div class="lanes">' + "".join(rows) + caption + "</div>"


def collection(card, tmp):
    theme = THEMES[card["theme"]]
    hat = ""
    if theme.get("hat"):
        hat = '<img class="hat" alt="" src="' + (SERVER.parent / "web" / "icons" / "santa-hat.svg").as_uri() + '">'
    words = len(card["headline"])
    page = Path(tmp) / f"{card['key']}.html"
    page.write_text(COLLECTION.replace("{css}", theme["css"]).replace("{motif}", theme["motif"]()).replace("{hat}", hat).replace("{mark}", mark().replace("{{", "{").replace("}}", "}"))
                    .replace("{size}", "66" if words <= 28 else "58").replace("{emsize}", "68" if words <= 28 else "60")
                    .replace("{bg}", theme["bg"]).replace("{ac}", theme["ac"]).replace("{mu}", theme["mu"])
                    .replace("{eyebrow}", html.escape(card["eyebrow"])).replace("{headline}", html.escape(card["headline"])).replace("{em}", html.escape(card.get("em", "")))
                    .replace("{promise}", html.escape(card.get("promise", ""))).replace("{pick}", PICK).replace("{free}", FREE).replace("{lanes}", _lanes(card.get("lanes"))))
    shoot(page, OUT / f"{card['key']}.png", tmp, card["key"], colors=0)


# The parts' colours, as the mark's bars (web/icons/icon.svg), top to bottom.
COLOURS = {1: "#ff9139", 2: "#ffea6b", 3: "#45eca4", 4: "#968dfd"}

# The landing's words and the hero song's parts, each with its notes drawn (Landing::hero, Pictures::roll).
LANDING_DATA = (
    "$h = App\\Support\\Pages\\Landing::hero(); echo json_encode(["
    "'headline' => __('pages.landing.headline'), 'headline_em' => __('pages.landing.headline_em'), 'lead' => __('pages.landing.lead'), "
    "'parts' => array_map(fn ($p) => ['name' => $p['name'], 'color' => $p['color'], 'roll' => (string) App\\Support\\Site\\Pictures::roll($h, $p, 60)], $h['parts'] ?? [])]);"
)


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
    page.write_text(CHOIR.replace("{glass}", glass).replace("{mark}", mark().replace("{{", "{").replace("}}", "}"))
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


def landing(tmp):
    data = json.loads(subprocess.check_output(["php", "artisan", "tinker", "--execute", LANDING_DATA], cwd=SERVER).decode().strip().splitlines()[-1])
    if len(data["parts"]) != 4:
        sys.exit("the landing card needs the hero song in the library (php artisan migrate --seed)")
    rows = "".join(
        f'<div class="row"><span class="disc" style="background:{COLOURS[p["color"]]}">{html.escape(p["name"][0])}</span>'
        f'<span class="name">{html.escape(p["name"])}</span><span class="roll" style="color:{COLOURS[p["color"]]}">{p["roll"]}</span></div>'
        for p in data["parts"]
    )
    page = Path(tmp) / "landing.html"
    page.write_text(LANDING.replace("{mark}", mark().replace("{{", "{").replace("}}", "}")).replace("{headline}", html.escape(data["headline"]))
                    .replace("{headline_em}", html.escape(data["headline_em"])).replace("{lead}", html.escape(data["lead"])).replace("{rows}", rows))
    shoot(page, SERVER.parent / "web" / "icons" / "og-landing.png", tmp, "landing")
    print("drew landing")


# Fly the Song's cards (docs/marketing/fly-the-song-kit.md; the game: docs/kite-game-plan.md): the game's own picture, a still
# of a flight over its daytime valley (tool/fly/valley.jpg: Amazing Grace over the valley, flight 7, beat 15.15, without the words
# or the notes at the edge), beside cream paper with the words dark on it. No photos, no people. Kept apart from the site's cards, in
# web/icons/og/fly/, so a full run never removes them:
#
#     cd server && python3 tool/link_cards.py fly                      # the main card, its square and story, and Amazing Grace's
#     python3 tool/link_cards.py fly silent-night silent-night:alto    # a song's tune card, a part's card
#
# After a change to the game's look: a new still, then the first line again (and the songs' that are drawn).
FLY_OUT = OUT / "fly"
FLY_STILL = Path(__file__).resolve().parent / "fly" / "valley.jpg"
# The songs drawn by a bare `fly` run: a first flight's song, Row and the next one offered, each tune and its harmony parts.
FLY_DEFAULT = [f"{song}{part}" for song in ("twinkle-twinkle-little-star", "row-row-row", "amazing-grace") for part in ("", ":alto", ":tenor", ":bass")]

# Each layout, in its own pixels: the words' box (left, top, width), the paper's box, the picture's box, and the part of the
# still it shows (left, top, right, bottom), the plane and its ring near the middle; `ring` is where those two are on the card
# (_fly_png), and `calm` smooths the paper's grain round them, to keep a big picture light.
FLY_LAYOUTS = {
    "card": {"size": (1200, 630), "words": (64, 62, 446), "h1": 94, "paper": (0, 0, 560, 630), "picture": (520, 0, 680, 630), "still": (540, 171, 1395, 963), "ring": (735, 140, 905, 440)},
    "square": {"size": (1080, 1080), "words": (80, 58, 900), "h1": 126, "paper": (0, 0, 1080, 570), "picture": (0, 530, 1080, 550), "still": (369, 225, 1494, 798), "ring": (430, 660, 630, 1030)},
    "story": {"size": (1080, 1920), "words": (88, 280, 904), "h1": 152, "paper": (0, 0, 1080, 930), "picture": (0, 890, 1080, 1030), "still": (450, 117, 1422, 1044), "ring": (410, 1150, 640, 1580), "calm": True},
}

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


def _fly_song(slug, key):
    """A song's title without a note in brackets, the part's name and whether it's the tune, from its template (None: no such)."""
    folders = [SERVER / "database" / "templates", SERVER.parent / "web" / "templates"]
    file = next((f / f"{slug}.json" for f in folders if (f / f"{slug}.json").is_file()), None)
    if file is None:
        return None
    song = json.loads(file.read_text(encoding="utf-8"))
    tune = next((p for p in song["parts"] if p.get("melody")), song["parts"][0])
    part = tune if key is None else next((p for p in song["parts"] if p["key"] == key), None)
    return part and {"title": re.sub(r"\s*\([^)]*\)$", "", song["title"]).strip(), "part": part.get("name") or part["key"], "tune": part is tune}


def _fly_words(song):
    """The card's words: the game's own card, or a song's ("Fly Amazing Grace", "Fly Silent Night's alto")."""
    if song is None:
        return {"headline": "Fly the Song", "eyebrow": "A free singing game", "lead": "Your voice flies a paper airplane. Sing in tune to fly through every ring."}
    title = song["title"]
    if song["tune"]:
        return {"headline": f"Fly {title}", "eyebrow": "Fly the Song, a singing game", "lead": "Sing the tune to fly a paper airplane through every ring."}
    part = song["part"].lower()
    owner = title + ("'" if title.endswith("s") else "'s")
    headline = f"Fly {owner} {part}" if title[-1:].isalnum() else f"Fly the {part} in {title}"
    return {"headline": headline, "eyebrow": "Fly the Song, a singing game", "lead": f"Sing the {part} to fly a paper airplane through every ring."}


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


def _fly_card(song, layout_name, out, tmp, name):
    layout = FLY_LAYOUTS[layout_name]
    w, h = layout["size"]
    words = _fly_words(song)
    words["headline"] = words["headline"].replace("'", "\u2019")  # set as type, it's an apostrophe
    wx, wy, ww = layout["words"]
    size = layout["h1"]
    if song is not None:
        # A song's title in three lines at most: smaller as it grows.
        plain = len(words["headline"])
        size = round(size * (1 if plain <= 14 else 0.86 if plain <= 24 else 0.7 if plain <= 36 else 0.56))
    scale = 1 if layout_name == "card" else 1.35
    still = Path(tmp) / f"{name}-still.png"
    Image.open(FLY_STILL).crop(layout["still"]).save(still)
    (px, py, pw, ph), (_, _, rw, rh) = layout["picture"], layout["paper"]
    fills = {
        "w": w, "h": h, "fw": w + 120, "fh": h + 120, "wx": wx, "wy": wy, "ww": ww, "px": px, "py": py, "pw": pw, "ph": ph,
        # The paper runs off the card on every side but the one it meets the picture on.
        "rw": rw + (50 if rw < w else 100), "rh": rh + (50 if rh < h else 100), "still": still.as_uri(), "face": FLY_FACE.as_uri(),
        "gap": round(18 * scale), "brand": round(28 * scale), "brandgap": round(30 * scale), "mark": round(44 * scale), "markr": round(9 * scale),
        "eye": round(24 * scale), "h1": size, "line": round(28 * scale), "free": round(21 * scale), "mark_svg": mark().replace("{{", "{").replace("}}", "}"),
        "free_words": "Free, in your browser", **{key: html.escape(value) for key, value in words.items()},
    }
    text = FLY_PAGE
    for key in sorted(fills, key=len, reverse=True):
        text = text.replace("{" + key + "}", str(fills[key]))
    page = Path(tmp) / f"{name}.html"
    page.write_text(text)
    full = Path(tmp) / f"{name}-full.png"
    shoot(page, full, tmp, name, colors=0, size=(w, h))
    _fly_png(Image.open(full), out, layout)


def _fly_picture():
    """The app's Home card's picture (web/js/components/fly-card.js): the plane flying into its ring, with no words."""
    Image.open(FLY_STILL).crop((392, 207, 1472, 747)).resize((800, 400), Image.LANCZOS).save(FLY_OUT / "fly-the-song-home.jpg", quality=84, optimize=True, progressive=True)
    print("drew", "fly/fly-the-song-home")


def fly(args):
    """Fly the Song's cards: with no songs named, the game's card (1200 by 630, its square and its story), Home's picture and
    the default songs'; with songs named (slug, or slug:part for a harmony part), just theirs, as web/icons/og/fly/<slug>[-<part>].png."""
    asks = [(a.split(":")[0], a.split(":")[1] if ":" in a else None) for a in (args or FLY_DEFAULT)]
    FLY_OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        if not args:
            for layout, suffix in [("card", ""), ("square", "-square"), ("story", "-story")]:
                _fly_card(None, layout, FLY_OUT / f"fly-the-song{suffix}.png", tmp, f"fly{suffix}")
                print("drew", f"fly/fly-the-song{suffix}")
            _fly_picture()
        for slug, key in asks:
            song = _fly_song(slug, key)
            if song is None:
                sys.exit(f"no song {slug} with a part {key}")
            # A part that carries the tune is the song's own card.
            name = slug if song["tune"] else f"{slug}-{key}"
            _fly_card(song, "card", FLY_OUT / f"{name}.png", tmp, f"fly-{name}")
            print("drew", f"fly/{name}")


def main():
    cards = json.loads(subprocess.check_output(["php", "artisan", "app:site:link-cards"], cwd=SERVER))
    # ONLY=tools-tuner,tools (comma-separated keys) draws just those, for a page that's new, and touches no other card.
    only = [k for k in os.environ.get("ONLY", "").split(",") if k]
    if only:
        cards = [c for c in cards if c["key"] in only]
        if len(cards) != len(only):
            raise SystemExit(f"ONLY names a card that isn't one: {only}")
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for card in cards:
            if card.get("choir"):
                choir(card, tmp)
                print("drew", card["key"])
                continue
            if card.get("theme"):
                collection(card, tmp)
                print("drew", card["key"])
                continue
            page = Path(tmp) / f"{card['key']}.html"
            page.write_text(TEMPLATE.replace("{mark}", mark()).format(size=size_for(card["headline"]), eyebrow=html.escape(card["eyebrow"]), headline=html.escape(card["headline"])))
            shoot(page, OUT / f"{card['key']}.png", tmp, card["key"])
            print("drew", card["key"])
        if not only:
            landing(tmp)
    if only:
        return
    # Cards for pages that no longer exist go.
    keys = {c["key"] for c in cards}
    for old in OUT.glob("*.png"):
        if old.stem not in keys:
            old.unlink()
            print("removed", old.stem)


if __name__ == "__main__":
    sys.exit(fly(sys.argv[2:]) if sys.argv[1:2] == ["fly"] else main())
