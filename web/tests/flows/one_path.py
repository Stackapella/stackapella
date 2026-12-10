"""One path (js/one-path.js; docs/practice-plan.md slice 1), in a preview (?onepath=1), against the mock. Past week one, with
the first song sung, Home's one card is the offer: Start with two days a week makes it "Week 2 of 6", today's three pieces
under one Start, and the day of the week agrees with This week. Each piece is ticked once done (the warm-up alone from the
workout, a lesson sung today, the song's line sung) and the line moves on; all three done, done for today. Six weeks on, then
and now. Not now on the offer, or at the end, leaves Home as it was, as does the offer shown on three days and not answered; in week one, or off, there's no card."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from song_part import HOME, keep  # noqa: E402

QUERY = "api=mock&scenario=&yoursong=1&onepath=1&as="
CARD = "document.querySelector('[data-one-path]')"
STATE = f"{CARD}?.dataset.onePathState"
DAY = 86400000


def home(f, who="member", lang=None):
    f.go(f"/?{QUERY}{who}" + (f"&lang={lang}" if lang else ""), "document.querySelector('#app header')")


def past_week_one(f, days=10, path=None, practice="{}"):
    """Lesson 1 and Match a note sung `days` ago, the goal 3, and `path` as the plan (none: not offered yet)."""
    f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const db = await import('/js/db.js'); const at = Date.now() - {days} * {DAY};
        await db.put('learning', {{ ...emptyProgress(), startedAt: at, home: {HOME}, goal: 3, range: {{ low: {HOME - 7}, high: {HOME + 12} }},
            lessons: {{ '1-comfortable': {{ stars: 3, bestPercent: 90, at }}, '1-match': {{ stars: 3, bestPercent: 90, at }} }},
            practice: {practice}, ...({json.dumps(path)} ? {{ path: {json.dumps(path)} }} : {{}}) }}, 'progress');
        localStorage.setItem('stackapella.weekSongAsked', '1'); localStorage.removeItem('stackapella.songLeft'); localStorage.removeItem('stackapella.onePathAnswer'); localStorage.removeItem('stackapella.onePathShownDays');""")


def title(f):
    return f.js(f"{CARD}.querySelector('[data-plan-title]').textContent.trim()")


def journey(f):
    # The first song sung, all four parts, ten days ago: past week one, the offer leads Home in the plan's place.
    home(f)
    keep(f, "held", "tune", "low", "high")
    past_week_one(f)
    home(f)
    f.wait(f"{STATE} === 'offer' && import('/js/components/one-path.js').then((m) => m.pathData.read)", what="the offer")
    assert title(f) == t(f, "onePath.offerTitle"), f"the offer's title: {title(f)}"
    assert not f.js("!!document.querySelector('[data-plan-step=lesson], [data-plan-step=pick]')"), "the plan's lesson and pick beside the offer"
    # One primary on the screen: this member directs a choir (the mock's), so its Open leads and the plan steps back.
    f.wait(f"document.querySelector('[data-your-choir] .btn-primary') && {CARD}.querySelector('[data-one-path-start].btn-secondary')", what="Your choir's Open, and the plan stepped back")
    primaries = f.js("[...document.querySelectorAll('.btn-primary')].filter((b) => b.offsetParent).length")
    assert primaries == 1 and f.js(f"!!{CARD}.querySelector('[data-one-path-start].btn-secondary')"), f"{primaries} primaries beside Your choir's Open"
    f.no_sideways("the offer")
    f.shot("offer")

    # Start, two days a week: the weekly goal is two, and it's week 2 (the song was week 1).
    f.run(f"{CARD}.querySelector('[data-days=\"2\"]').click()")
    f.run(f"{CARD}.querySelector('[data-one-path-start]').click()")
    f.wait(f"{STATE} === 'day'", what="the first day")
    assert f.js("(await import('/js/stores/learning.js')).learning.progress.goal") == 2, "the goal isn't the days chosen"
    assert title(f) == t(f, "onePath.weekOf", {"week": 2, "weeks": 6}), f"the week: {title(f)}"
    pieces = f.js(f"[...{CARD}.querySelectorAll('[data-piece]')].map((p) => p.dataset.piece)")
    assert pieces == ["warmUp", "lesson", "song"], f"today's pieces: {pieces}"
    # Day 1 of 2, beside This week's no days yet: the two read the same days (the mock had Day 2 beside none).
    meta = f.js(f"{CARD}.querySelector('[data-one-path-meta]').textContent.trim()")
    assert meta.startswith(t(f, "onePath.dayMeta", {"today": 1, "goal": 2, "minutes": 0}).split(" · ")[0]), f"the day: {meta}"
    assert f.js("document.querySelector('[data-week-summary]')?.textContent.trim()") == t(f, "home.week.summary", {"count": 0}), "This week says otherwise"
    assert not f.js("!!document.querySelector('[data-start-workout], #band-workout')"), "the workout band beside the plan's warm-up"
    f.shot("day")

    # Start opens the warm-up alone: one step, and back on Home it's ticked.
    f.run(f"{CARD}.querySelector('[data-one-path-go]').click()")
    f.wait("location.pathname === '/workout' && document.querySelector('main h2')", what="the warm-up")
    assert f.js("new URLSearchParams(location.search).get('only')") == "warmup", "not the warm-up alone"
    f.wait_text(t(f, "workout.stepOf", {"step": 1, "count": 1}))
    f.run("const l = await import('/js/stores/learning.js'); const { markDone } = await import('/js/one-path.js'); await l.setPath(markDone(l.learning.progress.path, 'warmUp'));")
    home(f)
    f.wait(f"{CARD}?.querySelector('[data-piece=warmUp][data-done]')", what="the warm-up ticked")
    assert f.js(f"{CARD}.querySelector('[data-one-path-go]').textContent.trim()") == t(f, "onePath.carryOn"), "not Carry on"
    assert not f.js(f"[...{CARD}.querySelectorAll('[data-piece]')].some((p) => getComputedStyle(p).textDecorationLine.includes('line-through') || p.querySelector('s, del'))"), "struck through"

    # A lesson sung today: ticked. The song's line: Carry on opens it on its first line, sung, the line moves on.
    f.run("const l = await import('/js/stores/learning.js'); const q = JSON.parse(JSON.stringify(l.learning.progress)); q.lessons['1-high-low'] = { stars: 2, bestPercent: 80, at: Date.now() }; await (await import('/js/db.js')).put('learning', q, 'progress');")
    home(f)
    f.wait(f"{CARD}?.querySelector('[data-piece=lesson][data-done]')", what="the lesson ticked")
    # Sing tidies its address once it has read it: the address Carry on went to is the one that counts.
    f.run("window.oneUrls = []; const push = history.pushState.bind(history); history.pushState = (s, title, url) => (window.oneUrls.push(String(url)), push(s, title, url));")
    f.run(f"{CARD}.querySelector('[data-one-path-go]').click()")
    f.wait("/^\\/p\\/[^/]+\\/sing$/.test(location.pathname)", what="the song's line in Sing")
    where = f.js("Object.fromEntries(new URLSearchParams((window.oneUrls.find((u) => u.includes('/sing')) ?? '').split('?')[1] ?? ''))")
    assert where.get("phrase") == "0" and where.get("part") == "soprano", f"not the tune's first line: {where}"
    f.run("const id = decodeURIComponent(location.pathname.split('/')[2]); (await import('/js/left-off.js')).songSung(id, 'soprano', 1);")
    home(f)
    f.wait(f"{CARD}?.querySelector('[data-one-path-done]')", what="done for today")
    # Ticked, each names what was done today: the line sung (the next is tomorrow's), the lesson sung (not the one after it).
    line = f.js(f"{CARD}.querySelector('[data-piece=song]').textContent")
    assert t(f, "onePath.piece.songLine", {"verse": 1, "line": 1}) in line, f"the ticked line isn't the one sung: {line}"
    assert f.js("(await import('/js/stores/learning.js')).learning.progress.path.phrase") == 1, "the line didn't move on for tomorrow"
    sung = f.js("(async () => { const l = await import('/js/stores/learning.js'); const { localized } = await import('/js/i18n.js'); return localized(l.learning.course.units[0].lessons.find((x) => x.id === '1-high-low').title); })()")
    assert sung in f.js(f"{CARD}.querySelector('[data-piece=lesson]').textContent"), f"the ticked lesson isn't the one sung ({sung})"
    assert f.js(f"{CARD}.querySelector('[data-piece=song]').textContent").find("Amazing Grace") >= 0, "the song isn't named"
    f.no_sideways("a day done")
    f.shot("done")

    # In Spanish, the same day.
    home(f, lang="es")
    f.wait(f"{STATE} === 'day'", what="the day, in Spanish")
    f.shot("day-es")
    home(f, lang="en")

    # Amazing Grace's verse sung whole yesterday: today the line moves on to the unit's song, from its first line.
    started = f.js("(async () => { const l = await import('/js/stores/learning.js'); await l.loadLearning(); return JSON.parse(JSON.stringify(l.learning.progress.path)); })()")
    past_week_one(f, path={**started, "phrase": 5, "song": None, "days": []})
    home(f)
    f.wait(f"{STATE} === 'day' && import('/js/components/one-path.js').then((m) => m.pathData.song === 'michael-row' && m.pathData.title)", what="the unit's song")
    unit_song = f.js(f"{CARD}.querySelector('[data-piece=song]').textContent")
    assert "Michael" in unit_song and t(f, "onePath.piece.songLine", {"verse": 1, "line": 1}) in unit_song, f"not the unit's song's first line: {unit_song}"
    f.shot("unit-song")

    # Six weeks on: then and now, and Not now leaves Home as it was.
    started = f.js("(async () => { const l = await import('/js/stores/learning.js'); await l.loadLearning(); return JSON.parse(JSON.stringify(l.learning.progress.path)); })()")
    past_week_one(f, days=60, path={**started, "startedAt": started["startedAt"] - 40 * DAY, "days": []})
    home(f)
    f.wait(f"{STATE} === 'end'", what="week 6's end")
    sides = f.js(f"[...{CARD}.querySelectorAll('[data-side]')].map((s) => s.dataset.side)")
    assert sides == ["then", "now"], f"then and now: {sides}"
    f.no_sideways("week 6")
    f.shot("end")
    f.run(f"{CARD}.querySelector('[data-one-path-not-now]').click()")
    f.wait(f"!{CARD} && document.querySelector('[data-plan-step=lesson]')", what="Home as it was, after the end")

    # Not now on the offer: never again; Home as it was.
    past_week_one(f)
    home(f)
    f.wait(f"{STATE} === 'offer'", what="the offer again, nothing started")
    f.run(f"{CARD}.querySelector('[data-one-path-not-now]').click()")
    f.wait(f"!{CARD} && document.querySelector('[data-plan-step=lesson]')", what="Home as it was, after Not now")
    home(f)
    f.wait("document.querySelector('[data-plan-step=lesson]')", what="the plan")
    assert not f.js(f"!!{CARD}"), "the offer came again after Not now"

    # Shown on three earlier days and never answered: Home as it was, with no card and no answer kept.
    past_week_one(f)
    f.run(f"const {{ dayOf }} = await import('/js/course.js'); localStorage.setItem('stackapella.onePathShownDays', JSON.stringify([3, 2, 1].map((n) => dayOf(Date.now() - n * {DAY}))));")
    home(f)
    f.wait("document.querySelector('[data-plan-step=lesson]')", what="Home as it was, after three days offered")
    assert not f.js(f"!!{CARD}"), "the offer past its three days"

    # All four parts sung past week one, nothing started: the first song's end offers the plan, quiet under its own primary.
    past_week_one(f)
    f.go(f"/learn/first-song-high?{QUERY}member", "document.querySelector('[data-go-on]')")
    f.go_on()
    for _ in range(2):
        f.run("document.querySelector('[data-skip]')?.click()")
        f.js("new Promise((r) => setTimeout(r, 300))")
    f.wait("document.querySelector('[data-song-share]') && document.querySelector('[data-path-offer]')", what="the plan's offer at the song's end")
    assert f.js("[...document.querySelectorAll('[data-path-offer] .btn-primary')].length") == 0, "the offer takes the end's primary"
    f.run("document.querySelector('[data-path-offer]').scrollIntoView({ block: 'center' })")
    f.no_sideways("the song's end with the offer")
    f.shot("song-end-offer")
    f.run("document.querySelector('[data-path-offer] [data-days=\"5\"]').click(); document.querySelector('[data-path-offer] [data-one-path-start]').click()")
    f.wait("document.querySelector('[data-path-started]')", what="started, from the song's end")
    assert f.js("(await import('/js/stores/learning.js')).learning.progress.goal") == 5, "the days chosen at the end aren't the goal"
    home(f)
    f.wait(f"{STATE} === 'day'", what="the plan's day on Home, started at the song's end")

    # Without the first song: offered as a plan, starting at week 1.
    f.run("const db = await import('/js/db.js'); const { deleteProject } = await import('/js/stores/projects.js'); for (const p of await db.all('projects')) if (p.fromLesson === 'first-song') await deleteProject(p.id);")
    past_week_one(f)
    home(f)
    f.wait(f"{STATE} === 'offer' && import('/js/components/one-path.js').then((m) => m.pathData.read)", what="the offer, without the song")
    assert title(f) == t(f, "onePath.offerTitlePlan"), f"the offer's title without the song: {title(f)}"
    f.run(f"{CARD}.querySelector('[data-one-path-start]').click()")
    f.wait(f"{STATE} === 'day'", what="the plan's first day")
    assert title(f) == t(f, "onePath.weekOf", {"week": 1, "weeks": 6}), f"the week without the song: {title(f)}"

    # In week one, or with the plan off: no card.
    past_week_one(f, days=2)
    home(f)
    f.wait("document.querySelector('[data-plan], [data-lead-slim], [data-your-song]')", what="week one's Home")
    assert not f.js(f"!!{CARD}"), "the plan in week one"
    past_week_one(f)
    f.go("/?api=mock&scenario=&as=member&onepath=0", "document.querySelector('[data-plan-step=lesson]')")
    assert not f.js(f"!!{CARD}"), "the plan with it off"


if __name__ == "__main__":
    run("one_path", journey)
