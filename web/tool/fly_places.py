"""The countries painted for songs whose page keeps a thing (a rose, holly, a lamp) (docs/design-rules.md, "In Fly the Song a song's picture is a place"): the game's own
land, with no plane and no words, wide for a computer and a link's picture, tall for a phone. Each song's is described in the content's stories/places.json:

    "jingle-bells": {"focus": "50% 35%", "world": "winter", "opening": "brook", "flight": 14, "hour": 0.4}

`world`, `opening` and `flight` are the game's (js/flight-world/); `hour` is how far through the song the day is (0 to 1), `dawn` the same for the morning after it;
`herd`: false for no horses; `boat`: a rowing boat on the water; `tall`: what's otherwise in the tall one (`turn`: how far the sun and the moon keep to
their side). `focus` is where a cut keeps to, `card` the same for the link's picture (server/tool/song_cards.py). One with `photo` was painted from the song's own story picture of that name, not by this.

    python3 tool/fly_places.py CONTENT [song ...]      # from /web, CONTENT the content repo's folder; then fly_song_paintings.py and song_cards.py

It writes media/<song>/place-wc-480, -1440, -tall-480 and -tall-960.webp. The game's code is changed for it in a copy, never here: no torn paper's edge, no
shade under a plane. Needs Pillow, PHP and Chrome.
"""
import base64
import json
import os
import subprocess
import sys
import tempfile
import time
from io import BytesIO
from pathlib import Path

from PIL import Image

WEB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WEB / "tool"))
from cdp import Chrome  # noqa: E402

PORT = os.environ.get("PORT", "8574")
WIDE, TALL = (1500, 1000), (960, 2078)
# Each file: its width, and the most it weighs in KB. The smallest is what the opening shows first.
SIZES = {"wide": {"480": (480, 30), "1440": (1440, 135)}, "tall": {"tall-480": (480, 40), "tall-960": (960, 120)}}
CHANGES = {
    "paper.js": [("if (uSheet.x < 1.0) {", "if (false) {")],
    "index.js": [("if (plane) U.uPlane.value.copy(plane);", ""), ("U.uMoon.value.copy(range.moon());", "U.uMoon.value.copy(range.moon()); U.uMoon.value.x *= globalThis.place.turn ?? 1;")],
    "opening.js": [("    const jitter = (k) =>", "    globalThis.placeAt = set;\n    const jitter = (k) =>")],
    "near.js": [("for (const [dx, dy, w, h] of [[0.1, 0.2, 2.3, 1.5], [0.24, 0.24, 1.5, 1.1]])", "for (const [dx, dy, w, h] of [])")],
    "life/life.js": [("    function horses(leg) {\n", "    function horses(leg) {\n        if (globalThis.place.herd === false) return;\n")],
    "light.js": [
        ("    return function hour(p, dawn = 0, brink = 0) {\n", "    return function hour(p, dawn = 0, brink = 0) {\n        p = globalThis.place.hour ?? p;\n        dawn = globalThis.place.dawn ?? dawn;\n"),
        ("sun.set(az, day", "sun.set(az * (globalThis.place.turn ?? 1), day"),
    ],
    # The game's rowing boat with its seats and oars, close enough to see.
    "build.js": [
        ("lay.waterAt(spot[0], spot[1]) - 0.05,", "lay.waterAt(spot[0], spot[1]) - (sail ? 0.05 : 0.17 * big),"),
        ("        Object.assign(w, { leg, roll, shapes, lot });\n", """        Object.assign(w, { leg, roll, shapes, lot });
        if (globalThis.place.boat) {
            const { x, y, turn, big } = globalThis.place.boat;
            globalThis.place.boat = null;
            const [across, beat] = globalThis.placeAt(x, y);
            w.boat(beat, { sail: false, near: 0, far: 0, big, x: across, turn });
        }
"""),
        ("                if (!sail) return;\n", """                if (!sail) {
                    s.dress(0xc9a27a, AFLOAT, seed);
                    for (const z of [-1.05, -0.35, 0.45]) s.box(1.06 * k, 0.07 * k, 0.26 * k, { y: 0.33 * k, z: z * k });
                    s.dress(0xf2dcae, AFLOAT, seed);
                    for (const e of [-1, 1]) for (const f of [0, 1]) {
                        s.face([[e * 0.35 * k, 0.62 * k, (0.12 + 0.07 * f) * k], [e * 1.75 * k, 0.12 * k, -0.42 * k], [e * 1.75 * k, 0.19 * k, -0.36 * k], [e * 0.35 * k, 0.7 * k, (0.19 - 0.07 * f) * k]]);
                        s.face([[e * 1.7 * k, 0.08 * k, -0.52 * k], [e * 2.2 * k, -0.04 * k, -0.7 * k], [e * 2.2 * k, 0.12 * k, -0.42 * k], [e * 1.7 * k, 0.24 * k, -0.28 * k]]);
                    }
                    return;
                }
"""),
    ],
}
PAINT = r"""(async ({ place, template, w, h }) => {
    globalThis.place = place;
    const [{ watercolorScene, putAway }, { courseFrom }] = await Promise.all([import('/js/kite-watercolor.js'), import('/js/kite-game.js')]);
    const canvas = Object.assign(document.createElement('canvas'), { style: `position:fixed;inset:0;width:${w}px;height:${h}px` });
    document.body.replaceChildren(canvas);
    const scene = watercolorScene(canvas, courseFrom(template, {}), { world: place.world, flight: place.flight, opening: place.opening, sunrise: true, afar: true, phone: false });
    scene.rest(0, {});
    scene.empty();
    scene.render();
    const out = canvas.toDataURL('image/png');
    scene.dispose();
    putAway(canvas);
    return out;
})(%s)"""


def copied(folder: Path) -> Path:
    """The site in `folder`, with the changes above."""
    subprocess.run(["cp", "-Rc" if sys.platform == "darwin" else "-R", str(WEB), str(folder / "web")], check=True)
    for beside in ("server", "contract"):
        (folder / beside).symlink_to(WEB.parent / beside)
    for name, changes in CHANGES.items():
        file = folder / "web" / "js" / "flight-world" / name
        script = file.read_text(encoding="utf-8")
        for old, new in changes:
            if script.count(old) != 1:
                sys.exit(f"{name} has changed, there's no longer one: {old.strip()[:80]}")
            script = script.replace(old, new)
        file.write_text(script, encoding="utf-8")
    return folder / "web"


def saved(picture: Image.Image, media: Path, shape: str) -> int:
    """Its files, each as good as its weight allows; what they weigh together."""
    whole = 0
    for name, (width, most) in SIZES[shape].items():
        small = picture if width >= picture.width else picture.resize((width, round(picture.height * width / picture.width)), Image.LANCZOS)
        for quality in range(84, 30, -4):
            kept = BytesIO()
            small.save(kept, "WEBP", quality=quality, method=6)
            if len(kept.getvalue()) <= most * 1024:
                break
        (media / f"place-wc-{name}.webp").write_bytes(kept.getvalue())
        whole += len(kept.getvalue())
    return whole


def main() -> None:
    stories = Path(sys.argv[1]) / "templates" / "library" / "stories"
    places = json.loads((stories / "places.json").read_text(encoding="utf-8"))
    template = json.loads((Path(sys.argv[1]) / "templates" / "free" / "amazing-grace.json").read_text(encoding="utf-8"))
    songs = [song for song in sys.argv[2:] or places if "photo" not in places[song]]
    with tempfile.TemporaryDirectory() as folder:
        site = copied(Path(folder))
        server = subprocess.Popen(["php", "-S", f"127.0.0.1:{PORT}", "tool/serve.php"], cwd=site, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        chrome = None
        try:
            time.sleep(1)
            for shape, (w, h) in (("wide", WIDE), ("tall", TALL)):
                chrome = Chrome(None, w, h, False)
                chrome.send("Emulation.setDeviceMetricsOverride", {"width": w, "height": h, "deviceScaleFactor": 2, "mobile": False})  # painted twice as large, for clean edges
                chrome.goto(f"http://127.0.0.1:{PORT}/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
                for song in songs:
                    place = {k: v for k, v in places[song].items() if k not in ("tall", "focus", "card")}
                    if shape == "tall":
                        place |= {"turn": 0.7, **places[song].get("tall", {})}
                    made = chrome.evaluate(PAINT % json.dumps({"place": place, "template": template, "w": w, "h": h}))
                    weight = saved(Image.open(BytesIO(base64.b64decode(made.split(",")[1]))).convert("RGB"), stories / "media" / song, shape)
                    print(f"{song} {shape}: {weight // 1024} KB", flush=True)
                chrome.close()
                chrome = None
        finally:
            if chrome:
                chrome.close()
            server.terminate()


if __name__ == "__main__":
    main()
