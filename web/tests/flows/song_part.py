"""A part of Your first song (docs/first-song-plan.md, days 2 to 4), in a preview (?yoursong=1), against the mock and the lessons'
own file. With day 1's held note kept, the tune's lesson is in the song's key, not the lessons' note, over their own held
note; sung, it's kept as theirs, the line alone, and the end says 2 of 4 and plays them. Skipped, nothing is kept and the end
says what is. With all four, they come in one at a time, then the whole song is next. A guest sings two parts, then the
account ask. Without the preview there's no such lesson."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
STORE = "(await import('/js/your-song.js'))"
SING = "[...document.querySelectorAll('main button.group')].find((b) => !b.disabled && b.offsetParent)"
END = "document.querySelector('[data-song-end]')"
HOME = 53
PAGE = "&yoursong=1&api=mock&scenario=&as="


def keep(f, *parts):
    """Day 1's song on this device, with `parts` sung (a quiet tone each)."""
    f.run(f"const s = {STORE}; const db = await import('/js/db.js'); const {{ deleteProject }} = await import('/js/stores/projects.js'); for (const p of await db.all('projects')) if (p.fromLesson === 'first-song') await deleteProject(p.id);"
          f"for (const part of {json.dumps(list(parts))}) await s.keepPart(part, {{ samples: new Float32Array(9 * 16000).map((_, i) => 0.2 * Math.sin(i / 20)), sampleRate: 16000 }}, {{ home: {HOME} }});")


def sung(f):
    return f.js(f"{STORE}.yourSong().then((s) => s?.sung ?? [])")


def lesson(f, part, who="member"):
    f.go(f"/learn/first-song-{part}?x=1{PAGE}{who}", "document.querySelector('main')")


def journey(f):
    f.go(f"/?x=1{PAGE}member", "document.querySelector('#app header')")
    keep(f, "held")

    # The tune: hear it, find it (skipped here), sing it.
    lesson(f, "tune")
    f.wait("document.querySelector('[data-go-on]')", what="the tune's lesson")
    # Its picture, once the lesson names "parts" (ai-modal's content): the song's bars, theirs filled and this one next.
    f.run("""const { learning } = await import('/js/stores/learning.js'); for (const l of learning.firstSong.units[0].lessons) if (l.steps[0].kind === 'learn') l.steps[0].visual = 'parts';
        const { navigate } = await import('/js/router.js'); navigate('/learn'); await new Promise((r) => setTimeout(r, 300)); navigate('/learn/first-song-tune');""")
    f.wait("document.querySelector('[data-step-parts]')", what="the song's bars as the first screen's picture")
    bars = f.js("[...document.querySelectorAll('[data-step-parts] > li')].map((b) => b.dataset.state).join(' ')")
    assert bars == "later next you later", f"the bars: {bars}"
    f.mic_checked()
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.no_sideways("a part's lesson")
    f.shot("hear-it")
    f.go_on()
    f.run("document.querySelector('[data-skip]').click()")
    f.wait(f"{SING}", what="Sing it")
    # Every word of the line is on the lane, in its note or just above it, at a phone's width too (the first song's walk).
    shown = f.js("[...document.querySelectorAll('.lane-stage [data-lane-note] span, .lane-stage [data-word-above]')].map((s) => s.textContent.trim())")
    assert {"A-", "maz-", "ing", "grace,", "how", "sweet", "the", "sound"} <= set(shown), f"words left off the lane: {shown}"
    f.run("document.querySelector('.lane-stage').scrollIntoView({ block: 'center' })")
    f.shot("sing-it")
    exercise = f.js("(() => { const find = (v) => { const p = v?.component?.proxy; if (p?.$options?.props?.underTakes && p.mode === 'play') return p; for (const c of [v?.component?.subTree, ...(Array.isArray(v?.children) ? v.children : [])]) { const got = c && find(c); if (got) return got; } }; const e = find(document.querySelector('#app')._vnode ?? document.querySelector('#app').__vue_app__._container._vnode); return e && { base: e.base, under: e.underTakes.length, with: e.exercise.with.length, loop: e.underTakes[0]?.loopBeats }; })()")
    assert exercise == {"base": HOME, "under": 1, "with": 0, "loop": 13}, f"the song's key, over their own held note: {exercise}"
    f.run(f"{SING}.click()")
    # Sung in the turn only, which comes after the line has been heard (beat 13 at 80: 9.75 s).
    f.wait(f"{AUDIO}.engine.positionSeconds() > 10.2", timeout=30, what="your turn")
    f.run(f"const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js'); engine.preview(renderPart([{{ beat: 0, length: 5, pitch: 57 }}], {{ bpm: 60, sampleRate: engine.sampleRate }}), engine.sampleRate);")
    f.wait("document.querySelector('[data-take-result][data-heard]')", timeout=45, what="We heard you")
    assert "0:09" in f.js("document.querySelector('[data-take-result]').innerText"), "the line alone to listen to: " + f.js("document.querySelector('[data-take-result]').innerText")
    f.shot("heard")
    f.go_on()
    f.wait(f"{END}?.dataset.sung === '2'", what="2 of 4 parts")
    # Said once: the chip names the part just sung; the headline says how many are theirs.
    assert f.js(f"{END}.querySelector('[data-end-place]').textContent.trim()") == f.js("(await import('/js/i18n.js')).t('yourSong.part.tune')"), "the chip repeats the count"
    assert sung(f) == ["held", "tune"], sung(f)
    assert abs(f.js(f"{STORE}.yourTakes().then((t) => t[1].samples.length / t[1].sampleRate)") - 9) < 0.01, "the line's nine seconds kept"
    f.no_sideways("the part's end")
    f.shot("two-of-four")
    f.run(f"{END}.querySelector('[data-song-hear]').click()")
    f.wait(f"{END}.querySelector('[data-song-hear]').textContent.includes('Stop')", what="their parts, playing")
    f.run(f"{END}.querySelector('[data-song-hear]').click()")
    f.wait(f"!{END}.querySelector('[data-song-hear]').textContent.includes('Stop')", what="stopped")
    # Sing the low part now: the next part's lesson.
    f.run(f"{END}.querySelector('[data-song-now]').click()")
    f.wait("location.pathname === '/learn/first-song-low' && document.querySelector('[data-go-on]')", what="the low part's lesson")
    # Skipped: the end says what's theirs, and nothing is kept.
    f.go_on()
    for _ in range(2):
        f.run("document.querySelector('[data-skip]').click()")
        f.js("new Promise((r) => setTimeout(r, 300))")
    f.wait(f"{END}?.dataset.sung === '2'", what="still 2 of 4")
    assert sung(f) == ["held", "tune"], "a part skipped was kept"

    # All four: one at a time, the line four times round, then the whole song.
    keep(f, "held", "tune", "low", "high")
    lesson(f, "high")
    f.wait("document.querySelector('[data-go-on]')", what="the high part's lesson")
    # Our host's line for all four, recorded: at their end, and the song stops it.
    f.run("const { voices } = await import('/js/voice-clips.js'); voices.lists = { 'stackapella-course': [{ slot: 'stackapella-course.song-done', url: '/tests/fixtures/guide-44100.m4a', durationSeconds: 3, credit: 'Sarah K.', creditHandle: null, creditStyle: 'spoken', language: 'en', say: 'All four parts, all you.', asked: true }] }; voices.fresh = {};")
    f.go_on()
    for _ in range(2):
        f.run("document.querySelector('[data-skip]').click()")
        f.js("new Promise((r) => setTimeout(r, 300))")
    f.wait(f"{END}?.dataset.sung === '4'", what="all four")
    f.wait(f"{END}.querySelector('[data-voice-clip]')", what="the host's line")
    f.run(f"{END}.querySelector('[data-voice-play]').click()")
    f.wait(f"{END}.querySelector('[data-voice-clip]').dataset.state === 'playing'", what="it plays")
    f.no_sideways("all four, with the host's line")
    f.shot("all-four-said")
    f.run(f"{END}.querySelector('[data-song-hear]').click()")
    f.wait(f"{END}.querySelectorAll('[data-quiet]').length === 3", what="one voice first")
    assert f.js(f"{END}.querySelector('[data-voice-clip]').dataset.state") == "ready", "the host talks over their song"
    f.wait(f"{END}.querySelectorAll('[data-quiet]').length === 2", timeout=15, what="then two")
    f.shot("all-four")
    f.wait(f"{END}.querySelector('[data-song-whole]')", timeout=45, what="the whole song, once heard")
    f.run(f"{END}.querySelector('[data-song-whole]').click()")
    f.wait("location.pathname === '/t/amazing-grace'", what="Amazing Grace in the library")

    # A guest: two parts, then the account ask.
    lesson(f, "tune", "signedOut")
    f.wait("document.querySelector('[data-go-on]')", what="part 2, as a guest")
    lesson(f, "low", "signedOut")
    f.wait("document.querySelector('[data-course-wall], [data-wall]') ?? document.querySelector('a[href*=\"mode=signup\"], [data-wall-sign-up]')", what="the account ask, before part 3")
    assert not f.js("!!document.querySelector('[data-go-on]')"), "part 3 open to a guest"

    # Not previewed, while the switch is off: the part's lesson still opens (an email's link, Home's card for a song begun).
    if not f.js("(await import('/js/your-song-on.js')).YOUR_SONG"):
        f.go("/learn/first-song-tune?yoursong=0&api=mock&scenario=&as=member", "document.querySelector('main')")
        f.wait("document.querySelector('main h1')", what="the part's lesson, with the switch off")
        none = f.js("(await import('/js/i18n.js')).t('course.noLesson')")
        assert not f.js(f"document.querySelector('main').textContent.includes({json.dumps(none)})"), "no such lesson with the switch off"


if __name__ == "__main__":
    run("song_part", journey)
