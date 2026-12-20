"""One song for the week (docs/retention-batch-2026-11-30.md item 4), against the mock: a member back on day 2 is asked once
on Home's course card to pick a song from three in their range; the pick becomes the card's line ("Your song this week:
…") and the ask never comes again. A lesson's end then offers the song's next phrase in one quiet line under Next, and Sing
it opens Sing on that part and phrase.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_a11y import checked  # noqa: E402
from help_shots import t  # noqa: E402
from song_offer import lesson_end  # noqa: E402

LEARNING = "(await import('/js/stores/learning.js'))"
ASK = "document.querySelector('[data-week-song-ask]')"
LINE = "document.querySelector('[data-week-song-line]')"


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    # Back on day 2 (arrived yesterday, on this device's own clock), a range sung, nothing picked or asked yet.
    f.run("""const d = new Date(Date.now() - 86400000); const day = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        const k = JSON.parse(localStorage.getItem('stackapella.funnel') || '{"firsts":{}}'); k.arrived = day; localStorage.setItem('stackapella.funnel', JSON.stringify(k));
        localStorage.removeItem('stackapella.weekSong'); localStorage.removeItem('stackapella.weekSongAsked'); localStorage.removeItem('stackapella.chordAgainSkip');""")
    # Today's ask already shown by another (install, here): the week's song waits for another day (the ask ledger).
    f.run("localStorage.setItem('stackapella.asks', JSON.stringify({ day: new Date().toDateString(), today: 'install' }))")
    # Day one sang a lesson (the course started), as a return on day 2 has.
    f.run(f"const l = {LEARNING}; await l.loadLearning(); await l.setRange(57, 69); await l.finishLesson('1-comfortable', {{ percent: 90, stars: 3 }});")
    # ... yesterday: the course started then, and its lesson sung then (Home's Today line knows a return day by it).
    f.run(f"""const l = {LEARNING}; const day = Date.now() - 86400000; l.learning.progress.startedAt = day;
        for (const k of Object.keys(l.learning.progress.lessons)) l.learning.progress.lessons[k].at = day; await l.setRange(57, 69);""")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-lead-eyebrow]')")
    f.js("new Promise((r) => setTimeout(r, 1500))")
    assert not f.js(f"!!{ASK}"), "the week's song asked on a day another ask had"
    # The day free: the ask, and it alone at the card's top (week one's Today pick waits: the UX look, 2026-12-01).
    f.run("localStorage.removeItem('stackapella.asks')")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.wait(ASK, timeout=20, what="the ask, on the course card")
    assert not f.js("!!document.querySelector('[data-today]')"), "the Today pick beside the week's song ask"
    assert json.loads(f.js("localStorage.getItem('stackapella.asks')"))["today"] == "week_song", "the ask keeps the day's slot"
    picks = f.js(f"[...{ASK}.querySelectorAll('[data-week-song-pick]')].map((b) => b.textContent.trim())")
    assert 1 <= len(picks) <= 3, picks
    assert f.js(f"{ASK}.textContent.includes({json.dumps(t(f, 'home.weekSong.ask'))})"), "the ask's words"
    # The ask fills step 2's panel (option B, 2026-12-20): its songs as rows, Not now a quiet button in its foot, never a
    # fourth choice among the songs.
    assert f.js(f"{ASK}.matches('[data-plan-panel]') && !!{ASK}.querySelector('[data-plan-foot] [data-week-song-not]')"), "the ask is not step 2's panel"
    assert not f.js(f"{ASK}.querySelector('ul').contains({ASK}.querySelector('[data-week-song-not]'))"), "Not now among the songs"
    f.no_sideways("the week's song ask")
    f.run(f"{ASK}.scrollIntoView({{ block: 'center' }})")
    f.shot("ask")
    checked(f, "week_song-ask")
    first = f.js(f"{ASK}.querySelector('[data-week-song-pick]').dataset.weekSongPick")
    f.run(f"{ASK}.querySelector('[data-week-song-pick]').click()")
    # Picked, the panel is the Today line's again, with the song as its pick.
    f.wait(f"!{ASK} && document.querySelector('[data-today] [data-today-line]')", timeout=20, what="the song as step 2's line")
    kept = json.loads(f.js("localStorage.getItem('stackapella.weekSong')"))
    assert kept["song"] == first and kept["phrase"] == 0, kept
    # Counted with the arrival day it was picked on (day 2 here: 1 since arrival), for Admin's song returns.
    sent = f.js("(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()")
    assert "week_song_pick" in sent and "week_song_pick:d1" in sent, [k for k in sent if k.startswith("week_song")]
    assert f.js(f"document.querySelector('[data-today-line]').textContent.includes({json.dumps(kept['title'])})"), "the line names the song"
    # The song's phrases, once read, give the line its progress: phrase 1 of N.
    f.wait("Number.isInteger(JSON.parse(localStorage.getItem('stackapella.weekSong')).total)", timeout=20, what="the song's phrase count")
    kept = json.loads(f.js("localStorage.getItem('stackapella.weekSong')"))
    line = t(f, "home.weekSong.line", {"title": kept["title"], "part": kept["partName"], "n": 1, "total": kept["total"]})
    # Step 2's line names phrase 1, with its count once the song's phrases are read (by the next visit at the latest).
    start = t(f, "home.weekSong.lineStart", {"title": kept["title"], "part": kept["partName"], "n": 1})
    f.wait(f"[{json.dumps(line)}, {json.dumps(start)}].includes(document.querySelector('[data-today-line]')?.textContent.trim())", what="phrase 1 of the song on the line")
    f.shot("line")
    checked(f, "week_song-line")
    # Never asked again. On the next visit the song is Home's one pick (the Today line's song case, ai-design's one pick in
    # week one), with its Sing it; no line of its own beside it.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.wait("document.querySelector('[data-today] [data-today-song-next]')", timeout=20, what="the week's song as the Today line's pick")
    today = f.js("document.querySelector('[data-today]').textContent")
    assert kept["title"] in today, f"the Today line names the song: {today}"
    assert not f.js(f"!!{ASK}") and not f.js(f"!!{LINE}"), "asked again, or a second line beside the Today pick"
    f.run("document.querySelector('[data-today]').scrollIntoView({ block: 'center' })")
    f.shot("today-pick")
    # A lesson's end: the song's next phrase, one quiet line. Your chord again, the day's first lesson end's own, comes before
    # it (the week's line then waits for the day's next lesson end): put off for today here, as Not today does.
    f.run("localStorage.setItem('stackapella.chordAgainSkip', new Date().toDateString())")
    lesson_end(f)
    f.wait("document.querySelector('[data-lesson-end] .btn-primary')", what="the lesson's end")
    f.wait("document.querySelector('[data-week-song-end]')", timeout=20, what="the week's song at the lesson's end")
    said = f.js("document.querySelector('[data-week-song-end] p').textContent.trim()")
    assert said in (t(f, "home.weekSong.lessonEnd", {"n": 1, "title": kept["title"]}), t(f, "game.home.weekSongBonus", {"n": 1, "title": kept["title"]})), said
    assert f.js("document.querySelector('[data-week-song-sing]').textContent.trim()") == t(f, "home.weekSong.singPhrase", {"n": 1}), "the button names the phrase"
    f.run("document.querySelector('[data-week-song-end]').scrollIntoView({ block: 'center' })")
    f.shot("lesson-end")
    checked(f, "week_song-lesson-end")
    f.run("document.querySelector('[data-week-song-sing]').click()")
    f.wait("/^\\/p\\/[^/]+\\/sing$/.test(location.pathname)", timeout=30, what="Sing on the week's song")
    # Sing loads its parts after the address changes: the part in focus is read once there is one.
    FOCUS = "(async () => { const s = (await import('/js/stores/session.js')).session; return s.parts.find((p) => p.id === s.practice.focus)?.templatePartKey ?? null; })()"
    f.wait(FOCUS, timeout=20, what="Sing's part in focus")
    focus = f.js(FOCUS)
    assert focus == kept["part"], f"not the picked part: {focus}"
    assert json.loads(f.js("localStorage.getItem('stackapella.weekSong')"))["phrase"] == 1, "the next phrase didn't move on"


if __name__ == "__main__":
    run("week_song", journey)
