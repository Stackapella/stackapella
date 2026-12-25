"""What a lesson earned, quietly (docs/one-look-ux.md, section 3): its own row says its XP, and the level on the day it changes. Days in
a row are never said (Hillel, 2026-12-24), and with stars and badges off neither shows.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from eight_themes import every_theme  # noqa: E402
from help_shots import t  # noqa: E402

END = "document.querySelector('#end-test')"


def mount(f, levelled=False):
    f.run(f"""const {{ createApp, h }} = await import('vue');
        const {{ t }} = await import('/js/i18n.js');
        const {{ LessonEnd }} = await import('/js/components/results.js');
        const {{ levelFor }} = await import('/js/course.js');
        const {{ levelWord }} = await import('/js/results.js');
        document.querySelector('#end-test')?.remove();
        const box = Object.assign(document.createElement('main'), {{ id: 'end-test', className: 'fixed inset-0 z-40 overflow-auto bg-ink p-6' }});
        document.body.append(box);
        const done = {{ stars: 2, xp: 20, level: {{ ...levelFor(150), level: 3 }}, levelledUp: {str(levelled).lower()}, word: levelWord(2, 82), fresh: true, percent: 82, place: 3, total: 5, unit: 2 }};
        const app = createApp({{ render: () => h(LessonEnd, {{ done, path: [], next: null }}) }});
        app.config.globalProperties.t = t;
        app.mount(box);""")
    f.wait("document.querySelector('[data-lesson-end]')", what="the lesson end")


def journey(f):
    f.go("/settings?api=mock&as=signedOut", "document.querySelector('#app main')")
    xp, level = t(f, "results.xp", {"xp": 20}), t(f, "results.level", {"level": 3})
    # Three days sung in a row: the end of the lesson says nothing of them.
    f.run("""const { learning } = await import('/js/stores/learning.js'); const { dayOf } = await import('/js/course.js');
        learning.progress = { ...learning.progress, practice: Object.fromEntries([0, 1, 2].map((n) => [dayOf(Date.now() - n * 86400000), 400])) };""")
    mount(f)
    f.wait(f"{END}.innerText.includes({xp!r})", what="the lesson's XP")
    said = f.js(f"{END}.innerText")
    assert level not in said and "streak" not in said.lower() and "in a row" not in said, f"only the XP: {said}"
    f.no_sideways("the lesson end")
    f.shot("xp")
    every_theme(f, "the lesson end")
    mount(f, levelled=True)
    said = f.js(f"{END}.innerText")
    assert xp in said and level in said, f"the level, the day it changes: {said}"
    f.run("await (await import('/js/stores/appearance.js')).setRewards(false)")
    mount(f, levelled=True)
    said = f.js(f"{END}.innerText")
    assert level not in said and "XP" not in said, f"off: {said}"
    f.run("localStorage.removeItem('stackapella.rewards')")


if __name__ == "__main__":
    run("lesson_xp", journey)
