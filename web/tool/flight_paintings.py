"""The paintings a shared flight's page and card show (docs/fly-replay-plan.md, step 2; App\\Support\\Sharing\\FlightPainting): one of
each of the game's worlds, the plane on its way with a few rings caught, painted by the game itself, wide (1200 x 630) and tall
(720 x 1280). No words and nobody's flight. Run it again when a world's look changes, from /web with the page served:

    php -S 127.0.0.1:8528 tool/serve.php &    # stop it by its own id
    PORT=8528 python3 -I tool/flight_paintings.py [world ...]

They go to icons/og/fly/worlds/, as JPEGs.

    PORT=8528 python3 -I tool/flight_paintings.py --moments [comet ...]

paints the rare moments and legends instead, for the card of a flight that had one (docs/fly-worlds-plan.md, "Sharing a moment"): each at its best, wide only, in up to
three countries (FlightPainting::PAINTED_IN: the valley, snow, and a river with nothing built), those where it can be, and at sea only one that's seen nowhere else. They go to icons/og/fly/moments/.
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
SIZES = {"": (1200, 630, 110), "-tall": (720, 1280, 130)}  # and the most each may weigh, in KB: the grain of the paper is what weighs
# Each world's own flight and beat, picked by eye in both shapes, so painting them again gives the same pictures. LAND and AT try another.
PICKS = {
    "valley": (7, 17), "starlit": (9, 33), "harvest": (7, 31), "winter": (11, 17), "river": (7, 17), "hills": (7, 17), "sea": (7, 31), "evening": (2, 17),
    "highlands": (9, 26), "mountains": (9, 14), "prairie": (7, 17), "spring": (11, 13), "blossom": (7, 26), "fair": (7, 23), "town": (2, 17),
}
MOMENTS_OUT = WEB / "icons" / "og" / "fly" / "moments"
LANDS = ["valley", "winter", "river"]  # and the sea, for one that is only seen there
PICKED = {  # the first flight to try, where the first that has it isn't the picture for it
    "eclipse-river": 853, "greatsun-valley": 97, "starwhale-valley": 803, "mistwhale-valley": 8595, "mistwhale-river": 8595, "mistwhale-winter": 8595, "stag-valley": 3812,
    "comet-valley": 7536, "comet-river": 3582, "comet-winter": 3582, "kite-valley": 77, "greatsun-winter": 819,  # turned the other way round: the title would lie on them
}
CUTS = {  # `[left, top]`, where the picture is cut from the larger sheet, chosen by eye
    "balloon-valley": [0, 40], "companion-valley": [60, 60], "companion-winter": [60, 60], "dawnballoons-valley": [0, 200], "kite-valley": [0, 0], "owl-valley": [200, 340], "owl-river": [200, 340],
    "owl-winter": [200, 340], "skyful-valley": [0, 0], "skyful-winter": [0, 0], "stag-winter": [330, 340], "stag-valley": [200, 200], "mistwhale-valley": [340, 0], "mistwhale-winter": [340, 0], "mistwhale-river": [340, 0],
    "paperboats-valley": [120, 320], "fox-river": [200, 340], "fox-winter": [150, 320],
    "watermoon-river": [0, 260],
}
LEFT_OUT = ["meteors-valley", "stormtower-valley", "stormtower-river", "swans-winter"]  # they say little standing still: the link shows the world's own painting
MOMENTS = "import('/js/flight-world/wonders/moments.js').then((m) => Object.entries(m.MOMENTS).filter(([, { tier }]) => tier !== 'often').map(([name]) => name))"
# A song three times as long as Amazing Grace, so every one has room; the first flight that has it, flown to its best and, for one at the sunrise, past the fireworks.
MOMENT = r"""(async ({ name, world, width, height, most, from, cut }) => {
    const [{ watercolorSceneSoon, putAway }, { courseFrom, flight, midiAt, noteAt, step }, { bestOf, flightWith, MOMENTS }, { READ, RISE }, { frameOf }] = await Promise.all([import('/js/kite-watercolor.js'), import('/js/kite-game.js'), import('/js/flight-world/wonders/moments.js'), import('/js/flight-victory.js'), import('/js/flight-frame.js')]);
    const template = await (await fetch('/templates/amazing-grace.json')).json();
    const course = courseFrom({ ...template, tempo: (template.tempo ?? 80) / 2 }, {});
    const land = flightWith(name, course, { world, ...(from === null ? {} : { from }), most: 20000 });
    if (land === null) return null;
    const best = bestOf(world, course, land);
    // Painted on a larger sheet, and cut from it so the moment is where the card's words aren't.
    const [roomWide, roomHigh] = [Math.round(width * 1.3), Math.round(height * 1.6)];
    const canvas = Object.assign(document.createElement('canvas'), { style: `position:fixed;inset:0;width:${roomWide}px;height:${roomHigh}px` });
    document.body.replaceChildren(canvas);
    frameOf(course).lines = null; // as PAINT's
    const state = flight(course, {});
    const scene = await watercolorSceneSoon(canvas, course, { world, flight: land, sunrise: true, phone: false, grid: { shown: false } });
    const dt = 1 / 30;
    for (let beat = -2; beat < best.beat || (best.seconds && !state.done); beat += dt / course.secondsPerBeat) {
        const i = noteAt(course, beat); const note = course.notes[Math.max(0, i)];
        step(state, course, { beat, midi: beat < 0 ? null : midiAt(note, beat), dt });
        state.events.length = 0;
        scene.update(state, Math.min(beat, course.beats + 1), dt);
    }
    if (best.seconds) {
        scene.finish(state);
        for (let at = 0; at < RISE + READ + best.seconds; at += dt) scene.update(state, course.beats + 1, dt);
    }
    scene.render();
    // On the card the title stands at the top left and the rings are written along the middle. The plane flies in the middle of the sheet, so cut from the sheet's left edge
    // it and what it meets are to the right of the words; a moment in the sky from the top, one on the land from lower down.
    const [left, top] = cut ?? [0, MOMENTS[name].stage === 'sky' ? 0 : 200];
    const page = Object.assign(document.createElement('canvas'), { width, height });
    const [sx, sy] = [canvas.width / roomWide, canvas.height / roomHigh];
    page.getContext('2d').drawImage(canvas, left * sx, top * sy, width * sx, height * sy, 0, 0, width, height);
    let url;
    for (let quality = 0.84; quality > 0.4; quality -= 0.06) if ((url = page.toDataURL('image/jpeg', quality)).length * 0.75 < most * 1024) break;
    scene.dispose(); putAway(canvas);
    return { url, land };
})(%s)"""
WORLDS = "import('/js/flight-world/worlds.js').then((m) => Object.keys(m.WORLDS))"
PAINT = r"""(async ({ world, width, height, most, at, land }) => {
    const [{ watercolorScene, putAway }, { courseFrom, flight, midiAt, noteAt, step }, { frameOf }] = await Promise.all([import('/js/kite-watercolor.js'), import('/js/kite-game.js'), import('/js/flight-frame.js')]);
    const template = await (await fetch('/templates/amazing-grace.json')).json();
    const canvas = Object.assign(document.createElement('canvas'), { style: `position:fixed;inset:0;width:${width}px;height:${height}px` });
    document.body.replaceChildren(canvas);
    const course = courseFrom(template, {}); const state = flight(course, {});
    frameOf(course).lines = null; // framed by the tune alone: with room for the staff, the plane on a wide card is a speck
    const keep = (made) => { if (made.isMaterial) made.visible = false; return made; }; // no staff, no clef and no notes to come
    const scene = watercolorScene(canvas, course, { world, flight: land, sunrise: true, phone: false, grid: { keep } });
    const dt = 1 / 60;
    for (let beat = -2; beat < at; beat += dt / course.secondsPerBeat) {
        const i = noteAt(course, beat); const note = course.notes[Math.max(0, i)];
        step(state, course, { beat, midi: beat < 0 ? null : midiAt(note, beat), dt });
        state.events.length = 0;
        scene.update(state, beat, dt);
    }
    scene.render();
    let url;
    for (let quality = 0.84; quality > 0.4; quality -= 0.06) if ((url = canvas.toDataURL('image/jpeg', quality)).length * 0.75 < most * 1024) break;
    scene.dispose(); putAway(canvas);
    return url;
})(%s)"""


def moments(names):
    base = f"http://127.0.0.1:{os.environ.get('PORT', '8528')}"
    MOMENTS_OUT.mkdir(parents=True, exist_ok=True)
    width, height, most = SIZES[""]
    chrome = Chrome(None, round(width * 1.3), round(height * 1.6), False)
    try:
        chrome.goto(base + "/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
        for name in names or chrome.evaluate(MOMENTS):
            found = False
            for world in [*LANDS, "sea"]:
                if world == "sea" and found:
                    continue  # its songs have the river's
                file = f"{name}-{world}.jpg"
                if f"{name}-{world}" in LEFT_OUT:
                    continue
                made = chrome.evaluate(MOMENT % json.dumps(dict(name=name, world=world, width=width, height=height, most=most) | {"from": PICKED.get(f"{name}-{world}"), "cut": CUTS.get(f"{name}-{world}")}))
                if made is None:
                    print(f"{name}: not in {world}")
                    continue
                picture = base64.b64decode(made["url"].split(",")[1])
                (MOMENTS_OUT / file).write_bytes(picture)
                found = True
                print(f"{file} {len(picture) // 1024} KB, flight {made['land']}", flush=True)
    finally:
        chrome.close()


def main():
    if "--moments" in sys.argv[1:]:
        return moments([name for name in sys.argv[1:] if name != "--moments"])
    base = f"http://127.0.0.1:{os.environ.get('PORT', '8528')}"
    OUT.mkdir(parents=True, exist_ok=True)
    worlds = sys.argv[1:]
    for suffix, (width, height, most) in SIZES.items():
        chrome = Chrome(None, width, height, False)
        try:
            chrome.goto(base + "/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
            for world in worlds or chrome.evaluate(WORLDS):
                land, at = PICKS.get(world, (26, 17))
                options = dict(world=world, width=width, height=height, most=most, at=float(os.environ.get("AT", at)), land=int(os.environ.get("LAND", land)))
                picture = base64.b64decode(chrome.evaluate(PAINT % json.dumps(options)).split(",")[1])
                (OUT / f"{world}{suffix}.jpg").write_bytes(picture)
                print(f"{world}{suffix}.jpg {len(picture) // 1024} KB")
        finally:
            chrome.close()


if __name__ == "__main__":
    main()
