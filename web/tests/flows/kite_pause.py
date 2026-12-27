"""A flight stopped while it's sung, and gone on with (docs/design-rules.md, "What plays is stopped and started by touching it"; js/flight-pause.js,
js/views/kite.js): a tap anywhere on the picture, or the space bar, and everything stands still behind a sheet that says so, the mic's light out. Another, and
it goes back to the word after the last ring caught in that line, or to the line's start with none of it caught, counts, and every ring caught so far is still caught. Stopped twice more (once in the count itself),
what comes out is one take as long as the song, every note where the song says and no click, one line of what was sung, and the same flight watched. Then a
call: it stands still too, what was sung is on the device already, and it goes on; the sheet's other ways, what they listen on and the song from its start; and with a friend's
flight, their voice and plane go back with it.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, TONE, fly_again, lift_off  # noqa: E402
from kite_watch import FIND, TAP, WATCH, tap, tap_on, turned  # noqa: E402
from kite_with import GIVEN, HARMONIZE, THEIRS, changing, set_out  # noqa: E402

HELD = f"({ROOT}?.dataset.kiteHeld ?? null)"
BEAT = f"((window.fakeSinger.c.currentTime - Number({ROOT}.dataset.kiteStart)) / Number({ROOT}.dataset.kiteSpb))"  # by the sound's own clock
SPB = f"Number({ROOT}.dataset.kiteSpb)"
SIGN = "document.querySelector('[data-flight-held]')"
STILL = """(() => { const words = document.querySelector('[data-kite-words] p')?.innerHTML ?? null; const c = document.querySelector('[data-kite] canvas'); const small = Object.assign(document.createElement('canvas'), { width: 60, height: 60 });
    return JSON.stringify([words, game.measure().picture?.midi ?? null, document.querySelector('[data-kite]').dataset.kiteRingStates, document.querySelector('[data-kite-count]')?.dataset.kiteCount ?? null]); })()"""
QUIET = "Math.max(...heardNow().samples.slice(-2000).map(Math.abs)) < 1e-4"
# From the first note at or after that beat on, as SING does it.
FROM = "(window.fakeSinger.gain.gain.cancelScheduledValues(0), " + SING.replace("notes.forEach(([beat, length, midi], i) => {", "notes.forEach(([beat, length, midi], i) => { if (beat < AFTER - 0.01) return;") + ")"
# The take on this part: how long, and at the middle of each note, how far its pitch is from it, in semitones.
TAKE = r"""await (async () => { const { session, takeOf } = await import('/js/stores/session.js'); const { trackInWorker } = await import('/js/pitchtrack.js');
    const part = session.parts.find((p) => takeOf(p)); const samples = takeOf(part); const spb = Number(document.querySelector('[data-kite]').dataset.kiteSpb); const track = await trackInWorker(samples, part.sampleRate);
    const notes = JSON.parse(document.querySelector('[data-kite]').dataset.kiteNotes);
    const off = notes.map(([beat, length, midi]) => { const hz = track.hz[Math.round((beat + length / 2) * spb * track.rate)]; return hz > 0 ? Math.round((69 + 12 * Math.log2(hz / 440) - midi) * 10) / 10 : null; });
    let jump = 0, jumps = 0; for (let i = 1; i < samples.length; i++) { const by = Math.abs(samples[i] - samples[i - 1]); if (by > jump) [jump, jumps] = [by, i]; }
    return { at: part.offsetSeconds, seconds: samples.length / part.sampleRate, off, jump, around: Array.from(samples.slice(jumps - 4, jumps + 4), (x) => Math.round(x * 1000) / 1000), beat: jumps / part.sampleRate / spb, most: samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0), rate: part.sampleRate }; })()"""


# Where it goes on from: the line's start, or with rings of it caught a word further on, never past the next one to catch.
PLACE = r"""((line) => { const { notes } = game.course(); const next = notes[1 + [...document.querySelector('[data-kite]').dataset.kiteRingStates].lastIndexOf('t')]; const from = game.goesFrom();
    if (from < line - 0.01 || (next && next.beat > line && from > next.beat + 0.01)) throw new Error(`on from ${from}, in the line at ${line}, with the ring at ${next?.beat} to catch`); return from; })(%s)"""
CAUGHT = f"[...{ROOT}.dataset.kiteRingStates].flatMap((s, i) => (s === 't' ? [i] : []))"


def settle(f, ms):
    f.run(f"await new Promise((r) => setTimeout(r, {ms}))")


def holds(f, what, stop):
    """Stopped by `stop()`: nothing moves or sounds, the sign is there, and the mic's light is out."""
    stop()
    f.wait(f"{HELD} === 'held' && {SIGN}?.offsetWidth >= 80", what=what)
    f.wait("window.fakeSinger.out.stream.getTracks().every((track) => track.readyState === 'ended')", what=f"{what}: the mic let go of")
    settle(f, 1100)  # the wind of a boost dies away
    was = f.js(STILL)
    settle(f, 500)
    assert f.js(STILL) == was, f"{what}: something moved"
    assert f.js(QUIET), f"{what}: something sounds"
    assert f.js(f"{PHASE}") == "flying"


def goes_on(f, what, go, line):
    """Gone on with by `go()`, in the line that begins on the beat `line`: from its next word to sing, counted to, sung from there, and no caught ring lost."""
    before = f.js("window.fakeSinger.c.currentTime")
    line = f.js(PLACE % line)
    had = f.js(CAUGHT)
    f.run("window.oldSinger = window.fakeSinger; window.counts = []; const look = () => { const n = document.querySelector('[data-kite-count]')?.dataset.kiteCount; if (n && n !== counts.at(-1)) counts.push(n); if (!window.counted) requestAnimationFrame(look); }; window.counted = false; look();")
    go()
    f.wait(f"{HELD} === 'back' && !{SIGN}", what=f"{what}: on its way back")
    f.wait(f"{HELD} === null && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what=f"{what}: counted in again")
    at = f.js(BEAT)
    print("   ", what, round(at, 2), f.js("window.counts"), round(f.js("window.fakeSinger.c.currentTime") - before, 2), "s")
    assert line - 6 < at < line, f"{what}: at beat {at}, for the line at {line}"
    assert f.js("window.fakeSinger !== window.oldSinger && window.fakeSinger.out.stream.getTracks()[0].readyState === 'live'"), f"{what}: the mic is back"
    assert f.js(CAUGHT) == had, f"{what}: rings {had} were caught, and now {f.js(CAUGHT)}"
    f.js(FROM.replace("AFTER", str(line)))
    return f.js("window.fakeSinger.c.currentTime") - before


def clear_of_sheet(f):
    """How far down the middle of the screen is off the paused sheet, which on a phone stands over the plane or under it: a share of its height."""
    top, bottom = f.js("(() => { const { top, bottom } = document.querySelector('.fly-paused .fly-sheet').getBoundingClientRect(); return [top / innerHeight, bottom / innerHeight]; })()")
    return 0.16 if top > 0.2 else (1 + bottom) / 2


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run(HEADPHONES)
    assert f.js(PHASE) == "ready", f.js(ROOT + ".dataset.kiteError")
    f.js(FIND)
    lift_off(f)
    f.js(SING)
    lines = f.js(f"""(() => {{ const notes = JSON.parse({ROOT}.dataset.kiteNotes); return game.course().phrases.map(([a]) => notes.find(([beat]) => beat >= a - 0.01)[0]); }})()""")
    assert len(lines) >= 4, lines

    # In the first line, a few words into it.
    f.wait(f"{BEAT} > {lines[0]} + 3", timeout=40, what="into the first line")
    holds(f, "in the first line", lambda: tap(f, 0.3, 0.62))
    goes_on(f, "in the first line, by a tap outside the sheet", lambda: tap(f, 0.5, clear_of_sheet(f)), lines[0])

    # A tap low in the sky in the middle of the second line, on none of its buttons.
    f.wait(f"{BEAT} > {lines[1]} + 5", timeout=40, what="well into the second line")
    f.no_sideways("flying")
    caught = f.js(f"{ROOT}.dataset.kiteRingStates")
    holds(f, "a tap", lambda: tap(f, 0.3, 0.62))
    f.shot("paused")
    f.no_sideways("paused")
    turned(f, "stopped")
    goes_on(f, "a tap on the sign", lambda: tap_on(f, SIGN), lines[1])
    states = f.js(f"{ROOT}.dataset.kiteRingStates")
    first = caught.rindex("t") + 1
    assert states[:first] == caught[:first] and set(states[first:]) == {"a"}, f"{caught} then {states}, from ring {first}"
    shown = f.js("[...document.querySelectorAll('[data-kite-words] [data-word]')].map((el) => [el.textContent, el.dataset.word])")
    now = [word for word, how in shown if how != "sung"]
    assert now and shown[-1][1] != "sung" and now[0].lower() == f.js("game.course().notes.find(({ beat }) => beat >= game.goesFrom() - 0.01).lyric").lower(), f"the words to come: {shown}, from ring {first}"
    f.shot("counted-again")

    # Again in that count, by the space bar: the same place.
    settle(f, 500)
    holds(f, "the space bar, in the count", lambda: f.press(" "))
    goes_on(f, "the space bar", lambda: f.press(" "), lines[1])
    f.wait(f"{BEAT} > {f.js(PLACE % lines[1])} + 0.2", timeout=10, what="the whole count")
    assert f.js("window.counts.slice(-3).join('')") == "123", f.js("window.counts")

    # And in the last line; the tap that begins something, and a second one at once, stop nothing.
    f.wait(f"{BEAT} > {lines[3]} + 4", timeout=60, what="into the last line")
    f.shot("flying-on")
    holds(f, "the third time", lambda: tap(f, 0.7, 0.4))
    goes_on(f, "the third time", lambda: tap_on(f, SIGN, times=2), lines[3])
    f.run("window.counted = true")

    f.wait(f"{PHASE} === 'done'", timeout=60, what="the end of the song")
    assert set(f.js(f"{ROOT}.dataset.kiteRingStates")) == {"t"}, f.js(f"{ROOT}.dataset.kiteRingStates")
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=20, what="Watch and listen")
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=40, what="the take scored")
    took = f.js(TAKE)
    beats = f.js(f"game.course().beats * {SPB}")
    print(f"  {f.size}: the take is {took['seconds']:.2f} s from {took['at']} for a song of {beats:.2f}; off by {max(abs(x) for x in took['off'] if x is not None)} at most, {took['off'].count(None)} unheard; the greatest step {took['jump']:.3f}")
    assert took["at"] == 0 and beats - 0.5 < took["seconds"] < beats + 4, took
    assert took["off"].count(None) <= 1 and all(abs(x) <= 0.5 for x in took["off"] if x is not None), took["off"]
    assert took["jump"] < 0.35, f"a click: {took['jump']} at beat {took['beat']}: {took['around']}"  # the fake singer's own notes start as sharply as 0.3
    sung = f.js(f"{ROOT}.dataset.kiteRingStates")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing'", timeout=40, what="watched")
    f.wait(f"{PHASE} === 'done'", timeout=90, what="its end")
    assert f.js(f"{ROOT}.dataset.kiteRingStates") == sung, "watched, the same rings"

    # A call, or the screen locked: it stands still, what was sung is on the device, and it goes on.
    f.wait("document.querySelector('[data-kite-again]')", timeout=30, what="the card again")
    f.run(f"window.startWas = {ROOT}.dataset.kiteStart")
    fly_again(f)
    f.wait(f"{PHASE} === 'tone'", timeout=40, what="another flight")
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0 && {ROOT}.dataset.kiteStart !== window.startWas && {BEAT} < 1", timeout=15, what="flying")
    f.js(SING)
    f.wait(f"{BEAT} > {lines[1]} + 3", timeout=40, what="into the second line")
    f.run("window.takeWas = (await import('/js/stores/session.js')).session.parts.find((p) => p.takeId).takeId")
    f.run("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))")
    f.wait(f"{HELD} === 'held'", what="held while the page is away")
    f.wait("(await import('/js/stores/session.js')).session.parts.some((p) => p.takeId && p.takeId !== window.takeWas)", timeout=10, what="what was sung, kept")
    f.run("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")
    settle(f, 600)
    goes_on(f, "back from a call", lambda: tap_on(f, SIGN), lines[1])
    f.wait(f"{PHASE} === 'done'", timeout=80, what="its end")
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=40, what="scored")
    again = f.js(TAKE)
    assert again["at"] == 0 and abs(again["seconds"] - took["seconds"]) < 1.5 and again["off"].count(None) <= 1, again

    # Stopped, and then Back: the game's start, what was sung kept, and no mic or sound left on.
    f.wait("document.querySelector('[data-kite-again]')", timeout=30, what="the card once more")
    f.run(f"window.startWas = {ROOT}.dataset.kiteStart")
    fly_again(f)
    f.wait(f"{PHASE} === 'tone'", timeout=40, what="one more flight")
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0 && {ROOT}.dataset.kiteStart !== window.startWas && {BEAT} < 1", timeout=15, what="flying")
    f.js(SING)
    f.wait(f"{BEAT} > {lines[1]} + 3", timeout=40, what="into the second line once more")
    f.run("window.takeWas = (await import('/js/stores/session.js')).session.parts.find((p) => p.takeId).takeId")
    # The sheet's other ways: what they listen on, changed there and it's still held; and the song from its start, every ring to sing again.
    holds(f, "the sheet", lambda: tap(f, 0.3, 0.6))
    paused = "document.querySelector('[data-flight-paused]')"
    flown = f.js(f"[...{ROOT}.dataset.kiteRingStates].filter((ring) => ring !== 'a').length")
    assert flown > 3 and str(flown) in f.js(f"{paused}.querySelector('[data-flight-clears]').textContent"), "how many rings starting again takes away"
    f.run("document.querySelector('[data-flight-listen]').click()")
    f.wait(f"document.querySelector('[data-kite-route-choice=speakers]') && !{paused}", what="what they listen on")
    f.run("document.querySelector('[data-kite-route-choice=speakers]').click()")
    f.wait(f"{paused}?.innerText.includes({json.dumps(t(f, 'kite.sound.speakers'))}) && {HELD} === 'held'", what="changed, and still held")
    f.run("document.querySelector('[data-flight-over]').click()")
    f.wait(f"{HELD} === null && {BEAT} < 0", timeout=20, what="the song's own count again")
    assert set(f.js(f"{ROOT}.dataset.kiteRingStates")) == {"a"}, "every ring is there to be sung again"
    f.js(SING)
    f.wait(f"{BEAT} > {lines[1]} + 3", timeout=40, what="into the second line again")
    holds(f, "before Back", lambda: tap(f, 0.3, 0.6))
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-kept]')", timeout=10, what="Back from a stopped flight: the start, and told that what was sung is kept")
    assert f.js("(await import('/js/stores/session.js')).session.parts.some((p) => p.takeId && p.takeId !== window.takeWas)"), "what was sung before Back, kept"
    assert f.js(HELD) is None and not f.js(SIGN), "the sign went with it"
    assert not f.js("(await import('/js/audio.js')).engine.playing || (await import('/js/audio.js')).engine.mic"), "the sound and the mic are off"

    # With a friend: their voice and their plane go back too.
    f.run(HEADPHONES)
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("!document.querySelector('[data-kite]')", what="out of the game")
    f.run(GIVEN)
    set_out(f)
    f.js(HARMONIZE)
    f.wait(f"{BEAT} > {lines[1]} + 4", timeout=40, what="the second line, with them")
    holds(f, "with a friend", lambda: tap(f, 0.3, 0.6))
    f.shot("with-a-friend")
    goes_on(f, "with a friend", lambda: tap_on(f, SIGN), lines[1])
    f.wait(changing(f.js(f"{lines[1]} * {SPB}")), timeout=20, what="a new note of theirs")
    theirs = f.js(THEIRS)
    print(f"  {f.size}: gone on, their voice against the picture {theirs}")
    assert abs(theirs["off"]) <= 30 and theirs["alike"] > 0.5, theirs
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("!document.querySelector('[data-kite]')", what="left in the middle of it")


if __name__ == "__main__":
    run("kite_pause", journey)
