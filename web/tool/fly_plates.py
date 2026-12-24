"""The game's scenery with nothing of the flight in it: no plane, ring, ribbon, staff or notes. Backgrounds for the pictures shown when a link is
shared (server/tool/link_cards.py), one river at five places and hours, painted by the game itself over Twinkle's starlit village (flight 2):

    python3 -I web/tool/fly_plates.py [name ...]

They go to server/tool/fly/plates/, as JPEGs. Run it again when the world's look changes, then link_cards.py papers and ready. It serves /web itself
on PORT (8718), and needs Google Chrome and Pillow. The song file is the content repo's (server/tool/content.sh link).
"""
import base64
import json
import os
import subprocess
import sys
from io import BytesIO
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cdp import Chrome  # noqa: E402

WEB = Path(__file__).resolve().parents[1]
OUT = WEB.parent / "server" / "tool" / "fly" / "plates"
FLIGHT = 2
# Each plate: the sheet's size, how far through the song it is, and the hour of the day there where it isn't the song's own (0 to 1, noon to night).
PLATES = {
    "morning": ((1600, 700), 0.05, None), "golden": ((1600, 700), 0.3, None), "night": ((1600, 700), 0.86, None),
    "lake-sunset": ((1920, 860), 0.93, 0.62), "lake-night": ((1920, 860), 0.93, None),
}
NOT_SCENERY = [5, 6, 6.5, 6.6, 7]  # the drawing orders of the rings, the staff, the notes, the way ahead, and the plane with its ribbon (web/js/kite-watercolor.js, flight-*.js)
PAINT = r"""(async ({ song, flight: land, at, hour, hidden }) => {
    const T = await import('three');
    let root = null;
    const add = T.Object3D.prototype.add;
    T.Object3D.prototype.add = function (...o) { if (this.isScene) root = this; return add.apply(this, o); };
    const [{ watercolorScene, putAway }, { courseFrom, flight, step, WINDS }, { worldsOf }] = await Promise.all([import('/js/kite-watercolor.js'), import('/js/kite-game.js'), import('/js/flight-world/worlds.js')]);
    const canvas = Object.assign(document.createElement('canvas'), { style: 'position:fixed;inset:0;width:100vw;height:100vh;display:block' });
    document.documentElement.style.overflow = 'hidden';
    document.body.style.margin = '0';
    document.body.replaceChildren(canvas);
    const course = courseFrom(song, { shift: 0, tolerance: WINDS.breezy, harmony: false });
    const scene = watercolorScene(canvas, course, { phone: false, touch: false, sunrise: true, flight: land });
    scene.tier(0);
    const state = flight(course);
    const dt = 1 / 60;
    for (let i = 0; i < 30; i++) scene.rest(1 / 30, { progress: Math.min(1, i / 20), voiced: true });
    let t = -course.countIn * course.secondsPerBeat;
    while (t / course.secondsPerBeat < at * course.beats) {
        t += dt;
        const beat = t / course.secondsPerBeat;
        const note = course.notes.find((n) => beat >= n.beat && beat < n.beat + n.length * 0.92);
        step(state, course, { beat, midi: beat < 0 || !note ? null : note.midi, dt });
        state.events.length = 0;
        scene.update(state, beat, dt);
    }
    if (hour !== null) {
        const { hours } = worldsOf(land).starlit;
        const own = [...hours];
        hours.splice(0, hours.length, [0, hour], [1, hour]);
        for (let i = 0; i < 40; i++) scene.update(state, t / course.secondsPerBeat, dt);
        hours.splice(0, hours.length, ...own);
    }
    root.traverse((o) => { if (hidden.includes(o.renderOrder) && (o.isMesh || o.isPoints || o.isLine)) o.visible = false; });
    scene.render();
    const url = canvas.toDataURL('image/png');
    T.Object3D.prototype.add = add;
    scene.dispose();
    putAway(canvas);
    return url;
})(%s)"""


def main():
    names = sys.argv[1:] or list(PLATES)
    if set(names) - set(PLATES):
        sys.exit(f"the plates are {', '.join(PLATES)}")
    song = json.loads((WEB / "templates" / "twinkle-twinkle-little-star.json").read_text(encoding="utf-8"))
    port = os.environ.get("PORT", "8718")
    OUT.mkdir(parents=True, exist_ok=True)
    server = subprocess.Popen(["php", "-S", f"127.0.0.1:{port}", "-t", str(WEB), str(WEB / "tool" / "serve.php")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=WEB)
    try:
        for name in names:
            (width, height), at, hour = PLATES[name]
            chrome = Chrome(None, width, height, False)
            try:
                chrome.goto(f"http://127.0.0.1:{port}/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
                picture = chrome.evaluate(PAINT % json.dumps(dict(song=song, flight=FLIGHT, at=at, hour=hour, hidden=NOT_SCENERY)))
                Image.open(BytesIO(base64.b64decode(picture.split(",")[1]))).convert("RGB").save(OUT / f"{name}.jpg", quality=88, subsampling=0, optimize=True, progressive=True)
                print(f"{name}.jpg {(OUT / f'{name}.jpg').stat().st_size // 1024} KB", flush=True)
            finally:
                chrome.close()
    finally:
        server.terminate()
        server.wait()


if __name__ == "__main__":
    main()
