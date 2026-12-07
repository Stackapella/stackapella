"""Home's Plus courses (Hillel: "add the styles/harmony etc parts to the main app page"; trimmed
2026-10-30 to one row): at the bottom of Home, one row of three, the course under way first, and
See all, which opens every course in place by group (Your voice, Harmony, Styles), a heading with its count each. A live course an
account can see (staff now; everyone once plus_courses is on) opens its page; the rest say Coming
soon. Game mode calls the band Bonus stages, serious mode Courses.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import SIZES, run  # noqa: E402
from help_shots import t  # noqa: E402

CARDS = "[...document.querySelectorAll('[data-home-courses] [data-course-card]')]"


def grouped(f, groups):
    """The open list at each width, English and Spanish: three across or one column, every row full, the headings as the song library's."""
    size = SIZES[f.size]
    soon = f.js("(await import('/js/stores/learning.js')).learning.catalogue.filter((c) => c.status !== 'live').length")
    for lang in ("en", "es"):
        f.run(f"await (await import('/js/i18n.js')).chooseLanguage({lang!r})")
        for width in (390, 360, 700) if f.size == "phone" else (1440, 900):
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 2 if size[2] else 1, "mobile": size[2]})
            f.wait(f"innerWidth === {width} && {CARDS}.filter((c) => c.querySelector('a')).length >= {sum(1 for g in groups for _ in g['ids']) - soon}", timeout=20, what=f"the courses at {width}, their lessons in")
            rows = f.js("""(() => { const out = []; for (const li of document.querySelectorAll('#home-courses-list > li')) { if (li.dataset.libraryHeading) { out.push({}); continue; }
                const top = Math.round(li.getBoundingClientRect().top); out.at(-1)[top] = (out.at(-1)[top] ?? 0) + 1; } return out.map((o) => Object.values(o)); })()""")
            across = 3 if width >= 768 else 1
            # A group that isn't a whole number of rows (a course added) may end short; every row before is full.
            assert all(r == across for g in rows for r in g[:-1]) and all(len(g["ids"]) % across or r[-1] == across for g, r in zip(groups, rows)), f"rows not full at {width}: {rows}"
            f.no_sideways(f"the courses by group at {width}, {lang}")
            f.js("document.querySelector('[data-home-courses]').scrollIntoView({ block: 'start' })")
            f.shot(f"all-w{width}-{lang}")
            f.js("document.querySelector('#home-courses-list > [data-library-heading=harmony]').scrollIntoView({ block: 'center' })")
            f.shot(f"all-w{width}-{lang}-harmony")
    f.run("await (await import('/js/i18n.js')).chooseLanguage('en')")
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": size[0], "height": size[1], "deviceScaleFactor": 2 if size[2] else 1, "mobile": size[2]})


def journey(f):
    # A new singer's first week: no Plus courses on Home yet (Hillel: "Yes, hide in week one").
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.wait("document.querySelector('[data-workout-step], [data-new-song], main')", what="Home")
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js("!!document.querySelector('[data-home-courses]')"), "Plus courses in the first week"
    # A member who started weeks ago, before launch: every course is still to come.
    f.run("const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js'); await db.put('learning', { ...emptyProgress(), startedAt: Date.now() - 30 * 86400000 }, 'progress');")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-home-courses]')")
    # Past the first week Home has one pick: with no challenge today it's the workout, and its band shows.
    f.run("const p = await import('/js/daily-pick.js'); p.dailyPick.today = null;")
    # Today's workout says how many steps and why each (the UX review, item 5d).
    f.wait("document.querySelector('[data-workout-why]')?.textContent.trim()", what="the workout's why")
    why = f.js("document.querySelector('[data-workout-why]').textContent.trim()")
    assert why.endswith(".") and ":" in why, why
    f.run("document.querySelector('[data-workout-why]').scrollIntoView({ block: 'center' })")
    f.shot("workout-why")
    title = t(f, "courses.homeTitleGame" if f.skin == "game" else "courses.homeTitle")
    assert f.js("document.querySelector('#band-courses').textContent.trim()") == title, "the band's name in this skin"
    soon = t(f, "courses.soon")
    statuses = f.js(f"{CARDS}.map((c) => c.querySelector('[data-course-status]').textContent.trim())")
    assert statuses and all(s == soon for s in statuses), f"before launch, a member sees: {statuses}"
    assert not f.js(f"{CARDS}.some((c) => c.querySelector('a'))"), "a course still to come opens"
    # Staff see the live ones, which open their course.
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('[data-home-courses]')")
    f.wait("document.querySelector('[data-course-card=vibrato] a')", what="Vibrato open for staff")
    f.js("document.querySelector('[data-home-courses]').scrollIntoView({ block: 'start' })")
    f.shot("courses")
    # One row of three, the open ones first (the featured Vibrato leading), and All courses to the Learn page.
    shown = f.js(f"{CARDS}.map((c) => c.dataset.courseCard)")
    assert len(shown) == 3 and shown[0] == "vibrato", f"one row of three, Vibrato first: {shown}"
    assert f.js("!!document.querySelector('[data-all-courses]')"), "All courses"
    # See all opens every course here (Hillel, 2026-12-03: "clicking see all courses should expand to show all on the main app
    # page"), not the Learn page, and reads See less; See less goes back to the row, focus kept on it.
    toggle = "document.querySelector('[data-all-courses]')"
    total = int(f.js(f"{toggle}.textContent.match(/\\d+/)[0]"))
    f.run(f"{toggle}.click()")
    f.wait(f"location.pathname === '/' && {CARDS}.length === {total} && {toggle}.getAttribute('aria-expanded') === 'true'", what="every course on Home")
    assert f.js(f"{toggle}.textContent.trim()") == t(f, "home.songs.showFewer"), "no See less once open"
    # By group (Hillel, 2026-12-06: "group the courses by category, now it looks random"), as the catalogue has them: a
    # heading with its count each, its courses in the catalogue's order with those still to come last, every course once.
    want = f.js("(await import('/js/courses.js')).groupCourses((await import('/js/stores/learning.js')).learning.catalogue).map((g) => ({ key: g.key, ids: [...g.entries.filter((e) => e.status === 'live'), ...g.entries.filter((e) => e.status !== 'live')].map((e) => e.id) }))")
    assert [g["key"] for g in want] == ["skills", "harmony", "styles"], want
    got = f.js("""(() => { const out = []; for (const li of document.querySelectorAll('#home-courses-list > li')) {
        if (li.dataset.libraryHeading) out.push({ key: li.dataset.libraryHeading, words: li.querySelector('h3').textContent.trim().replace(/\\s+/g, ' '), ids: [] });
        else out.at(-1).ids.push(li.dataset.courseCard); } return out; })()""")
    assert [(g["key"], g["ids"]) for g in got] == [(g["key"], g["ids"]) for g in want], f"not grouped as the catalogue: {got}"
    assert [g["words"] for g in got] == [f"{t(f, 'courses.group.' + g['key'])} {len(g['ids'])}" for g in got], [g["words"] for g in got]
    ids = [i for g in got for i in g["ids"]]
    assert len(ids) == len(set(ids)) == total, f"every course once: {len(ids)} of {total}"
    grouped(f, got)
    f.js("document.querySelector('[data-home-courses]').scrollIntoView({ block: 'start' })")
    f.shot("courses-all")
    f.run(f"window.scrollBy(0, 1200); {toggle}.click()")
    f.wait(f"{CARDS}.length === 3 && {toggle}.getAttribute('aria-expanded') === 'false' && document.activeElement === {toggle}", what="the row again, focus kept")
    f.wait("document.querySelector('[data-home-courses]').getBoundingClientRect().top >= -1", what="the section's top in view")
    # A course under way comes first.
    f.run("""const s = await import('/js/stores/learning.js'); await s.loadLearning();
        const p = s.learning.progress; s.learning.progress = { ...p, courses: { ...(p.courses ?? {}), counterpoint: { lessons: { [Object.keys((await s.loadPlusCourses(), s.learning.courses.counterpoint.units[0].lessons.reduce((o, l) => ({ ...o, [l.id]: 1 }), {})))[0]]: { stars: 2, bestPercent: 80, at: Date.now() } } } } };""")
    f.wait(f"{CARDS}[0]?.dataset.courseCard === 'counterpoint'", what="the course under way first")
    f.shot("courses-under-way")
    # Below the song library.
    assert f.js("document.querySelector('[data-home-courses]').getBoundingClientRect().top > document.querySelector('section[aria-labelledby=band-songs]').getBoundingClientRect().top"), "the courses aren't below the library"
    # Explore (the Home redesign, 2026-12-02): after week one, between the library and More courses; on desktop its rows
    # always full (the reserve fills a hidden tile's place) with Free tools last; a row that scrolls across on a phone;
    # never a See all. Courses' chip is "See all" with the count.
    # Home v2: Explore in groups (Practice, Sing and share, Lead or Also try), each column whole; a phone's one row.
    tiles = f.js("[...document.querySelectorAll('[data-home-explore] [data-explore-tile]')].filter((li) => li.getClientRects().length).map((li) => li.dataset.exploreTile)")
    assert "warmups" in tiles and "tools" in tiles and len(tiles) == len(set(tiles)), f"Explore's tiles: {tiles}"
    if f.size == "desktop":
        groups = f.js("[...document.querySelectorAll('[data-explore-group]')].filter((g) => g.getClientRects().length).map((g) => g.dataset.exploreGroup)")
        assert groups[:2] == ["practice", "share"] or not groups, f"Explore's groups: {groups}"
    top = lambda sel: f.js(f"document.querySelector({sel!r}).getBoundingClientRect().top")
    assert top("section[aria-labelledby=band-songs]") < top("[data-home-explore]") < top("[data-home-courses]"), "Explore isn't between the library and More courses"
    assert not f.js("!!document.querySelector('[data-home-explore] .btn-go')"), "a See all on Explore"
    assert f.js("document.querySelector('[data-all-courses]').textContent.trim()").startswith(t(f, "home.seeAllCount", {"count": 9}).split("9")[0]), "Courses' chip"
    if f.size != "desktop":
        assert f.js("(() => { const ul = document.querySelector('[data-home-explore] ul'); return ul.scrollWidth > ul.clientWidth; })()"), "Explore doesn't scroll across on a phone"
    f.run("document.querySelector('[data-home-explore]').scrollIntoView({ block: 'start' })")
    f.shot("explore")
    # AI on: the AI choir joins Sing and share, the columns as whole (Hillel: "balanced with/without AI options").
    f.run("sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.setItem('stackapella.mockAiFeatures', '1')")
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('[data-home-explore] [data-explore-tile]')")
    f.run("document.querySelector('[data-home-explore]').scrollIntoView({ block: 'start' })")
    f.shot("explore-ai")
    f.run("sessionStorage.removeItem('stackapella.mockOwnChoir'); sessionStorage.removeItem('stackapella.mockAiFeatures')")
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('[data-home-explore]')")
    # The singing test in Your voice (Hillel, live: "I can't click it to take the test"): on and not taken yet, its row is
    # a link that opens the test, at 44 px (the phone strip's Take the test beside the row, the side column's row).
    f.run("sessionStorage.setItem('stackapella.mockSingingTest', '1'); localStorage.removeItem('stackapella.singingTests')")
    # A found note, for Your voice's row (a phone's strip shows once there's a note).
    f.run("""const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js');
        const p = (await db.get('learning', 'progress')) ?? emptyProgress(); await db.put('learning', { ...p, home: 57 }, 'progress'); await db.get('learning', 'progress');""")
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('[data-home-courses]')")
    # The plan's Your voice: its test half's link, or on a phone the row's Take it (Hillel: "I can't click it to take the test").
    link = "[...document.querySelectorAll('[data-voice-test-link], [data-voice-test-take]')].find((a) => a.getClientRects().length)"
    f.wait(f"{link}", what="the singing test's link in Your voice")
    assert f.js(f"{link}.getAttribute('href')") == "/voice/test"
    assert f.js(f"{link}.getBoundingClientRect().height") >= 43.5, "the test's link under 44 px"
    f.run(f"{link}.scrollIntoView({{ block: 'center' }})")
    f.shot("voice-test-link")
    f.run(f"{link}.click()")
    f.wait("location.pathname === '/voice/test'", what="the singing test")
    f.run("sessionStorage.removeItem('stackapella.mockSingingTest')")
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('[data-course-card=vibrato] a')")
    f.run("document.querySelector('[data-course-card=vibrato] a').click()")
    f.wait("location.pathname === '/learn/c/vibrato'", what="Vibrato's page")

    # Back the next day in the first week (onboarding step 7): the course card says what yesterday gave.
    f.run("""const day = 86400000; const y = new Date(Date.now() - day); y.setHours(12, 0, 0, 0);
        const d = new Date(Date.now() - 2 * day); const arrived = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, variant: null, arrived }));
        const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js');
        await db.put('learning', { ...emptyProgress(), startedAt: Date.now() - 2 * day, home: 57, range: { low: 52, high: 64 }, lessons: { '1-comfortable': { stars: 3, bestPercent: 95, at: +y }, '1-match': { stars: 2, bestPercent: 80, at: +y } } }, 'progress');""")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-welcome]')")
    # (Serious mode counts lessons, never stars.)
    welcome = t(f, "home.lead.welcomeYesterday", {"note": "A3", "stars": 5}) if f.skin == "game" else t(f, "home.lead.welcomeYesterdaySerious", {"note": "A3", "lessons": 2})
    assert f.js("document.querySelector('[data-welcome]').textContent.trim()") == welcome, f.js("document.querySelector('[data-welcome]').textContent")
    f.shot("welcome-back")
    # Day 2: Start workout is the strip's primary button again.
    f.wait("document.querySelector('[data-start-workout]')", what="the workout's Start")
    assert f.js("document.querySelector('[data-start-workout]').classList.contains('btn-primary')"), "day 2: Start workout is primary"
    # The day the course started (the lead's F20): Continue lesson is the one primary action, so Start is secondary.
    f.run("""const db = await import('/js/db.js'); const kept = await db.get('learning', 'progress'); await db.put('learning', { ...kept, startedAt: Date.now() - 60000 }, 'progress');""")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-start-workout]')")
    assert f.js("document.querySelector('[data-start-workout]').classList.contains('btn-secondary')"), "day 0: Start workout is secondary"
    # Day 7 (onboarding step 11): the first week's card, its plain facts, put away with Got it.
    f.run("""const day = 86400000; const d = new Date(Date.now() - 7 * day); const arrived = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, variant: null, arrived }));
        const { dayOf, emptyProgress } = await import('/js/course.js'); const db = await import('/js/db.js');
        const practice = { [dayOf(Date.now() - 6 * day)]: 400, [dayOf(Date.now() - 3 * day)]: 600, [dayOf(Date.now() - day)]: 500 };
        await db.put('learning', { ...emptyProgress(), startedAt: Date.now() - 7 * day, home: 57, range: { low: 43, high: 62 }, practice, lessons: { '1-comfortable': { stars: 3, bestPercent: 95, at: Date.now() - 6 * day }, '1-match': { stars: 2, bestPercent: 80, at: Date.now() - 3 * day } } }, 'progress');""")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-first-week]')")
    assert "A3" in f.js("document.querySelector('[data-first-week]').textContent"), "the week's note"
    f.shot("first-week")
    f.run("document.querySelector('[data-first-week-done]').click()")
    f.wait("!document.querySelector('[data-first-week]')", what="put away")

if __name__ == "__main__":
    run("home_courses", journey)
