"""Sung in the singer's own key (docs/kite-game-plan.md, "The words"), against the mock: the words are made while the first note is hummed, and the song moves to that note's key only at lift-off.
So a note is hummed that takes one song a fourth down and another a third up, and as each long note settles the word as painted, its ring and the plane as drawn are at one height. The
same with another part, after the phone is turned, and flown again by a voice an octave lower. Every other flight here is sung near the written key, where words left in the old one passed (2026-12-24).
"""
import sys
from pathlib import Path
from statistics import median

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, HUSH, PHASE, ROOT, SING, TONE, fly_again, lift_off  # noqa: E402
from kite_watch import FIND  # noqa: E402

NEAR = 7  # px: a word, its ring and the plane, one height
# Everything is read from one drawn frame, however late that frame is: the page itself looks after each one it draws, and keeps what it saw of each note while it's held and the plane has come to
# rest. The plane and the ring held are as drawn. The word is what's painted just right of the ring: the one being sung, or its line for holding. All are middles, px down the page.
# In its last tenth of a second a word goes hair by hair (flight-words.js, `mask`), so it's in up to three strips with bare gaps of a few px between them: they're read as the one word they are.
# Its top strip alone is 11 px over its middle, and passed for the word when most frames fell there (2026-12-28).
LOOKS = """(() => { const looks = window.looks = {}; const mine = window.looking = {}; let held = null, since = 0, was = null;
    const middle = ({ top, bottom }) => ((top + bottom) / 2) * innerHeight;
    const word = ({ right }) => { const canvas = document.querySelector('[data-kite-words] canvas'), page = canvas.getBoundingClientRect(), k = canvas.width / page.width;
        const { data, width, height } = canvas.getContext('2d').getImageData(Math.round((right * innerWidth + 14) * k), 0, Math.round((innerWidth < 700 ? 40 : 90) * k), canvas.height);
        const runs = []; let run = null; for (let y = 0; y <= height; y += 1) { let much = 0, from = width; if (y < height) for (let x = 0; x < width; x += 1) if (data[(y * width + x) * 4 + 3] > 110) { much += 1; from = Math.min(from, x); }
            if (much >= 4 * k) run = { top: run?.top ?? y, foot: y, from: Math.min(run?.from ?? width, from) }; else { if (run) runs.push(run); run = null; } }
        const left = Math.min(...runs.map(({ from }) => from)); // the next word comes further right
        const all = runs.filter(({ from }) => from - left < 2 * k).reduce((all, one) => (!all ? one : one.top - all.foot < 6 * k ? { ...all, foot: one.foot } : all), null);
        return all && (all.top + all.foot) / 2 / k + page.top; };
    requestAnimationFrame(function look() { if (window.looking !== mine) return; requestAnimationFrame(look);
        const seen = game.sight(); if (!seen?.held) { held = null; return; }
        const plane = middle(seen.plane), { beat, midi, lit, seconds } = seen.held;
        if (held !== beat) [held, since, was] = [beat, performance.now(), null];
        const rests = was !== null && Math.abs(plane - was) < 0.7; was = plane;
        if (!rests || seconds < 0.4 || performance.now() - since < 600) return;
        const at = word(seen.plane); if (at !== null) (looks[beat] ??= []).push({ word: at, ring: middle(seen.held), plane, midi, lit }); }); })()"""


def hum(hz):
    return TONE.replace("293.66", str(hz))


def fly(f, says, most=3):
    """The next `most` notes held long enough to come to rest on, each in the frames it was looked at in, whenever they come."""
    f.js(FIND)
    midis = {beat: midi for beat, length, midi, *_ in f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)")}
    f.js(LOOKS)
    f.wait(f"Object.values(looks).filter((seen) => seen.length > 2).length >= {most} || {PHASE} === 'done'", timeout=80, what=f"{says}: {most} notes held")
    looks = {float(beat): seen for beat, seen in f.js("(() => { window.looking = null; return looks; })()").items() if len(seen) > 2}
    assert len(looks) >= most, f"{says}: only {len(looks)} notes were held long enough to look at"
    for beat, seen in sorted(looks.items()):
        midi = midis[beat]
        # The middle of its frames: the last of a word may be read a little off.
        word, ring, plane, held = (median(one[key] for one in seen) for key in ("word", "ring", "plane", "midi"))
        lit = max(one["lit"] for one in seen)
        print(f"  {f.size}, {says}: beat {beat:g}, note {midi}, {len(seen)} frames: word {word:.0f}, ring {ring:.0f}, plane {plane:.0f}, lit {lit:.2f}")
        assert abs(word - plane) <= NEAR and abs(ring - plane) <= NEAR, f"{says}, beat {beat:g}: not at one height: word {word:.0f}, ring {ring:.0f}, plane {plane:.0f}"
        assert abs(held - midi) < 0.2 and lit > 0.6, f"{says}, beat {beat:g}: sung in tune, the ring held isn't lit at its note {midi}: {held}, {lit:.2f}"
    return midis[min(midis)]


def opens(f, song, tone, more=""):
    f.go(f"/fly-the-song?song={song}&land=77{more}", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    written = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)[0][2]")
    lift_off(f, tone=hum(tone))
    f.js(SING)
    return written


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    # Down: a child's A, and the song goes a fourth under where it's written.
    written = opens(f, "amazing-grace", 440.0)
    first = fly(f, "moved down")
    assert written - first >= 3, f"it wasn't moved down: {written} to {first}"
    f.shot("down")
    # Another part of it, for a low voice.
    opens(f, "amazing-grace", 174.61, "&part=alto")
    fly(f, "the alto, moved down", 2)
    # Up, and the phone turned in the middle of it.
    written = opens(f, "twinkle-twinkle-little-star", 329.63)
    first = fly(f, "moved up", 2)
    assert first - written >= 3, f"it wasn't moved up: {written} to {first}"
    f.shot("up")
    if f.size == "phone":
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 844, "height": 390, "deviceScaleFactor": 1, "mobile": True})
        fly(f, "the phone turned", 2)
        f.shot("turned")
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 1, "mobile": True})
    # Again, by a voice an octave lower: the take's key stays and so does the picture, and the first ring is theirs as they sing it.
    f.wait(f"{PHASE} === 'done'", timeout=80, what="the end of the song")
    # The card whole (small, while the rings are counted, nobody can press it) and the take kept: that's what's offered to sing over.
    f.wait("document.querySelector('[data-kite-end]') && document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=30, what="the end card, and the take kept")
    f.run(f"window.startWas = {ROOT}.dataset.kiteStart")
    fly_again(f)
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="another flight")
    f.run(hum(155.56))
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0 && {ROOT}.dataset.kiteStart !== window.startWas", timeout=20, what="flying")
    f.run(HUSH)
    f.js(SING.replace("hz(midi)", "hz(midi - 12)"))
    again = fly(f, "again, by a lower voice", 2)
    assert again == first, f"the picture moved with their octave: {first} to {again}"
    f.shot("again")


run("kite_key", journey)
