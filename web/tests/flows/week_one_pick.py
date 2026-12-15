"""Week one's returning days get the one pick (docs/retention-batch-2026-11-30.md, item 3): on a return in days 1 to 6,
never the arrival day, Home's Today line picks the free course's lesson they stopped in (Carry on opens it at its step),
else the last song part sung, its next phrase (Sing it opens Coach on that phrase; "Yesterday's song" the day after,
"Last time's song" later), else today's workout once the day's minutes are sung (the workout band has no Start of its
own then). Nothing on the arrival day, nor before the day is sung when there's nothing else.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from safari_risk import away  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
HOME = "/?api=mock&scenario=&as=member"
LINE = "document.querySelector('[data-today]')"
STOPPED = "1-match"  # lesson 1's second lesson, left part-way


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def sk(f, serious, game, values=None):
    return t(f, game if f.js("document.documentElement.dataset.skin") == "game" else serious, values)


def local_day(offset):
    return f"(() => {{ const d = new Date(Date.now() - {offset} * 86400000); return `${{d.getFullYear()}}-${{String(d.getMonth() + 1).padStart(2, '0')}}-${{String(d.getDate()).padStart(2, '0')}}`; }})()"


def seed(f, days, practice_today=0):
    """A singer `days` into week one: the course and this device both started then, lesson 1.1 starred."""
    f.run(f"""const db = await import('/js/db.js'); const {{ emptyProgress }} = await import('/js/course.js');
        await db.put('learning', {{ ...emptyProgress(), startedAt: Date.now() - {days} * 86400000, home: 57, range: {{ low: 50, high: 67 }},
            practice: {{ [{local_day(0)}]: {practice_today} }},
            lessons: {{ '1-comfortable': {{ stars: 3, bestPercent: 95, at: Date.now() - {days} * 86400000 }} }} }}, 'progress');
        const d = new Date(Date.now() - {days} * 86400000); const arrived = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        localStorage.setItem('stackapella.funnel', JSON.stringify({{ firsts: {{}}, variant: null, arrived, free: false }}));
        localStorage.setItem('stackapella.weekSongAsked', '1');""")  # the week song's ask answered (Not now): it would take the day, and the Today line steps aside for it


def home(f):
    f.go(HOME, "document.querySelector('#app header')")
    f.wait("document.querySelector('[data-lead]') && !document.querySelector('[data-lead] .skeleton')", what="the course card")
    f.run("const p = await import('/js/daily-pick.js'); p.dailyPick.today = null;")  # today's song is its own case
    f.js("new Promise((r) => setTimeout(r, 400))")


def journey(f):
    f.go(HOME, "document.querySelector('#app header')")
    f.run(f"localStorage.setItem('stackapella.lessonStopped', JSON.stringify({{ id: '{STOPPED}', step: 2, day: {local_day(0)} }}));")

    # The arrival day: the first session is untouched, whatever was left.
    seed(f, 0)
    away(f, 0)
    home(f)
    assert not f.js(f"!!{LINE}"), "a Today line on the arrival day"

    # Back on day 2, lesson 1.2 left part-way: Carry on, from where it stopped.
    # The steps the page sings (experiments.js lessonFor: since SING2, 41597e7d4, lesson 1.2 has its own two), never the
    # catalogue's: left at its last scored one.
    at = f.js(f"(async () => {{ const l = await import('/js/stores/learning.js'); await l.loadLearning(); const e = await import('/js/experiments.js'); const s = await import('/js/lesson-steps.js'); const steps = e.lessonFor(l.findLesson('{STOPPED}').lesson).lesson.steps; const last = s.lastScoredAt(steps); return {{ at: last >= 0 ? last : steps.length - 1, total: steps.length }}; }})()")
    f.run(f"localStorage.setItem('stackapella.lessonStopped', JSON.stringify({{ id: '{STOPPED}', step: {at['at']}, day: {local_day(1)} }}));")
    seed(f, 2)
    away(f, 1)
    home(f)
    f.wait(f"{LINE}?.dataset.today === 'resume'", what="the lesson stopped in")
    title = f.js(f"(async () => {{ const l = await import('/js/stores/learning.js'); const i = await import('/js/i18n.js'); return i.localized(l.findLesson('{STOPPED}').lesson.title); }})()")
    line = f.js(f"{LINE}.innerText")
    assert sk(f, "home.today.resume", "game.today.resume", {"lesson": title}) in line, line
    # It's the course card's own lesson: one way in (the UX expert), the card's main button, carrying on from the step.
    assert not f.js("!!document.querySelector('[data-today-resume]')"), "the line's Carry on beside the card's button"
    f.wait("document.querySelector('[data-lead] [data-resume]')", what="the card's button carrying on")
    if f.js("document.documentElement.dataset.skin") != "game":
        assert f.js("document.querySelector('[data-lead] [data-resume]').textContent.trim()") == t(f, "home.today.resumeMain")
    f.shot("resume")
    f.run("document.querySelector('[data-lead] [data-resume]').click()")
    f.wait(f"location.pathname === '/learn/{STOPPED}'", what="the lesson")
    want = t(f, "course.stepCount", {"step": at["at"] + 1, "total": at["total"]})
    f.wait(f"document.querySelector('#app main')?.innerText.includes({json.dumps(want)})", what=f"the lesson at its step: {want}")

    # Stopped in a later lesson than the card's: the line keeps its own Carry on, and the card's button starts its lesson.
    later = f.js("(async () => (await import('/js/stores/learning.js')).allLessons()[2].lesson.id)()")
    f.run(f"localStorage.setItem('stackapella.lessonStopped', JSON.stringify({{ id: '{later}', step: 1, day: {local_day(1)} }}));")
    home(f)
    f.wait(f"{LINE}?.dataset.today === 'resume' && document.querySelector('[data-today-resume]')", what="the line's own Carry on")
    assert f.js("document.querySelector('[data-today-resume]').textContent.trim()") == t(f, "plus.next.carryOn")
    assert not f.js("!!document.querySelector('[data-lead] [data-resume]')"), "the card's button carrying on another lesson"
    f.run("document.querySelector('[data-today-resume]').click()")
    f.wait(f"location.pathname === '/learn/{later}'", what="the later lesson")

    f.run("localStorage.removeItem('stackapella.lessonStopped')")  # nothing stopped in now, but 1.2's stars below

    # The lesson finished (stars): no longer stopped in. A song sung yesterday, phrase 2 by Coach: phrase 3 next.
    f.run(f"""const db = await import('/js/db.js'); const p = await db.get('learning', 'progress');
        await db.put('learning', {{ ...p, lessons: {{ ...p.lessons, '{STOPPED}': {{ stars: 2, bestPercent: 80, at: Date.now() - 86400000 }} }} }}, 'progress');""")
    f.run("""(async () => {
        const s = await import('/js/stores/projects.js'); const { loadTemplate } = await import('/js/templates.js'); const db = await import('/js/db.js');
        const p = await s.startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4, keyChosen: true });
        const soprano = (await db.allBy('parts', 'projectId', p.id)).find((x) => x.templatePartKey === 'soprano');
        await s.savePart({ ...soprano, frames: 48000, sampleRate: 48000, peaks: [0.2, 0.4, 0.3], offsetSeconds: 0 }, new Float32Array(48000).fill(0.05));
        window.songId = p.id; })()""")
    f.wait("window.songId", what="a song with the soprano sung")
    song_id = f.js("window.songId")
    f.run(f"localStorage.setItem('stackapella.songLeft', JSON.stringify({{ projectId: '{song_id}', partKey: 'soprano', next: 2, day: {local_day(1)} }}));")
    away(f, 1)
    home(f)
    f.wait(f"{LINE}?.dataset.today === 'song'", what="yesterday's song, its next phrase")
    line = f.js(f"{LINE}.innerText")
    assert sk(f, "home.today.songNext", "game.today.songNext", {"song": "Amazing Grace", "n": 3}) in line, line
    assert f.js("document.querySelector('[data-today-song-next]').textContent.trim()") == t(f, "home.today.nextGo")
    f.shot("song")

    # Sung three days ago: "Last time's song" (game mode's line is the same either way).
    f.run(f"localStorage.setItem('stackapella.songLeft', JSON.stringify({{ projectId: '{song_id}', partKey: 'soprano', next: 2, day: {local_day(3)} }}));")
    away(f, 3)
    home(f)
    f.wait(f"{LINE}?.dataset.today === 'song'", what="last time's song")
    assert sk(f, "home.today.songNextLast", "game.today.songNext", {"song": "Amazing Grace", "n": 3}) in f.js(f"{LINE}.innerText")
    f.run("document.querySelector('[data-today-song-next]').click()")
    f.wait(f"location.pathname === '/p/{song_id}/sing'", what="Sing")
    f.wait("(async () => (await import('/js/stores/session.js')).session.practice?.phrase === 2)()", what="Coach on phrase 3")

    # The song sung to its end: nothing next in it. Before the day's minutes: no pick; once sung, today's workout.
    f.run(f"localStorage.setItem('stackapella.songLeft', JSON.stringify({{ projectId: '{song_id}', partKey: 'soprano', next: null, day: {local_day(1)} }}));")
    away(f, 1)
    home(f)
    assert not f.js(f"!!{LINE}"), f"a pick before the day is sung: {f.js(f'{LINE}?.dataset.today')}"
    f.run("localStorage.removeItem('stackapella.lessonStopped')")  # the seed's lessons leave 1.2 unstarred again
    seed(f, 3, practice_today=300)
    home(f)
    # The day sung: today's song first while there is one (as week one had it), then today's workout.
    f.wait(f"['daily', 'workout'].includes({LINE}?.dataset.today)", what="today's song or workout, the day sung")
    f.run("const p = await import('/js/daily-pick.js'); p.dailyPick.today = null;")
    f.wait(f"{LINE}?.dataset.today === 'workout'", what="today's workout, the day sung")
    assert sk(f, "home.today.workout", "game.today.workout") in f.js(f"{LINE}.innerText")
    # A song sung this week puts the workout band away (js/home.js); without it, the band shows with no Start of its own.
    f.run(f"(async () => {{ await (await import('/js/stores/projects.js')).deleteProject('{song_id}'); window.songGone = true; }})()")
    f.wait("window.songGone", what="the song deleted")
    home(f)
    f.wait(f"['daily', 'workout'].includes({LINE}?.dataset.today)", what="today's song or workout")
    f.run("const p = await import('/js/daily-pick.js'); p.dailyPick.today = null;")
    f.wait(f"{LINE}?.dataset.today === 'workout' && document.querySelector('#band-workout')", what="the workout and its band")
    assert not f.js("!!document.querySelector('[data-start-workout]')"), "the band's own Start beside the line's"
    f.shot("workout")

    # Past week one, the record left over changes nothing: the one pick as before.
    seed(f, 9)
    home(f)
    assert f.js(f"{LINE}?.dataset.today") not in ("resume", "song"), "week one's picks past week one"

    # In Spanish: the lesson stopped in, the longest line.
    f.run(f"localStorage.setItem('stackapella.lessonStopped', JSON.stringify({{ id: '{STOPPED}', step: 2, day: {local_day(1)} }}));")
    seed(f, 2)
    f.go(HOME + "&lang=es", "document.querySelector('#app header')")
    f.wait(f"{LINE}?.dataset.today === 'resume' && document.documentElement.lang === 'es'", what="the pick in Spanish")
    title = f.js(f"(async () => {{ const l = await import('/js/stores/learning.js'); const i = await import('/js/i18n.js'); return i.localized(l.findLesson('{STOPPED}').lesson.title); }})()")
    assert sk(f, "home.today.resume", "game.today.resume", {"lesson": title}) in f.js(f"{LINE}.innerText"), f.js(f"{LINE}.innerText")
    f.shot("resume-es")
    f.go(HOME + "&lang=en", "document.querySelector('#app header')")


if __name__ == "__main__":
    run("week_one_pick", journey)
