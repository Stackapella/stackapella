"""Home's Today line (docs/home-returning-plan.md; the whole-app UX review's item 14, shipped to all 2026-11-29, ret1
ended): past the first week, Home's one suggestion, in the course card. Back after five days: a warm-up, opening today's
workout. Three days on one lesson with two of them sung: try it slower, opening the lesson at 85% marked Slower. The free
course finished: a song in your range first, then a course. On a day with nothing else, today's challenge: game mode's
line, serious mode's calm one naming the song (docs/daily-challenge-plan.md). With nothing at all: today's workout, the
workout band with it. The next part of a song is the line's pick, not a line on the song's card, and the workout band
steps aside then. A first-week singer who hasn't sung today sees none of it.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from safari_risk import away  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
HOME = "/?api=mock&scenario=&as=member"  # an account: from lesson 2 a guest meets the free-account ask, and this is about lessons past it
LINE = "document.querySelector('[data-today]')"
DAY = 86400000
SEED = """const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js');
    await db.put('learning', { ...emptyProgress(), startedAt: Date.now() - %d * 86400000, home: 57, range: { low: 50, high: 67 },
        lessons: { '1-comfortable': { stars: 3, bestPercent: 95, at: Date.now() - 9 * 86400000 }, '1-match': { stars: 2, bestPercent: 80, at: Date.now() - 9 * 86400000 } } }, 'progress');"""


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def sk(f, serious, game):
    return t(f, game if f.js("document.documentElement.dataset.skin") == "game" else serious)


def home(f):
    f.go(HOME, "document.querySelector('#app header')")
    f.wait("document.querySelector('[data-lead]') && !document.querySelector('[data-lead] .skeleton')", what="the course card")
    f.js("new Promise((r) => setTimeout(r, 400))")


def local_day(offset):
    return f"(() => {{ const d = new Date(Date.now() - {offset} * 86400000); return `${{d.getFullYear()}}-${{String(d.getMonth() + 1).padStart(2, '0')}}-${{String(d.getDate()).padStart(2, '0')}}`; }})()"


def journey(f):
    f.go(HOME, "document.querySelector('#app header')")
    # A singer in their first week: the first-week card speaks, never the Today line.
    f.run(SEED % 3)
    # Sung in this first week too: the week is dated from the first day sung (js/first-week.js), not only the start.
    f.run("""const db = await import('/js/db.js'); const p = await db.get('learning', 'progress');
        for (const l of Object.values(p.lessons)) l.at = Date.now() - 3 * 86400000; await db.put('learning', p, 'progress');""")
    away(f, 2)
    home(f)
    assert not f.js(f"!!{LINE}"), "the Today line in the first week"

    # Back after five days, past the first week: the warm-up.
    f.run(SEED % 12)
    away(f, 5)
    home(f)
    f.wait(f"{LINE}?.dataset.today === 'gap'", what="the gap's warm-up")
    assert sk(f, "home.today.gap", "game.today.gap") in f.js(f"{LINE}.textContent"), f.js(f"{LINE}.textContent")
    # Past week one the pick leads the card (the Home redesign): "Today", its button the card's one primary, the lesson's
    # Continue stepped back to outline.
    assert f.js(f"{LINE}.hasAttribute('data-today-leads')"), "the pick doesn't lead past week one"
    # Home v2: back after days away the workout is the plan's Step 1, the lesson Step 2.
    # One eyebrow, the kind (layout 1b); its step's number said to a screen reader.
    assert f.js("document.querySelector('[data-today-eyebrow] .sr-only').textContent.trim()") == t(f, "home.plan.stepNumber", {"n": 1})
    # One label (Home's top, 2026-12-20): "Step n" for a screen reader, then the eyebrow as seen, never hidden from it.
    assert f.js("document.querySelector('[data-today-eyebrow] > span:last-child').textContent.trim()") == t(f, "home.plan.kind.workout")
    assert not f.js("!!document.querySelector('[data-today-eyebrow] [aria-hidden]:not([data-plan-mark])')"), "the eyebrow hidden from a screen reader"
    assert f.js("document.querySelector('[data-plan-step-label] .sr-only').textContent.trim()") == t(f, "home.plan.stepNumber", {"n": 2})
    # One primary on the screen: the pick's, or with a director's Your choir leading (this member directs Thursday Singers),
    # Your choir's Open and the course card's buttons all outline.
    primaries = f.js("document.querySelectorAll('[data-your-choir] .btn-primary, [data-lead] .btn-primary').length")
    if f.js("!!document.querySelector('[data-your-choir-card]')"):
        assert primaries == 1 and f.js("!!document.querySelector('[data-your-choir] .btn-primary')"), f"{primaries} primaries, not Your choir's Open alone"
    else:
        assert primaries == 1 and f.js(f"!!{LINE}.querySelector('.btn-primary')"), "not one primary, the pick's"
    f.shot("home-today-gap")
    f.wait("document.querySelector('[data-workout-card], #band-workout')", what="the workout band, the gap's pick")
    f.click_t("home.today.gapGo")
    f.wait("location.pathname === '/workout'", what="today's workout")

    # Stuck: the same next lesson for four days, sung on two of them.
    away(f, 1)
    home(f)
    assert f.js(f"{LINE}?.dataset.today") in ("daily", "workout"), "nothing else today: the challenge or the workout"
    lesson = f.js("JSON.parse(localStorage.getItem('stackapella.todayWatch')).id")
    f.run(f"""localStorage.setItem('stackapella.todayWatch', JSON.stringify({{ id: {json.dumps(lesson)}, day: {local_day(4)} }}));
        const db = await import('/js/db.js'); const p = await db.get('learning', 'progress');
        await db.put('learning', {{ ...p, practice: {{ [{local_day(2)}]: 120, [{local_day(1)}]: 90 }} }}, 'progress');""")
    away(f, 1)
    home(f)
    f.wait(f"{LINE}?.dataset.today === 'stuck'", what="try it slower")
    f.shot("home-today-stuck")
    f.click_t("home.today.stuckGo")
    f.wait(f"location.pathname === '/learn/{lesson}' && location.search.includes('slower=1')", what="the lesson, slower")
    f.wait("document.querySelector('[data-slower]')", what="the lesson marked Slower")
    # Said once a lesson: on a later day, no more.
    f.run(f"localStorage.setItem('stackapella.todaySaid', JSON.stringify({{ id: {json.dumps(lesson)}, day: {local_day(1)} }}));")
    away(f, 1)
    home(f)
    assert f.js(f"{LINE}?.dataset.today") != "stuck", "try it slower said twice for one lesson"

    # The free course finished: a song in your range first, then a course.
    f.run("""const db = await import('/js/db.js'); const { allLessons, loadLearning } = await import('/js/stores/learning.js'); await loadLearning();
        const p = await db.get('learning', 'progress'); const lessons = { ...p.lessons };
        for (const { lesson } of allLessons()) lessons[lesson.id] = { stars: 3, bestPercent: 95, at: Date.now() - 86400000 };
        await db.put('learning', { ...p, lessons }, 'progress');""")
    away(f, 1)
    home(f)
    f.wait(f"{LINE}?.dataset.today === 'done' && document.querySelector('[data-today-song]')", what="the song after the course")
    assert sk(f, "home.today.done", "game.today.done") in f.js(f"{LINE}.textContent")
    f.shot("home-today-done")
    f.run("document.querySelector('[data-today-song]').click()")
    f.wait("new URLSearchParams(location.search).get('song')", what="the song opened on Home")

    # A day with nothing else: today's challenge (game mode's line; serious mode's names the song).
    f.run("""const db = await import('/js/db.js'); const p = await db.get('learning', 'progress');
        await db.put('learning', { ...p, lessons: { '1-comfortable': p.lessons['1-comfortable'] } }, 'progress');""")
    away(f, 1)
    home(f)
    f.run("const p = await import('/js/daily-pick.js'); p.dailyPick.today = { date: new Date().toISOString().slice(0, 10), templateId: 'amazing-grace', partKey: 'soprano' };")
    f.js("new Promise((r) => setTimeout(r, 200))")
    f.wait(f"{LINE}?.dataset.today === 'daily'", what="today's challenge")
    if f.js("document.documentElement.dataset.skin") != "game":
        # The song Home was given for today (its own daily load may come after the one set above, so read it back).
        song = f.js("(async () => { const p = await import('/js/daily-pick.js'); return (await import('/js/templates.js')).loadTemplate(p.dailyPick.today.templateId).then((s) => s.title); })()")
        assert song and song in f.js(f"{LINE}.innerText"), f"serious mode names the song: {song!r} in {f.js(f'{LINE}.innerText')!r}"
    f.shot("home-today-daily")
    assert not f.js("!!document.querySelector('[data-workout-card], #band-workout')"), "the workout band beside today's song"

    # Nothing else at all: today's workout is the pick, and its band shows with it.
    f.run("const p = await import('/js/daily-pick.js'); p.dailyPick.today = null;")
    f.wait(f"{LINE}?.dataset.today === 'workout'", what="today's workout, the one pick")
    assert sk(f, "home.today.workout", "game.today.workout") in f.js(f"{LINE}.textContent"), f.js(f"{LINE}.textContent")
    f.wait("document.querySelector('[data-workout-card], #band-workout')", what="the workout band, with its pick")
    # One button (Hillel, 2026-11-29): the line's Start is the way in, so the band has none of its own.
    assert not f.js("!!document.querySelector('[data-start-workout]')"), "the band's own Start beside the line's"
    assert f.js("!!document.querySelector('[data-workout-why]')"), "the band's why"
    assert f.js("document.querySelector('#band-workout').textContent.trim()").startswith(t(f, "home.workout.inIt")), "the band names the workout again"
    f.shot("home-today-workout")

    # The next part of a song (next_part): the line's pick, not a line on the song's card; the workout band steps aside.
    f.run("sessionStorage.setItem('stackapella.mockNextPart', '1')")
    f.run("""(async () => {
        const s = await import('/js/stores/projects.js'); const { loadTemplate } = await import('/js/templates.js'); const db = await import('/js/db.js');
        const p = await s.startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4, keyChosen: true });
        const soprano = (await db.allBy('parts', 'projectId', p.id)).find((x) => x.templatePartKey === 'soprano');
        await s.savePart({ ...soprano, frames: 48000, sampleRate: 48000, peaks: [0.2, 0.4, 0.3], offsetSeconds: 0 }, new Float32Array(48000).fill(0.05));
        window.songId = p.id; })()""")
    f.wait("window.songId", what="a song with the soprano sung")
    song_id = f.js("window.songId")
    away(f, 1)
    home(f)
    f.run("const p = await import('/js/daily-pick.js'); p.dailyPick.today = null;")
    f.wait(f"{LINE}?.dataset.today === 'next'", what="the next part, the one pick")
    line = f.js(f"{LINE}.textContent")
    # The part next_part picked (the one in this singer's range, so not always the alto), by its name.
    name = f.js("(async () => (await import('/js/home-today-store.js')).homeToday.nextUp?.name)()")
    assert name and "Amazing Grace" in line and name in line, (name, line)
    assert not f.js("!!document.querySelector('[data-next-part]')"), "the next part said on the song's card too"
    assert not f.js("!!document.querySelector('[data-workout-card], #band-workout')"), "the workout band beside another pick"
    f.shot("home-today-next")
    f.run("document.querySelector('[data-today-next]').click()")
    f.wait(f"location.pathname === '/p/{song_id}/sing'", what="Sing, on the next part")
    f.run("sessionStorage.removeItem('stackapella.mockNextPart')")


if __name__ == "__main__":
    run("home_today", journey)
