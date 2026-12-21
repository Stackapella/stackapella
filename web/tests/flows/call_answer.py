"""A call and response (`turn` with `answer`; js/components/exercise.js `calling`): while the call plays, the lane shows
the call's own notes and words, dimmed as heard-only, and from your turn your answer's. Sea shanties' sh-1-answer step 2
(the host, 2026-12-21: "the notes I heard didn't match the lyrics that were written on the screen"): "What shall we do
with a drunken sailor" while the shantyman sings, then "Hoo- ray and up she ri- ses" to sing. The lane keeps its frame
across the switch. Phone shots of both halves; both skins in the land chain.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO  # noqa: E402
from course_folk import ROUTER, open_course  # noqa: E402

COURSE = "sea-shanties"
LANE = "[...document.querySelectorAll('[data-lane-note]')]"
WORDS = "JSON.stringify([document.querySelectorAll('[data-lane-note]').length, document.querySelector('[data-lane-note]').parentElement.textContent])"
KINDS = f"[...new Set({LANE}.map((e) => e.dataset.laneNote))].join(',')"
STATUS = "document.querySelector('[data-lane-status]')?.textContent.trim()"
TOP = "Math.round(document.querySelector('[data-lane-note]').getBoundingClientRect().top)"


def same(shown, lyrics):
    """The lane's notes are these: one each, and their words on the lane (a short note's word sits over it, and one that
    would collide with its neighbour's is left out, so all but two at most), the first among them."""
    count, text = json.loads(shown)
    return count == len(lyrics) and lyrics[0] in text and sum(1 for lyric in lyrics if lyric in text) >= len(lyrics) - 2


def journey(f):
    open_course(f, COURSE)
    course = json.loads((Path(__file__).parents[2] / "course/plus" / COURSE / "course.json").read_text())
    lesson = next(l for u in course["units"] for l in u["lessons"] if l["id"] == "sh-1-answer")
    ex = lesson["steps"][2]["exercise"]
    assert ex.get("turn") is True and ex.get("answer"), "sh-1-answer step 2 is a call and response"
    call = [n["lyric"] for n in ex["notes"]]
    answer = [n["lyric"] for n in ex["answer"]]
    beat = 60 / ex["tempo"]
    call_end = max(n["beat"] + n["length"] for n in ex["notes"])

    f.mic_checked()
    f.js(f"{AUDIO}.unlock()")
    f.run("sessionStorage.setItem('stackapella.lesson.sh-1-answer', '2'); sessionStorage.setItem('stackapella.headphones', '1')")
    f.run(f"{ROUTER}.navigate('/learn/c/{COURSE}')")
    f.wait("document.querySelector('[data-course-map]')", what="the course page")
    f.run(f"{ROUTER}.navigate('/learn/sh-1-answer')")
    f.wait("document.querySelector('[data-lane-note]') && document.querySelector('[data-play-disc]')", what="step 2's lane")
    before = f.js(WORDS)
    assert same(before, answer), f"before it plays, the lane shows your answer: {before}"

    f.run("document.querySelector('[data-play-disc]').closest('button').click()")
    f.wait(f"{STATUS} === 'Listen' && {LANE}.length === {len(call)}", timeout=10, what="the call playing, its own notes on the lane")
    heard = f.js(WORDS)
    assert same(heard, call), f"while the shantyman sings, the lane shows his words: {heard}"
    assert answer[0] not in json.loads(heard)[1], f"and not your answer's: {heard}"
    assert f.js(KINDS) == "guide", f"and they're drawn as heard-only, not yours: {f.js(KINDS)}"
    top = f.js(TOP)
    f.no_sideways("the call")
    f.shot("the-call")

    f.wait(f"{STATUS} === 'Your turn'", timeout=call_end * beat + 6, what="your turn")
    f.wait(f"{LANE}.length === {len(answer)}", timeout=3, what="the answer's notes")
    sung = f.js(WORDS)
    assert same(sung, answer), f"at your turn, the lane shows your answer: {sung}"
    assert call[0] not in json.loads(sung)[1], f"and no longer the call's: {sung}"
    assert f.js(KINDS) == "sung", f"drawn as yours to sing: {f.js(KINDS)}"
    assert abs(f.js(TOP) - top) < 120, "the lane keeps its frame at the switch"
    f.shot("your-answer")


if __name__ == "__main__":
    run("call_answer", journey, sizes=("phone",))
