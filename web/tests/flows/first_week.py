"""The first week's changes (docs/first-week-plan.md, Brief E), against the mock, phone first, both skins:
1. Day 2: a lesson's end offers "Your chord again" under its way on; Hear the chord sounds it (the loopback sings back
   what plays), the result is a number in harmony terms against day one, never worse, kept as numbers in progress; day
   2's result promises day 7 with Add day 7 to my calendar (one entry).
2. The skill line, in week one, says your note in a chord against day one.
3. Day 7: the first week card offers "Hear day one beside today" when day one's note is kept on the device.
4. Home's Michael, Row card, its tune kept: "Next: a harmony line over your tune" opens Sing on the alto's first line
   with Hear it first.
Days are moved by the progress's startedAt and the funnel's arrival day; the lesson is finished by its own finish().
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_real import VIEW, dismiss_title, finish_scored, lesson_open, walk_steps  # noqa: E402
from help_shots import AUDIO, SESSION, clear_projects, sung_takes  # noqa: E402
from first_week_a11y import check, checked  # noqa: E402

ONE_CARD = "[...document.querySelectorAll('main [data-install], main [data-remind-ask], main [data-first-week], main [data-choir-panel], main [data-name-ask]')].filter((e) => e.getClientRects().length && !(e.matches('[data-choir-panel]') && e.closest('[data-lead]'))).length"
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
TODAY = "(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()"

CATCH = """window.saved = []; const real = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () { if (this.download) window.saved.push(this.download); else real.call(this); };"""


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def day(f, n, chord=None):
    """The singer on day `n` of their week (1 = day one): the progress's start and the funnel's arrival moved back, the
    found note A3, and `chord` (day one's figure) kept as chordAgain's day-one entry."""
    f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const db = await import('/js/db.js');
        const start = new Date(); start.setDate(start.getDate() - {n - 1}); start.setHours(10, 0, 0, 0);
        const iso = (d) => `${{d.getFullYear()}}-${{String(d.getMonth() + 1).padStart(2, '0')}}-${{String(d.getDate()).padStart(2, '0')}}`;
        const kept = (await db.get('learning', 'progress')) ?? emptyProgress();
        const chord = {json.dumps(chord)} === null ? [] : [{{ date: iso(start), inTuneSeconds: {json.dumps(chord)}, centsOff: 40 }}];
        await db.put('learning', {{ ...kept, startedAt: start.getTime(), home: 57, chordAgain: chord }}, 'progress');
        await db.get('learning', 'progress'); // db.put resolves before its transaction commits: a read after it waits for that, so the reload that follows keeps it
        const funnel = JSON.parse(localStorage.getItem('stackapella.funnel') || '{{}}');
        localStorage.setItem('stackapella.funnel', JSON.stringify({{ ...funnel, arrived: iso(start), firsts: {{ ...(funnel.firsts ?? {{}}), f_chord: true }} }}));
        localStorage.removeItem('stackapella.chordAgainSkip'); localStorage.removeItem('stackapella.h1Offered');""")


def journey(f):
    if f.size == "desktop":
        return  # phone first: the chord sounds and listens, as on a phone
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    f.run("localStorage.clear(); sessionStorage.clear();")
    f.mic_checked()
    clear_projects(f)

    # 1. Day 2: lesson 2's end offers your chord again.
    day(f, 2, chord=2.6)
    f.go("/learn/1-match?api=mock&scenario=&as=member", "document.querySelector('main')")
    lesson_open(f, "1-match")
    walk_steps(f, "1-match")
    finish_scored(f)
    f.wait("document.querySelector('[data-chord-again][data-phase=offer]')", what="your chord again, offered")
    f.run("document.querySelector('[data-chord-again]').scrollIntoView({ block: 'center' })")
    f.shot("chord-offer")
    checked(f, "first_week-chord-offer")
    f.run(f"const a = {AUDIO}; await a.unlock(); a.engine.setLoopback(true);")
    f.run("document.querySelector('[data-chord-again-start]').click()")
    f.wait("document.querySelector('[data-chord-again][data-phase=result]')", timeout=30, what="the chord's result")
    line = f.js("document.querySelector('[data-chord-again-result]').innerText")
    assert "worse" not in line.lower() and "%" not in line, line
    kept = f.js("(async () => JSON.parse(JSON.stringify((await import('/js/stores/learning.js')).learning.progress.chordAgain)))()")
    assert len(kept) == 2 and all(set(e) == {"date", "inTuneSeconds", "centsOff"} for e in kept), kept
    # Day 2's promise of day 7, with its one calendar entry.
    f.wait("document.querySelector('[data-chord-again-promise]')", what="day 7's promise")
    f.run(CATCH)
    f.run("document.querySelector('[data-chord-again-calendar]').click()")
    f.wait("window.saved.length === 1 && window.saved[0].endsWith('.ics')", what="the day 7 entry")
    f.no_sideways("the chord's result")
    f.shot("chord-result")
    checked(f, "first_week-chord-result")

    # 2. The skill line, week one: your note in a chord against day one (a later result, kept for the line).
    f.run("""const { keepChordAgain } = await import('/js/stores/learning.js'); const d = new Date();
        await keepChordAgain({ date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, inTuneSeconds: 4.1, centsOff: 18 });""")
    f.wait("document.querySelector('[data-skill-chord]')", what="the skill line's chord change")
    assert t(f, "skillLine.chordUp", {"seconds": "4.1", "first": "2.6"}) in f.js("document.querySelector('[data-skill-chord]').innerText")

    # 3. Day 7: the first week card offers day one beside today, while day one's note is kept.
    day(f, 7, chord=2.6)
    f.run("""const db = await import('/js/db.js'); const sr = 48000; const samples = new Float32Array(sr * 2);
        for (let i = 0; i < samples.length; i++) samples[i] = 0.2 * Math.sin(2 * Math.PI * 220 * i / sr);
        await db.put('meta', { samples, sampleRate: sr, note: 57, at: Date.now() - 6 * 86400000 }, 'dayOneNote');
        await db.get('meta', 'dayOneNote'); // committed before the reload (the 2 seconds are ~380 KB; a loaded Mac's reload dropped them)
        localStorage.removeItem('stackapella.firstWeekSeen');
        localStorage.removeItem('stackapella.backDay'); /* day 2's open above took today's return: day 7 is its own day */""")
    # Day 7 comes back by the calendar entry's link (next-up.js: ?ref=back-calendar): its return says so (back_via).
    f.go("/?ref=back-calendar&api=mock&scenario=&as=member", "document.querySelector('[data-first-week]')")
    f.wait("document.querySelector('[data-week-then-now] [data-week-then-now-play]')", what="Hear day one beside today")
    # The first week card is Home's one card this visit (the Home redesign, 3.4): Remind me and the rest wait.
    assert f.js(ONE_CARD) == 1, f"{f.js(ONE_CARD)} cards for you at once"
    f.run("document.querySelector('[data-first-week]').scrollIntoView({ block: 'center' })")
    f.shot("day-seven")
    # Day 7, how far you've come: no offer until today beats day one by 20 points; then a numbers-only card, linked to
    # lesson 1 with ref=week, counted shown and sent.
    assert not f.js("!!document.querySelector('[data-week-share]')"), "a share with no result today"
    f.run(f"const {{ keepChordAgain }} = await import('/js/stores/learning.js'); await keepChordAgain({{ date: {TODAY}, inTuneSeconds: 3.0, centsOff: 30 }});")
    f.js("new Promise((r) => setTimeout(r, 400))")
    assert not f.js("!!document.querySelector('[data-week-share]')"), "a share for 8 points"
    f.run(f"const {{ keepChordAgain }} = await import('/js/stores/learning.js'); await keepChordAgain({{ date: {TODAY}, inTuneSeconds: 4.1, centsOff: 18 }});")
    f.wait("document.querySelector('[data-week-share] button')", what="Share how far you've come")
    assert f.js("document.querySelector('[data-week-share] button').textContent.trim()") == t(f, "wrap.week.shareOffer")
    f.run("document.querySelector('[data-week-share] button').click()")
    f.wait("document.querySelector('[data-share-result] img')", timeout=20, what="the week's card")
    link = f.js("document.querySelector('[data-share-result]').dataset.shareLink")
    assert link.endswith("/learn/1-comfortable?ref=week"), link
    alt = f.js("document.querySelector('[data-share-result] img').alt")
    assert t(f, "wrap.week.shareLine", {"then": 52, "now": 82}) in alt, alt
    f.shot("week-share")
    failures = []
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        check(f, "week-share", failures)  # its Escape closes the sheet
    finally:
        f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})
    assert not failures, "\n".join(failures)
    f.run(CATCH + " navigator.canShare = () => false;")  # a computer's way: the card downloaded
    f.run("document.querySelector('[data-week-share] button').click()")
    f.wait("document.querySelector('[data-share-result] img') && !document.querySelector('[data-share-result] button.btn-primary').disabled", timeout=20, what="the week's card again")
    f.run("document.querySelector('[data-share-result] button.btn-primary').click()")
    f.wait("window.saved.length >= 1", what="the card made")
    sent = f.js(SENT)
    assert "wk_share_shown" in sent and "wk_share_sent" in sent, sent
    assert sent.count("back_via:calendar") == 1, f"day 7's way back, the calendar, once: {sorted(k for k in sent if k.startswith('back_via'))}"
    f.press("Escape")
    f.wait("!document.querySelector('[data-share-result]')", what="the share closed")
    # Got it puts the card away, and day one's note with it.
    f.run("document.querySelector('[data-first-week-done]')?.click()")
    f.wait("(async () => !(await (await import('/js/db.js')).get('meta', 'dayOneNote')))()", what="day one's note deleted")

    # 4. Home's Michael, Row card, its tune kept: the harmony line, into Sing on the alto's first line.
    # Michael, Row's tune kept, as a recording keeps a take (help_shots sung_takes: the song open, the take stored).
    song = f.js("""(async () => { const { startFromTemplate } = await import('/js/stores/projects.js'); const { loadTemplate } = await import('/js/templates.js');
        return (await startFromTemplate(await loadTemplate('michael-row'), { singers: 4 })).id; })()""")
    f.run(f"const s = {SESSION}; await s.openSession({json.dumps(song)});")
    sung_takes(f, ["soprano"])
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    f.wait("document.querySelector('[data-h1-offer=home]')", timeout=20, what="the harmony line's offer on Home")
    f.shot("h1-home")
    f.run("document.querySelector('[data-h1-offer=home]').click()")
    f.wait("/\\/sing$/.test(location.pathname) && document.querySelector('[data-h1-intro]')", timeout=20, what="Sing on the alto's first line")
    f.wait("(async () => { const { session } = await import('/js/stores/session.js'); const focus = session.parts.find((p) => p.id === session.practice?.focus); return focus?.templatePartKey === 'alto' && session.practice?.phrase === 0; })()", what="the alto, phrase 1")
    dismiss_title(f)
    f.shot("h1-sing")


if __name__ == "__main__":
    run("first_week", journey)
