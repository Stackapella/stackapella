"""The song waiting for a new singer on a speaker (the fly_waits switch; js/flight-waits.js), and nobody heard while it does (docs/fly-easy-plan.md, 6): the wait's six
seconds become the pause that says so, one stop and never two; going on begins that line and doesn't wait there again.
For one who sang and then stopped it's an ordinary pause, with every ring they caught and what they sang kept to the end. `?waits=0` and closed rings have no wait.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, PHASE, ROOT, lift_off  # noqa: E402
from kite_birds import SPEAKER  # noqa: E402
from kite_call import ENGINE, MUTE, NO_SOUND, UNMUTE  # noqa: E402
from kite_pause import BEAT, CAUGHT, HELD, SIGN  # noqa: E402
from kite_waits import SINGS  # noqa: E402
from kite_watch import FIND  # noqa: E402

CARD = "document.querySelector('[data-flight-paused]')"
UNHEARD = "document.querySelector('[data-flight-unheard]')"
SONG = "/fly-the-song?song=amazing-grace&land=77"


def fly(f, address=SONG):
    f.go(address, f"{PHASE} === 'ready'")
    f.run(SPEAKER)
    f.js(FIND)
    lift_off(f)


def silent(f, line, what):
    """Waited for once, six seconds, then held by the card that says why."""
    f.wait(f"{HELD} === 'held' && {CARD}", timeout=40, what=f"{what}: held by itself")
    assert f.js(UNHEARD) is not None and t(f, "kite.air.unheard") in f.js(f"{CARD}.innerText"), f.js(f"{CARD}.innerText")
    cuts = f.js("game.waiting().cuts.map(({ seconds }) => seconds)")
    assert len([s for s in cuts if s > 5.9]) == 1 and max(cuts) < 6.3, f"{what}: one wait, six seconds: {cuts}"
    f.shot(what.replace(" ", "-"))
    f.run(f"{SIGN}.click()")
    f.wait(f"{HELD} === null && {BEAT} < {line}", timeout=20, what=f"{what}: counted in again")
    f.wait(f"{BEAT} > {line} + 2 || {HELD} === 'held' || game.waiting().now", timeout=20, what=f"{what}: into the line")
    assert f.js(HELD) is None and not f.js("game.waiting().now") and not f.js("game.waiting().cuts.length"), f"{what}: stopped twice at one line"


def stops(f, until, rings, what, call=False):
    """Sings to the beat `until` and no more: waited for, then an ordinary pause, those rings kept through it to the end, with a recording to hear. `call`: the mic is taken in the
    middle of the wait and given back, and still nobody sings."""
    f.run("window.takesWas = (await import('/js/stores/session.js')).session.parts.filter((p) => p.takeId).map((p) => p.takeId)")
    f.run(f"{SINGS % '[0.05]'}; window.fakeSinger.gain.gain.cancelScheduledValues(game.start() + ({until}) * game.course().secondsPerBeat); window.fakeSinger.gain.gain.setValueAtTime(0, game.start() + ({until}) * game.course().secondsPerBeat)")
    if call:
        f.wait(f"{CAUGHT}.length === {rings} && game.waiting().now", timeout=60, what=f"{what}: waited for")  # not the moment it waits at the first note
        f.run(MUTE)
        f.wait(f"{HELD} === 'held' && {NO_SOUND}", timeout=5, what=f"{what}: the call stops it, and is said")
        assert f.js(UNHEARD) is None and len(f.js(CAUGHT)) == rings, f"{what}: {f.js(CAUGHT)}"
        f.run(f"if ({ENGINE}.mic) {UNMUTE} await new Promise((r) => setTimeout(r, 700)); {SIGN}.click()")
        f.wait(f"{HELD} === null && Number({ROOT}.dataset.kiteStart) > 0", timeout=20, what=f"{what}: on after the call")
        assert len(f.js(CAUGHT)) == rings, f"{what}: after the call, {f.js(CAUGHT)}"
    f.wait(f"{HELD} === 'held' && {CARD}", timeout=60, what=f"{what}: held by itself")
    said = f.js(f"{CARD}.innerText")
    assert f.js(UNHEARD) is None and t(f, "kite.air.paused") in said and t(f, "kite.air.unheard") not in said, f"{what}: {said}"
    had = f.js(CAUGHT)
    assert len(had) == rings, f"{what}: {had}"
    kept = "(await import('/js/stores/session.js')).session.parts.some((p) => p.takeId && !takesWas.includes(p.takeId))"
    f.wait(kept, timeout=20, what=f"{what}: what was sung is on the device already")
    f.shot(what.replace(" ", "-"))
    f.run(f"{SIGN}.click()")
    f.wait(f"{HELD} === null && Number({ROOT}.dataset.kiteStart) > 0", timeout=20, what=f"{what}: gone on with")
    assert f.js(CAUGHT) == had, f"{what}: rings {had} were caught, and now {f.js(CAUGHT)}"
    # A singer who goes on means to sing: waited for there once more, six seconds, and then only listened to: it stops for them no second time.
    f.wait(f"{HELD} === 'held' || game.waiting().cuts.some(({{ seconds }}) => seconds > 5.9)", timeout=30, what=f"{what}: waited for once more")
    f.wait(f"{PHASE} === 'done' || {HELD} === 'held' || game.waiting().cuts.filter(({{ seconds }}) => seconds > 5.9).length > 1", timeout=90, what=f"{what}: the end of the song")
    assert f.js(PHASE) == "done" or f.js(HELD) is not None, f"{what}: waited for a third time"
    assert f.js(HELD) is None, f"{what}: stopped a second time"
    f.wait("document.querySelector('[data-kite-end]')", timeout=60, what=f"{what}: the end card")
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=40, what=f"{what}: a recording to hear")
    assert f.js(CAUGHT) == had and f.js("document.querySelector('[data-kite-end] [data-kite-unheard]')") is None, f"{what}: {f.js(CAUGHT)}, {f.js('document.querySelector(`[data-kite-end]`).innerText')}"
    loud = f.js("(await (async () => { const { session, takeOf } = await import('/js/stores/session.js'); const part = session.parts.find((p) => p.takeId && takeOf(p)); const samples = takeOf(part), rate = part.sampleRate; const out = []; for (let s = 0; s < samples.length / rate - 1; s++) out.push(samples.subarray(s * rate, (s + 1) * rate).reduce((m, x) => Math.max(m, Math.abs(x)), 0) > 0.05); return out; })())")
    print(f"  {f.size}: {what}: sung in the take, second by second: {''.join('x' if one else '.' for one in loud)}")
    assert loud[0] and sum(loud) >= rings * 0.6, f"{what}: {loud}"
    f.shot(what.replace(" ", "-") + "-end")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "window.asksUnheard = true;" + FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1'); sessionStorage.setItem('stackapella.mockFlyWaits', '1'); localStorage.removeItem('stackapella.flight')")

    # A new singer who only listens: one stop at the first line, and the rest of the song goes by.
    fly(f)
    assert f.js("game.waiting()") is not None, "the switch is on, the rings are wide, and it doesn't wait"
    silent(f, 0, "the first line")
    f.wait(f"{BEAT} > 14 || {HELD} === 'held'", timeout=40, what="into the second line")
    assert f.js(HELD) is None and not f.js("game.waiting().cuts.length"), "stopped again for who only listens"

    # One who sings and then stops, in the middle of the first line or at the second: they were heard, so nothing says that nobody was.
    fly(f)
    stops(f, "game.course().notes[4].beat + game.course().notes[4].length", 5, "five notes and no more")
    fly(f)
    stops(f, "game.course().phrases[1][0]", 8, "one line and no more")
    fly(f)
    stops(f, "game.course().notes[4].beat + game.course().notes[4].length", 5, "a call in the wait", call=True)

    # Not where the link says so, nor for rings that have closed.
    fly(f, SONG + "&waits=0")
    assert f.js("game.waiting()") is None, "?waits=0, and it waits"
    f.run("sessionStorage.removeItem('stackapella.trial.waits'); localStorage.setItem('stackapella.flight', JSON.stringify({ open: 1.2 }))")
    fly(f)
    assert f.js("game.waiting()") is None, "a good singer's rings, and it waits"


if __name__ == "__main__":
    run("kite_waits_quiet", journey)
