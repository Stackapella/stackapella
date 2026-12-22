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
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

SERVER = Path(__file__).resolve().parents[1]
OUT = SERVER.parent / "web" / "icons" / "og"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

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
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--virtual-time-budget=4000",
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


# Fly the Song's cards (docs/marketing/fly-the-song-kit.md; the game: docs/kite-game-plan.md), drawn in the game's
# watercolor look from nothing but code: a painted sky going from afternoon at the left through sunset to a starry night at
# the right, hills that follow the melody's shape, a river, a folded paper airplane, and a few big glowing rings, one on
# each note of the song's first phrase (caught ones behind the plane, still to come ahead of it). Hillel, 2026-12-21: "on
# the right i like the airplane and rings, remove the part on top and make it simpler": no constellation, at most seven
# rings, evenly spaced, at the notes' real pitches. No photos, no people, nothing generated by a model. Kept apart from
# the site's cards, in web/icons/og/fly/, so a full run never removes them:
#
#     cd server && python3 tool/link_cards.py fly                      # the main card, its square and story, and Amazing Grace's
#     python3 tool/link_cards.py fly silent-night silent-night:alto    # a song's tune card, a part's card
FLY_OUT = OUT / "fly"
FLY_PAPER = "#f6ecdc"
FLY_INK = "#2b2230"
FLY_GOLD = "#ffd27a"
FLY_CAUGHT = "#8ff0c4"
# The songs drawn by a bare `fly` run: the first level, its tune and its harmony paths.
FLY_DEFAULT = ["amazing-grace", "amazing-grace:alto", "amazing-grace:tenor", "amazing-grace:bass"]

# Each layout's places, in its own pixels: the words' box (left, top, width), the rings' band (x0, y0, x1, y1), the
# horizon (where the far hills sit), how big the plane is and which ring it's flying into (a share of the rings).
FLY_LAYOUTS = {
    "card": {"size": (1200, 630), "words": (72, 52, 540), "h1": 92, "band": (590, 215, 1150, 455), "horizon": 440, "plane": 185, "at": 0.42},
    "square": {"size": (1080, 1080), "words": (80, 84, 900), "h1": 118, "band": (70, 540, 1020, 800), "horizon": 790, "plane": 225, "at": 0.42},
    "story": {"size": (1080, 1920), "words": (88, 700, 904), "h1": 136, "band": (60, 1200, 1030, 1500), "horizon": 1500, "plane": 255, "at": 0.42},
}
# At most this many rings: the first phrase, so they read as big, calm and apart.
FLY_RINGS = 7

FLY_PAGE = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@500;600;800&family=Newsreader:ital,opsz,wght@1,6..72,500&display=swap">
<style>
html,body{margin:0}
body{width:{w}px;height:{h}px;position:relative;overflow:hidden;background:{paper};font-family:'Figtree',sans-serif;color:#fff6ea}
svg.scene{position:absolute;inset:0}
.grain{position:absolute;inset:0;mix-blend-mode:multiply;opacity:.28}
.words{position:absolute;left:{wx}px;top:{wy}px;width:{ww}px;display:flex;flex-direction:column;gap:{gap}px;text-shadow:0 2px 22px rgba(30,14,36,.55)}
.brand{display:flex;align-items:center;gap:14px;font:800 {brand}px/1 Figtree;letter-spacing:-.01em;margin-bottom:{brandgap}px}
.brand svg{width:{mark}px;height:{mark}px;border-radius:{markr}px;filter:drop-shadow(0 2px 8px rgba(30,14,36,.35))}
.eyebrow{font:800 {eye}px/1 Figtree;letter-spacing:.16em;text-transform:uppercase;color:{gold}}
h1{margin:0;font:800 {h1}px/1 Figtree;letter-spacing:-.03em;text-wrap:balance}
h1 em{font:italic 500 {h1em}px/1 Newsreader,Georgia,serif;letter-spacing:-.01em;color:{gold}}
.line{font:600 {line}px/1.32 Figtree;color:#fbeedd;max-width:{linew}px;text-wrap:pretty}
.cta{display:flex;align-items:center;gap:18px;margin-top:6px;text-shadow:none}
.pill{background:{gold};color:#2b1a12;font:800 {pill}px/1 Figtree;padding:{pillpad}px {pillpadx}px;border-radius:999px;white-space:nowrap;box-shadow:0 4px 18px rgba(30,14,36,.35)}
.free{font:600 {free}px/1.2 Figtree;color:#fbeedd;text-shadow:0 2px 14px rgba(30,14,36,.6)}
</style></head><body>
{scene}
<svg class="grain" width="{w}" height="{h}"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .48  0 0 0 0 .42  0 0 0 -.9 1.1"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>
<div class="words">
<div class="brand">{mark_svg}Stackapella</div>
<div class="eyebrow">{eyebrow}</div>
<h1>{headline}</h1>
<div class="line">{lead}</div>
<div class="cta"><div class="pill">{pill_words}</div><div class="free">{free_words}</div></div>
</div>
</body></html>"""


def _fly_data(asks):
    """Each asked (slug, part key or None)'s title, part name and notes from the library (None where it isn't there)."""
    php = (
        "$out = []; foreach (json_decode((string) getenv('FLY_ASKS'), true) as [$slug, $key]) {"
        " $t = App\\Models\\Template::query()->listed()->with('currentVersion')->where('slug', $slug)->first();"
        " $parts = array_values(array_filter((array) ($t?->currentVersion->data['parts'] ?? []), 'is_array'));"
        " $tune = collect($parts)->first(fn ($p) => ($p['melody'] ?? false) === true) ?? ($parts[0] ?? null);"
        " $part = $key === null ? $tune : collect($parts)->first(fn ($p) => ($p['key'] ?? null) === $key);"
        " if ($t === null || $part === null) { $out[] = null; continue; }"
        " $notes = array_values(array_filter((array) ($part['guide']['notes'] ?? []), fn ($n) => is_array($n) && isset($n['pitch'])));"
        " $out[] = ['slug' => $slug, 'key' => $key, 'title' => trim((string) preg_replace('/\\s*\\([^)]*\\)$/', '', (string) $t->title)),"
        " 'part' => (string) ($part['name'] ?? $key), 'tune' => $part === $tune,"
        " 'notes' => array_map(fn ($n) => ['b' => (float) ($n['beat'] ?? 0), 'l' => (float) ($n['length'] ?? 1), 'p' => (int) $n['pitch'], 'br' => (bool) ($n['br'] ?? false)], $notes)]; }"
        " echo json_encode($out);"
    )
    env = {**os.environ, "FLY_ASKS": json.dumps(asks)}
    return json.loads(subprocess.check_output(["php", "artisan", "tinker", "--execute", php], cwd=SERVER, env=env).decode().strip().splitlines()[-1])


def _fly_opening(notes, most=FLY_RINGS):
    """The song's first phrase as rings (a phrase starts at a breath mark): at least five notes where the song has them,
    at most `most`."""
    starts = [i for i, n in enumerate(notes) if n["br"] and i > 0]
    end = starts[0] if starts else len(notes)
    return notes[:max(min(5, len(notes)), min(end, most))]


def _smooth(points):
    """A soft path through points (Catmull-Rom as cubic Béziers)."""
    if len(points) < 2:
        return ""
    d = f"M{points[0][0]:.1f} {points[0][1]:.1f}"
    for i in range(len(points) - 1):
        p0 = points[i - 1] if i > 0 else points[i]
        p1, p2 = points[i], points[i + 1]
        p3 = points[i + 2] if i + 2 < len(points) else p2
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f" C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}"
    return d


def _plane(x, y, size, angle):
    """The folded paper airplane, nose to the right, tilted by `angle` degrees: a top wing, the far wing and the keel."""
    def pts(*ps):
        return " ".join(f"{px * size:.1f},{py * size:.1f}" for px, py in ps)
    nose, top, fold, far, keel = (0.62, 0), (-0.38, -0.30), (-0.26, 0.02), (-0.33, 0.13), (-0.2, 0.2)
    ink = f'stroke="{FLY_INK}" stroke-opacity=".75" stroke-width="{max(1.4, size / 70):.1f}" stroke-linejoin="round"'
    return (f'<g transform="translate({x:.1f} {y:.1f}) rotate({angle:.1f})" filter="url(#bleed-soft)">'
            f'<ellipse cx="{-0.05 * size:.1f}" cy="{0.42 * size:.1f}" rx="{0.36 * size:.1f}" ry="{0.05 * size:.1f}" fill="#1c1420" opacity=".18" filter="url(#blur8)"/>'
            f'<polygon points="{pts(nose, fold, far)}" fill="#dccbb2" {ink}/>'
            f'<polygon points="{pts(nose, fold, keel)}" fill="#c4ab8a" {ink}/>'
            f'<polygon points="{pts(nose, top, fold)}" fill="#fff7ea" {ink}/>'
            f'<path d="M{nose[0] * size:.1f} {nose[1] * size:.1f} L{fold[0] * size:.1f} {fold[1] * size:.1f}" {ink}/>'
            "</g>")


def _ring(x, y, ry, colour, glow=True):
    """A glowing ring seen from the side, so a tall ellipse: a soft halo, the ring, and a light inner edge."""
    rx = ry * 0.36
    width = max(3.0, ry * 0.2)
    halo = f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" fill="none" stroke="{colour}" stroke-width="{width * 3.2:.1f}" opacity=".42" filter="url(#blur8)"/>' if glow else ""
    return (halo + f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" fill="none" stroke="{colour}" stroke-width="{width:.1f}"/>'
            f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx - width * 0.25:.1f}" ry="{ry - width * 0.25:.1f}" fill="none" stroke="#fffbe8" stroke-opacity=".75" stroke-width="{width * 0.28:.1f}"/>')


def _hill(w, h, base, amp, wobble, seed, shape=None):
    """A hill line across the card: `shape` (0 to 1, across) lifts it where the melody goes high; a slow wobble keeps it painted."""
    import math
    pts = []
    for i in range(0, 41):
        x = -40 + (w + 80) * i / 40
        lift = shape(i / 40) if shape else 0.5
        y = base - amp * lift + wobble * math.sin(i * 0.9 + seed) + wobble * 0.5 * math.sin(i * 2.3 + seed * 1.7)
        pts.append((x, y))
    return _smooth(pts) + f" L{w + 40} {h + 40} L-40 {h + 40} Z"


def _fly_scene(layout, notes, rings_notes):
    import math
    import random
    w, h = layout["size"]
    bx0, by0, bx1, by1 = layout["band"]
    hz = layout["horizon"]
    # The land's sizes follow the card's shorter side, so a story's hills are a card's, not stretched.
    m = min(w, h)
    out = []
    # The paints: the sky across the song (afternoon, sunset, night) at the top and at the horizon, washed into each other.
    out.append(f"""<svg class="scene" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs>
<linearGradient id="skyTop" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#5a3a6e"/><stop offset=".45" stop-color="#6b2f58"/><stop offset=".78" stop-color="#2e2350"/><stop offset="1" stop-color="#171a3d"/></linearGradient>
<linearGradient id="skyLow" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#f4c487"/><stop offset=".42" stop-color="#ec8f6c"/><stop offset=".7" stop-color="#a85c7c"/><stop offset="1" stop-color="#3c3466"/></linearGradient>
<linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="{max(0.05, (hz - 0.62 * hz) / h):.3f}" stop-color="#fff" stop-opacity=".05"/><stop offset="{hz / h:.3f}" stop-color="#fff" stop-opacity="1"/></linearGradient>
<mask id="low" maskUnits="userSpaceOnUse" x="-300" y="-300" width="{w + 600}" height="{h + 600}"><rect x="-300" y="0" width="{w + 600}" height="{h}" fill="url(#fade)"/><rect x="-300" y="{h}" width="{w + 600}" height="300" fill="#fff"/></mask>
<linearGradient id="far" x1="0" x2="1"><stop offset="0" stop-color="#a68cba"/><stop offset=".55" stop-color="#7f5f8e"/><stop offset="1" stop-color="#2f2c55"/></linearGradient>
<linearGradient id="mid" x1="0" x2="1"><stop offset="0" stop-color="#93ad78"/><stop offset=".55" stop-color="#6d7f63"/><stop offset="1" stop-color="#263a46"/></linearGradient>
<linearGradient id="near" x1="0" x2="1"><stop offset="0" stop-color="#6f9a58"/><stop offset=".55" stop-color="#4f6f4f"/><stop offset="1" stop-color="#1c2e38"/></linearGradient>
<linearGradient id="river" x1="0" x2="1"><stop offset="0" stop-color="#b3a6e6"/><stop offset=".6" stop-color="#8a78c2"/><stop offset="1" stop-color="#3d3a78"/></linearGradient>
<linearGradient id="trail" x1="0" x2="1"><stop offset="0" stop-color="#fff6ea" stop-opacity="0"/><stop offset="1" stop-color="#fff6ea" stop-opacity=".8"/></linearGradient>
<filter id="wash" filterUnits="userSpaceOnUse" x="-200" y="-200" width="{w + 400}" height="{h + 400}"><feTurbulence type="fractalNoise" baseFrequency=".0035 .011" numOctaves="4" seed="11"/><feDisplacementMap in="SourceGraphic" scale="{w * 0.07:.0f}" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="bleed" filterUnits="userSpaceOnUse" x="-200" y="-200" width="{w + 400}" height="{h + 400}"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="3" seed="3"/><feDisplacementMap in="SourceGraphic" scale="12" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="bleed-soft" x="-20%" y="-40%" width="140%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="5"/><feDisplacementMap in="SourceGraphic" scale="2.5" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="blot" filterUnits="userSpaceOnUse" x="-200" y="-200" width="{w + 400}" height="{h + 400}"><feGaussianBlur stdDeviation="{w * 0.03:.0f}"/></filter>
<filter id="blur8" filterUnits="userSpaceOnUse" x="-200" y="-200" width="{w + 400}" height="{h + 400}"><feGaussianBlur stdDeviation="8"/></filter>
<filter id="blur3" filterUnits="userSpaceOnUse" x="-200" y="-200" width="{w + 400}" height="{h + 400}"><feGaussianBlur stdDeviation="2.5"/></filter>
<filter id="pigment" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006 .02" numOctaves="3" seed="21"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .1  0 0 0 0 .25  0 0 0 1.4 -.55"/><feComposite in2="SourceGraphic" operator="in"/></filter>
</defs>""")
    # The sky: the top's colors, the horizon's washed up into them, a few darker and lighter blots of pigment.
    out.append(f'<g filter="url(#wash)"><rect x="-300" y="-300" width="{w + 600}" height="{h + 600}" fill="url(#skyTop)"/>'
               f'<rect x="-300" y="-300" width="{w + 600}" height="{h + 600}" fill="url(#skyLow)" mask="url(#low)"/></g>')
    rnd = random.Random(7)
    for _ in range(9):
        cx, cy = rnd.uniform(0, w), rnd.uniform(0, hz * 0.8)
        tint = rnd.choice(["#7a3a64", "#3a2a5e", "#f0a07a", "#8d5a86", "#22204a"])
        out.append(f'<ellipse cx="{cx:.0f}" cy="{cy:.0f}" rx="{w * rnd.uniform(.08, .18):.0f}" ry="{h * rnd.uniform(.05, .1):.0f}" fill="{tint}" opacity="{rnd.uniform(.12, .25):.2f}" filter="url(#blot)"/>')
    # The sun, low at the left: the afternoon's end.
    sun_x, sun_y = w * 0.13, hz - m * 0.04
    out.append(f'<circle cx="{sun_x:.0f}" cy="{sun_y:.0f}" r="{w * 0.16:.0f}" fill="#ffd8a0" opacity=".45" filter="url(#blot)"/>'
               f'<circle cx="{sun_x:.0f}" cy="{sun_y:.0f}" r="{w * 0.035:.0f}" fill="#ffe2b0" opacity=".95" filter="url(#bleed-soft)"/>')
    # Clouds over the sunset: soft washes of rose and cream.
    for cx, cy, rx, ry, c in [(0.36, 0.55, 0.13, 0.03, "#ffd9c4"), (0.5, 0.48, 0.09, 0.022, "#f7b8a6"), (0.27, 0.42, 0.07, 0.018, "#ffe6d2"), (0.64, 0.6, 0.1, 0.02, "#d995a8")]:
        out.append(f'<ellipse cx="{w * cx:.0f}" cy="{hz * cy:.0f}" rx="{w * rx:.0f}" ry="{w * ry:.0f}" fill="{c}" opacity=".45" filter="url(#blot)"/>')
    # The stars come out across the night, more of them further right.
    for _ in range(int(w * h / 4200)):
        x, y = rnd.uniform(w * 0.5, w), rnd.uniform(0, hz * 0.95)
        if rnd.random() > (x - w * 0.5) / (w * 0.5):
            continue
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rnd.uniform(.7, 1.9):.1f}" fill="#fff4e0" opacity="{rnd.uniform(.35, .9):.2f}"/>')
    lo, hi = min(n["p"] for n in notes), max(n["p"] for n in notes)
    start, end = notes[0]["b"], max(n["b"] + n["l"] for n in notes)
    # The hills: far, middle and near, the near ones lifted where the song goes high (as the game's are), ink at their edges.
    def contour(t):
        b = start + t * (end - start)
        span = (end - start) / 12
        near = [n["p"] for n in notes if abs(n["b"] + n["l"] / 2 - b) <= span] or [min(notes, key=lambda n: abs(n["b"] - b))["p"]]
        return (sum(near) / len(near) - lo) / max(1, hi - lo)
    ink = f'stroke="{FLY_INK}" stroke-opacity=".55" stroke-width="2.2"'
    out.append(f'<path d="{_hill(w, h, hz - m * 0.01, m * 0.05, m * 0.012, 1.0)}" fill="url(#far)" {ink} filter="url(#bleed)"/>')
    out.append(f'<path d="{_hill(w, h, hz + m * 0.05, m * 0.045, m * 0.01, 2.6)}" fill="url(#mid)" {ink} filter="url(#bleed)"/>')
    # The river winds between the middle and near hills, toward the night.
    ry0 = hz + m * 0.09
    river = _smooth([(-40, ry0 + m * 0.03), (w * 0.2, ry0 - m * 0.005), (w * 0.45, ry0 + m * 0.035), (w * 0.7, ry0 + m * 0.005), (w + 40, ry0 + m * 0.025)])
    out.append(f'<path d="{river}" fill="none" stroke="url(#river)" stroke-width="{m * 0.035:.0f}" stroke-linecap="round" filter="url(#bleed)"/>'
               f'<path d="{river}" fill="none" stroke="#e4dcff" stroke-opacity=".35" stroke-width="{m * 0.006:.1f}" stroke-dasharray="{w * 0.03:.0f} {w * 0.05:.0f}" transform="translate(0 {-m * 0.006:.1f})"/>')
    out.append(f'<path d="{_hill(w, h, hz + m * 0.16, m * 0.07, m * 0.012, 4.1, contour)}" fill="url(#near)" {ink} filter="url(#bleed)"/>')
    # Pigment pooled in the hills, darker at the edges of each wash.
    far = _hill(w, h, hz - m * 0.01, m * 0.05, m * 0.012, 1.0)
    out.append(f'<clipPath id="land"><path d="{far}"/></clipPath><rect x="0" y="{hz - m * 0.1:.0f}" width="{w}" height="{h - hz + m * 0.1:.0f}" fill="#000" filter="url(#pigment)" opacity=".5" clip-path="url(#land)"/>')
    # The rings on the first phrase, evenly apart (a quick note never crowds its neighbor), each at its note's real
    # pitch: the band's height is at least a fifth's worth, so a narrow line stays narrow. A gap is left for the plane
    # before the ring it's flying through, so nothing overlaps.
    size = layout["plane"]
    n = len(rings_notes)
    rlo, rhi = min(x["p"] for x in rings_notes), max(x["p"] for x in rings_notes)
    span = max(rhi - rlo, 7)
    mid = (rlo + rhi) / 2
    ry = (by1 - by0) * 0.2
    at = max(1, min(n - 1, round(n * layout["at"])))
    step = ((bx1 - bx0) - 0.75 * size) / max(1, n - 1)
    centres = [(bx0 + i * step + (0.75 * size if i >= at else 0), (by0 + by1) / 2 - (by1 - by0 - 2 * ry) * (x["p"] - mid) / span) for i, x in enumerate(rings_notes)]
    # The plane is flying through the ring it's at: its nose just past it, its tail clear of the last one caught.
    (px0, py0), (px1, py1) = centres[at - 1], centres[at]
    px, py = px1 - size * 0.42, py1 + ry * 0.05
    angle = max(-14.0, min(14.0, math.degrees(math.atan2(py1 - py0, px1 - px0)) * 0.5))
    # The path flown so far: a soft trail rising from the hills through every caught ring to the plane.
    trail = _smooth([(bx0 - (bx1 - bx0) * 0.03, by1 + ry * 0.3)] + centres[:at] + [(px - size * 0.35, py)])
    out.append(f'<path d="{trail}" fill="none" stroke="url(#trail)" stroke-width="{max(3, w / 300):.1f}" stroke-linecap="round" opacity=".85" filter="url(#bleed-soft)"/>')
    for i, (x, y) in enumerate(centres):
        if i != at:
            out.append(_ring(x, y, ry, FLY_CAUGHT if i < at else FLY_GOLD))
    # The ring being flown into: whole behind the plane, and its far side again in front, so the plane is through it.
    x, y = centres[at]
    out.append(_ring(x, y, ry * 1.12, FLY_GOLD))
    out.append(_plane(px, py, layout["plane"], angle))
    out.append(f'<clipPath id="front"><rect x="{x:.1f}" y="0" width="{w}" height="{h}"/></clipPath><g clip-path="url(#front)">{_ring(x, y, ry * 1.12, FLY_GOLD, glow=False)}</g>')
    out.append("</svg>")
    return "".join(out)


def _fly_words(song):
    """The card's words: the game's own card, or a song's ("Fly Amazing Grace", "Fly Silent Night's alto")."""
    if song is None:
        return {"eyebrow": "A free singing game", "headline": 'Fly <em>the Song</em>',
                "lead": "Your voice flies a paper airplane. Sing in tune to catch every ring.", "pill": "Sing to fly", "free": "Free · In your browser"}
    title = html.escape(song["title"])
    if song["tune"]:
        return {"eyebrow": "Fly the Song", "headline": f"Fly <em>{title}</em>", "lead": "Sing the tune to fly. Catch every ring in tune and in time.",
                "pill": "Sing to fly", "free": "Free · In your browser"}
    part = html.escape(song["part"].lower())
    owner = title + ("'" if song["title"].endswith("s") else "'s")
    headline = f"Fly <em>{owner}</em> {part}" if song["title"][-1:].isalnum() else f"Fly the {part} in <em>{title}</em>"
    return {"eyebrow": "Fly the Song · Harmony path", "headline": headline, "lead": f"Sing the {part} to fly, under the tune. Catch every ring in tune and in time.",
            "pill": "Sing to fly", "free": "Free · In your browser"}


def _fly_card(song, notes, layout_name, out, tmp, name):
    layout = FLY_LAYOUTS[layout_name]
    w, h = layout["size"]
    words = _fly_words(song)
    wx, wy, ww = layout["words"]
    size = layout["h1"]
    plain = len(html.unescape(words["headline"].replace("<em>", "").replace("</em>", "")))
    if song is not None:
        # A song's title in two lines at most: smaller as it grows.
        size = round(size * (1 if plain <= 12 else 0.78 if plain <= 20 else 0.68 if plain <= 28 else 0.6 if plain <= 38 else 0.5))
    scale = w / 1200 if layout_name == "card" else w / 1000
    page = Path(tmp) / f"{name}.html"
    rings = _fly_opening(notes)
    fills = {
        "w": w, "h": h, "paper": FLY_PAPER, "gold": FLY_GOLD, "wx": wx, "wy": wy, "ww": ww, "gap": round(16 * scale), "brand": round(28 * scale),
        "brandgap": round(30 * scale), "mark": round(46 * scale), "markr": round(9 * scale), "eye": round(17 * scale), "h1": size, "h1em": round(size * 1.08),
        "line": round(25 * scale), "linew": round(ww * 0.92), "pill": round(20 * scale), "pillpad": round(15 * scale), "pillpadx": round(26 * scale),
        "free": round(18 * scale),
        "scene": _fly_scene(layout, notes, rings), "mark_svg": mark().replace("{{", "{").replace("}}", "}"),
        "eyebrow": html.escape(words["eyebrow"]), "headline": words["headline"], "lead": html.escape(words["lead"]),
        "pill_words": html.escape(words["pill"]), "free_words": html.escape(words["free"]),
    }
    text = FLY_PAGE
    for key in sorted(fills, key=len, reverse=True):
        text = text.replace("{" + key + "}", str(fills[key]))
    page.write_text(text)
    # 256 colors keep a card near 250 KB (full color is 900 KB of paper grain) with no visible banding.
    shoot(page, out, tmp, name, colors=256, size=(w, h))


def fly(args):
    """Fly the Song's cards: with no songs named, the game's card (1200 by 630, its square and its story) and the default
    songs'; with songs named (slug, or slug:part for a harmony path), just theirs, as web/icons/og/fly/<slug>[-<part>].png."""
    asks = [(a.split(":")[0], a.split(":")[1] if ":" in a else None) for a in (args or FLY_DEFAULT)]
    songs = _fly_data([["amazing-grace", None]] + [list(a) for a in asks])
    if songs[0] is None:
        sys.exit("the game's card draws Amazing Grace's tune: it needs the song in the library (php artisan migrate --seed)")
    FLY_OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        if not args:
            for layout, suffix in [("card", ""), ("square", "-square"), ("story", "-story")]:
                _fly_card(None, songs[0]["notes"], layout, FLY_OUT / f"fly-the-song{suffix}.png", tmp, f"fly{suffix}")
                print("drew", f"fly/fly-the-song{suffix}")
        for (slug, key), song in zip(asks, songs[1:]):
            if song is None:
                sys.exit(f"no listed song {slug} with a part {key}")
            # A part that carries the tune is the song's own card.
            name = slug if song["tune"] else f"{slug}-{key}"
            _fly_card(song, song["notes"], "card", FLY_OUT / f"{name}.png", tmp, f"fly-{name}")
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
