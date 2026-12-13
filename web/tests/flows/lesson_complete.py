"""The lesson complete screen (Hillel's design, 2026-12-07; js/components/lesson-complete.js): a lesson mid-unit, a unit's
end and a course's end each say which is complete, with the unit's lessons ticked, Sing again on this one's row, and what's
next with the one primary (in view on a phone without a scroll), Back to the course and, when it's due, one Share. The beginner
course's first unit has it since the launch (js/results.js FIRST_UNIT_NEW_END). Both skins.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from first_week_a11y import checked  # noqa: E402
from flow import run  # noqa: E402
from unit_song import FIND, t  # noqa: E402

STORE = "(await import('/js/stores/learning.js')).learning"
END = "document.querySelector('[data-lesson-complete]')"
PHONE_FOLD = 664  # an iPhone's page with Safari's bars showing


def lesson_end(f, course, unit, lesson, before=None, percent=82, stars=2, share=False):
    """The end of a lesson (by its place), the lessons before it sung; `course` None is the beginner course."""
    f.go("/learn?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.wait(f"(async () => {STORE}.course && {STORE}.coursesLoaded)()" if not course else f"(async () => {{ const s = await import('/js/stores/learning.js'); await s.loadPlusCourses(); return !!s.learning.course && !!s.learning.courses[{course!r}]; }})()", timeout=30, what="the course")
    lesson_id = f.js(f"({f'{STORE}.courses[{course!r}]' if course else f'{STORE}.course'}).units.at({unit}).lessons.at({lesson}).id")
    f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const {{ learning }} = await import('/js/stores/learning.js');
        const course = {f'learning.courses[{course!r}]' if course else 'learning.course'}; const all = course.units.flatMap((u) => u.lessons);
        const to = all.findIndex((l) => l.id === {lesson_id!r}); const kept = Object.fromEntries(all.slice(0, to).map((l) => [l.id, {{ stars: 2, bestPercent: 80, at: Date.now() - 86400000 }}]));
        learning.progress = {{ ...emptyProgress(), startedAt: Date.now() - 40 * 86400000, home: 57, range: {{ low: 50, high: 67 }}, {f'courses: {{ [{course!r}]: {{ lessons: kept }} }}' if course else 'lessons: kept'} }};
        {f"for (const l of learning.course.units[0].lessons) learning.progress.lessons[l.id] = {{ stars: 2, bestPercent: 80, at: Date.now() - 9 * 86400000 }};" if course else ''}
        localStorage.setItem('stackapella.weekSongAsked', '1');
        for (const k of Object.keys(sessionStorage)) if (/share|offer/i.test(k) && !/mock/i.test(k)) sessionStorage.removeItem(k);
        (await import('/js/router.js')).navigate('/learn/{lesson_id}');""")
    f.wait(f"location.pathname === '/learn/{lesson_id}' && !!{FIND}?.proxy.entry", what="the lesson")
    f.wait("!document.querySelector('[data-game-title]')", timeout=12, what="the title card gone")
    keep = f"learning.progress.courses[{course!r}].lessons" if course else "learning.progress.lessons"
    f.run(f"""const {{ learning }} = await import('/js/stores/learning.js'); const {{ endLine, levelWord }} = await import('/js/results.js'); const {{ levelFor }} = await import('/js/course.js');
        const view = {FIND}.proxy; const unit = view.entry.unit;
        {keep}[{lesson_id!r}] = {{ stars: {stars}, bestPercent: {percent or 'null'}, at: Date.now() }};
        {"view.result = { percent: 82, chart: { dots: [{ at: 0, midi: 60, in: true }, { at: 0.1, midi: 60, in: true }], target: [{ start: 0, end: 2, pitch: 60 }], cents: 50, lit: 4, hold: 3 } };" if share else ''}
        view.done = {{ stars: {stars}, xp: 30, percent: {'null' if percent is None else percent}, word: levelWord({stars}, {percent or 100}), line: endLine({{ stars: {stars}, before: 0, scored: true }}), label: null, tip: null, first: true, fresh: true, streak: 3, streakNew: false, place: unit.lessons.findIndex((l) => l.id === {lesson_id!r}) + 1, total: unit.lessons.length, unit: view.entry.unitIndex + 1, sharpened: false, levelledUp: false, level: levelFor(340) }};""")
    f.wait("document.querySelector('[data-lesson-end]')", what="the lesson's end")
    f.run("window.scrollTo(0, 0); await new Promise((r) => setTimeout(r, 2200))")
    return lesson_id


def start_unit(f):
    return t(f, "game.startStage" if f.skin == "game" else "results.startUnit")


def one_screen(f, label, kind, primary, ticked):
    assert f.js(f"{END}?.dataset.endCase") == kind, f"{label}: {f.js(f'{END}?.dataset.endCase')}"
    buttons = f.js("[...document.querySelectorAll('[data-ui=screen] .btn-primary')].map((b) => b.textContent.trim())")
    assert buttons == [primary], f"{label}: {buttons}"
    assert f.js(f"{END}.querySelectorAll('ol > li:is([data-state=done], [data-state=now])').length") == ticked, f"{label}: the ticks"
    assert f.js(f"{END}.querySelector('li[data-state=now] [data-end-replay]')?.textContent.trim()") == t(f, "results.singAgain"), f"{label}: Sing again on this lesson's row"
    assert f.js("document.querySelectorAll('[data-end-back]').length") == 1, f"{label}: one way back"
    if f.size == "phone":
        bottom = f.js(f"Math.round({END}.querySelector('.btn-primary').getBoundingClientRect().bottom)")
        assert bottom <= PHONE_FOLD, f"{label}: the primary ends at {bottom} px on a phone"
    f.no_sideways(label)
    f.run("window.scrollTo(0, 0)")
    f.shot(label)


def journey(f):
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    # Mid-unit: the lesson is what's complete, the ones to come not ticked.
    lesson_end(f, "breath", 0, 1, share=True)
    one_screen(f, "mid-unit", "lesson", t(f, "course.next"), 2)
    # A unit's end: the next unit is what's next.
    lesson_end(f, "breath", 1, -1)
    one_screen(f, "unit-end", "unit", start_unit(f), 4)
    # The whole course: the next course to take.
    lesson_end(f, "breath", -1, -1)
    f.wait("document.querySelector('[data-end-course]')", what="the next course")
    one_screen(f, "course-end", "course", t(f, "results.startCourse"), 4)
    # The beginner course's unit 2 end: stars in game mode, and its song as the one offer.
    lesson_end(f, None, 1, -1, percent=96, stars=3)
    f.wait("document.querySelector('[data-unit-song]')", what="unit 2's song")
    one_screen(f, "unit-end-offer", "unit", start_unit(f), 4)
    # Its first unit: the new end since the launch (js/results.js FIRST_UNIT_NEW_END), the one it had before.
    new_first = f.js("(await import('/js/results.js')).FIRST_UNIT_NEW_END")
    lesson_end(f, None, 0, 2)
    assert f.js(f"!!{END}") == new_first, f"the beginner course's first unit: the new end exactly when its switch is on ({new_first})"
    f.shot("first-unit-end")
    # Its last lesson, a take worth sharing and the unit done: one Share, never the unit's and the take's side by side.
    lesson_end(f, None, 0, -1, share=True)
    labels = json.dumps([t(f, "results.share.button"), t(f, "results.share.result"), t(f, "boards.challenge.button"), t(f, "voiceCard.share")])
    shares = f.js(f"[...document.querySelectorAll('[data-ui=screen] button')].filter((b) => b.getClientRects().length && {labels}.includes(b.textContent.trim())).length")
    assert shares <= 1, f"unit 1's last lesson: {shares} Share buttons"
    assert f.js("!!document.querySelector('[data-voice-card]')"), "unit 1 done: the voice card"
    f.shot("first-unit-last")
    # Accessible in every theme (the last one it leaves on is light).
    lesson_end(f, "breath", -1, -1)
    f.wait("document.querySelector('[data-end-course]')", what="the next course")
    checked(f, "course-end")
    f.run("window.scrollTo(0, 0)")
    f.shot("course-end-light")


if __name__ == "__main__":
    run("lesson_complete", journey)
