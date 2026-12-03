"""Learn it by heart (docs/by-heart-plan.md): the Coach's By heart step, between On your own and Record, on Amazing
Grace's alto. Its three passes are listed with what each leaves you. Pass 1 plays the whole part with your guide quieter.
Pass 2 hears your guide only on each phrase's first note, set on the audio clock (the guide's gain in windows). Pass 3
has no guide and no words (no lyric line) while the other parts sing. Each pass sung through ends on its card, the
notes lit, Next pass and Again; the last says "You sang it by heart" with Record next. The passes are kept for the part.
(Each pass is jumped to its last seconds, so the flow doesn't sing the whole song three times.)
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_a11y import checked  # noqa: E402
from sing import new_project, step_action, t  # noqa: E402

SESSION = "(await import('/js/stores/session.js'))"
GUIDE = f"(await import('/js/audio.js')).engine.parts.get((await import('/js/practice.js')).guideId({SESSION}.session.focusPart.id))"


def to_the_end(f, n):
    """The pass, already playing, jumped to its last seconds; its card when it ends."""
    f.wait(f"{SESSION}.session.playing && {SESSION}.session.practice.heartPass === {n}", timeout=40, what=f"pass {n} playing")
    f.run(f"const s = {SESSION}; s.seek(Math.max(0, s.session.contentLength - 2.5));")
    f.wait(f"document.querySelector('[data-heart-done][data-pass=\"{n}\"]')", timeout=60, what=f"pass {n}'s card")


def journey(f):
    f.go("/", "document.querySelector('#app main, #app h1, #app header')")
    f.mic_checked()
    grace = new_project(f, "amazing-grace")
    f.go(f"/p/{grace}/sing", "document.querySelector('h1')")
    f.wait_text(t(f, "sing.chooser.title"))
    alto = t(f, "parts.alto")
    f.run("document.querySelector('[data-way=parts]').click()")
    f.wait_text(t(f, "sing.chooser.yourPart"))
    alto_button = f"[...document.querySelectorAll('main button, .card-interactive')].find((b) => b.textContent.includes({alto!r}))"
    f.wait(alto_button, what="the alto to choose")
    f.run(f"{alto_button}.click()")
    f.wait("document.querySelector('[data-coach]')", what="the coach")
    # The ladder: five steps, By heart fourth.
    names = f.js("[...document.querySelectorAll('[data-coach] [data-step-name]')].map((n) => n.textContent.trim())")
    assert names == [t(f, f"sing.coach.step.{s}") for s in ("listen", "singAlong", "own", "heart", "record")], names
    f.run("document.querySelectorAll('[data-coach] [data-step-name]')[3].closest('button').click()")
    f.wait_text(t(f, "sing.coach.hint.heart"))
    assert f.js("document.querySelectorAll('[data-heart-passes] [data-pass]').length") == 3, "three passes"
    f.no_sideways("By heart")
    f.shot("step")
    checked(f, "by_heart-step")

    # Pass 1: the guide quieter, sung through.
    step_action(f, "sing.coach.action.heart", {"part": alto, "number": 1})
    to_the_end(f, 1)
    assert f.js("!!document.querySelector('[data-heart-lit]')"), "the notes lit"
    f.shot("pass-1")
    checked(f, "by_heart-pass-1")
    # Pass 2: the guide in windows on the audio clock.
    f.run("document.querySelector('[data-heart-next]').click()")
    f.wait(f"{SESSION}.session.playing && {SESSION}.session.practice.heartPass === 2", timeout=40, what="pass 2 playing")
    f.wait(f"{GUIDE}?.windowed === true", what="the guide heard only on first notes")
    to_the_end(f, 2)
    # Pass 3: no guide, no words.
    f.run("document.querySelector('[data-heart-next]').click()")
    f.wait(f"{SESSION}.session.playing && {SESSION}.session.practice.heartPass === 3", timeout=40, what="pass 3 playing")
    assert not f.js("document.querySelector('[data-next-line]')"), "the words on pass 3"
    f.shot("pass-3-playing")
    to_the_end(f, 3)
    assert f.js("document.querySelector('[data-heart-done] h1').textContent.trim()") == t(f, "sing.heart.done")
    assert f.js("!!document.querySelector('[data-heart-record]')"), "Record next"
    kept = f.js(f"JSON.parse(JSON.stringify({SESSION}.session.practice.progress?.alto?.heart ?? null))")
    assert kept and kept["pass"] == 3 and kept.get("doneAt"), kept
    assert f.js(f"{SESSION}.session.practice.heartPass") == 0, "the pass outlived the run"
    f.shot("done")
    checked(f, "by_heart-done")


if __name__ == "__main__":
    run("by_heart", journey)
