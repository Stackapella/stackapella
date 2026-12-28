"""A line practiced after a flight of Fly the Song (js/flight-again.js), stopped in the middle of its second go: by the space bar, and by a call. Each time it goes on
at that line, counted in at once, still in its second go; the third comes round as soon; and after it the card says how it went, the flight's own recording is as it was,
and nothing plays.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT  # noqa: E402
from kite_first import COUNTS, TAKE, lift_off, sing, soon  # noqa: E402
from kite_pause import BEAT, HELD, SIGN  # noqa: E402
from kite_watch import FIND  # noqa: E402

START = f"Number({ROOT}.dataset.kiteStart)"
RINGS = f"{ROOT}.dataset.kiteRingStates"
AWAY = "Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))"
BACK = "delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))"
SOON = 6  # seconds from a tap to the count: the way back, and the mic opened


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run(HEADPHONES)
    f.js(FIND)
    phrases = f.js("game.course().phrases")
    turn = phrases[len(phrases) // 2][0]
    lift_off(f)
    sing(f, f"(beat) => (beat < {turn} ? -1.3 : 5)")
    f.wait(f"{PHASE} === 'done'", timeout=120, what="the end")
    f.wait("document.querySelector('[data-kite-end] [data-kite-fly-line]:not(:disabled)')", timeout=20, what="the line to fly again")
    take = f.js(TAKE)
    assert take, "the flight's take is kept"

    f.run(COUNTS)
    f.run("document.querySelector('[data-kite-fly-line]').click()")
    f.wait(f"{PHASE} === 'flying' && {START} > 0 && told.length === 1", timeout=60, what="the first go")
    beats = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes).filter((n, i, all) => !i || all[i - 1][3] !== n[3]).map((n) => n[0])")
    line = [beat for state, beat in zip(f.js(RINGS), beats) if state == "a"]
    assert line[0] >= turn, f"a line from the middle of the song: {line}"
    whole = f"(beat) => (beat >= {line[0]} && beat <= {line[-1]} ? 0 : null)"
    most = f"(beat) => (beat >= {line[2]} && beat <= {line[-1]} ? 0 : null)"  # begun late: with every one caught the next go is the last
    begun = f.js(START)
    sing(f, most)
    f.wait(f"told.length === 2 && {START} !== {begun} && {HELD} === null", timeout=40, what="the second go")

    def into():
        """Counted in and some of it caught."""
        sing(f, most)
        f.wait(f"{BEAT} > {line[1]} && [...{RINGS}].filter((ring) => ring === 't').length >= 1", timeout=30, what="into the line")

    def goes_on(what, go):
        """Gone on with by `go()`: at the line, its count at once, all of it to be sung, and still the second go."""
        f.run("window.numbers = counted.length; window.tapped = performance.now()")
        go()
        f.wait(f"counted.length > numbers && {HELD} === null", timeout=40, what=f"{what}: its count")
        took, at, rings, bar = f.js(f"[(performance.now() - tapped) / 1000, {BEAT}, {RINGS}, document.querySelector('[data-flight-bar]')?.innerText ?? '']")
        print(f"  {f.size}, {what}: counted in after {took:.1f} s, at beat {at:.1f} for the line at {line[0]}")
        assert took < SOON and line[0] - 6 < at < line[0], f"{what}: {took:.1f} s to its count, at beat {at:.1f}, for the line at {line[0]}"
        assert rings.count("a") == len(line), f"{what}: all of the line again: {rings}"
        assert "Go 3" not in bar and not f.js("document.querySelector('[data-kite-line]')"), f"{what}: still the second go: {bar}"

    into()
    soon(f, 2)
    f.press(" ")
    f.wait(f"{HELD} === 'held' && {SIGN}?.offsetWidth >= 80", what="held in the second go")
    f.no_sideways("a line held")
    f.shot("held")
    f.run("await new Promise((r) => setTimeout(r, 900))")
    goes_on("after a pause", lambda: f.press(" "))

    into()
    f.run(AWAY)
    f.wait(f"{HELD} === 'held'", what="held by a call")
    f.run(f"await new Promise((r) => setTimeout(r, 900)); {BACK}")
    f.run("await new Promise((r) => setTimeout(r, 600))")
    goes_on("after a call", lambda: f.run(f"{SIGN}.click()"))
    f.shot("on-again")

    begun, said = f.js(f"[{START}, told.length]")
    f.run("waited.length = 2")  # the counts after the pause and the call had no name said before them
    sing(f, most)
    f.wait(f"told.length > {said} && {START} !== {begun} && {HELD} === null", timeout=40, what="the third go")
    sing(f, whole)
    f.wait("waited.length === 3 && counted.slice(-4).join('') === '1234' && !document.querySelector('[data-kite-count]')", timeout=30, what="the third go counted in")
    print(f"  {f.size}: said {f.js('told')}, counted in after {f.js('waited.map((one) => Math.round(one * 10) / 10)')} s")
    soon(f, 3)
    f.wait("document.querySelector('[data-kite-line]')", timeout=40, what="how the line went")
    f.wait("document.querySelector('[data-kite-line-result]')", what="its best go")
    assert f.js("document.querySelector('[data-kite-line-result]').textContent")== f"Your best go: {len(line)} of {len(line)} rings", f.js("document.querySelector('[data-kite-line-result]').textContent")
    f.no_sideways("the line's end")
    f.shot("line-end")
    f.wait("(async () => { const { engine } = await import('/js/audio.js'); return !engine.playing; })()", timeout=20, what="nothing played any more")
    assert f.js(TAKE) == take, "the flight's own recording is as it was"


if __name__ == "__main__":
    run("kite_line_again", journey)
