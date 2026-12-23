"""The birds of Fly the Song (js/flight-birds.js; Hillel, 2026-12-22: "lets also use the birdsong as sound effects in the game"), and that the
singer and the microphone come first. On a speaker nothing at all sounds while the game waits for a note, and no bird is put on the audio
clock before the song is over; then the dawn chorus is heard there too, and flying again silences it at once. On headphones one sings as the
plane waits on the grass and stops when a voice is heard; in a song with long rests they sing in the rests, never at a note. Watched again,
the same; with the page away, or paused, silence. With Settings' sounds off there are none.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, HUSH, PHASE, ROOT, SING, TONE, fly_again  # noqa: E402
from kite_songs import LIBRARY  # noqa: E402
from kite_watch import TAP, WATCH  # noqa: E402

RESTS = "panis-angelicus"  # two bars sung, and a rest of 2 seconds
SPEAKER = "(await import('/js/audio.js')).chooseRoute('speakers'); sessionStorage.setItem('stackapella.headphones', '1')"
# Every sound put on a clock, with the game's phase as it was, and when it's stopped.
SPY = r"""(() => { window.put = []; const { start } = AudioBufferSourceNode.prototype; const { stop } = AudioScheduledSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (at = 0, ...rest) { put.push({ source: this, at, phase: document.querySelector('[data-kite]')?.dataset.kite, seconds: this.buffer?.duration }); return start.call(this, at, ...rest); };
    AudioScheduledSourceNode.prototype.stop = function (at = 0) { const mine = put.find((one) => one.source === this); if (mine) mine.stopped = at; return stop.call(this, at); }; })()"""
BIRDS = r"""await (async () => { const { hatch } = await import('/js/flight-birds.js'); const { engine } = await import('/js/audio.js'); const clips = [...(await hatch(engine.ctx))];
    return put.map(({ source, at, phase, seconds, stopped }) => ({ clip: clips.find(([, buffer]) => buffer === source.buffer)?.[0], at, phase, seconds, stopped: stopped ?? null, now: engine.ctx.currentTime })).filter(({ clip }) => clip); })()"""
LOUD = "Math.max(...heardNow().samples.slice(-SAMPLES).map(Math.abs))"


def loud(f, seconds=0.25):
    return f.js(LOUD.replace("SAMPLES", str(int(48000 * seconds))))


def pause(f, seconds):
    f.run(f"await new Promise((r) => setTimeout(r, {int(seconds * 1000)}))")


def begin(f, address, route):
    f.go(address, f"{PHASE} === 'ready'")
    f.run(route)
    f.run("await (await import('/js/flight-birds.js')).hatch(new OfflineAudioContext(1, 1, 48000)); put.length = 0; (document.querySelector('[data-kite-over]') ? document.querySelector('[data-kite-alone]') : document.querySelector('[data-kite-start-button]')).click()")  # there from the first moment, as after a first flight; and on their own, where singing over the last one is offered
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the first moment")


def sing(f):
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what="off")
    f.run(HUSH)
    f.js(SING)


def journey(f):
    for source in (FAKE_MIC, TAP, SPY):
        f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": source})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")

    library = {RESTS: json.loads((LIBRARY / f"{RESTS}.json").read_text(encoding="utf-8"))}
    f.run(f"sessionStorage.setItem('stackapella.mockLibrary', {json.dumps(json.dumps(library))})")

    # A speaker: silence for as long as the game listens.
    begin(f, "/fly-the-song?song=amazing-grace&land=77", SPEAKER)
    for _ in range(6):
        pause(f, 0.6)
        assert f.js(PHASE) == "tone" and f.js("window.heardNow ? (() => { try { return Math.max(...heardNow().samples.map(Math.abs)); } catch { return 0; } })() : 0") == 0, "a sound while it waits for a note"
    sing(f)
    f.wait(f"{PHASE} === 'done'", timeout=80, what="the end of the song")
    ended = f.js("(await import('/js/audio.js')).engine.ctx.currentTime")
    birds = f.js(BIRDS)
    assert birds and all(bird["phase"] != "tone" and bird["at"] > ended + 5 for bird in birds), f"on a speaker, only after the song (over at {ended}): {birds}"
    assert "t" in f.js(f"{ROOT}.dataset.kiteRingStates"), "and it was sung"
    print(f"  {f.size}: a speaker: the dawn {[(b['clip'], round(b['at'] - ended, 1)) for b in birds]}")
    pause(f, 10.6)
    assert loud(f, 0.6) > 0.002, "the blackbird, on a speaker"
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=30, what="Watch and listen")

    # Watched: the one in the run-up, on its moment; the page away, silence.
    f.run("put.length = 0; document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing'", timeout=40, what="the flight again")
    pause(f, 1)
    seen = f.js(BIRDS)
    assert [bird["phase"] for bird in seen] == ["watching"], f"watched, the land's own bird: {seen}"
    f.press("Escape")
    f.wait(f"{PHASE} === 'done'", what="closed")

    # Again on a speaker, in the middle of nothing: not a sound as it listens.
    fly_again(f)
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="another flight")
    pause(f, 0.8)
    assert loud(f, 0.6) == 0, "a sound left over as it listens"

    # Headphones: on the grass, until a voice is heard.
    begin(f, "/fly-the-song?song=amazing-grace&land=77", HEADPHONES)
    f.wait("window.put.length > 0", timeout=6, what="a bird on the grass")
    f.wait(LOUD.replace("SAMPLES", "4000") + " > 0.0005", timeout=6, what="and it's heard")
    f.run(TONE)
    pause(f, 0.45)
    assert f.js(PHASE) == "tone" and loud(f, 0.1) == 0, "a bird over the note being found"
    f.run(HUSH)

    # A song with rests of 2 seconds: in them, and never at a note.
    begin(f, f"/fly-the-song?song={RESTS}&land=77", HEADPHONES)
    sing(f)
    f.run("put.length = 0")
    f.wait(f"window.fakeSinger.c.currentTime - Number({ROOT}.dataset.kiteStart) > 41", timeout=70, what="two rests and more")
    rests = f.js(BIRDS)
    start, spb = f.js(f"[Number({ROOT}.dataset.kiteStart), Number({ROOT}.dataset.kiteSpb)]")
    notes = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)")
    assert rests, "a bird in a rest"
    for bird in rests:
        at, over = bird["at"] - start, bird["at"] - start + bird["seconds"]
        assert bird["stopped"] is None, f"cut short in a rest nobody sang in: {bird}"
        assert all(over < beat * spb - 0.3 or at > (beat + length) * spb + 0.3 for beat, length, *_ in notes), f"{bird['clip']} from {at:.2f} to {over:.2f} is at a note"
    # The wind of a long note comes in from silence: it used to start at full volume (2026-12-22).
    f.wait(f"!!{ROOT}.dataset.kiteBoost", timeout=40, what="a long note's wind")
    pause(f, 0.3)
    assert loud(f, 0.6) < 0.3, f"a blast of wind: {loud(f, 0.6)}"
    print(f"  {f.size}: in the rests {[(b['clip'], round(b['at'] - start, 1)) for b in rests]}")

    # The sounds off in Settings: none.
    f.run("(await import('/js/stores/prefs.js')).prefs.sounds = false")
    f.wait("JSON.parse(localStorage.getItem('stackapella.singPrefs') ?? '{}').sounds === false", what="kept")
    begin(f, "/fly-the-song?song=amazing-grace&land=77", HEADPHONES)
    pause(f, 3)
    assert f.js(BIRDS) == [], "a bird with the sounds off"


if __name__ == "__main__":
    run("kite_birds", journey, sizes=("phone",))
