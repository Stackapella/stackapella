"""The paintings a shared flight's page and card show (docs/fly-replay-plan.md, step 2; App\\Support\\Sharing\\FlightPainting): one of
each of the game's worlds, the plane on its way with a few rings caught, painted by the game itself, wide (1200 x 630) and tall
(720 x 1280). No words and nobody's flight. Run it again when a world's look changes, from /web with the page served:

    php -S 127.0.0.1:8528 tool/serve.php &    # stop it by its own id
    PORT=8528 python3 -I tool/flight_paintings.py [world ...]

They go to icons/og/fly/worlds/, as JPEGs.
"""
import base64
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cdp import Chrome  # noqa: E402

WEB = Path(__file__).resolve().parents[1]
OUT = WEB / "icons" / "og" / "fly" / "worlds"
SIZES = {"": (1200, 630, 0.84), "-tall": (720, 1280, 0.8)}
AT = float(os.environ.get("AT", "17"))  # the beat painted: golden hour in most worlds
LAND = int(os.environ.get("LAND", "26"))
WORLDS = "import('/js/flight-world/worlds.js').then((m) => Object.keys(m.WORLDS))"
PAINT = r"""(async ({ world, width, height, quality, at, land }) => {
    const [{ watercolorScene, putAway }, { courseFrom, flight, midiAt, noteAt, step }] = await Promise.all([import('/js/kite-watercolor.js'), import('/js/kite-game.js')]);
    const template = await (await fetch('/templates/amazing-grace.json')).json();
    const canvas = Object.assign(document.createElement('canvas'), { style: `position:fixed;inset:0;width:${width}px;height:${height}px` });
    document.body.replaceChildren(canvas);
    const course = courseFrom(template, {}); const state = flight(course, {});
    const scene = watercolorScene(canvas, course, { world, flight: land, sunrise: true, phone: false });
    const dt = 1 / 60;
    for (let beat = -2; beat < at; beat += dt / course.secondsPerBeat) {
        const i = noteAt(course, beat); const note = course.notes[Math.max(0, i)];
        step(state, course, { beat, midi: beat < 0 ? null : midiAt(note, beat), dt });
        state.events.length = 0;
        scene.update(state, beat, dt);
    }
    scene.render();
    const url = canvas.toDataURL('image/jpeg', quality);
    scene.dispose(); putAway(canvas);
    return url;
})(%s)"""


def main():
    base = f"http://127.0.0.1:{os.environ.get('PORT', '8528')}"
    OUT.mkdir(parents=True, exist_ok=True)
    worlds = sys.argv[1:]
    for suffix, (width, height, quality) in SIZES.items():
        chrome = Chrome(None, width, height, False)
        try:
            chrome.goto(base + "/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
            for world in worlds or chrome.evaluate(WORLDS):
                options = dict(world=world, width=width, height=height, quality=quality, at=AT, land=LAND)
                picture = base64.b64decode(chrome.evaluate(PAINT % json.dumps(options)).split(",")[1])
                (OUT / f"{world}{suffix}.jpg").write_bytes(picture)
                print(f"{world}{suffix}.jpg {len(picture) // 1024} KB")
        finally:
            chrome.close()


if __name__ == "__main__":
    main()
