"""Sing's Notes view on a phone: however long the line saying what's next ("Next: G4 on 'grace,', then F#4 on 'how'"), the
lane is the screen's width, so its notes aren't cut off and its now line stays put as the song moves on. In the old game look,
whose letters were wide, it was 471 px on a 390 px phone (2026-12-08); now a line that doesn't fit says the next note alone, whole, never cut short with dots. In English and Spanish, along the first line.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import SESSION, clear_projects, new_song  # noqa: E402

LANE = "[data-ui=sing-stage] canvas"
MEASURE = f"""(() => {{ const r = document.querySelector('{LANE}').getBoundingClientRect(); const next = document.querySelector('[data-now-next]');
    return {{ left: r.left, right: r.right, screen: document.documentElement.clientWidth, cut: !!next && next.scrollWidth > next.clientWidth, next: next?.innerText ?? '' }}; }})()"""


def journey(f):
    f.go("/voice", "document.querySelector('#app header, #app main')")
    f.mic_checked()
    clear_projects(f)
    song = new_song(f)
    for language in ("en", "es"):
        f.go(f"/p/{song}/sing?lang={language}", "document.querySelector('#app header')")
        f.wait(f"{SESSION}.session.parts.length > 3", what="the parts")
        f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'whole', view: 'notes', fitSaid: true, keyChosen: true }};
            s.practise(s.session.parts.find((p) => p.templatePartKey === 'alto')); s.savePractice();""")
        f.wait(f"document.querySelector('{LANE}') && document.documentElement.lang.startsWith('{language}')", what=f"the lane, in {language}")
        seen = []
        for beat in range(0, 40, 3):
            f.run(f"{SESSION}.seek({beat} * 60 / 80)")
            time.sleep(0.15)
            seen.append(f.js(MEASURE))
        wide = [s for s in seen if s["left"] < -0.5 or s["right"] > s["screen"] + 0.5]
        assert not wide, f"{language}: the lane runs off the screen: {wide[:2]}"
        # What's next is said, and whole: on the smallest phone too, where the longest lines give up their second note.
        assert any(s["next"].strip() for s in seen), f"{language}: nothing says what's next"
        cut = [s["next"] for s in seen if s["cut"]]
        assert not cut, f"{language}: cut short: {cut[:2]}"
        f.shot(f"notes-{language}")


if __name__ == "__main__":
    run("notes_fit", journey, sizes=("phone", "se", "desktop"))
