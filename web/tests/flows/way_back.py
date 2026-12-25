"""A way back for everyone (docs/coming-back-plan.md, Now 1), against the mock, a guest on their first day, phone and
desktop: lesson 1's end says "Tomorrow: your note in the chord again. About a minute." under the result, with Add
tomorrow to my calendar as a text link (Next lesson stays the one primary); it opens Morning or Evening, and one makes a
calendar entry on the device, counted cal_tomorrow_shown:l1, cal_tomorrow_tap:l1 and cal_at:evening, marked for the
day so the first session's wrap doesn't ask for it again. Then the wall (lesson 2, a guest) shows its way back at once,
before Not now, on phones too. Accessibility of the end and the wall: first_week_a11y's check.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_real import VIEW, finish_scored, lesson_open, walk_steps  # noqa: E402
from own_choir import checked as check  # noqa: E402  (first_week_a11y's check, asking for less motion)

SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
CATCH = """window.saved = []; const real = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () { if (this.download) window.saved.push(this.download); else real.call(this); };"""


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run("localStorage.clear(); sessionStorage.clear();")
    f.mic_checked()
    f.run("globalThis.countsSent = []")

    # Lesson 1's end: the line for tomorrow and its calendar link, under the result.
    f.go("/learn/1-comfortable?api=mock&scenario=&as=signedOut", "document.querySelector('main')")
    lesson_open(f, "1-comfortable")
    walk_steps(f, "1-comfortable")
    finish_scored(f)
    f.wait("document.querySelector('[data-lesson-end] [data-end-tomorrow] [data-tomorrow-line]')", what="tomorrow's line at lesson 1's end")
    line = f.js("document.querySelector('[data-tomorrow-line]').textContent.trim()")
    assert line == t(f, "courses.wall.tomorrowLine"), line
    link = f.js("document.querySelector('[data-end-tomorrow] [data-calendar]').className")
    assert "btn-" not in link, f"a text link, never a second button: {link}"
    assert f.js("document.querySelectorAll('[data-lesson-end] .btn-primary').length") == 1, "Next lesson stays the one primary"
    f.run("document.querySelector('[data-end-tomorrow]').scrollIntoView({ block: 'center' })")
    f.shot("lesson1-end")
    f.run(CATCH)
    f.run("document.querySelector('[data-end-tomorrow] [data-calendar]').click()")
    f.wait("document.querySelectorAll('[data-end-tomorrow] [data-calendar-at]').length === 2", what="morning or evening")
    f.shot("lesson1-times")
    f.run("document.querySelector('[data-end-tomorrow] [data-calendar-at=evening]').click()")
    f.wait("window.saved.length === 1 && window.saved[0].endsWith('.ics')", what="tomorrow's entry")
    f.wait("document.querySelector('[data-end-tomorrow] [data-tomorrow-added]')", what="the entry made, said")
    f.wait(f"{SENT}.then((kinds) => ['cal_tomorrow_shown:l1', 'cal_tomorrow_tap:l1', 'cal_at:evening'].every((k) => kinds.includes(k)))", what="shown, made and its time counted")
    assert f.js("(async () => (await import('/js/next-up.js')).calendarAddedToday())()"), "the wrap would ask again today"
    entry = f.js("(async () => (await import('/js/next-up.js')).calendarEntry('1-match', 'evening', new Date(), (await import('/js/i18n.js')).t('courses.wall.tomorrowTitle')).replace(/\\r\\n /g, ''))()")
    assert "SUMMARY:" + t(f, "courses.wall.tomorrowTitle").replace(",", "\\,") in entry and "ref=back-calendar" in entry, entry
    failures = []
    check(f, "way-back-end", failures)
    assert not failures, "\n".join(failures)

    # The wall (Hillel's design, 2026-12-14): the way back for later under Not right now, as two cards (never a second
    # button beside the account's), counted shown once it opens.
    f.go("/learn/1-match?api=mock&scenario=&as=signedOut", "document.querySelector('[data-needs-account]')")
    assert not f.js("document.querySelector('[data-wall-later]')"), "Not right now opened by itself"
    f.run("document.querySelector('[data-wall-not-now]').click()")
    f.wait("document.querySelector('[data-wall-later] [data-wall-back] [data-calendar]')", what="the wall's way back, under Not right now")
    back = f.js("[...document.querySelectorAll('[data-wall-back] button')].map((b) => b.className)")
    assert back and not any("btn-" in c for c in back), back
    f.wait(f"{SENT}.then((kinds) => kinds.includes('cal_tomorrow_shown:wall'))", what="the wall's way back counted shown")
    f.run("document.querySelector('[data-wall-back]').scrollIntoView({ block: 'center' })")
    f.shot("wall")
    check(f, "way-back-wall", failures)
    assert not failures, "\n".join(failures)
    f.no_sideways("the wall")


if __name__ == "__main__":
    run("way_back", journey)
