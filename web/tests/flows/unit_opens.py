"""A unit opens once the one before is finished (js/course.js unitOpen): a singer whose saved progress has every unit 1 lesson on
one star, too few to open unit 2 before, comes back and goes on to it: Home's next lesson, the course map and the lesson itself.
With one lesson left it stays closed, and says what opens it, in English and Spanish, with nothing past a phone's edge.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import SIZES, run  # noqa: E402
from help_shots import t  # noqa: E402
from home_plan import UNIT1  # noqa: E402

NEXT = "(({ nextLesson }, { learning }) => learning.course ? nextLesson(learning.course.units, learning.progress).lesson.id : null)(await import('/js/course.js'), await import('/js/stores/learning.js'))"


def saved(f, lessons):
    """Progress as a device kept it, read by a fresh page."""
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run(f"""const db = await import('/js/db.js'); const {{ emptyProgress }} = await import('/js/course.js');
        await db.put('learning', {{ ...emptyProgress(), startedAt: Date.now() - 3 * 86400000, home: 57, range: {{ low: 50, high: 67 }},
            lessons: Object.fromEntries({json.dumps(lessons)}.map((id, i) => [id, {{ stars: 1, bestPercent: 40, at: Date.now() - 2 * 86400000 + i * 60000 }}])), xp: {{ total: 75, days: {{}} }} }}, 'progress');
        await db.get('learning', 'progress');""")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.wait(f"({NEXT}) !== null", what="the course")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    units = f.js("(await (await fetch('/course/course.json')).json()).units.map((u) => ({ id: u.id, lessons: u.lessons.map((l) => l.id) }))")
    assert units[0]["lessons"] == UNIT1, f"unit 1's lessons: {units[0]['lessons']}"
    second = units[1]["lessons"][0]
    saved(f, UNIT1)
    assert f.js(NEXT) == second, f"next is {f.js(NEXT)}, not {second}"
    title = f.js(f"(await import('/js/i18n.js')).localized((await import('/js/stores/learning.js')).learning.course.units[1].lessons[0].title)")
    f.wait(f"document.querySelector('main').textContent.includes({json.dumps(title)})", what=f"Home names {title}")
    f.go("/learn?api=mock&scenario=&as=member", f"document.querySelector('[data-unit=\"{units[1]['id']}\"] [data-picked-lesson]')")
    assert not f.js("document.querySelector('[data-lesson-locked]')"), "unit 2 still says it's locked"
    f.shot("map-open")
    f.run(f"(await import('/js/router.js')).navigate('/learn/{second}')")
    f.wait("location.pathname.startsWith('/learn/') && document.querySelector('[data-go-on]')", what="unit 2's first lesson")
    # One lesson left: closed, and it says what opens it.
    saved(f, UNIT1[:-1])
    assert f.js(NEXT) == UNIT1[-1], f"next is {f.js(NEXT)}"
    for lang in ("es", "en"):
        f.run(f"await (await import('/js/i18n.js')).chooseLanguage({lang!r})")
        f.run("(await import('/js/router.js')).navigate('/learn')")
        f.wait("document.querySelector('[data-course-map] [data-unit-head]')", what="the map")
        head = f"document.querySelector('[data-unit=\"{units[1]['id']}\"] [data-unit-head]')"
        words = t(f, "course.mapToOpen", {"stars": 4, "need": 10, "number": 1}) if f.skin == "game" else t(f, "course.mapOpensAfter", {"number": 1})
        f.wait(f"{head}.textContent.includes({json.dumps(words)})", what=words)
        if f.size == "phone":
            for width in (390, 320):
                f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 800, "deviceScaleFactor": 2, "mobile": True})
                f.wait(f"innerWidth === {width}", what=f"{width} wide")
                f.no_sideways(f"the map at {width}, {lang}")
                assert f.js(f"(() => {{ const h = {head}; const r = h.getBoundingClientRect().right; return [...h.querySelectorAll('*')].every((e) => e.getBoundingClientRect().right <= r + 1); }})()"), f"unit 2's words run off at {width}, {lang}"
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": SIZES["phone"][0], "height": SIZES["phone"][1], "deviceScaleFactor": 2, "mobile": True})
        f.run(f"{head}.click()")
        f.wait("document.querySelector('[data-lesson-locked]')", what="the locked line")
        locked = t(f, "course.locked") if f.skin == "game" else t(f, "course.lockedSerious")
        assert f.js("document.querySelector('[data-lesson-locked]').textContent.trim()") == locked
        f.shot(f"map-closed-{lang}")
        f.run("(await import('/js/router.js')).navigate('/settings')")
        f.wait("location.pathname === '/settings'", what="away")


if __name__ == "__main__":
    run("unit_opens", journey)
