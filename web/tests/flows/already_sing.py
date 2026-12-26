""""I already sing" (docs/feature-ideas.md item 3; js/already-sing.js), against the mock. A new device's Home shows the quiet
link beside Start (never instead of it). The check: its start, the note found (a held A3 by loopback), 3 Match a note
items and 1 pattern sung by the singing test's stand-in voice (with the mock API only). Close answers pass: "You can
already match notes. Starting you at unit 3.", and Start unit 3 opens 3-steps-up; the course map shows units 1 and 2
skipped, open, with no stars, and Home's next lesson is unit 3's first. The link is gone after (once a device). Far
answers: "Let's start at the start" and lesson 1, nothing placed. A part page's arrival is offered that part's song course.
It's all on Home's first sheet, never a screen of its own: nothing under the sheet moves as it opens or goes on, Back closes it,
and its address, /learn/already, opens Home with it, for someone whose course has begun too.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO  # noqa: E402
from singing_test import STAND_IN, t  # noqa: E402


def fresh(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("""localStorage.removeItem('stackapella.ias'); localStorage.removeItem('stackapella.iasShown'); localStorage.removeItem('stackapella.arrivalPart');
        const { emptyProgress } = await import('/js/course.js'); const db = await import('/js/db.js'); await db.put('learning', emptyProgress(), 'progress');""")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-lead]')")


def under(f):
    """How tall the lead is, its title and its sheet: what's under it starts there (a member's choir may still be coming in over it)."""
    return f.js("Math.round(document.querySelector('[data-lead]').getBoundingClientRect().height)")


def on_home(f, where, below):
    """The check is Home's own sheet at `where`, and what's under it is where it was."""
    assert f.js("!!document.querySelector('[data-pa-home][data-pa-first] [data-lead] [data-lead-sheet]')"), f"{where}: not on Home's sheet"
    assert f.js("document.querySelectorAll('[data-lead]').length") == 1, f"{where}: two sheets lead"
    now = under(f)
    assert abs(now - below) <= 24, f"{where}: what's under the sheet moved, {below} px of it, now {now}"


def check(f, cents, shots=False):
    f.wait("document.querySelector('[data-ias-link]')", what="I already sing, beside Start")
    below = under(f)
    if shots:
        f.shot("link")
    f.run("document.querySelector('[data-ias-link]').click()")
    f.wait("document.querySelector('[data-ias-start]')", what="the check's start")
    if shots:
        on_home(f, "the check's start", below)
        f.no_sideways("the check's start")
        f.shot("start")
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run(STAND_IN + f" globalThis.stCents = {cents}; globalThis.stQuiet = false;")
    f.run("document.querySelector('[data-ias-begin]').click()")
    f.wait("['listening', 'hearing', 'holding'].includes(document.querySelector('[data-listening]')?.dataset.phase)", what="listening for their note")
    on_home(f, "their note", below)
    f.js("(await import('/js/creator-audio.js')).hearNotes([{ beat: 0, length: 6, pitch: 57 }], { tempo: 60 })")
    f.wait("document.querySelector('[data-ias-items]')", timeout=30, what="the items")
    on_home(f, "the items", below)
    if shots:
        f.shot("item")
    f.wait("document.querySelector('[data-ias-pass], [data-ias-fail]')", timeout=120, what="the check's end")
    on_home(f, "the check's end", below)
    f.js(f"{AUDIO}.engine.setLoopback(false)")


def closes(f):
    """Back, in the sheet and the browser's own, is Home as it was; the address opens Home with the check, begun course or not."""
    fresh(f)
    for back in ("document.querySelector('[data-ias-back]').click()", "history.back()"):
        f.wait("document.querySelector('[data-ias-link]')", what="I already sing, beside Start")
        f.run("document.querySelector('[data-ias-link]').click()")
        f.wait("location.pathname === '/learn/already' && document.querySelector('[data-ias-start]')", what="the check's start")
        f.wait("document.title.startsWith(document.querySelector('[data-lead] h1').textContent.trim())", what="the tab named")
        f.run(back)
        f.wait("location.pathname === '/' && !document.querySelector('[data-ias]') && document.querySelector('[data-ias-link]')", what="Home as it was")
    f.go("/learn/already?api=mock&scenario=&as=signedOut", "document.querySelector('[data-pa-home] [data-ias-start]')")
    f.no_sideways("the check by its address")
    f.run("""const { emptyProgress } = await import('/js/course.js'); const db = await import('/js/db.js'); await db.put('learning', { ...emptyProgress(), startedAt: Date.now() }, 'progress');""")
    f.go("/learn/already?api=mock&scenario=&as=member", "document.querySelector('[data-pa-home][data-pa-first] [data-ias-start]')")
    f.run("document.querySelector('[data-ias-back]').click()")
    f.wait("location.pathname === '/' && document.querySelector('[data-lead]:not([data-ias])')", what="their own Home")


def journey(f):
    closes(f)
    fresh(f)
    check(f, 12, shots=True)
    f.wait("document.querySelector('[data-ias-pass]')", what="a pass")
    assert f.js("document.querySelector('[data-ias-pass] h2').textContent.trim()") == t(f, "ias.pass")
    assert not f.js("document.querySelector('[data-ias-part]')"), "a part offered without a part page"
    assert f.js("document.querySelector('[data-ias-unit]').textContent.trim()") == t(f, "ias.startUnit", {"number": 3}), "Start unit 3, its number said"
    placed = f.js("JSON.parse(JSON.stringify((await import('/js/stores/learning.js')).learning.progress.placed ?? null))")
    assert placed and placed["unit"] == 3 and placed["from"] == "ias", placed
    f.no_sideways("a pass")
    f.shot("pass")
    f.run("document.querySelector('[data-ias-unit]').click()")
    f.wait("location.pathname === '/learn/3-steps-up'", what="unit 3's first lesson")
    # The map: units 1 and 2 skipped, open, no stars; Home's next is unit 3's first; the link is gone.
    f.go("/learn?api=mock&scenario=&as=member", "document.querySelector('[data-course-map]')")
    f.wait("document.querySelectorAll('[data-unit-skipped]').length === 2", what="units 1 and 2 skipped")
    f.shot("map")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-lead]')")
    f.wait("(await import('/js/stores/learning.js')).learning.course?.units", what="the course on Home")
    nxt = f.js("(await import('/js/course.js')).nextLesson((await import('/js/stores/learning.js')).learning.course.units, (await import('/js/stores/learning.js')).learning.progress)?.lesson.id")
    assert nxt == "3-steps-up", nxt
    assert not f.js("document.querySelector('[data-ias-link]')"), "offered again"

    # Far answers: Let's start at the start, lesson 1, nothing placed.
    fresh(f)
    check(f, 120)
    f.wait("document.querySelector('[data-ias-fail]')", what="not a pass")
    assert f.js("(await import('/js/stores/learning.js')).learning.progress.placed ?? null") is None, "placed on a fail"
    f.shot("fail")
    f.run("document.querySelector('[data-ias-lesson-one]').click()")
    f.wait("location.pathname === '/learn/1-comfortable'", what="lesson 1")

    # From a part page: a pass offers that part's song course.
    fresh(f)
    f.run("localStorage.setItem('stackapella.arrivalPart', JSON.stringify({ song: 'amazing-grace', part: 'alto' }))")
    check(f, 12)
    f.wait("document.querySelector('[data-ias-part]')", what="the part they came for")
    f.shot("pass-part")
    f.run("document.querySelector('[data-ias-part]').click()")
    f.wait("location.pathname === '/learn/s/amazing-grace' && location.search.includes('part=alto')", what="its song course, in that part")
    f.run("localStorage.removeItem('stackapella.arrivalPart')")


if __name__ == "__main__":
    run("already_sing", journey)
