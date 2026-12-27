"""The light first painting Fly the Song's opening lays on its bare paper while the live one is made (js/fly-paper.js): one of each
world, tall and wide, a few of its lands painted by the game itself, laid one over another and made very small, so it's soft as an
underpainting; and which world each song opens on, written into js/fly-paper.js. A song it hasn't heard of gets the valley, and the live
painting covers either. Run it again when a world's look changes, or for new songs (`songs` alone), from /web with the page served:

    php -S 127.0.0.1:8528 tool/serve.php &    # stop it by its own id
    PORT=8528 python3 -I tool/fly_paper.py [songs | four | sharp | world ...]

They go to icons/fly/under/, as WebPs. `four`: the small sharp pictures of the songs offered first (js/flight-songs.js FOUR_SONGS and FIFTH_SONGS; `four
<song>` for one alone), into icons/fly/songs/. `sharp`: Twinkle's own first land by day, icons/fly/twinkle-day.webp, one file for a wide screen and an upright one, for when a
phone takes the picture away in a flight (js/flight-stand-in.js). Python standard library only.
"""
import base64
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

WEB = Path(__file__).resolve().parents[1]
OUT = WEB / "icons" / "fly" / "under"
PAPER = WEB / "js" / "fly-paper.js"
SIZES = {"tall": (390, 844, (78, 168)), "wide": (1440, 900, (160, 100))}
LANDS = (7, 11, 26, 31, 40)
FIRST = {"starlit": "twinkle-twinkle-little-star"}  # its own first land (js/flight-choice.js FIRST_LANDS), the very first picture most singers see
WORLDS = "import('/js/flight-world/worlds.js').then((m) => Object.keys(m.WORLDS))"
PAINT = r"""(async ({ world, template, width, height, lands, small: [w, h] }) => {
    const [{ watercolorScene, putAway }, { courseFrom }] = await Promise.all([import('/js/kite-watercolor.js'), import('/js/kite-game.js')]);
    const small = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const brush = small.getContext('2d');
    brush.imageSmoothingQuality = 'high';
    for (const [i, land] of lands.entries()) {
        const canvas = Object.assign(document.createElement('canvas'), { style: `position:fixed;inset:0;width:${width}px;height:${height}px` });
        document.body.replaceChildren(canvas);
        const scene = watercolorScene(canvas, courseFrom(template, {}), { world, flight: land, sunrise: true, phone: width < 700 });
        scene.rest(0, {});
        scene.empty();
        scene.render();
        // Halved until it's near its size, so nothing is skipped, then laid over the ones before, each as much there as the others.
        let from = canvas;
        while (from.width > w * 2.5) {
            const half = Object.assign(document.createElement('canvas'), { width: from.width >> 1, height: from.height >> 1 });
            half.getContext('2d').drawImage(from, 0, 0, half.width, half.height);
            from = half;
        }
        brush.globalAlpha = 1 / (i + 1);
        brush.filter = 'blur(1.7px)';
        brush.drawImage(from, 0, 0, w, h);
        scene.dispose(); putAway(canvas);
    }
    return small.toDataURL('image/webp', 0.93);
})(%s)"""
# The four offered first, each at the moment of its own flight that tells it apart: cut from the game's own page's pictures (`left, top, width` of
# the 800 across), or painted here, a flight's first picture with the plane on its grass (`flight`, its composition, and the same cut).
FOUR = {
    "twinkle-twinkle-little-star": {"page": "song-stars", "cut": (100, 70, 640)},
    "amazing-grace": {"page": "song-valley", "cut": (130, 20, 640)},
    "happy-birthday": {"page": "song-balloons", "cut": (120, 30, 640)},
    "row-row-row": {"flight": 31, "opening": "water", "cut": (80, 44, 640)},
    "los-pollitos-dicen": {"world": "fair", "flight": 31, "cut": (80, 44, 640)},  # the one more in Spanish (FIFTH_SONGS)
}
FOUR_SIZE = (400, 232)
CUT = r"""(async ({ page, template, world, flight, opening, cut: [left, top, across], size: [w, h] }) => {
    let from;
    if (page) await (from = Object.assign(new Image(), { src: `/icons/fly/page/${page}.webp` })).decode();
    else {
        const [{ watercolorScene }, { courseFrom }] = await Promise.all([import('/js/kite-watercolor.js'), import('/js/kite-game.js')]);
        from = Object.assign(document.createElement('canvas'), { style: 'position:fixed;inset:0;width:1600px;height:960px' });
        document.body.replaceChildren(from);
        const scene = watercolorScene(from, courseFrom(template, {}), { ...(world ? { world } : {}), flight, ...(opening ? { opening } : {}) });
        scene.rest(0, {});
        scene.render();
    }
    const k = from.width / 800;
    const small = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const brush = small.getContext('2d');
    brush.imageSmoothingQuality = 'high';
    brush.drawImage(from, left * k, top * k, across * k, (across * k * h) / w, 0, 0, w, h);
    return small.toDataURL('image/webp', 0.74);
})(%s)"""
# The same first picture of one land, sharp, as good as its weight allows: cut inside its torn paper and above the plane's shadow (`cut`: left, top, width and height, of the whole).
DAY = {"song": "twinkle-twinkle-little-star", "world": "starlit", "width": 1728, "height": 1296, "cut": (0.074, 0.114, 0.846, 0.684), "across": 1440, "most": 100 * 1024}
SHARP = r"""(async ({ world, template, width, height, cut: [left, top, wide, tall], across, land, most }) => {
    const [{ watercolorScene }, { courseFrom }] = await Promise.all([import('/js/kite-watercolor.js'), import('/js/kite-game.js')]);
    const canvas = Object.assign(document.createElement('canvas'), { style: `position:fixed;inset:0;width:${width}px;height:${height}px` });
    document.body.replaceChildren(canvas);
    const scene = watercolorScene(canvas, courseFrom(template, {}), { world, flight: land, sunrise: true, phone: false });
    scene.rest(0, {});
    scene.empty();
    scene.render();
    const whole = Object.assign(document.createElement('canvas'), { width: across, height: Math.round((across * tall * height) / (wide * width)) });
    const brush = whole.getContext('2d');
    brush.imageSmoothingQuality = 'high';
    brush.drawImage(canvas, left * canvas.width, top * canvas.height, wide * canvas.width, tall * canvas.height, 0, 0, whole.width, whole.height);
    let made;
    for (let quality = 0.84; quality > 0.3; quality -= 0.04) if ((made = whole.toDataURL('image/webp', quality)).length * 0.75 <= most) break;
    return made;
})(%s)"""
LAND_OF = "import('/js/flight-choice.js').then((m) => m.FIRST_LANDS[%s])"
WORLD_OF = r"""(async (songs) => { const { worldFor } = await import('/js/flight-world/worlds.js'); return songs.map((song) => worldFor(song)); })(%s)"""


def notes(song):
    """A song's template: the free ones are the app's, the rest the library's (server/tool/content.sh link copies both here), or one not
    pinned yet, from the content's own checkout (CONTENT_DIR, as content.sh takes it)."""
    places = [WEB / "templates", WEB.parent / "server/database/templates", Path(os.environ.get("CONTENT_DIR", WEB)) / "templates/library"]
    found = next((p / f"{song}.json" for p in places if (p / f"{song}.json").exists()), None)
    return json.loads(found.read_text()) if found else sys.exit(f"{song} isn't in the linked content: name its checkout in CONTENT_DIR")


def songs(chrome):
    """Which songs open on which world, by the game's own rule (worlds.js), the valley's left out: it's what any other gets."""
    found = {song: None for song in FIRST.values()}
    for path in [*(WEB / "templates").glob("*.json"), *(WEB.parent / "server/database/templates").glob("*.json")]:
        template = json.loads(path.read_text())
        if isinstance(template, dict) and "id" in template and "parts" in template:
            found[re.sub(r"-uk$", "", template["id"])] = template.get("genre")
    names = sorted(found)
    by = {}
    for name, world in zip(names, chrome.evaluate(WORLD_OF % json.dumps([{"id": n, "genre": found[n]} for n in names]))):
        if world != "valley":
            by.setdefault(world, []).append(name)
    begin, end = "    // fly_paper.py: begin\n", "    // fly_paper.py: end\n"
    lines = "".join(f"        {world}: '{' '.join(by[world])}',\n" for world in sorted(by))
    text = PAPER.read_text()
    PAPER.write_text(text[: text.index(begin) + len(begin)] + "    var WORLDS = {\n" + lines + "    };\n" + text[text.index(end) :])
    print(f"{len(names)} songs, {len(names) - sum(map(len, by.values()))} of them in the valley")


def four(chrome, only=None):
    """The four songs' own small pictures (and the one more's), or one song's (`only`)."""
    out = WEB / "icons" / "fly" / "songs"
    out.mkdir(parents=True, exist_ok=True)
    for song, how in FOUR.items():
        if only and song != only:
            continue
        options = {**how, "size": FOUR_SIZE, "template": None if "page" in how else notes(song)}
        name = out / f"{song}.webp"
        name.write_bytes(base64.b64decode(chrome.evaluate(CUT % json.dumps(options)).split(",")[1]))
        print(f"{name.name} {name.stat().st_size} bytes", flush=True)


def main():
    from cdp import Chrome

    base = f"http://127.0.0.1:{os.environ.get('PORT', '8528')}/?api=mock&scenario=&as=admin"
    wanted = sys.argv[1:]
    if wanted[:1] == ["four"]:
        chrome = Chrome(None, 1600, 960, False)
        try:
            chrome.goto(base, "document.querySelector('#app header')")
            return four(chrome, *wanted[1:2])
        finally:
            chrome.close()
    if wanted == ["sharp"]:
        chrome = Chrome(None, DAY["width"], DAY["height"], False)
        try:
            chrome.goto(base, "document.querySelector('#app header')")
            land = chrome.evaluate(LAND_OF % json.dumps(DAY["song"]))
            name = WEB / "icons" / "fly" / "twinkle-day.webp"
            name.write_bytes(base64.b64decode(chrome.evaluate(SHARP % json.dumps({**DAY, "land": land, "template": notes(DAY["song"])})).split(",")[1]))
            return print(f"{name.name} {name.stat().st_size} bytes")
        finally:
            chrome.close()
    OUT.mkdir(parents=True, exist_ok=True)
    for shape, (width, height, small) in SIZES.items():
        chrome = Chrome(None, width, height, False)
        try:
            chrome.goto(base, "document.querySelector('#app header')")
            if shape == "tall" and (not wanted or wanted == ["songs"]):
                songs(chrome)
            for world in [] if wanted == ["songs"] else wanted or chrome.evaluate(WORLDS):
                song = FIRST.get(world)
                lands = [chrome.evaluate(LAND_OF % json.dumps(song))] if song else LANDS
                options = dict(world=world, template=notes(song or "amazing-grace"), width=width, height=height, lands=lands, small=small)
                name = OUT / f"{world}-{shape}.webp"
                name.write_bytes(base64.b64decode(chrome.evaluate(PAINT % json.dumps(options)).split(",")[1]))
                print(f"{name.name} {name.stat().st_size} bytes", flush=True)
        finally:
            chrome.close()


if __name__ == "__main__":
    main()
