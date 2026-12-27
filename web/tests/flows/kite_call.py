"""A call, or the screen locked, in the middle of a line of Fly the Song, step by step as an iPhone does it (js/views/kite.js, cutShort, goOnFlying): the mic goes
silent without a word, the sound is interrupted, the page goes away and the mic's track ends. The flight stands still each time, what was sung is on the device already, and
it goes on from the word after the last ring caught: every ring is kept, and what comes out is one take as long as the song. Asked to go on while the call still has the mic or the
sound, it stands there again and says so, and never waits for good or drops the flight; a mic silent for a moment, as when an iPhone changes its route, stops nothing.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_pause import BEAT, FROM, HELD, PLACE, SIGN, TAKE, settle  # noqa: E402
from kite_watch import FIND  # noqa: E402

ENGINE = "(await import('/js/audio.js')).engine"
TRACK = f"{ENGINE}.mic.stream.getAudioTracks()[0]"
RINGS = f"{ROOT}.dataset.kiteRingStates"
KEPT = "(await import('/js/stores/session.js')).session.parts.find((p) => p.takeId)?.takeId ?? null"
HIDE = "Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));"
SHOW = "delete document.hidden; document.dispatchEvent(new Event('visibilitychange'));"
MUTE = f"{{ const track = {TRACK}; Object.defineProperty(track, 'muted', {{ configurable: true, get: () => true }}); track.dispatchEvent(new Event('mute')); }}"
UNMUTE = f"{{ const track = {TRACK}; delete track.muted; track.dispatchEvent(new Event('unmute')); }}"
END = f"{{ const track = {TRACK}; track.stop(); track.dispatchEvent(new Event('ended')); }}"
CALLED = f"const callTrack = {TRACK}; await {ENGINE}.ctx.suspend(); callTrack.stop(); callTrack.dispatchEvent(new Event('ended'));"  # the sound first, then the mic
NO_SOUND = "document.querySelector('[data-flight-no-sound]')"


def into(f, beat, what):
    """Flown to `beat`; how many rings are kept before the line it's in."""
    f.wait(f"{BEAT} > {beat} && {HELD} === null", timeout=60, what=what)


def held(f, what):
    f.wait(f"{HELD} === 'held' && {SIGN}?.offsetWidth >= 80", timeout=10, what=what)


def goes_on(f, what, line, before):
    """Keep flying: counted in, from the next word to sing in the line, with every ring before it as it was, and sung on from there."""
    line = f.js(PLACE % line)
    f.run(f"{SIGN}.click()")
    f.wait(f"{HELD} === null && {ENGINE}.mic?.stream.getAudioTracks()[0].readyState === 'live'", timeout=20, what=f"{what}: on again")
    at, rings = f.js(f"[{BEAT}, {RINGS}]")
    assert line - 6 < at < line, f"{what}: at beat {at}, for the line at {line}"
    assert rings[:len(before)] == before, f"{what}: the rings before the line: {before}, now {rings}"
    f.js(FROM.replace("AFTER", str(line)))


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run(HEADPHONES)
    f.js(FIND)
    lift_off(f)
    f.js(SING)
    lines, spans = f.js(f"""(() => {{ const notes = JSON.parse({ROOT}.dataset.kiteNotes); const at = game.course().phrases.map(([a]) => notes.find(([beat]) => beat >= a - 0.01)[0]); return [at, at.map((a) => notes.find(([beat]) => beat === a)[3])]; }})()""")
    done = lambda n: f.js(RINGS)[:spans[n]]  # noqa: E731

    # A moment's silence, as an iPhone changing from its speaker to the earpiece: nothing stops.
    into(f, lines[0] + 2, "into the first line")
    f.run(f"{MUTE} await new Promise((r) => setTimeout(r, 500)); {UNMUTE}")
    settle(f, 1500)
    assert f.js(HELD) is None, "a moment's silence stopped it"

    # It rings: the mic is silent, then the sound is interrupted, and the page stays in sight. Declined: both come back.
    into(f, lines[1] + 3, "into the second line")
    before = done(1)
    assert before and not set(before) & set("am"), before
    f.run(MUTE)
    held(f, "it rings: the mic silent")
    assert f.js(f"{NO_SOUND}?.innerText") == t(f, "kite.air.noSound"), "said why"
    f.shot("rings")
    f.wait(f"!!{KEPT}", timeout=10, what="what was sung, kept already")
    f.run(f"await {ENGINE}.ctx.suspend()")
    settle(f, 400)

    # Tapped while the call still has the sound, then while it has the mic: the flight stands there again each time.
    f.expected_errors += ["NotReadableError", "mic could not be opened", "sound could not"]
    f.run(f"{{ const {{ ctx }} = {ENGINE}; window.ctxResume = ctx.resume; ctx.resume = () => new Promise(() => {{}}); }} {SIGN}.click()")
    f.wait(f"{HELD} === 'back'", what="on its way back")
    held(f, "the sound still taken")
    assert f.js(f"{NO_SOUND}?.innerText") == t(f, "kite.air.noSound"), "said why"
    f.run(f"delete {ENGINE}.ctx.resume; window.micWas = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async () => {{ throw new DOMException('Could not start audio source', 'NotReadableError'); }}; {ENGINE}.closeMic(); await new Promise((r) => setTimeout(r, 500)); {SIGN}.click()")
    f.wait(f"{HELD} === 'back'", what="on its way back")
    held(f, "the mic still taken")
    assert f.js(PHASE) == "flying" and f.js(f"!!{NO_SOUND}"), "the flight is still there"
    f.run("navigator.mediaDevices.getUserMedia = window.micWas; await new Promise((r) => setTimeout(r, 500))")
    goes_on(f, "after the call", lines[1], before)

    # The screen locked: the page away first, then the sound and the mic's track gone for good.
    into(f, lines[2] + 3, "into the third line")
    before = done(2)
    assert not set(before) & set("am"), before
    was = f.js(KEPT)
    f.run(f"{HIDE} {END} await {ENGINE}.ctx.suspend()")
    f.wait(f"{HELD} === 'held'", what="held behind the lock")
    f.wait(f"({KEPT}) !== {was!r}", timeout=10, what="what was sung so far, kept again")
    f.run(f"await new Promise((r) => setTimeout(r, 1500)); {SHOW}")
    held(f, "unlocked")
    assert not f.js(f"!!{NO_SOUND}"), "a lock isn't the mic's silence"
    settle(f, 600)
    goes_on(f, "after the lock", lines[2], before)

    # A call answered: the sound first, then the mic's track, and the page last; and once more as it's counted in again.
    into(f, lines[3] + 2, "into the fourth line")
    before = done(3)
    f.run(f"{CALLED} {HIDE}")
    f.wait(f"{HELD} === 'held'", what="held by the call")
    f.run(f"await new Promise((r) => setTimeout(r, 800)); {SHOW} await new Promise((r) => setTimeout(r, 600)); {SIGN}.click()")
    f.wait(f"{HELD} === null", timeout=20, what="counted in")
    f.run(CALLED)
    held(f, "another call, in the count itself")
    settle(f, 600)
    goes_on(f, "after both", lines[3], before)

    f.wait(f"{PHASE} === 'done'", timeout=80, what="its end")
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=40, what="scored")
    rings, take = f.js(RINGS), f.js(TAKE)
    beats = f.js(f"{ROOT}.dataset.kiteSpb * JSON.parse({ROOT}.dataset.kiteNotes).at(-1).slice(0, 2).reduce((a, b) => a + b)")
    off = [x for x in take["off"] if x is None or abs(x) > 0.5]
    print(f"  {f.size}: rings {rings}; a take of {take['seconds']:.1f} s for {beats:.1f} s of song; notes off or missing: {off}")
    assert len([ring for ring in rings if ring not in "am"]) >= len(rings) - 1, f"every ring that was sung: {rings}"
    assert take["at"] == 0 and take["seconds"] > beats and len(off) <= 1, f"one take, whole: {take['seconds']}, {off}"


if __name__ == "__main__":
    run("kite_call", journey)
