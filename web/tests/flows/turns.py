"""Listen, then your turn (Hillel's "Match a note", 8a, 2026-12-08; js/turns.js, components/exercise.js `turns`), on the mock:
1. Off in unit 1 and in song courses (their switches), on from unit 2.
2. Nothing plays until they tap. Listen: the notes, with nothing recorded and no mic asked for; then it waits for them.
3. Your turn: a tap, the turn alone, recorded. Each note ticks as it's matched; all of them, or how many, as the score says.
4. A missed note simply isn't ticked: nothing in red, and they can still go on. The notes can be heard again at any time.
5. The footer's one wide button says what's left to do until it's earned.
Screens are checked for accessibility as they're shown (SHOTS=1 leaves the checks out: they change the theme). ES=1 is in Spanish.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from unit_review import progress  # noqa: E402
from own_choir import checked as check_theme  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
I18N = "(await import('/js/i18n.js'))"
LANG = "&lang=es" if os.environ.get("ES") else ""
EX = "document.querySelector('[data-turns]')"
GO = "document.querySelector('[data-turn-go]')"
DONE = {lesson: {"stars": 2, "bestPercent": 80, "at": 0} for lesson in ("1-comfortable", "1-match", "1-high-low", "1-breath", "1-challenge")}


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def stage(f, name, timeout=30):
    f.wait(f"{EX}?.dataset.turns === {json.dumps(name)}", timeout=timeout, what=f"the turn: {name}")


def to_step(f, lesson, turns=""):
    """`lesson`'s first step that's heard and then sung (a lesson opens where it was left)."""
    f.go(f"/learn/{lesson}?api=mock&scenario=&as=member{LANG}{turns}", "document.querySelector('main h1, [data-step-line]')")
    # The words once the page is in its own language.
    here = f"!!{EX} || [...document.querySelectorAll('[data-play-disc]')].some((e) => e.parentElement.innerText.trim().toLowerCase() === {json.dumps(t(f, 'course.tap.sing').lower())})"
    for _ in range(5):
        f.wait(f"({here}) || document.querySelector('[data-skip], [data-go-on]:not([disabled])')", what="a step")
        f.js("new Promise((r) => setTimeout(r, 350))")
        if f.js(here):
            return
        f.run("(document.querySelector('[data-skip]') ?? document.querySelector('[data-go-on]')).click()")
    raise AssertionError(f"{lesson}: no step to hear and sing")


def sung(f, pitches, beats=3, length=2, bpm=72, cents=0):
    """A voice on the turn's notes, from a beat after the tap, through the app's own loopback."""
    notes = [{"beat": beats * i, "length": length, "pitch": p} for i, p in enumerate(pitches)]
    f.run(f"""const {{ engine }} = {AUDIO}; const {{ sing }} = await import('/tests/fixtures.js'); const sr = engine.sampleRate;
        const voice = sing(sr, {{ notes: {json.dumps(notes)}, bpm: {bpm}, cents: {cents} }}); const lead = Math.max(0, engine.playing.startTime - engine.ctx.currentTime);
        const whole = new Float32Array(Math.round(lead * sr) + voice.length); whole.set(voice, Math.round(lead * sr)); engine.preview(whole, sr);""")


def fits(f, what, part="[data-turn-words]"):
    """The one button and its words (or `part`) are above the footer, on any phone."""
    box = f.js(f"(() => {{ const w = document.querySelector('{part}').getBoundingClientRect(); const g = document.querySelector('[data-go-on]').closest('.sticky').getBoundingClientRect(); return [Math.round(w.bottom), Math.round(g.top)]; }})()")
    assert box[0] <= box[1], f"{what}: {part} is under the footer: {box}"


def checked(f, screen, failures):
    if not os.environ.get("SHOTS"):
        check_theme(f, screen, failures)


def journey(f):
    failures = []
    f.go("/settings?api=mock&scenario=&as=member&turns=0", "document.querySelector('h1')")
    f.run("sessionStorage.setItem('stackapella.headphones', '1');")
    f.mic_checked()
    progress(f, DONE, 200, extra=f", startedAt: Date.now() - 20 * 86400000, home: 57, range: {{ low: 50, high: 70 }}")

    # 1. Unit 1 as it was; unit 2 in turns.
    to_step(f, "1-match")
    f.wait("document.querySelector('[data-play-disc]')", what="unit 1's step")
    unit_1_on = f.js("(async () => (await import('/js/turns.js')).TURNS_UNIT_1 || (await import('/js/sing2.js')).SING2)()")
    assert f.js(f"!!{EX}") == unit_1_on, f"unit 1 in turns exactly when its switch is on ({unit_1_on})"
    to_step(f, "2-hold")
    f.wait(EX, what="unit 2's step, in turns")
    f.shot("unit-2")

    # 2. Unit 1's, previewed: the mockup's own step.
    to_step(f, "1-match", turns="&turns=1")
    f.wait(EX, what="the step in turns")
    stage(f, "idle")
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    assert f.js(f"{GO}.innerText.trim()").lower() == t(f, "course.turns.play", {"count": 3}).lower()
    assert f.js("document.querySelector('[data-go-on]').disabled") and t(f, "course.turns.toFinish").lower() in f.js("document.querySelector('[data-go-on]').innerText").lower(), "the footer doesn't say what's left"
    assert not f.js(f"!!{AUDIO}.engine.playing"), "something plays before a tap"
    f.no_sideways("the step")
    fits(f, "at first")
    f.shot("idle")
    checked(f, "turns-idle", failures)
    f.run(f"{GO}.click()")
    stage(f, "listen")
    assert not f.js(f"!!{AUDIO}.engine.playing?.recording"), "listening records"
    f.wait(f"{AUDIO}.engine.positionSeconds() > 2.9", what="the second note")
    f.shot("listen")
    stage(f, "ready")
    f.js("new Promise((r) => setTimeout(r, 700))")
    assert not f.js(f"!!{AUDIO}.engine.playing"), "your turn began without a tap"
    fits(f, "their turn")
    f.shot("ready")
    checked(f, "turns-ready", failures)

    # 3. All three sung.
    f.run(f"{GO}.click()")
    f.wait(f"{AUDIO}.engine.playing?.recording", what="your turn, recorded")
    sung(f, [57, 59, 54])
    f.wait("document.querySelectorAll('[data-matched]').length >= 1", timeout=15, what="the first note ticked")
    f.js("new Promise((r) => setTimeout(r, 1500))")
    f.shot("sing")
    stage(f, "done")
    f.wait("!document.querySelector('[data-go-on]').disabled", what="the way on")
    assert f.js("document.querySelectorAll('[data-matched]').length") == 3, "not every note ticked"
    assert t(f, "course.turns.all", {"count": 3}).lower() in f.js(f"{GO}.innerText").lower(), f.js(f"{GO}.innerText")
    f.run("scrollTo(0, 0)")
    f.shot("done")
    checked(f, "turns-done", failures)

    # 4. Again, with the last one missed: two ticked, and they can go on. Heard again first.
    f.run("document.querySelector('[data-turn=listen]').click()")
    stage(f, "listen")
    f.run("document.querySelector('[data-turn=sing]').click()")
    f.wait(f"{AUDIO}.engine.playing?.recording", what="your turn, straight from listening")
    sung(f, [57, 59, 48.5])
    stage(f, "done", timeout=40)
    assert f.js("document.querySelectorAll('[data-matched]').length") == 2, "the missed note ticked"
    assert t(f, "course.turns.some", {"n": "2", "count": 3}).lower() in f.js(f"{GO}.innerText").lower(), f.js(f"{GO}.innerText")
    assert f.js("!document.querySelector('[data-go-on]').disabled"), "a missed note stops them"
    f.run("scrollTo(0, 0)")
    assert f.js("!!document.querySelector('[data-turn-hear]')"), "no way shown to hear the notes again"
    fits(f, "hearing them again", "[data-turn-hear]")
    f.shot("some")
    # Listening back starts where they sing, not at the silence before their turn.
    f.run("document.querySelector('[data-take-result] [data-disc=play]').click()")
    f.wait("document.querySelector('[data-take-result] [data-disc=play]').getAttribute('aria-label') === " + json.dumps(t(f, "studio.stop")), what="listening back")
    length = f.js("document.querySelector('[data-take-result] .tabular-nums').textContent.split('/')[1].trim()")
    assert length in ("0:07", "0:08"), f"the silence before their turn is in it: {length}"
    f.run("document.querySelector('[data-take-result] [data-disc=play]').click()")

    # Nothing heard: said under the button, kindly, with nothing ticked.
    f.run(f"{GO}.click()")
    f.wait(f"{AUDIO}.engine.playing?.recording", what="a turn with no voice")
    stage(f, "done", timeout=40)
    f.wait("document.querySelector('[data-turn-unheard]')", what="not heard, said")
    assert f.js("document.querySelectorAll('[data-matched]').length") == 0, "a tick with no voice"
    f.run("scrollTo(0, 0)")
    f.shot("unheard")
    checked(f, "turns-unheard", failures)

    # A step whose title is a whole sentence: its button is still in view.
    progress(f, {**DONE, **{lesson: DONE["1-match"] for lesson in ("2-hold", "2-drone", "2-vowels", "2-challenge")}}, 200, extra=", startedAt: Date.now() - 20 * 86400000, home: 57, range: { low: 50, high: 70 }")
    to_step(f, "3-steps-up")
    f.wait(EX, what="do, re, mi")
    fits(f, "a long title")
    f.shot("long")
    # Notes with words keep them, and each one matched has its tick too, short ones included.
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run(f"{GO}.click()")
    stage(f, "listen")
    stage(f, "ready")
    f.run(f"{GO}.click()")
    f.wait(f"{AUDIO}.engine.playing?.recording", what="do, re, mi, sung")
    sung(f, [57, 59, 61], beats=1, length=1)
    stage(f, "done", timeout=40)
    ticks = f.js("[...document.querySelectorAll('[data-matched]')].map((e) => [e.innerText.trim(), !!e.querySelector('svg')])")
    assert ticks and all(word and tick for word, tick in ticks), f"a matched note with no tick or no word: {ticks}"
    f.run("scrollTo(0, 0)")
    f.shot("words")
    to_step(f, "1-match", turns="&turns=1")
    stage(f, "idle")
    f.run(f"{GO}.click()")
    stage(f, "listen")
    stage(f, "ready")

    # 5. Stopped part way, it's still their turn; nothing heard is said kindly.
    f.run(f"{GO}.click()")
    f.wait(f"{AUDIO}.engine.playing?.recording", what="your turn again")
    f.run(f"{GO}.click()")
    stage(f, "ready")
    f.js(f"{AUDIO}.engine.setLoopback(false)")
    f.run("sessionStorage.removeItem('stackapella.turns')")
    assert not failures, failures


if __name__ == "__main__":
    run("turns", journey)
