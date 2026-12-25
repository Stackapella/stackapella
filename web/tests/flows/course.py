"""M3, the course: the home's Start singing opens unit 1's first lesson at once; the learner's comfortable
note is found (a tone over loopback stands in for singing); the lesson ends with its stars and XP;
the next lesson's Listen, Try (Wait for me) and Sing it steps run, Lower and Higher move its key, and the scored step says when it couldn't
hear (it earns nothing then, and costs nothing); the home's course band marks the next lesson on the unit's path; the map shows the stars.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
AUDIO = "(await import('/js/audio.js'))"


def t(f, key, values=None):
    import json
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def match_as_written(f, query="api=mock&as=member", kept=None):
    """Lesson 2 (1-match) opened as the course writes it, on the lane: with the launch's switches on (TURNS_UNIT_1, SING2) its
    sung step is a turn and SING2 swaps in its sing2-b steps, so the loaded course drops those in memory first (turns.py,
    sing2.py and first_song_day1 walk the launch's own unit 1). The lane, its take's result and Lower and Higher are what
    every step outside a turn still has. `kept`: lessons to keep as sung first ({id: stars}), as a singer has them by then."""
    on = f.js("(async () => (await import('/js/turns.js')).TURNS_UNIT_1 || (await import('/js/sing2.js')).SING2)()")
    if not on:
        f.go(f"/learn/1-match?{query}", "document.querySelector('main h1')")
        return
    f.go(f"/learn?{query}", "document.querySelector('#app header')")
    f.wait("(async () => !!(await import('/js/stores/learning.js')).learning.course)()", timeout=30, what="the course")
    f.run("""const { learning } = await import('/js/stores/learning.js');
        const lesson = learning.course.units[0].lessons.find((l) => l.id === '1-match');
        delete lesson.variants?.['sing2-b'];
        for (const step of lesson.steps) if (step.exercise?.turn) step.exercise.turn = false;
        const kept = """ + json.dumps(kept or {}) + """;
        if (Object.keys(kept).length) learning.progress = { ...learning.progress, home: learning.progress.home ?? 57, lessons: { ...learning.progress.lessons, ...Object.fromEntries(Object.entries(kept).map(([id, stars]) => [id, { stars, bestPercent: null, at: Date.now() }])) } };
        (await import('/js/router.js')).navigate('/learn/1-match');""")
    f.wait("location.pathname === '/learn/1-match' && !!document.querySelector('main h1')", what="lesson 2, as written")


def lesson_one_as_before(f):
    """Lesson 1 before the first song: the chord promised, the note's end, the chord moment and the note's card, then Next."""
    f.wait_text(t(f, "chordMoment.promise"))  # the chord moment, promised before the mic
    f.shot("learn")
    # Your comfortable note: a steady tone over loopback stands in for a voice. It listens at once
    # (the first voice is the mic check as well).
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.go_on()
    f.wait("['listening', 'hearing', 'holding'].includes(document.querySelector('[data-listening]')?.dataset.phase)", what="listening at once (the first hum is the mic check too)")
    f.run(f"const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js'); engine.preview(renderPart([{{ beat: 0, length: 6, pitch: 57 }}], {{ bpm: 60, sampleRate: engine.sampleRate }}), engine.sampleRate);")
    # Live: the voice glides on the bar, then the note found shows big.
    f.wait("document.querySelector('[data-note]')?.textContent === 'A3'", timeout=20, what="the note found")
    f.click_t("course.finish")
    # The note's own end (ux-spec 5.8a): the note big, the keyboard round it, the stars and the XP.
    f.wait("document.querySelector('[data-note-result]')", what="the note result")
    # Its stars, and nothing more (docs/one-look-ux.md, section 4: that screen has one job): no confetti, no XP, no badges.
    f.wait(f"document.querySelector('[data-note-result] [data-reward-row] [role=img]')?.getAttribute('aria-label') === {json.dumps(t(f, 'course.starsLabel', {'count': 3}))}", what="its three stars")
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js("document.querySelector('canvas[data-confetti], [data-badge-line], [data-toast-tone=badge]')"), "more than the stars on lesson 1's end"
    assert t(f, "results.xp", {"xp": 25}) not in f.js("document.body.innerText"), "XP on lesson 1's end"
    # The parts that suit A3, as chips (Hillel's lesson 1 design, 2026-12-14): alto and tenor.
    f.wait("document.querySelectorAll('[data-note-parts] span.rounded-full').length === 2", what="the parts that suit, as chips")
    chips = f.js("[...document.querySelectorAll('[data-note-parts] span.rounded-full')].map((s) => s.textContent.trim())")
    assert chips == [t(f, "parts.alto"), t(f, "parts.tenor")], f"the parts for A3: {chips}"
    assert f.js("document.querySelector('[data-note-result] [data-note]').textContent") == "A3", "the note"
    # What was measured and what estimated, in plain words (the UX review, item 3): a first lesson's range is a guess
    # round the note, said so, its width against the octave, and the range check a tap away.
    assert f.js("document.querySelector('[data-found=range]').dataset.measured") == "no", "a first range said to be measured"
    assert t(f, "results.found.likely") in f.js("document.querySelector('[data-found=range]').innerText")  # design 2: Likely easy range
    assert "semitone" not in f.js("document.querySelector('[data-note-result]').innerText").lower(), "semitones on the result"
    assert f.js("document.querySelector('[data-check-range]').textContent.trim()") == t(f, "results.found.check")
    # Your note in a chord, in both skins: first the end of the note they held with two guide voices, by itself, with nothing to
    # tap (Hillel, 2026-12-07), counted at its end; then what it means, and the live one offered.
    f.wait("document.querySelector('[data-chord-moment]')?.dataset.playing === 'true'", what="the chord, playing by itself")
    assert not f.js("!!document.querySelector('[data-chord-live], [data-live-chord]')"), "the live chord offered before the first one ends"
    f.run("document.querySelector('[data-chord-moment]').scrollIntoView({ block: 'center' })")
    f.shot("chord-first")
    f.wait("document.querySelector('[data-chord-moment] [data-chord-line]') && document.querySelector('[data-chord-live]')", timeout=10, what="the chord played to its end, and the live one offered")
    assert f.js("JSON.parse(localStorage.getItem('stackapella.funnel')).firsts.f_chord") is True, "the chord isn't counted at its end"
    f.no_sideways("the chord")
    f.run("document.querySelector('[data-chord-moment]').scrollIntoView({ block: 'center' })")
    f.shot("chord-first-heard")
    # After the note, its keyboard, range and parts (Hillel's lesson 1 design, 2026-12-14: hearing it in a chord comes last).
    assert f.js("document.querySelector('[data-chord-moment]').compareDocumentPosition(document.querySelector('[data-note-parts]')) & Node.DOCUMENT_POSITION_PRECEDING"), "the chord isn't after the details"
    # Live (Hillel, 2026-11-23: lesson 1 delivers "I just sang harmony"): they hold their note again, and two guide voices fade
    # in around it.
    assert f.js("document.querySelector('[data-chord-live]').textContent.trim()") == t(f, "chordMoment.live")
    f.run("document.querySelector('[data-chord-live]').click()")
    f.wait("document.querySelector('[data-live-chord]')?.dataset.phase === 'listening'", what="listening for the held note")
    f.run(f"const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js'); engine.preview(renderPart([{{ beat: 0, length: 4, pitch: 57 }}], {{ bpm: 60, sampleRate: engine.sampleRate }}), engine.sampleRate);")
    f.wait("document.querySelector('[data-live-chord]')?.dataset.phase === 'sounding'", timeout=15, what="the chord fading in round the held note")
    assert not f.js("!!document.querySelector('[data-chord-moment]')"), "both chords at once"
    f.run("document.querySelector('[data-live-chord]').scrollIntoView({ block: 'center' })")
    f.shot("chord-sounding")
    f.wait("document.querySelector('[data-chord-line]')", timeout=17, what="the chord's line, once it has sounded (about 10 s)")
    f.run("document.querySelector('[data-live-chord]').scrollIntoView({ block: 'center' })")
    f.shot("chord-heard")
    assert f.js("JSON.parse(localStorage.getItem('stackapella.funnel')).firsts.f_chord") is True, "the chord moment isn't counted"
    # Day one's figure said (the coming back plan's change 3), and the chord offered once more, by itself.
    figure = f.js("document.querySelector('[data-chord-figure]')?.textContent.trim() ?? ''")
    assert figure.startswith(t(f, "chordMoment.figure", {"seconds": "~"}).split("~")[0]), f"day one's figure: {figure!r}"
    assert f.js("!!document.querySelector('[data-chord-once-more]')"), "the chord isn't offered once more"
    f.run("document.querySelector('[data-chord-once-more]').click()")
    f.wait("document.querySelector('[data-live-chord]')?.dataset.phase === 'listening'", what="listening again")
    f.run(f"const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js'); engine.preview(renderPart([{{ beat: 0, length: 4, pitch: 57 }}], {{ bpm: 60, sampleRate: engine.sampleRate }}), engine.sampleRate);")
    f.wait("document.querySelector('[data-live-chord]')?.dataset.phase === 'sounding'", timeout=15, what="the chord again")
    f.wait("document.querySelector('[data-live-chord]')?.dataset.phase === 'heard'", timeout=15, what="the second chord heard")
    again = f.js("document.querySelector('[data-chord-figure]')?.textContent.trim() ?? ''")
    assert again == t(f, "chordMoment.same") or again.endswith(t(f, "chordMoment.steadier", {"seconds": "~"}).split("~")[1]), f"the second try's line: {again!r}"
    assert not f.js("!!document.querySelector('[data-chord-once-more]')"), "once more offered a third time"
    f.run("document.querySelector('[data-live-chord]').scrollIntoView({ block: 'center' })")
    f.shot("chord-twice")
    f.shot("done")
    # Share my note (onboarding item 6): the note's card, with a name if you type one (kept on this device).
    f.run("navigator.canShare = () => false")  # Download, not the device's share sheet (which needs a person)
    f.click_t("results.share.note")
    f.wait("document.querySelector('[data-share-result] img')", what="the note's card")
    f.run("const input = document.querySelector('[data-share-name] input'); input.value = 'Maya'; input.dispatchEvent(new Event('input'));")
    f.wait("document.querySelector('[data-share-result] img')?.alt && document.querySelector('[data-share-result] img')", what="the card again, with the name")
    f.js("new Promise((r) => setTimeout(r, 900))")
    f.shot("note-card")
    f.click_t("results.share.download")
    f.wait("localStorage.getItem('stackapella.shareName') === 'Maya' && JSON.parse(localStorage.getItem('stackapella.funnel')).firsts.f_name", what="the name kept, and counted")
    f.press("Escape")
    f.click_t("course.next")


def lesson_one_song(f):
    """Lesson 1 with the first song on, as a guest: the chord heard first, the note held, the song stopped early, and its
    end's way on to lesson 2 (the wall there, as before)."""
    f.wait("document.querySelector('[data-hear-first]')", what="hear it first")
    f.shot("learn")
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.go_on()
    f.wait("['listening', 'hearing', 'holding'].includes(document.querySelector('[data-listening]')?.dataset.phase)", what="listening at once")
    f.run(f"const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js'); engine.preview(renderPart([{{ beat: 0, length: 6, pitch: 57 }}], {{ bpm: 60, sampleRate: engine.sampleRate }}), engine.sampleRate);")
    f.wait("document.querySelector('[data-song-line-stop]')", timeout=25, what="the song, on the same breath")
    f.run("document.querySelector('[data-song-line-stop]').click()")
    f.wait("document.querySelector('[data-song-end]')", timeout=15, what="day 1's end")
    f.shot("done")
    f.run("(document.querySelector('[data-song-keep]') ?? document.querySelector('[data-song-end] .btn-primary')).click()")


def journey(f):
    f.go("/", "document.querySelector('#app header')")
    f.wait_text(t(f, "course.start"))
    f.click_t("course.start")  # straight in: no questions first
    f.wait("location.pathname === '/learn/1-comfortable'", what="the first lesson")
    # Lesson 1: with the first song on (the 2026-12-12 launch), it opens on hearing the chord and ends in the song
    # (first_song_day1 walks it all); before, its note's own end and the chord moment.
    if f.js("(await import('/js/your-song-on.js')).YOUR_SONG"):
        lesson_one_song(f)
    else:
        lesson_one_as_before(f)
    f.wait("location.pathname === '/learn/1-match'", what="the next lesson")
    # A guest is asked for a free account from lesson 2 (Hillel, 2026-11-06: "after lesson 1 of any course"), never a
    # price; signed in (the mock's member), lesson 1's star comes along and lesson 2 opens.
    f.wait("document.querySelector('[data-needs-account]')", what="lesson 2 asks a guest for a free account")
    f.shot("account-ask")
    match_as_written(f)
    f.js(f"{AUDIO}.unlock()")  # the page loaded afresh: the loopback again
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    # The lane before anything is pressed: its notes spread across it (they once sat squashed in a
    # corner until Play redrew them).
    f.wait("document.querySelector('[role=img] [data-lane-note]')", what="the lane's notes")
    spread = f.js("(() => { const lane = document.querySelector('[role=img] [data-lane-note]').parentElement; const box = lane.getBoundingClientRect(); const right = Math.max(...[...lane.querySelectorAll('[data-lane-note]')].map((n) => n.getBoundingClientRect().right)); return (right - box.left) / box.width; })()")
    assert spread > 0.8, f"the lane's notes are squashed: they reach {spread:.0%} across"
    f.shot("lane-first-load")
    f.click_t("course.tap.listen")
    f.wait(f"{AUDIO}.engine.playing", what="hearing it")
    f.wait(f"!{AUDIO}.engine.playing", timeout=20, what="heard")
    f.click_t("course.continue")
    f.click_t("course.tap.try")
    # Wait for me: each note plays and waits until it's found. Never a headphones question here (nothing
    # sounds under you, onboarding review 2, 8): unanswered, each note plays a moment then goes quiet.
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js("!!document.querySelector('[data-headphones]')"), "no headphones question in Wait for me"
    # The Wait for me view (80.png): the note's lane, and no Stop.
    f.wait("document.querySelector('[data-wait-lane]')", what="Wait for me's lane")
    # This lesson waits on one note, named in its ring: the row of pills is for a line of notes (the painted app).
    assert not f.js("!!document.querySelector('[data-wait-pills]')"), "a row of pills over one note"
    # Its line names the note's own sound, never an "ah" the guide doesn't sing (the courses lead's first-week read).
    assert "'ah'" not in f.js("document.querySelector('[data-wait-lane]').closest('section, main').innerText"), "Hum or sing 'ah' under an 'oo'"
    # The app's own note is the voice here, and it sounds for a beat at most: if the page is held up just then it's never
    # found, so it's heard again, as a singer would, until it is.
    f.run("window.hearAgain = setInterval(() => document.querySelector('[data-wait-hear]')?.click(), 3000)")
    f.shot("wait-for-me")
    f.wait("document.querySelector('[data-wait-done]')", timeout=30, what="every note found")  # it ends by itself
    f.run("clearInterval(window.hearAgain)")
    # It promises nothing about the next step (it said "without the guide" before steps that sing with it).
    assert t(f, "course.wait.next") in f.js("document.querySelector('[data-wait-done]').innerText"), "the try's last line"
    f.click_t("course.continue")
    # Not in your range? (128.png): Lower moves this lesson's exercises a semitone, kept with the
    # course's progress; Higher puts it back.
    shown = "document.querySelector('[data-key-control] [role=status]').textContent"
    before = f.js(shown)
    f.run("document.querySelectorAll('[data-key-control] button')[0].click()")  # Lower
    f.wait(f"{shown} !== {before!r}", what="Lower moved the key")
    f.wait("(async () => { const { learning } = await import('/js/stores/learning.js'); return learning.progress.keys?.[location.pathname.split('/').pop()] === -1; })()", what="the key kept for this lesson")
    f.shot("key-lower")
    f.run("document.querySelectorAll('[data-key-control] button')[1].click()")  # Higher
    f.wait(f"{shown} === {before!r}", what="Higher put it back")
    f.click_t("course.tap.sing")
    f.wait(f"{AUDIO}.engine.playing?.recording", what="recording the turn")
    # Each note sits where it's drawn: a sung note (a glass gem, drawn under its words) on the same row as the guide note it
    # echoes, at its own beat (Hillel's challenge screenshot had them fall into a staircase).
    places = f.js("""(() => {
        const lane = document.querySelector('.lane-stage'); const box = lane.getBoundingClientRect();
        return [...lane.querySelectorAll(':scope > [data-lane-note]')].filter((e) => e.style.top).map((e) => {
            const r = e.getBoundingClientRect(); const mid = e.matches('.pa-note-ring') ? r.height / 2 : 0; // a ring hangs on its row by its middle
            return { gem: e.dataset.laneNote === 'sung', position: getComputedStyle(e).position, top: Math.round(r.top + mid - box.top - parseFloat(e.style.top)), left: Math.round(r.left - box.left - parseFloat(e.style.left)), y: Math.round(r.top - box.top) };
        });
    })()""")
    assert all(p["position"] == "absolute" and abs(p["top"]) <= 1 and abs(p["left"]) <= 1 for p in places), f"a note isn't where it's drawn: {places}"
    guide = [p["y"] for p in places if not p["gem"]]
    sung = [p["y"] for p in places if p["gem"]]
    # The lane draws a turn once (the labelled lane): the notes you sing back are the ones you heard, so no separate guide row.
    assert sung and (not guide or guide == sung), f"the sung notes aren't on their guide notes' rows: {guide} vs {sung}"
    assert not f.js("document.querySelector('.lane-stage .lane-speck')"), "the drifting specks are back"
    f.shot("sing-it")
    # The turn ends by the audio clock, which falls behind the wall clock on a starved machine (2026-11-12: at a load of
    # 205 the 40 s wait ran out): so wait for the turn to end, as long as it takes, then for its answer.
    f.wait(f"!{AUDIO}.engine.playing", timeout=180, what="the turn's end")
    unheard = t(f, "course.notHeard")
    try:
        f.wait_text(unheard)  # loopback hears the guide, but nobody in the turn
    except AssertionError:
        said = f.js("[...document.querySelectorAll('[role=status]')].map((e) => e.innerText.trim()).filter(Boolean)")
        raise AssertionError(f"[{f.name}, {f.size}] the turn ended without \"{unheard}\": it said {said}") from None
    f.click_t("course.finish")
    # Couldn't hear: no stars and no XP, and nothing lost.
    f.wait(f"document.body.innerText.includes({t(f, 'course.done.unheardTitle')!r})", what="couldn't hear")
    assert not f.js("(await import('/js/stores/learning.js')).learning.progress.lessons['1-match']"), "an unheard lesson was recorded"
    f.click_t("course.next")
    f.wait("location.pathname === '/learn/1-high-low'", what="on to the third lesson")
    f.go("/", "document.querySelector('#app header')")
    f.wait(f"document.querySelector('[data-press-start]') || document.body.innerText.includes({t(f, 'course.continue')!r})", what="Continue (Press start in game mode's title screen)")
    f.wait("document.querySelector('[aria-current=step]')", what="the unit's path, the next lesson marked")
    f.click_t("home.lead.map")
    f.wait("location.pathname === '/learn' && document.querySelectorAll('main ol button, ol button').length > 5", what="the map")
    f.shot("map")
    # Settings: Start the course over (asked once), then Undo puts the lessons and stars back.
    lessons = "Object.keys((await import('/js/stores/learning.js')).learning.progress.lessons).length"
    had = f.js(lessons)
    assert had > 0, "no lesson done to start over from"
    f.go("/settings", "document.querySelector('[data-restart]')")
    # (The button waits for the course to load, and Undo replaces it once the restart is done.)
    start_over = t(f, "settings.course.startOver")
    undo = t(f, "common.undo")
    f.wait(f"[...document.querySelectorAll('[data-restart] button')].some((b) => b.textContent.trim() === {start_over!r} && !b.disabled)", what="Start the course over, ready")
    f.run("document.querySelector('[data-restart] button').click()")
    f.wait_text(t(f, "settings.course.confirmTitle"))
    f.click(start_over, selector="[role=dialog] button")
    f.wait(f"{lessons} === 0", what="the course started over")
    f.wait("(await import('/js/stores/learning.js')).learning.progress.home !== null", what="the note kept")
    f.wait(f"[...document.querySelectorAll('[data-restart] button')].some((b) => b.textContent.trim() === {undo!r} && !b.disabled)", what="Undo, ready")
    f.run("document.querySelector('[data-restart] button').click()")
    f.wait(f"{lessons} === {had}", what="Undo put the lessons back")


if __name__ == "__main__":
    run("course", journey)
