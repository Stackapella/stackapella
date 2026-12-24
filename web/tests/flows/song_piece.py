"""Song pieces in lessons, phase 1 (docs/song-snippets-plan.md; js/song-pieces.js): with the song_pieces switch on, a
lesson's last step may be a real song's line. On 2-vowels with a piece appended (Michael, Row's first line, as the
courses lead's content will add one): the drill is sung and scored, Continue leads to the piece (relaxed, its own words),
and its Skip goes straight to the lesson's end, where the stars are the drill's. The lesson is kept as the piece starts, once, so leaving there loses nothing. A piece whose song can't open is passed
over quietly: the drill's Continue lands on the lesson's end, never an error. (Off, and withheld where the singer is: the
unit tests, tests/song-pieces.test.js.)
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, progress, t  # noqa: E402

LESSON = "2-vowels"


def add_piece(f, template):
    """The lesson's song piece, written into the course as read (a page load would read course.json again): in the lesson and in
    each of its variants (sing2's, on for everyone, is the lesson as sung), after its opening card and its first drill only, so
    the flow sings one drill whatever the lesson has grown to."""
    f.run(f"""const {{ learning, loadLearning }} = await import('/js/stores/learning.js'); await loadLearning();
        const lesson = learning.course.units.flatMap((u) => u.lessons).find((l) => l.id === {json.dumps(LESSON)});
        const piece = {{ kind: 'play', songPiece: true, text: {{ en: 'Now the same thing in a real song: Michael, row the boat ashore.' }},
            exercise: {{ song: {{ template: {json.dumps(template)}, part: 'soprano', phrases: [0] }} }} }};
        const shape = (steps) => {{ const drill = steps.findIndex((s) => s.kind === 'play' && !s.songPiece); return [...steps.filter((s, i) => !s.songPiece && (s.kind !== 'play' || i === drill)), piece]; }};
        lesson.steps = shape(lesson.steps);
        for (const v of Object.values(lesson.variants ?? {{}})) if (v.steps) v.steps = shape(v.steps);""")


def sing_drill(f):
    """Vowels' three notes on the home note (as help_shots lesson_end sings them), scored."""
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    # A lesson opens by singing (design-rules): the drill is its first screen now; an older lesson still has a learn card first.
    go = json.dumps(t(f, "course.goOn.play"))
    f.wait(f"document.querySelector('[data-turn=sing]') || [...document.querySelectorAll('main button')].some((b) => b.textContent.trim() === {go})", what="the drill or its way in")
    if not f.js("!!document.querySelector('[data-turn=sing]')"):
        f.click_t("course.goOn.play")
    # Heard and then sung (js/turns.js): straight to their turn.
    f.wait("document.querySelector('[data-turn=sing]')", what="the drill")
    f.run("document.querySelector('[data-turn=sing]').click()")
    f.wait(f"{AUDIO}.engine.playing?.recording", timeout=20, what="the take")
    f.run(f"""const {{ engine }} = {AUDIO}; const {{ sing }} = await import('/tests/fixtures.js'); const sr = engine.sampleRate; const beat = 60 / 72;
        const notes = [0, 2, 4].map((b) => ({{ beat: b, length: 2, pitch: 57 }}));
        const sung = sing(sr, {{ notes, bpm: 72, vibrato: {{ hz: 5.5, cents: 10 }}, cents: () => 4 }});
        const lead = Math.max(0, engine.playing.startTime - engine.ctx.currentTime);
        const voice = new Float32Array(Math.round(lead * sr) + sung.length); voice.set(sung, Math.round(lead * sr)); engine.preview(voice, sr);""")
    go_on = t(f, "course.goOn.play")
    f.wait(f"[...document.querySelectorAll('main button')].some((b) => b.textContent.trim() === {go_on!r} && !b.disabled)", timeout=40, what="the drill scored")
    f.js(f"{AUDIO}.engine.setLoopback(false)")


def open_lesson(f, template, scenario="", refuse=False):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockSongPieces', '1'); sessionStorage.setItem('stackapella.headphones', '1');")
    f.run(f"sessionStorage.removeItem('stackapella.lesson.{LESSON}')")
    f.mic_checked()
    unit1 = {lesson: {"stars": 3, "bestPercent": 95, "at": 0} for lesson in ("1-comfortable", "1-match", "1-high-low", "1-breath", "1-challenge")}
    progress(f, {**unit1, "2-hold": {"stars": 3, "bestPercent": 100, "at": 0}, "2-drone": {"stars": 2, "bestPercent": 80, "at": 0}}, 230, days=3,
             extra=", home: 57, range: { low: 55, high: 76 }")
    # The scenario before the page that reads the progress, so nothing on Home (a song prefetched for later) can fetch the
    # piece's song before the refusal is in place.
    if scenario:
        f.run(f"sessionStorage.setItem('stackapella.scenario', {json.dumps(scenario)})")
    # The progress just written, read by a fresh page; then the piece written into the course as read, and the lesson opened
    # in the app (a page load would read course.json again, without it).
    f.go("/?api=mock&as=member", "document.querySelector('#app header')")
    f.wait("(await import('/js/stores/learning.js')).learning.progress.lessons?.['2-drone']", what="the progress read")
    # The account's config first (song_pieces on): the course is read again when it arrives, which would drop a piece
    # written in before it.
    f.wait("(await import('/js/stores/account.js')).account.config?.songPieces === true", what="song pieces on")
    add_piece(f, template)
    if refuse:
        # The song of the piece the lesson really has, refused on every ask (stackapella.mockSeatRefused) before it opens.
        piece = f.js(f"""(async () => {{ const {{ learning }} = await import('/js/stores/learning.js');
            return learning.course.units.flatMap((u) => u.lessons).find((l) => l.id === {json.dumps(LESSON)}).steps.find((s) => s.songPiece)?.exercise.song.template ?? null; }})()""")
        assert piece, "no song piece in the lesson"
        f.run(f"sessionStorage.setItem('stackapella.mockSeatRefused', {json.dumps(piece)})")
    f.run(f"(await import('/js/router.js')).navigate('/learn/{LESSON}')")
    f.wait_text(t(f, "course.goOn.play"))


KEPT = "JSON.parse(JSON.stringify((({ learning }) => ({ lesson: learning.progress.lessons?.['2-vowels'] ?? null, xp: learning.progress.xp.total }))(await import('/js/stores/learning.js'))))"


def leaving(f):
    """Left during the piece (its exercise sung): the lesson is kept, once, and it isn't a lesson stopped in."""
    open_lesson(f, "michael-row")
    before = f.js(KEPT)
    sing_drill(f)
    assert f.js(KEPT) == before, "kept before its exercise was left"
    f.click_t("course.goOn.play")
    f.wait("document.body.innerText.includes('Now the same thing in a real song')", timeout=20, what="the song piece")
    f.wait(f"({KEPT}).lesson?.stars >= 1", what="the lesson kept")
    kept = f.js(KEPT)
    assert kept["xp"] == before["xp"] + 10 + 5 * kept["lesson"]["stars"] and not before["lesson"], f"{before} to {kept}"
    # Back to the exercise and on again with nothing sung better: nothing more.
    f.click_t("common.back")
    f.wait("!document.querySelector('[data-skip]') || !document.body.innerText.includes('Now the same thing in a real song')", what="the exercise again")
    f.go("/?api=mock&as=member", "document.querySelector('#app header')")
    f.wait(f"({KEPT}).lesson?.stars >= 1", what="the lesson, on the next visit")
    again = f.js(KEPT)
    assert again["xp"] == kept["xp"] and again["lesson"]["stars"] == kept["lesson"]["stars"], f"{kept} to {again}"
    assert f.js("(({ nextLesson }, { learning }) => nextLesson(learning.course.units, learning.progress).lesson.id)(await import('/js/course.js'), await import('/js/stores/learning.js'))") != LESSON, "still the next lesson"


def journey(f):
    leaving(f)
    open_lesson(f, "michael-row")
    sing_drill(f)
    f.click_t("course.goOn.play")
    # The song piece: its own words, the song's line, relaxed.
    f.wait("document.body.innerText.includes('Now the same thing in a real song')", timeout=20, what="the song piece")
    f.wait(f"!!document.querySelector('[data-skip]')", what="its Skip")
    f.no_sideways("the song piece")
    f.shot("piece")
    f.wait(f"({KEPT}).lesson?.stars >= 1", what="the lesson kept")
    early = f.js(KEPT)
    # Skip: straight to the lesson's end, the stars the drill's (never a skipped lesson).
    f.run("document.querySelector('[data-skip]').click()")
    f.wait("document.querySelector('[data-lesson-end]')", what="the lesson's end")
    kept = f.js("JSON.parse(JSON.stringify((await import('/js/stores/learning.js')).learning.progress.lessons?.['2-vowels'] ?? null))")
    assert (kept or {}).get("stars", 0) >= 2, f"the drill's stars kept: {kept}"
    assert f.js(KEPT)["xp"] == early["xp"], f"paid twice: {early} to {f.js(KEPT)}"
    assert not f.js("document.body.innerText.includes(" + json.dumps(t(f, "course.songFailed")) + ")"), "no error"
    f.shot("end")

    # A piece whose song can't open: passed over quietly, the drill's Continue lands on the lesson's end.
    # (A library song the server won't give: the piece's song refused on every templates.show.)
    open_lesson(f, "three-blind-mice", refuse=True)
    sing_drill(f)
    f.click_t("course.goOn.play")
    f.wait("document.querySelector('[data-lesson-end]')", timeout=20, what="the lesson's end, the piece passed over")
    assert not f.js("document.body.innerText.includes(" + json.dumps(t(f, "course.songFailed")) + ")"), "no error"
    f.run("sessionStorage.removeItem('stackapella.scenario'); sessionStorage.removeItem('stackapella.mockSongPieces'); sessionStorage.removeItem('stackapella.mockSeatRefused');")


if __name__ == "__main__":
    run("song_piece", journey)
