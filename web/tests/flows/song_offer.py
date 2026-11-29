"""Song pieces, phase 2 (docs/song-snippets-plan.md sections 2 and 3; Brief I2), against the mock with song_pieces and
song_offer on, on a first-week day. On 2-vowels with its own song piece (Drunken Sailor's first line): the drill sung, the piece sung through
loopback (the recorder hears the guide, so the line is on pitch). The day's first lesson end shows your chord again and
the offer waits; the next lesson end gains one quiet line under Next (once the first session's wrap has no ask up),
in the song's name, never instead of it; Share waits. Its tap opens Drunken Sailor's course in the part sung, at the lesson
whose play step sings that line, on the step after it, saying "You can sing this line already", with the way back to the
course at the top; Back goes to the course. The same day another lesson end offers nothing (one a day). (A guest's
account ask, the song course already started, withheld and offline: the unit tests, tests/song-offer.test.js.)
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, t  # noqa: E402
from song_piece import LESSON, open_lesson, sing_drill  # noqa: E402

OFFER = "document.querySelector('[data-song-offer]')"


def guide_sings(f):
    """The lesson's own song piece with its guide singing the line (turn: false), set as the drill ends, before the piece opens:
    through loopback the recorder hears that guide, so the line is on pitch."""
    f.run(f"""const {{ learning }} = await import('/js/stores/learning.js');
        const lesson = learning.course.units.flatMap((u) => u.lessons).find((l) => l.id === {json.dumps(LESSON)});
        const piece = lesson.steps.find((s) => s.songPiece); piece.exercise.turn = false;""")


def sing_piece(f):
    """The song piece, sung through loopback: the recorder hears the guide, so the line is on pitch."""
    f.wait("document.body.innerText.includes('Now the same thing in a real song')", timeout=20, what="the song piece")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.click_t("course.tap.sing")
    finish = json.dumps(t(f, "course.finish"))
    f.wait(f"document.querySelector('[data-lesson-end]') || [...document.querySelectorAll('main button')].some((b) => b.textContent.trim() === {finish} && !b.disabled)", timeout=180, what="the piece sung")
    f.js(f"{AUDIO}.engine.setLoopback(false)")
    if not f.js("document.querySelector('[data-lesson-end]')"):
        f.click_t("course.finish")
    f.wait("document.querySelector('[data-lesson-end]')", timeout=30, what="the lesson's end")


def offer_on(f):
    f.run("sessionStorage.setItem('stackapella.mockSongOffer', '1'); localStorage.removeItem('stackapella.songOfferDay'); localStorage.removeItem('stackapella.songDetour'); localStorage.removeItem('stackapella.chordAgainSkip');")


def lesson_end(f):
    open_lesson(f, "drunken-sailor")
    sing_drill(f)
    guide_sings(f)
    f.click_t("course.goOn.play")
    sing_piece(f)


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    offer_on(f)
    # The day's first lesson end in the first week: your chord again first, the offer waits (one secondary at a time).
    lesson_end(f)
    f.wait("document.querySelector('[data-lesson-end] .btn-primary')", what="the lesson's end")
    f.wait(f"document.body.innerText.includes({json.dumps(t(f, 'chordMoment.week.title'))})", what="your chord again")
    assert not f.js(OFFER), "the offer beside your chord again"
    f.shot("waits")
    # Not today: your chord again goes, and the offer still waits for a later lesson end.
    f.run("document.querySelector('[data-chord-again-skip]').click()")
    f.wait("!document.querySelector('[data-chord-again-skip]')", what="your chord again put off")
    assert not f.js(OFFER), "the offer in your chord again's place"
    # A later lesson end that day: the first session's wrap is there too, and while it asks something the offer waits
    # (one offer or ask at a time; docs/ux-coherence-2026-11-29.md item 9). Its Not now: the offer takes the spot.
    lesson_end(f)
    f.wait("document.querySelector('[data-lesson-end] .btn-primary')", what="the lesson's end")
    if f.js("!!document.querySelector('[data-wrap-keep]')"):
        assert not f.js(OFFER), "the offer beside the wrap's ask"
        f.run("document.querySelector('[data-wrap-keep]').scrollIntoView({ block: 'center' })")
        f.shot("waits-wrap")
        f.run("document.querySelector('[data-wrap-not-now]').click()")
    f.wait(OFFER, timeout=20, what="the song offer, under Next")
    title = f.js(f"{OFFER}.querySelector('p').textContent.trim()")
    assert "Sailor" in title, title  # 2-vowels' own piece: Drunken Sailor's first line
    assert not f.js("document.querySelector('[data-end-share]')"), "Share beside the offer"
    assert f.js("!!document.querySelector('[data-lesson-end] .btn-primary')"), "Next lesson went"
    f.no_sideways("the song offer")
    f.shot("offer")

    # The detour: Michael, Row's course, the part sung, the step after the line, said once, the way back at the top.
    f.run(f"{OFFER}.querySelector('[data-song-offer-open]').click()")
    f.wait("location.pathname.startsWith('/learn/song-drunken-sailor-soprano-')", timeout=30, what="the song course's lesson")
    f.wait("document.querySelector('[data-detour-line]')", what="You can sing this line already")
    f.wait("document.querySelector('[data-detour-back]')", what="the way back")
    detour = f.js("JSON.parse(localStorage.getItem('stackapella.songDetour'))")
    assert detour and detour["from"] == LESSON and detour["courseId"] == "song-drunken-sailor", detour
    f.shot("detour")
    f.run("document.querySelector('[data-detour-back] button').click()")
    f.wait("location.pathname === '/learn'", what="back to the course")
    assert f.js("localStorage.getItem('stackapella.songDetour')") is None, "the detour still open"

    # One a day: the same lesson again today offers nothing.
    lesson_end(f)
    f.wait("document.querySelector('[data-lesson-end] .btn-primary')", what="the lesson's end")
    assert not f.js(OFFER), "a second offer today"
    f.run("sessionStorage.removeItem('stackapella.mockSongOffer'); sessionStorage.removeItem('stackapella.mockSongPieces'); localStorage.removeItem('stackapella.songOfferDay'); localStorage.removeItem('stackapella.chordAgainSkip');")


if __name__ == "__main__":
    run("song_offer", journey)
