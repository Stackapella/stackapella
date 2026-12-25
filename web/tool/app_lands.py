"""The countries the painted app shows on its paper, with nothing of the game in them (Hillel, 2026-12-25: "the plane should only be used in the game"):
no plane, ribbon, ring, staff or note. Fly the Song paints them itself, each a flight stopped at a moment picked by eye, and app_pictures.py cuts them:

    python3 -I web/tool/app_lands.py FOLDER [name ...]     # as PNGs, for app_pictures.py's 'lands' folder; run it again when the world's look changes

A song's page shows the song's own watercolor (js/song-painting.js), and its country only where that can't be had; Sign in stands on the meadow. It serves /web
itself on PORT (8719), and needs Google Chrome.
"""
import base64
import json
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cdp import Chrome  # noqa: E402

WEB = Path(__file__).resolve().parents[1]
CARD = (1200, 630)
# Each picture: the sheet's size, its world, the flight and the beat of Amazing Grace it is stopped at (the countries' as tool/flight_paintings.py picked them).
PICTURES = {
    "valley": (CARD, "valley", 7, 15.15), "starlit": (CARD, "starlit", 9, 33), "harvest": (CARD, "harvest", 7, 31), "winter": (CARD, "winter", 11, 15.15), "river": (CARD, "river", 7, 15.15),
    "hills": (CARD, "hills", 7, 15.15), "sea": (CARD, "sea", 7, 31), "evening": (CARD, "evening", 2, 15.15), "highlands": (CARD, "highlands", 9, 23.9), "mountains": (CARD, "mountains", 9, 14),
    "prairie": (CARD, "prairie", 7, 24), "spring": (CARD, "spring", 11, 13), "blossom": (CARD, "blossom", 7, 26), "fair": (CARD, "fair", 7, 23), "town": (CARD, "town", 2, 15.15),
    "meadow": ((1440, 900), "valley", 7, 8), "next": ((1440, 900), "valley", 7, 20),  # Sign in's page, and the lesson that's up next
}
# The drawing orders of the rings, the staff, the notes, the way ahead, the plane with its ribbon and the rings worn on it, and what's in the air after a catch (js/kite-watercolor.js, js/flight-*.js).
NOT_SCENERY = [5, 6, 6.4, 6.5, 6.6, 6.9, 7, 7.1, 8, 9]
PAINT = r"""(async ({ world, width, height, at, land, hidden }) => {
    const T = await import('three');
    let root = null;
    const { add } = T.Object3D.prototype;
    T.Object3D.prototype.add = function (...o) { if (this.isScene) root = this; return add.apply(this, o); };
    const [{ watercolorScene, putAway }, { courseFrom, flight, midiAt, noteAt, step }, { frameOf }] = await Promise.all([import('/js/kite-watercolor.js'), import('/js/kite-game.js'), import('/js/flight-frame.js')]);
    const template = await (await fetch('/templates/amazing-grace.json')).json();
    const canvas = Object.assign(document.createElement('canvas'), { style: `position:fixed;inset:0;width:${width}px;height:${height}px` });
    document.body.replaceChildren(canvas);
    const course = courseFrom(template, {});
    const state = flight(course, {});
    frameOf(course).lines = null; // framed by the tune alone, as a shared flight's picture
    const scene = watercolorScene(canvas, course, { world, flight: land, sunrise: true, phone: false, grid: { shown: false } });
    const dt = 1 / 60;
    for (let beat = -2; beat < at; beat += dt / course.secondsPerBeat) {
        const note = course.notes[Math.max(0, noteAt(course, beat))];
        step(state, course, { beat, midi: beat < 0 ? null : midiAt(note, beat), dt });
        state.events.length = 0;
        scene.update(state, beat, dt);
    }
    root.traverse((o) => {
        if (hidden.includes(o.renderOrder) && (o.isMesh || o.isPoints || o.isLine)) o.visible = false;
        for (const m of [o.material].flat()) m?.uniforms?.uPlane?.value.set(0, -1e3, 0); // its shadow, its reflection and its wake go with it (js/flight-world/land.js)
    });
    scene.render();
    const url = canvas.toDataURL('image/png');
    T.Object3D.prototype.add = add;
    scene.dispose();
    putAway(canvas);
    return url;
})(%s)"""


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    out, names = Path(sys.argv[1]), sys.argv[2:] or list(PICTURES)
    if set(names) - set(PICTURES):
        sys.exit(f"the pictures are {', '.join(PICTURES)}")
    port = os.environ.get("PORT", "8719")
    out.mkdir(parents=True, exist_ok=True)
    server = subprocess.Popen(["php", "-S", f"127.0.0.1:{port}", "-t", str(WEB), str(WEB / "tool" / "serve.php")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=WEB)
    try:
        for name in names:
            (width, height), world, land, at = PICTURES[name]
            chrome = Chrome(None, width, height, False)
            try:
                chrome.goto(f"http://127.0.0.1:{port}/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
                picture = chrome.evaluate(PAINT % json.dumps(dict(world=world, width=width, height=height, at=at, land=land, hidden=NOT_SCENERY)))
                (out / f"{name}.png").write_bytes(base64.b64decode(picture.split(",")[1]))
                print(f"{name}.png", flush=True)
            finally:
                chrome.close()
    finally:
        server.terminate()
        server.wait()


if __name__ == "__main__":
    main()
