"""The Plus courses lists (Hillel, 2026-10-28: a lean placeholder to redesign): Home's Courses row
and More courses on the Learn hub, as a free member once the courses are
open to them. A live course is a card that's one link, with the way in; the courses still to come are
quieter, their names only, and do nothing. No primary button among them. A course's end names the next to take in its
category.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from home_courses import seed, whole  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
ACCOUNT = "(await import('/js/stores/account.js')).account"
BAND = "document.querySelector('[data-home-courses]')"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def open_to_member(f):
    f.wait(f"{ACCOUNT}.me?.id", what="the account")
    f.run(f"const a = {ACCOUNT}; a.me = {{ ...a.me, plusCourses: true }};")


STORE = "(await import('/js/stores/learning.js'))"


def ends(f):
    """A whole course sung: its last lesson's end leads on to the next course along its category's path."""
    skills = f.js(f"(await import('/js/courses.js')).groupCourses({STORE}.learning.catalogue).find((g) => g.key === 'skills').entries.filter((e) => e.status === 'live').map((e) => e.id)")
    for label, kept, want, way in (
        ("course-end", seed(done=["breath"]), "pitch", "results.startCourse"),  # on, though Humming, before it, isn't sung
        ("course-end-earlier-under-way", seed(done=["breath"], under=["humming-and-lip-trills"]), "pitch", "results.startCourse"),
        ("course-end-under-way", seed(done=["breath"], under=["ear"]), "ear", "results.continueCourse"),
        ("course-end-earlier-left", seed(done=[i for i in skills if i != skills[0]]), skills[0], "results.startCourse"),
        ("course-end-category-done", seed(done=skills), None, None),
        ("course-end-not-whole", seed(under=["breath"], done=[]), None, None),  # the last lesson sung, others not
    ):
        f.run(f"{kept} await db.put('learning', progress, 'progress'); await db.get('learning', 'progress');")
        f.go("/learn/c/breath?api=mock&scenario=&as=admin", "document.querySelector('[data-course-map]')")
        f.wait(f"{STORE}.learning.coursesLoaded", what="every course's lessons")
        # Its last lesson, cut to one step that isn't sung, and not done yet.
        last = f.js(f"{STORE}.learning.courses.breath.units.at(-1).lessons.at(-1).id")
        f.run(f"""const {{ learning }} = {STORE}; const lesson = learning.courses.breath.units.at(-1).lessons.at(-1);
            lesson.steps = [learning.courses.breath.units[0].lessons[0].steps.find((s) => s.kind === 'learn')];
            const {{ [lesson.id]: _gone, ...lessons }} = learning.progress.courses.breath.lessons;
            learning.progress = {{ ...learning.progress, courses: {{ ...learning.progress.courses, breath: {{ lessons }} }} }};
            (await import('/js/router.js')).navigate('/learn/' + lesson.id);""")
        f.wait(f"location.pathname === '/learn/{last}' && document.querySelector('[data-go-on]')", what="the course's last lesson")
        f.go_on()
        f.wait("document.querySelector('[data-lesson-end] [data-end-back]')", what="the course's end")
        got = f.js("document.querySelector('[data-end-course]')?.dataset.endCourse ?? null")
        assert got == want, f"{label}: {got}, not {want}"
        primary = f.js("[...document.querySelectorAll('[data-end-next] .btn-primary')].map((b) => b.textContent.trim())")
        assert primary == [t(f, way or "course.backToCourse")], f"{label}: {primary}"
        if want:
            name = f.js(f"(await import('/js/i18n.js')).localized({STORE}.learning.catalogue.find((c) => c.id === {want!r}).title)")
            assert name in f.js("document.querySelector('[data-end-next]').textContent"), f"{label}: the course isn't named"
        f.wait("!document.querySelector('[data-game-title]')", timeout=12, what="game mode's stage clear gone")
        f.no_sideways(label)
        f.run("document.querySelector('[data-end-next]').scrollIntoView({ block: 'center' })")
        f.shot(label)
    f.run(f"{seed(done=['breath'])} await db.put('learning', progress, 'progress'); await db.get('learning', 'progress');")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("localStorage.setItem('stackapella.asks', JSON.stringify({ stopped: ['install'] }));")
    # Weeks in (Home keeps the courses out of a new singer's first week).
    f.run("const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js'); await db.put('learning', { ...emptyProgress(), startedAt: Date.now() - 30 * 86400000 }, 'progress');")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-home-courses]')")
    open_to_member(f)
    f.wait(f"{BAND}?.querySelector('[data-course-card]')", what="the Courses band")
    # Room under Home's last band, so the shot shows the cards whole.
    f.run(f"document.body.style.paddingBottom = '40vh'; {BAND}.scrollIntoView({{ block: 'start' }}); window.scrollBy(0, -16)")
    f.shot("home-band")
    # Live courses are links, with the way in; none of them a button.
    assert f.js(f"[...{BAND}.querySelectorAll('[data-course-card]')].every((c) => c.querySelector('a[href^=\"/learn/c/\"]'))"), "a live course that isn't a link"
    assert not f.js(f"{BAND}.querySelector('[data-course-card] .btn-primary, [data-course-card] button')"), "a button on a course card"
    f.no_sideways("Home's Courses band")

    f.go("/learn", "document.querySelector('[data-course-map]')")
    open_to_member(f)
    # Grouped (Your voice, Harmony and a cappella, Styles) as Home's open list is (course-card.js CourseGroups), a link each.
    f.wait("document.querySelector('[data-more-courses] [data-course-row]')", what="More courses")
    groups = f.js("[...document.querySelectorAll('[data-course-group]')].map((g) => g.dataset.courseGroup)")
    assert groups == ["skills", "harmony", "styles"], groups
    assert f.js("[...document.querySelectorAll('[data-course-row]')].every((r) => r.querySelector('a[href^=\"/learn/c/\"]'))"), "a course row that isn't a link"
    # The same courses in the same order as Home's (js/courses.js groupCourses), the easiest first.
    got = f.js("[...document.querySelectorAll('[data-course-group]')].map((g) => [...g.querySelectorAll('li')].map((l) => l.dataset.courseRow ?? l.dataset.courseSoon))")
    want = f.js("(await import('/js/courses.js')).groupCourses((await import('/js/stores/learning.js')).learning.catalogue).map((g) => g.entries.map((e) => e.id))")
    assert got == want, f"Learn's order isn't Home's: {got}"
    whole(f, "[data-more-courses]", "learn-more-courses", f.js("innerWidth"))
    f.no_sideways("the Learn hub's More courses")
    assert not f.js("document.querySelector('[data-more-courses] .btn-primary')"), "a primary button among the courses"
    # Courses still to come: dashed cards in their group, by name, doing nothing (Hillel's 3 by 3 grids, 2026-11-08).
    soon = f.js("(await import('/js/stores/learning.js')).learning.catalogue.filter((c) => c.status === 'soon').map((c) => c.title.en)")
    said = f.js("[...document.querySelectorAll('[data-course-soon]')].map((p) => p.textContent).join(' ')")
    assert all(name in said for name in soon), [n for n in soon if n not in said]
    assert not f.js("document.querySelector('[data-course-soon] a, [data-course-soon] button')"), "a course still to come that does something"
    assert not f.js("document.querySelector('[data-courses-soon]')"), "the old Coming soon line"
    # Every course of the catalogue has its cell; one column on a phone, three on a desktop.
    cells = f.js("document.querySelectorAll('[data-course-group] li').length")
    total = f.js("(await import('/js/stores/learning.js')).learning.catalogue.length")
    assert cells == total, f"{cells} cells for {total} courses"
    # The same filter chips.
    f.run("document.querySelector('[data-course-filter=harmony]').click()")
    f.wait("[...document.querySelectorAll('[data-course-group]')].map((g) => g.dataset.courseGroup).join() === 'harmony'", what="only Harmony")
    f.no_sideways("Learn's chips")
    f.run("document.querySelector('[data-course-filter=\"\"]').click()")
    f.wait("document.querySelectorAll('[data-course-group]').length === 3", what="every group")
    columns = f.js("getComputedStyle(document.querySelector('[data-course-group] ul')).gridTemplateColumns.split(' ').length")
    want = 3 if f.js("innerWidth >= 768") else 1
    assert columns == want, f"{columns} columns at {f.js('innerWidth')} px, not {want}"
    # A course under way: on top, as a card with how far you got.
    f.run("""const { learning } = await import('/js/stores/learning.js'); const id = document.querySelector('[data-course-row]').dataset.courseRow;
        const lesson = learning.courses[id].units[0].lessons[0].id;
        learning.progress = { ...learning.progress, courses: { ...(learning.progress.courses ?? {}), [id]: { lessons: { [lesson]: { stars: 2, bestPercent: 70, at: Date.now() } } } } };""")
    f.wait("document.querySelector('[data-courses-started] [data-course-progress]')", what="the course under way, on top")
    f.run("document.querySelector('[data-courses-started]').scrollIntoView({ block: 'center' })")
    f.shot("learn-soon")
    # Your courses, along the paths as the groups are, whatever order they were added or sung in.
    f.run("""const { learning } = await import('/js/stores/learning.js'); const kept = (id) => ({ lessons: { [learning.courses[id].units[0].lessons[0].id]: { stars: 2, bestPercent: 70, at: Date.now() } } });
        learning.progress = { ...learning.progress, courses: Object.fromEntries(['folk', 'pitch', 'barbershop', 'breath'].map((id) => [id, kept(id)])) };""")
    f.wait("[...document.querySelectorAll('[data-courses-started] [data-course]')].map((e) => e.dataset.course).join() === 'breath,pitch,barbershop,folk'", what="your courses along the paths")
    ends(f)


if __name__ == "__main__":
    run("plus_courses_list", journey)
