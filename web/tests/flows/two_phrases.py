"""Tomorrow's two phrases (docs/next-features-2026-11-29.md item 4), against the mock: a take of Amazing Grace's alto, its
second phrase sung flat, names it in the report ("Tomorrow: phrase 2, about 1 minute."), kept on this device. The next
day Home's Today line says "Go over phrase 2 of Amazing Grace today", its one pick in week one as after it (the UX expert,
2026-12-01: never a second line on the song's card), and opens Sing on the alto with Coach on that phrase.
The wrap's calendar entry names them the day they're kept. Counted tp_shown (a day) and tp_open. Accessibility of
Home with the line: first_week_a11y's check under reduced motion.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_a11y import check, checked  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
AUDIO = "(await import('/js/audio.js'))"
SESSION = "(await import('/js/stores/session.js'))"
TP = "(await import('/js/two-phrases.js'))"
KEY = "stackapella.tomorrowPhrases"
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.mic_checked()
    f.run(f"localStorage.removeItem('{KEY}')")
    grace = f.js("""(async () => {
        const { startFromTemplate } = await import('/js/stores/projects.js');
        const { loadTemplate } = await import('/js/templates.js');
        return (await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 })).id;
    })()""")
    f.go(f"/p/{grace}/sing?api=mock&scenario=&as=member", "document.querySelector('h1')")
    alto = t(f, "parts.alto")
    f.run("document.querySelector('[data-way=parts]').click()")
    f.wait_text(t(f, "sing.chooser.yourPart"))
    f.run(f"[...document.querySelectorAll('main button, .card-interactive')].find((b) => b.textContent.includes({alto!r})).click()")
    f.wait_text(t(f, "sing.coach.skipToRecord"))
    f.click_t("sing.coach.skipToRecord")
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run("sessionStorage.setItem('stackapella.headphones', '1')")
    f.run(f"const s = {SESSION}; s.session.parts.filter((p) => p.templatePartKey !== 'alto').forEach((p) => s.toggleHearing(p.id));")
    f.click_t("sing.coach.action.record", {"part": alto})
    f.wait(f"document.querySelector('[role=dialog] select') || {AUDIO}.engine.playing?.recording", timeout=20, what="the timing check or recording")
    if f.js("!!document.querySelector('[role=dialog] select')"):
        f.click_t("timing.start")
        f.wait(f"document.body.innerText.includes({I18N}.t('timing.startRecording'))", timeout=40, what="the timing measured")
        f.click_t("timing.startRecording")
    f.wait(f"{AUDIO}.engine.playing?.recording", timeout=20, what="recording")
    # The alto's first two phrases, the second sung 70 cents flat.
    f.run(f"""const {{ engine }} = {AUDIO}; const s = {SESSION}; const {{ renderPart }} = await import('/js/synth.js');
        const alto = s.session.parts.find((p) => p.templatePartKey === 'alto'); const second = s.session.phraseList[1];
        const notes = s.templatePart(alto).guide.notes.filter((n) => n.beat < second.endBeat).map((n) => (n.beat >= second.startBeat ? {{ ...n, pitch: n.pitch - 0.7 }} : n));
        const sr = engine.sampleRate; const lead = Math.max(0, engine.playing.startTime - engine.ctx.currentTime - 0.03);
        const sung = renderPart(notes, {{ bpm: s.session.project.bpm, sampleRate: sr }});
        const voice = new Float32Array(Math.round(lead * sr) + sung.length); voice.set(sung, Math.round(lead * sr));
        engine.preview(voice, sr); window.secondEnd = second.endSeconds;""")
    f.wait(f"{AUDIO}.engine.ctx.currentTime > {AUDIO}.engine.playing.startTime + window.secondEnd + 1", timeout=60, what="two phrases sung")
    f.click_t("sing.recordingStage.stopKeep")
    f.wait("document.querySelector('[data-two-phrases]')", timeout=40, what="tomorrow's phrases in the report")
    kept = f.js(f"JSON.parse(localStorage.getItem('{KEY}'))[{json.dumps(grace)}]")
    assert kept and kept["partKey"] == "alto" and 1 in kept["phrases"], kept
    words = f.js(f"{TP}.tomorrowLine({json.dumps(kept)})")
    assert f.js("document.querySelector('[data-two-phrases]').textContent.trim()") == words, words
    f.run("document.querySelector('[data-two-phrases]').scrollIntoView({ block: 'center' })")
    f.shot("report")
    checked(f, "two_phrases-report")
    # The wrap's calendar entry, the day they're kept, names them.
    entry = f.js("(async () => (await import('/js/next-up.js')).calendarEntry('1-comfortable', 'evening').replace(/\\r\\n /g, ''))()")
    assert "Amazing Grace" in entry, entry

    # The next day, a return in week one (the course and this device started two days ago): the Today line's one pick,
    # never a second line on the song's card.
    f.run(f"const all = JSON.parse(localStorage.getItem('{KEY}')); const e = all[{json.dumps(grace)}]; e.at -= 86400000; e.day = {TP}.dayOf(e.at); localStorage.setItem('{KEY}', JSON.stringify(all));")
    f.run("""const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js'); const p = (await db.get('learning', 'progress')) ?? emptyProgress();
        await db.put('learning', { ...p, startedAt: Date.now() - 2 * 86400000 }, 'progress');
        const d = new Date(Date.now() - 2 * 86400000); const k = JSON.parse(localStorage.getItem('stackapella.funnel') || '{}');
        localStorage.setItem('stackapella.funnel', JSON.stringify({ ...k, arrived: new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }));""")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-today=phrases]')")
    words = f.js(f"{TP}.phrasesWords({json.dumps(kept['phrases'])})")
    line = f.js("document.querySelector('[data-today=phrases] [data-today-line]').textContent.trim()")
    assert line == t(f, "home.today.phrases", {"phrases": words, "song": "Amazing Grace", "minutes": kept["minutes"]}), line
    assert f.js("document.querySelectorAll('[data-two-phrases-open]').length") == 1, "the phrases said once, in the Today line, in week one too"
    f.run("document.querySelector('[data-today=phrases]').scrollIntoView({ block: 'center' })")
    f.shot("home-first-week")

    # Past the first week, Home has one pick (the UX check, 2026-11-29): the phrases are the Today line's, not a line on the card.
    f.run("const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js'); const p = (await db.get('learning', 'progress')) ?? emptyProgress(); await db.put('learning', { ...p, startedAt: Date.now() - 30 * 86400000 }, 'progress');")
    f.run("localStorage.removeItem('stackapella.twoPhrasesShown')")  # counted once a day: week one's line counted it already
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-today=phrases]')")
    line = f.js("document.querySelector('[data-today=phrases] [data-today-line]').textContent.trim()")
    assert line == t(f, "home.today.phrases", {"phrases": words, "song": "Amazing Grace", "minutes": kept["minutes"]}), line
    assert f.js("document.querySelectorAll('[data-two-phrases-open]').length") == 1, "the phrases said once, in the Today line"
    assert not f.js("!!document.querySelector('[data-workout-card], #band-workout')"), "the workout band beside the phrases"
    f.run("document.querySelector('[data-today=phrases]').scrollIntoView({ block: 'center' })")
    f.shot("home")
    failures = []
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        check(f, "two-phrases-home", failures)
    finally:
        f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})
    assert not failures, "\n".join(failures)
    f.run("document.querySelector('[data-two-phrases-open]').click()")
    f.wait(f"location.pathname === '/p/{grace}/sing'", what="Sing on the song")
    focus = f"{SESSION}.session"
    f.wait(f"(async () => {{ const s = {focus}; return s.parts.find((p) => p.id === s.practice.focus)?.templatePartKey === 'alto' && s.practice.phrase === {kept['phrases'][0]}; }})()", what="the alto, on the phrase")
    f.shot("sing")
    sent = f.js(SENT)
    assert "tp_shown" in sent and "tp_open" in sent, sent
    f.run(f"localStorage.removeItem('{KEY}')")


if __name__ == "__main__":
    run("two_phrases", journey)
