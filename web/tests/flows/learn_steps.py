"""The course's Learn steps (Hillel): a headline takeaway, numbered step cards, and a picture
beside them on a wide screen (above them on a phone); breathing as a living flower that opens on
the in-breath and folds on "sss". Units 1 and 2 open by singing instead (Hillel, 2026-12-10), so the
flower is seen in the breathing course and the ladder in unit 3. Shot in Stage dark and Warm light.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import progress  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
UNITS_1_2 = ("1-comfortable", "1-match", "1-high-low", "1-breath", "1-challenge", "2-hold", "2-drone", "2-vowels", "2-challenge")


def learn_step(f, lesson, course=None):
    """The lesson's first step, a Learn step as the course writes it: its takeaway and its numbered cards."""
    f.go(f"/learn/{lesson}", "document.querySelector('[data-step-points]')")
    where = f"/course/plus/{course}/course.json" if course else "/course/course.json"
    step = f.js(f"(await (await fetch('{where}')).json()).units.flatMap((u) => u.lessons).find((l) => l.id === '{lesson}').steps[0]")
    assert step["kind"] == "learn", f"{lesson} doesn't open on a Learn step"
    f.wait_text(step["headline"]["en"])
    assert f.js("document.querySelectorAll('main ol li').length") == len(step["steps"]) == 3, f"{lesson}: three step cards"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    # Staff: the mock's plain member has no Plus courses (plus_courses.py), and a guest is asked for an account from lesson 2.
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    progress(f, {lesson: {"stars": 2, "bestPercent": 80, "at": 0} for lesson in UNITS_1_2}, 200, extra=", startedAt: Date.now() - 20 * 86400000, home: 57, range: { low: 50, high: 70 }")
    for theme in ["stage-dark", "warm-light"]:
        colour, mode = theme.split("-")
        f.run(f"localStorage.setItem('stackapella.appearance', {json.dumps(json.dumps({'mode': mode, 'colour': colour}))}); window.stackapellaTheme.apply();")
        learn_step(f, "br-1-long", course="breath")
        f.wait("document.querySelector('main canvas')", what="the breathing picture")
        f.wait_text(t(f, "learnVisual.breatheIn"))
        time.sleep(2.5)
        f.shot(f"breath-{theme}")
        learn_step(f, "3-steps-up")
        f.wait("document.querySelector('.learn-visual svg')", what="the ladder picture")
        f.shot(f"ladder-{theme}")
    f.run("localStorage.removeItem('stackapella.appearance'); window.stackapellaTheme.apply();")


if __name__ == "__main__":
    run("learn_steps", journey)
