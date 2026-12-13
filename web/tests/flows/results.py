"""A lesson's results (ux-spec 5.8a, Hillel's mockups 48 to 51), in Stage dark and Warm light: the
comfortable note with its keyboard; an exercise's result, sung for real over loopback (the word,
the line, the stars, the target bands with the voice as dots, the numbers, Listen back); and the
lesson's end (the gems, the chips, the unit's path, the level, the Up next card with the next
lesson's own picture).
"""
import json
import re
import time
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from course import match_as_written  # noqa: E402
from first_week_a11y import check, look  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
AUDIO = "(await import('/js/audio.js'))"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def theme(f, name):
    colour, mode = name.split("-")
    f.run(f"localStorage.setItem('stackapella.appearance', {json.dumps(json.dumps({'mode': mode, 'colour': colour}))}); window.stackapellaTheme.apply();")


def tone(f, notes, tempo=60):
    f.run(f"const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js'); engine.preview(renderPart({json.dumps(notes)}, {{ bpm: {tempo}, sampleRate: engine.sampleRate }}), engine.sampleRate);")


def journey(f):
    # Signed in: from lesson 2 a guest is asked for a free account (Hillel, 2026-11-06: "after lesson 1 of any course").
    for name in ["stage-dark", "warm-light"]:
        f.go("/learn/1-comfortable?api=mock&as=member", "document.querySelector('main h1')")
        f.run("localStorage.clear(); sessionStorage.clear(); indexedDB.deleteDatabase('stackapella');")
        f.go("/learn/1-comfortable?api=mock&as=member", "document.querySelector('main h1')")
        theme(f, name)
        f.mic_checked()
        f.js(f"{AUDIO}.unlock()")
        f.js(f"{AUDIO}.engine.setLoopback(true)")
        # Lesson 1's own end, before the first song (the 2026-12-12 launch): with it on, lesson 1 ends in the song instead
        # (first_song_day1), and this goes straight on to lesson 2.
        if not f.js("(await import('/js/your-song-on.js')).YOUR_SONG"):
            # The comfortable note: an A3 held, then Finish.
            f.go_on()
            f.wait("['listening', 'hearing', 'holding'].includes(document.querySelector('[data-listening]')?.dataset.phase)", what="listening")
            tone(f, [{"beat": 0, "length": 6, "pitch": 57}])
            f.wait("document.querySelector('[data-note]')?.textContent === 'A3'", timeout=20, what="the note found")
            finish = t(f, "course.finish")
            f.wait(f"[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === {finish!r} && !b.disabled)", what="Finish, once the note is kept")
            f.click_t("course.finish")
            f.wait("document.querySelector('[data-note-result]')", what="the note result")
            assert f.js("[...document.querySelectorAll('[data-note-result] figure span')].some((k) => k.textContent === 'A3' && k.classList.contains('gem'))"), "the note's key is a gem"
            time.sleep(1.6)  # the gems have popped in
            f.shot(f"note-{name}")
            # An exercise, sung for real: the turn's notes played into the mic as the turn comes.
            f.click_t("course.next")
            f.wait("location.pathname === '/learn/1-match'", what="the next lesson")
        f.run("sessionStorage.setItem('stackapella.lesson.1-match', '2'); sessionStorage.setItem('stackapella.headphones', '1');")
        match_as_written(f, kept={"1-comfortable": 3})  # lesson 1 sung (with the first song on, it ends in the song)
        f.js(f"{AUDIO}.unlock()")
        f.js(f"{AUDIO}.engine.setLoopback(true)")
        f.click_t("course.tap.sing")
        f.wait(f"{AUDIO}.engine.playing?.recording", what="recording")
        beat = 60 / 72
        # A turn (heard, then sung) is answered from beat 9; the step as written on the lane with the launch's switches on
        # (course.match_as_written) is sung along from the start.
        start = 9 if f.js("(async () => (await import('/js/stores/learning.js')).learning.course.units[0].lessons.find((l) => l.id === '1-match').steps[2].exercise.turn === true)()") else 0
        f.run(f"""const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js');
            const until = performance.now() + 20000; while ((engine.positionSeconds() ?? 0) < {start * beat - 0.12}) {{ if (performance.now() > until) throw new Error('the audio clock never reached ' + {start * beat - 0.12} + ' s in 20 s: stalled?'); await new Promise((r) => requestAnimationFrame(r)); }}
            engine.preview(renderPart([{{ beat: 0, length: 2, pitch: 57 }}, {{ beat: 3, length: 2, pitch: 59 }}, {{ beat: 6, length: 2, pitch: 54 }}], {{ bpm: 72, sampleRate: engine.sampleRate }}), engine.sampleRate);""")
        f.wait("document.querySelector('[data-take-result]')", timeout=40, what="the take's result")
        assert f.js("document.querySelectorAll('[data-take-result] svg rect.fill-accent').length") > 10, "the voice as dots in the band"
        f.wait_text(t(f, "results.line.lit", {"lit": 3, "count": 3}))
        time.sleep(1.6)  # the gems have popped in
        f.shot(f"take-{name}")
        # With the guide: a switch under Listen back, kept as a setting. In the free course's first unit
        # it starts on (onboarding step 4): Listen back is Hear it together, your take with the guide under it.
        f.wait_text(t(f, "results.withGuide"))
        f.wait("document.querySelector('[data-with-guide]').getAttribute('aria-checked') === 'true'", what="With the guide on at first in unit 1")
        f.wait_text(t(f, "results.hearTogether"))
        f.run("document.querySelector('[data-with-guide]').click()")
        f.wait("document.querySelector('[data-with-guide]').getAttribute('aria-checked') === 'false'", what="With the guide off")
        assert "hearWithGuide\":false" in f.js("localStorage.getItem('stackapella.singPrefs')"), "kept as a setting"
        f.run("document.querySelector('[data-with-guide]').click()")
        f.wait("document.querySelector('[data-with-guide]').getAttribute('aria-checked') === 'true'", what="With the guide on again")
        assert "hearWithGuide\":true" in f.js("localStorage.getItem('stackapella.singPrefs')"), "kept on"
        f.run("document.querySelector('[data-with-guide]').click()")
        # With the guide sits under the voice, not ahead of it: a tone the engine plays at exactly 1 s
        # is recorded as the take, and withGuide puts the guide's onset at the same place, within
        # 30 ms. Loopback has no hardware path, so nothing is taken off for latency here (the
        # estimate a device needs would pull a loopback take about 40 ms early).
        # Measured so only that tone can answer (ai-voice, 2026-11-29: a flaky sync check would hide a real one): the
        # lesson's own sounds stopped and the input quiet for 300 ms first, then the onset looked for only around 1 s
        # (0.6 to 1.6 s), against that window's own peak. A run whose tone isn't there says so instead of a number.
        gap = f.js(f"""(async () => {{
            const {{ engine }} = {AUDIO};
            const {{ renderPart }} = await import('/js/synth.js');
            const {{ withGuide }} = await import('/js/results.js');
            const rate = engine.sampleRate;
            if (engine.playing) await engine.stop();
            for (const id of [...engine.parts.keys()]) engine.removePart(id); // only the check's tone sounds
            const quietBy = performance.now() + 10000;
            let quietSince = performance.now();
            while (performance.now() - quietSince < 300) {{
                const frame = engine.inputFrame();
                if (frame && frame.some((v) => Math.abs(v) > 0.01)) quietSince = performance.now();
                if (performance.now() > quietBy) throw new Error('the input never went quiet in 10 s: something still sounding');
                await new Promise((r) => requestAnimationFrame(r));
            }}
            engine.setPart('guide-check', renderPart([{{ beat: 1, length: 1, pitch: 60 }}], {{ bpm: 60, sampleRate: rate }}), rate, {{ volume: 0.8, pan: 0, audible: true, offsetSeconds: 0 }});
            engine.play({{ fromSeconds: 0, bpm: 60, record: true, latencyFrames: 0, leadSeconds: 0 }});
            const until = performance.now() + 20000; while ((engine.positionSeconds() ?? 0) < 2.4) {{ if (performance.now() > until) throw new Error('the audio clock never reached ' + 2.4 + ' s in 20 s: stalled?'); await new Promise((r) => requestAnimationFrame(r)); }}
            const take = await engine.stop();
            engine.removePart('guide-check');
            const onset = (xs, sampleRate) => {{
                const from = Math.round(0.6 * sampleRate);
                const part = xs.slice(from, Math.round(1.6 * sampleRate));
                const peak = part.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
                if (peak < 0.01) throw new Error('no tone between 0.6 and 1.6 s (peak ' + peak.toFixed(4) + ')');
                return (from + part.findIndex((v) => Math.abs(v) > peak * 0.2)) / sampleRate;
            }};
            const sung = onset(take.samples, take.sampleRate);
            const silent = {{ samples: new Float32Array(take.samples.length), sampleRate: take.sampleRate }};
            const guide = onset(withGuide(silent, [{{ start: 1, end: 2, pitch: 60 }}]).samples, take.sampleRate);
            return Math.round((sung - guide) * 1000);
        }})()""")
        assert isinstance(gap, (int, float)) and abs(gap) <= 30, f"the guide and the take are {gap} ms apart"
        # The lesson's end: the gems, the chips, the path, the level, Up next.
        f.click_t("course.finish")
        f.wait("document.querySelector('[data-lesson-end]')", what="the lesson's end")
        # Game mode's stage clear names the stage instead.
        clear = t(f, "game.tally.clear", {"unit": 1, "lesson": 2}).upper()
        f.wait(f"document.body.innerText.includes({t(f, 'results.lessonOf', {'place': 2, 'total': 5})!r}) || document.querySelector('[data-end-place]')?.innerText.toUpperCase() === {clear!r}", what="the lesson's place")
        assert f.js("document.querySelectorAll('[data-lesson-end] ol li[data-state=done]').length") == 1, "the first lesson done"
        assert f.js("!!document.querySelector('[data-lesson-end] ol li[data-state=now]')"), "this lesson, just done"
        # The old end's Up next card, with the next lesson's own picture (unit 1's end before the launch; lesson_complete checks
        # the new one's Up next).
        if not f.js("(await import('/js/results.js')).FIRST_UNIT_NEW_END"):
            f.wait("document.querySelector('[data-lesson-end] aside .learn-visual svg')", what="the next lesson's own picture")
        time.sleep(1.6)  # the gems have popped in
        # One measured skill and one next exercise (the UX review, item 6), once two scored takes are in; no stars or XP
        # words in it, in either skin.
        f.run("const { learning } = await import('/js/stores/learning.js'); learning.progress.recent = [{ at: Date.now(), percent: 80, insights: ['flatHigh'] }, { at: Date.now() - 1, percent: 60, insights: ['flatHigh'] }, ...(learning.progress.recent ?? [])].slice(0, 5)")
        f.wait("document.querySelector('[data-lesson-end] ~ * [data-skill-line], [data-skill-line]')", what="the measured skill")
        line = f.js("document.querySelector('[data-skill-line]').innerText")
        assert not re.search(r"\b(stars?|xp|streaks?)\b", line.lower()), line
        assert f.js("!!document.querySelector('[data-skill-next]')"), "no next exercise"
        f.shot(f"end-{name}")
        if name == "stage-dark":
            # The first session's wrap (onboarding item 5): not after two lessons; after a third, on
            # the day the device arrived: the session's totals, the goal (3 shown, kept only on a
            # tap), and one keep-it ask (this browser's: an install offer, or an account).
            assert not f.js("!!document.querySelector('[data-session-wrap]')"), "the wrap after two lessons"
            f.run("const { learning } = await import('/js/stores/learning.js'); learning.progress = { ...learning.progress, lessons: { ...learning.progress.lessons, '1-high-low': { stars: 2, bestPercent: 80, at: Date.now() } } };")
            f.wait("document.querySelector('[data-session-wrap]')", what="the session wrap")
            # The goal question left the wrap (docs/retention-plan.md, idea 2): it's on the week row and the course hub.
            assert not f.js("!!document.querySelector('[data-wrap-goal]')"), "the goal question is still in the wrap"
            # One keep-it ask: tomorrow in the calendar signed in, else install or an account.
            f.wait("['prompt', 'account', 'calendar'].includes(document.querySelector('[data-wrap-keep]')?.dataset.ask)", what="one keep-it ask: " + str(f.js("document.querySelector('[data-wrap-keep]')?.dataset.ask ?? 'none'")))
            f.shot("session-wrap")
            # The first wrap's accessibility (ai-voice's first-minute pass, 2026-11-29): first_week_a11y's check under
            # reduced motion, in every theme, then this run's theme again.
            wrap_failures = []
            f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
            try:
                check(f, "first-wrap", wrap_failures)
            finally:
                f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})
            look(f, name)
            assert not wrap_failures, "\n".join(wrap_failures)
            f.run("document.querySelector('[data-wrap-not-now]').click()")
            f.wait("!document.querySelector('[data-wrap-keep]')", what="Not now")
            assert f.js("JSON.parse(localStorage.getItem('stackapella.asks')).nots") == 1, "Not now not kept"
            # Unit 1 done (onboarding item 6): your voice card, the note, the easy range and Share.
            assert not f.js("!!document.querySelector('[data-voice-card]')"), "the voice card before the unit is done"
            f.run("const { learning } = await import('/js/stores/learning.js'); learning.progress = { ...learning.progress, lessons: { ...learning.progress.lessons, '1-breath': { stars: 2, bestPercent: 80, at: Date.now() }, '1-challenge': { stars: 3, bestPercent: 92, at: Date.now() } } };")
            f.wait("document.querySelector('[data-voice-card] figure')", what="the voice card with its keyboard")
            f.wait_text(t(f, "voiceCard.share"))
            f.run("document.querySelector('[data-voice-card]').scrollIntoView({ block: 'center' })")
            f.shot("voice-card")
    f.run("localStorage.removeItem('stackapella.appearance'); window.stackapellaTheme.apply();")


if __name__ == "__main__":
    run("results", journey)
