"""The first week of someone Home's Start never dated (js/first-week.js; Hillel, 2026-12-08): they came by the site's link to
lesson 1, so the course has no start date, which was read as week one for good. Against the mock, both skins:
1. Lesson 1 opened by its own address and finished: no date is kept, and Home is week one's.
2. Three days on, the same. Eight days on, Home is exactly the Home of a singer Start dated that day: Courses and Explore
   there, the same cards and the same offers, no more of them.
3. An extra course alone, and a song alone, show it too (a friend's song doesn't), and Home still offers Start to someone who
   hasn't begun the course; pressing it doesn't send them back to week one.
Days pass by moving what's kept back. SHOTS=before (or after) takes only Home's pictures at eight days, named so.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import SHOTS, run  # noqa: E402
from first_week import ONE_CARD  # noqa: E402
from first_week_real import finish_scored, lesson_open, walk_steps  # noqa: E402
from home_restyle_shots import full_page  # noqa: E402

HOME = f"/?api=mock&scenario=&as={'admin' if os.environ.get('SHOTS') else 'member'}"  # the mock's admin has the courses, for the pictures
PROGRESS = "(await import('/js/stores/learning.js')).learning.progress"
IN_WEEK = "(await import('/js/components/voice-care.js')).inFirstWeek()"
LATER = "[...document.querySelectorAll('[data-home-courses], [data-home-explore]')].map((e) => Object.keys(e.dataset)[0]).sort()"
BOTH = ["homeCourses", "homeExplore"]
# What Home shows, in order: each section, card and offer by its name, and the headings' words.
SHAPE = """[...document.querySelectorAll('main section, main h2, main h3, main [data-home-card], main [data-today], main [data-plan-featured], main [data-week-one-foot]')].filter((e) => e.getClientRects().length)
    .map((e) => e.tagName + ' ' + Object.keys(e.dataset).sort().join(' ') + ' ' + (e.dataset.today ?? '') + (/^H/.test(e.tagName) ? e.textContent.trim() : ''))"""
DAY_OF = "const dayOf = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };"


def back(f, days, dated=False):
    """The singer as they'd be had they sung `days` ago: the lessons, the days practised and this device's first day."""
    f.run(f"""{DAY_OF} const db = await import('/js/db.js'); const kept = await db.get('learning', 'progress'); const at = Date.now() - {days} * 86400000;
        const lessons = Object.fromEntries(Object.entries(kept.lessons).map(([id, l]) => [id, {{ ...l, at }}]));
        await db.put('learning', {{ ...kept, home: 57, range: {{ low: 50, high: 67 }}, lessons, practice: {{ [dayOf(at)]: 90 }}, startedAt: {'at' if dated else 'null'} }}, 'progress');
        await db.get('learning', 'progress'); // the put has landed before the page goes
        const funnel = JSON.parse(localStorage.getItem('stackapella.funnel') || '{{}}');
        localStorage.setItem('stackapella.funnel', JSON.stringify({{ ...funnel, arrived: dayOf(at) }}));
        for (const key of ['stackapella.asks', 'stackapella.homeQuestion']) localStorage.removeItem(key);
        localStorage.setItem('stackapella.weekSongAsked', '1'); sessionStorage.setItem('stackapella.mockSingingTest', '1');""")


def home(f, later=None):
    """Home, drawn: with Courses and Explore (later), without them, or either (None)."""
    f.go("/settings?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.go(HOME, "document.querySelector('#app header')")
    f.wait("document.querySelector('[data-lead]') && !document.querySelector('[data-lead] .skeleton')", what="Home's card")
    if later:
        f.wait(f"({LATER}).length === 2", timeout=10, what="Courses and Explore")
    f.js("new Promise((r) => setTimeout(r, 3000))")  # past the 2.5 s Home waits for anything late
    found = f.js(LATER)
    if later is not None:
        assert found == (BOTH if later else []), f"Home shows {found}, in week one: {f.js(IN_WEEK)}"
        assert f.js(IN_WEEK) is (not later), "Home and the rest disagree about week one"


def only(f, progress, songs=()):
    """Nothing kept but `progress` (JavaScript over emptyProgress()) and these songs."""
    f.run(f"""const db = await import('/js/db.js'); const {{ emptyProgress }} = await import('/js/course.js'); const at = (days) => Date.now() - days * 86400000;
        for (const p of await db.all('projects')) await db.remove('projects', p.id);
        for (const song of [{', '.join(songs)}]) await db.put('projects', {{ id: crypto.randomUUID(), title: 'A song', bpm: 90, key: null, timeSignature: '4/4', countInBars: 1, metronome: true, updatedAt: Date.now(), ...song }});
        await db.put('learning', {{ ...emptyProgress(), ...({progress}) }}, 'progress'); await db.get('learning', 'progress');""")


def journey(f):
    f.path_offered()  # past week one, without the plan (js/one-path.js)
    f.go("/settings?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run("localStorage.setItem('stackapella.weekSongAsked', '1')")
    f.mic_checked()

    # 1. By the site's link, straight to lesson 1.
    f.go("/learn/1-comfortable?api=mock&scenario=&as=signedOut", "document.querySelector('main')")
    lesson_open(f, "1-comfortable")
    walk_steps(f, "1-comfortable")
    finish_scored(f)
    f.wait(f"{PROGRESS}.lessons['1-comfortable']?.stars", what="lesson 1 kept")
    assert f.js(f"{PROGRESS}.startedAt") is None, "a lesson's own address dates the course now: this flow's case has gone"
    if os.environ.get("SHOTS"):
        back(f, 8)
        home(f)
        print(f"     Home at eight days with no date: {f.js(LATER)}, in week one: {f.js(IN_WEEK)}")
        # In no choir group (the mock member directs one).
        f.run("(await import('/js/api.js')).api.groups.list = async () => ({ data: [] }); (await import('/js/router.js')).navigate('/settings');")
        f.wait("location.pathname === '/settings'", what="away from Home")
        f.run("(await import('/js/router.js')).navigate('/')")
        f.wait("document.querySelector('[data-lead]') && !document.querySelector('[data-your-choir]') && !document.querySelector('[data-lead] .skeleton')", what="Home, no choir to direct")
        if f.js(LATER):
            f.wait("document.querySelectorAll('[data-home-courses] [data-course-card]').length >= 3", what="the courses' cards")
        f.js("new Promise((r) => setTimeout(r, 3000))")
        SHOTS.mkdir(exist_ok=True)
        full_page(f, SHOTS, os.environ["SHOTS"])
        return
    home(f, later=False)

    # 2. Three days on, as it was; eight days on, the Home Start's date gives.
    back(f, 3)
    home(f, later=False)
    back(f, 8)
    home(f, later=True)
    f.shot("home-8-days")
    f.no_sideways("Home at eight days")
    undated, cards = f.js(SHAPE), f.js(ONE_CARD)
    assert f.js("(await import('/js/singing-test/store.js')).singingTestOn()"), "the singing test still waits"
    back(f, 8, dated=True)
    home(f, later=True)
    dated = f.js(SHAPE)
    assert undated == dated, f"not the Home of a singer Start dated: {json.dumps([x for x in undated if x not in dated])} for {json.dumps([x for x in dated if x not in undated])}"
    assert cards == f.js(ONE_CARD) and cards <= 1, f"{cards} offers at once"

    # 3. An extra course alone: past it, with Start still there.
    only(f, "{ courses: { breath: { lessons: { 'br-1': { stars: 2, bestPercent: 80, at: at(8) } } } } }")
    home(f, later=True)
    assert f.js("[...document.querySelectorAll('[data-lead] button')].map((b) => b.textContent.trim()).includes((await import('/js/i18n.js')).t('course.start'))"), "no Start for someone who hasn't begun the course"
    f.run("await (await import('/js/stores/learning.js')).startCourse()")
    assert f.js(f"!!{PROGRESS}.startedAt && !({IN_WEEK})"), "Start sent them back to week one"
    # Songs alone: their own, not a friend's.
    only(f, "{}", ["{ createdAt: at(3) }", "{ createdAt: at(60), shared: { role: 'singer', owner: { name: 'Ana' } } }"])
    home(f)
    assert f.js(IN_WEEK), "a friend's song, or one three days old, ended the first week"
    only(f, "{}", ["{ createdAt: at(8) }"])
    home(f, later=True)


if __name__ == "__main__":
    run("week_one_undated", journey)
