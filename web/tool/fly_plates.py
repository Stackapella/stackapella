"""The game's scenery with nothing of the flight in it: no plane, ring, ribbon, staff or notes. Backgrounds for the pictures shown when a link is
shared (server/tool/link_cards.py), one river at five places and hours, painted by the game itself over Twinkle's starlit village (flight 2):

    python3 -I web/tool/fly_plates.py [name ...]

The home's sunrises are the end of a flight instead, when the sun comes up. They go to server/tool/fly/plates/, as JPEGs. Run it again when the world's look changes, then link_cards.py papers and ready. It serves /web itself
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
    # The home's first screen in the afternoon and at sunset (home_pictures.py), each a place the page shows nowhere else.
    "home-afternoon": ((1760, 900), 0.62, 0.4), "home-sunset": ((1760, 900), 0.87, 0.66),
    # and its last painting for who comes at night, when the first is the village: the flowered hills upstream, a window lowered so the moon is under the words.
    "home-late": ((1455, 878), 0.05, 0.95, (0.975, 617, 568)),
}
# The home's morning is the sun just coming up (Hillel, 2026-12-24): another world and flight each, how far its dawn has come (0 to 1), what differs from
# the game's dewy morning, and the window onto it (how near, and where in the sheet the sun stands), so the sun is clear of the words and buttons: right of
# the buttons on a computer, between the headline and the line under it on a phone, over wide misty water.
RISING = {"sky": "cradle", "clouds": -0.3, "late": 1, "mist": 0.22, "rays": 1.3}
DAWNS = {
    "home-sunrise": ((1440, 1129), "valley", 29, 0.78, RISING, (0.85, 1092, 660)),
    "home-sunrise-phone": ((688, 1129), "valley", 3, 0.68, {**RISING, "disc": 2.4, "mist": 0.8, "sea": 1.05, "river": 22, "wide": 60}, (0.8, 336, 466)),
}
AFTER_IT = [3, 8, 9]  # and at a flight's end, what is left in the air
NOT_SCENERY = [5, 6, 6.5, 6.6, 7]  # the drawing orders of the rings, the staff, the notes, the way ahead, and the plane with its ribbon (web/js/kite-watercolor.js, flight-*.js)
DAWN = r"""(async ({ song, world, flight: land, dawn, but, hidden, window: [near, x, y] }) => {
    const T = await import('three');
    let root = null, eye = null, sun = null;
    const { add } = T.Object3D.prototype, { updateProjectionMatrix: lens } = T.PerspectiveCamera.prototype, { project } = T.Vector3.prototype;
    T.Object3D.prototype.add = function (...o) { if (this.isScene) root = this; return add.apply(this, o); };
    T.PerspectiveCamera.prototype.updateProjectionMatrix = function () { eye = this; return lens.call(this); };
    const [{ watercolorScene, putAway }, { courseFrom, flight, step, WINDS }, { MORNINGS }, { lightOf }, { DAWN_SECONDS }] = await Promise.all([
        import('/js/kite-watercolor.js'), import('/js/kite-game.js'), import('/js/flight-world/mornings.js'), import('/js/flight-victory.js'), import('/js/flight-world/index.js')]);
    // The last point the scene projects in a frame is the sun, for its rays (flight-world/index.js).
    T.Vector3.prototype.project = function (camera) { const v = project.call(this, camera); sun = [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; return v; };
    const canvas = Object.assign(document.createElement('canvas'), { style: 'position:fixed;inset:0;width:100vw;height:100vh;display:block' });
    document.documentElement.style.overflow = 'hidden';
    document.body.style.margin = '0';
    document.body.replaceChildren(canvas);
    for (const name in MORNINGS) MORNINGS[name] = { ...MORNINGS.dew, ...but };
    const course = courseFrom(song, { shift: 0, tolerance: WINDS.breezy, harmony: false });
    const scene = watercolorScene(canvas, course, { phone: false, touch: false, sunrise: true, flight: land, world });
    scene.tier(0);
    const state = flight(course);
    const dt = 1 / 30;
    let t = -course.countIn * course.secondsPerBeat;
    while (!state.done && t / course.secondsPerBeat < course.beats + 8) {
        t += dt;
        const beat = t / course.secondsPerBeat;
        const note = course.notes.find((n) => beat >= n.beat && beat < n.beat + n.length * 0.92);
        step(state, course, { beat, midi: beat < 0 || !note ? null : note.midi, dt });
        state.events.length = 0;
        scene.update(state, Math.min(beat, course.beats + 1), dt);
    }
    // The window: the game's own eye, shifted like a view camera's back, so nothing leans. Its inverse too, or the sun's rays start elsewhere than the sun.
    const inverse = eye.projectionMatrixInverse, { copy } = inverse, ahead = [innerWidth / 2, innerHeight / 2];
    inverse.copy = function (m) {
        const f = near * 450 / Math.tan(eye.fov * Math.PI / 360), e = m.elements;
        Object.assign(e, { 0: 2 * f / innerWidth, 1: 0, 4: 0, 5: 2 * f / innerHeight, 8: 1 - 2 * ahead[0] / innerWidth, 9: 2 * ahead[1] / innerHeight - 1 });
        return copy.call(this, m);
    };
    scene.finish(state);
    for (let at = 0; at < lightOf(course, land) + dawn * DAWN_SECONDS; at += dt) scene.update(state, course.beats + 1, dt);
    for (let i = 0; i < 2; i++) {
        ahead[0] += x - sun[0];
        ahead[1] += y - sun[1];
        eye.updateProjectionMatrix();
        scene.update(state, course.beats + 1, 1e-4);
    }
    root.traverse((o) => { if (hidden.includes(o.renderOrder) && (o.isMesh || o.isPoints || o.isLine)) o.visible = false; });
    scene.render();
    const url = canvas.toDataURL('image/png');
    Object.assign(T.Object3D.prototype, { add });
    Object.assign(T.Vector3.prototype, { project });
    T.PerspectiveCamera.prototype.updateProjectionMatrix = lens;
    scene.dispose();
    putAway(canvas);
    return url;
})(%s)"""
PAINT = r"""(async ({ song, flight: land, at, hour, hidden, window: view }) => {
    const T = await import('three');
    let root = null, eye = null;
    const add = T.Object3D.prototype.add, { updateProjectionMatrix: lens } = T.PerspectiveCamera.prototype;
    T.PerspectiveCamera.prototype.updateProjectionMatrix = function () { eye = this; return lens.call(this); };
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
    if (view) {
        const [near, x, y] = view, inverse = eye.projectionMatrixInverse, { copy } = inverse;
        inverse.copy = function (m) {
            const f = near * 450 / Math.tan(eye.fov * Math.PI / 360), e = m.elements;
            Object.assign(e, { 0: 2 * f / innerWidth, 1: 0, 4: 0, 5: 2 * f / innerHeight, 8: 1 - 2 * x / innerWidth, 9: 2 * y / innerHeight - 1 });
            return copy.call(this, m);
        };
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
    T.PerspectiveCamera.prototype.updateProjectionMatrix = lens;
    scene.dispose();
    putAway(canvas);
    return url;
})(%s)"""


def main():
    names = sys.argv[1:] or [*PLATES, *DAWNS]
    if set(names) - {*PLATES, *DAWNS}:
        sys.exit(f"the plates are {', '.join([*PLATES, *DAWNS])}")
    song = json.loads((WEB / "templates" / "twinkle-twinkle-little-star.json").read_text(encoding="utf-8"))
    port = os.environ.get("PORT", "8718")
    OUT.mkdir(parents=True, exist_ok=True)
    server = subprocess.Popen(["php", "-S", f"127.0.0.1:{port}", "-t", str(WEB), str(WEB / "tool" / "serve.php")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=WEB)
    try:
        for name in names:
            if name in DAWNS:
                (width, height), world, land, dawn, but, window = DAWNS[name]
                script = DAWN % json.dumps(dict(song=song, world=world, flight=land, dawn=dawn, but=but, hidden=NOT_SCENERY + AFTER_IT, window=window))
            else:
                (width, height), at, hour, *window = PLATES[name]
                script = PAINT % json.dumps(dict(song=song, flight=FLIGHT, at=at, hour=hour, hidden=NOT_SCENERY, window=window[0] if window else None))
            chrome = Chrome(None, width, height, False)
            try:
                chrome.goto(f"http://127.0.0.1:{port}/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
                picture = chrome.evaluate(script)
                Image.open(BytesIO(base64.b64decode(picture.split(",")[1]))).convert("RGB").save(OUT / f"{name}.jpg", quality=88, subsampling=0, optimize=True, progressive=True)
                print(f"{name}.jpg {(OUT / f'{name}.jpg').stat().st_size // 1024} KB", flush=True)
            finally:
                chrome.close()
    finally:
        server.terminate()
        server.wait()


if __name__ == "__main__":
    main()
