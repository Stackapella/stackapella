"""More singing in units 1 and 2 (js/sing2.js; Hillel, 2026-12-10), on the mock:
1. Off, a lesson is as written: its card to read first.
2. On (?sing2=1), it opens by singing: unit 1's Higher and lower with "Up and back", in turns (sing2 turns unit 1's on).
3. Two goes that aren't heard offer "Sing it with the guide", and it sings with them.
4. Unit 2's Hold a note opens on three beats.
The course pinned may not carry the steps yet: a lesson without them gets ones shaped like the course's, so this checks the
app's side either way. SHOTS=1 for pictures (the accessibility checks change the theme); ES=1 in Spanish.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from game_boss import progress  # noqa: E402
from own_choir import checked as check_theme  # noqa: E402
from turns import AUDIO, DONE, EX, GO, LANG, stage, t  # noqa: E402

UNIT_1 = {lesson: {"stars": 2, "bestPercent": 80, "at": 0} for lesson in ("2-hold", "2-drone", "2-vowels", "2-challenge")}
FIRST = "document.querySelector('[data-step-points], [data-turns], [data-play-disc]')"


def steps_for(lesson):
    """The course's own sing2 steps, or ones shaped like them (the pin may not have them yet)."""
    up = {"kind": "play", "headline": {"en": "Up and back"}, "text": {"en": "Notes go higher or lower than your easy note. Listen: up, then back. Then sing it."},
          "exercise": {"tempo": 72, "turn": True, "notes": [{"beat": 0, "length": 2, "step": 0, "lyric": "oo"}, {"beat": 3, "length": 2, "step": 4, "lyric": "oo"}, {"beat": 6, "length": 2, "step": 0, "lyric": "oo"}]}}
    hold = {"kind": "play", "headline": {"en": "Three beats"}, "text": {"en": "A steady note doesn't wobble or slide. Breathe low, start right on the note, and hold it for three beats."},
            "exercise": {"tempo": 72, "turn": True, "score": "hold", "notes": [{"beat": 0, "length": 3, "step": 0, "lyric": "oo"}]}}
    return json.dumps({"1-high-low": up, "2-hold": hold}.get(lesson))


def open_lesson(f, lesson, on):
    f.go(f"/learn/{lesson}?api=mock&scenario=&as=member&sing2={'1' if on else '0'}{LANG}", "document.querySelector('main h1, [data-step-line]')")
    f.run(f"""const {{ learning }} = await import('/js/stores/learning.js');
        const lesson = learning.course.units.flatMap((u) => u.lessons).find((l) => l.id === {json.dumps(lesson)});
        const first = {steps_for(lesson)};
        if (first && !lesson.variants?.['sing2-b']) lesson.variants = {{ ...lesson.variants, 'sing2-b': {{ steps: [first, ...lesson.steps.filter((s) => s.kind !== 'learn')] }} }};""")
    f.wait(FIRST, what="the lesson's first step")
    f.wait("!document.querySelector('[data-game-title]')", timeout=10, what="game mode's stage card gone")
    f.js("new Promise((r) => setTimeout(r, 400))")


def journey(f):
    failures = []
    f.go("/settings?api=mock&scenario=&as=member&turns=0", "document.querySelector('h1')")
    f.run("sessionStorage.setItem('stackapella.headphones', '1');")
    f.mic_checked()
    progress(f, {**DONE, **UNIT_1}, 200, extra=", startedAt: Date.now() - 20 * 86400000, home: 57, range: { low: 50, high: 70 }")

    # 1. Off (only while the switch is: ?sing2=0 can't turn the launch's constant off): the card first.
    if not f.js("(await import('/js/sing2.js')).SING2"):
        open_lesson(f, "1-high-low", on=False)
        assert f.js("!!document.querySelector('[data-step-points]')") and not f.js(f"!!{EX}"), "off: not the lesson as written"

    # Match a note opens on Wait for me, its title short and the card's words under it (when the course has them).
    open_lesson(f, "1-match", on=True)
    if f.js("!!document.querySelector('[data-step-sub]')"):
        assert len(f.js("document.querySelector('[data-step-line]').textContent.trim()")) <= 30, "Match a note's title isn't short"
        f.shot("unit1-match")

    # 2. On: singing first, in turns.
    open_lesson(f, "1-high-low", on=True)
    f.wait(EX, what="unit 1's first step, sung, in turns")
    assert not f.js("!!document.querySelector('[data-step-points]')"), "on: the card is still there"
    title = f.js("document.querySelector('[data-turn-title]').textContent.trim()")
    assert title and "Up and back" in title or LANG, f"its title: {title!r}"
    stage(f, "idle")
    f.no_sideways("the lesson's first step")
    f.shot("unit1-open")
    if not os.environ.get("SHOTS"):
        check_theme(f, "sing2-unit1", failures)

    # 3. Two goes nobody sings: then Sing it with the guide, which sings with them.
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run(f"{GO}.click()")
    stage(f, "listen")
    stage(f, "ready")
    for go in (1, 2):
        f.run(f"{GO}.click()")
        f.wait(f"{AUDIO}.engine.playing?.recording", what=f"go {go}")
        stage(f, "done", timeout=40)
        f.wait("!document.querySelector('[data-turn-go]').disabled", what=f"go {go} scored")
    f.wait("document.querySelector('[data-sing-with-guide]')", what="Sing it with the guide, after two weak goes")
    assert f.js("document.querySelectorAll('[data-sing-with-guide]').length") == 1, "the guide offered twice"
    f.run("scrollTo(0, 0)")
    f.shot("unit1-guide")
    f.run("document.querySelector('[data-sing-with-guide]').click()")
    f.wait_text(t(f, "course.withGuideNote"))
    f.run(f"{GO}.click()")
    f.js(f"{AUDIO}.engine.setLoopback(false)")

    # 4. Unit 2: Hold a note opens on three beats.
    open_lesson(f, "2-hold", on=True)
    f.wait(EX, what="unit 2's first step, sung")
    notes = f.js("(async () => { const { learning } = await import('/js/stores/learning.js'); const { lessonFor } = await import('/js/experiments.js'); const l = learning.course.units.flatMap((u) => u.lessons).find((x) => x.id === '2-hold'); return lessonFor(l).lesson.steps[0].exercise.notes.map((n) => n.length); })()")
    assert notes == [3], f"Hold a note's first hold: {notes}"
    stage(f, "idle")
    f.shot("unit2-open")
    if not os.environ.get("SHOTS"):
        check_theme(f, "sing2-unit2", failures)

    f.run("sessionStorage.removeItem('stackapella.sing2'); sessionStorage.removeItem('stackapella.turns')")
    assert not failures, failures


if __name__ == "__main__":
    run("sing2", journey)
