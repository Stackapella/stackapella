"""Home's Plus courses (Hillel: "add the styles/harmony etc parts to the main app page"; trimmed
2026-10-30 to one row): at the bottom of Home, one row of three, the next courses to take, and
See all, which opens every course in place by group (Your voice, Harmony, Styles), filter chips with how many are open and a heading each. A live course an
account can see (staff now; everyone once plus_courses is on) opens its page; the rest say Coming
soon. Game mode calls the band Bonus stages, serious mode Courses.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import SIZES, run  # noqa: E402
from help_shots import t  # noqa: E402

# Each path's first course (the catalogue's `order`): the row for someone with none under way.
FIRST = ["humming-and-lip-trills", "backing-vocals", "sea-shanties"]
CATALOGUE = "(await import('/js/stores/learning.js')).learning.catalogue"
LIVE = f"{CATALOGUE}.filter((c) => c.status === 'live').length"
CHIPS = "[...document.querySelectorAll('[data-course-filter]')]"
CARDS = "[...document.querySelectorAll('[data-home-courses] [data-course-card]')]"


def whole(f, selector, label, width):
    """One tall image of a whole section, however far it runs past the screen."""
    mobile = SIZES[f.size][2]
    size = {"width": width, "deviceScaleFactor": 2 if mobile else 1, "mobile": mobile}
    tall = int(f.js(f"document.querySelector({selector!r}).getBoundingClientRect().height")) + 260
    f.chrome.send("Emulation.setDeviceMetricsOverride", {**size, "height": tall})
    f.wait(f"innerHeight === {tall}", what="the tall screen")
    f.js(f"(() => {{ const e = document.querySelector({selector!r}); scrollTo(0, e.getBoundingClientRect().top + scrollY - 90); }})()")
    f.shot(label)
    f.chrome.send("Emulation.setDeviceMetricsOverride", {**size, "height": SIZES[f.size][1]})


def looks(f, groups):
    """Each group plainly starts (a cream heading at a section's size, more space over it than between its rows) and has its own colour."""
    said = f.js("""(() => { const h2 = document.querySelector('#band-courses'); let last = null; const paint = (e) => getComputedStyle(e).backgroundColor;
        const groups = [...document.querySelectorAll('#home-courses-list > [data-course-group]')].map((g) => { const b = g.getBoundingClientRect(); const h3 = g.querySelector('h3'); const over = last === null ? null : b.top - last; last = b.bottom;
            const chip = document.querySelector(`[data-course-filter="${g.dataset.courseGroup}"] i`);
            return { size: parseFloat(getComputedStyle(h3).fontSize), colour: getComputedStyle(h3).color, over, dots: [chip, g.querySelector('[data-course-heading] [aria-hidden]'), ...g.querySelectorAll('a [data-course-dot]')].map(paint) }; });
        return { groups, gap: parseFloat(getComputedStyle(document.querySelector('#home-courses-list ul')).rowGap), cream: getComputedStyle(h2).color }; })()""")
    dots = [set(g["dots"]) for g in said["groups"]]
    assert all(len(d) == 1 for d in dots) and len(set.union(*dots)) == len(groups), f"not one colour a group: {dots}"
    assert all(g["over"] is None or g["over"] >= 3 * said["gap"] for g in said["groups"]), f"a group doesn't stand apart: {said}"
    assert all(g["size"] >= 16 for g in said["groups"]) and all(g["colour"] == said["cream"] for g in said["groups"]), f"a small or grey heading: {said}"


def grouped(f, groups):
    """The open list at each width, English and Spanish: three across or one column, every row full, the headings as the song library's."""
    size = SIZES[f.size]
    soon = f.js("(await import('/js/stores/learning.js')).learning.catalogue.filter((c) => c.status !== 'live').length")
    for lang in ("en", "es"):
        f.run(f"await (await import('/js/i18n.js')).chooseLanguage({lang!r})")
        for width in (390, 360, 320, 700) if f.size == "phone" else (1440, 900):
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 2 if size[2] else 1, "mobile": size[2]})
            f.wait(f"innerWidth === {width} && {CARDS}.filter((c) => c.querySelector('a')).length >= {sum(1 for g in groups for _ in g['ids']) - soon}", timeout=20, what=f"the courses at {width}, their lessons in")
            rows = f.js("""[...document.querySelectorAll('#home-courses-list > [data-course-group]')].map((g) => { const tops = {}; for (const li of g.querySelectorAll('li')) { const top = Math.round(li.getBoundingClientRect().top); tops[top] = (tops[top] ?? 0) + 1; } return Object.values(tops); })""")
            across = 3 if width >= 768 else 1
            # A group that isn't a whole number of rows (a course added) may end short; every row before is full.
            assert all(r == across for g in rows for r in g[:-1]) and all(len(g["ids"]) % across or r[-1] == across for g, r in zip(groups, rows)), f"rows not full at {width}: {rows}"
            f.no_sideways(f"the courses by group at {width}, {lang}")
            looks(f, groups)
            # A course's line in full, never cut; and its foot on one row, nothing past the card's edge.
            cut = f.js("[...document.querySelectorAll('#home-courses-list [data-course-line]')].filter((e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflow !== 'visible').map((e) => e.textContent)")
            assert not cut, f"cut short at {width}, {lang}: {cut}"
            over = f.js("[...document.querySelectorAll('#home-courses-list li')].filter((li) => [...li.querySelectorAll('*')].some((e) => e.getBoundingClientRect().right > li.getBoundingClientRect().right + 1)).map((li) => li.dataset.courseCard)")
            assert not over, f"past its card's edge at {width}, {lang}: {over}"
            whole(f, "[data-home-courses]", f"all-w{width}-{lang}", width)
    f.run("await (await import('/js/i18n.js')).chooseLanguage('en')")
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": size[0], "height": size[1], "deviceScaleFactor": 2 if size[2] else 1, "mobile": size[2]})


def chips(f, groups, live):
    """The filter chips (Hillel's design, 2026-12-07): All, then each group with its dot and how many are open; one is always chosen, by mouse or keyboard."""
    f.wait("document.querySelector('[data-courses-line]:not(.invisible)')", timeout=20, what="the line under Courses")
    lessons = f.js("(({ learning }) => { const n = learning.catalogue.filter((e) => e.status === 'live').map((e) => learning.courses[e.id].units.flatMap((u) => u.lessons).length); return [Math.min(...n), Math.max(...n)]; })(await import('/js/stores/learning.js'))")
    line = f.js("document.querySelector('[data-courses-line]').textContent.trim()")
    assert line == t(f, "courses.listLine", {"count": live, "low": lessons[0], "high": lessons[1]}), line
    opened = f.js(f"Object.fromEntries((await import('/js/courses.js')).groupCourses({CATALOGUE}).map((g) => [g.key, g.entries.filter((e) => e.status === 'live').length]))")
    said = f.js(f"{CHIPS}.map((b) => [b.dataset.courseFilter, b.textContent.trim(), b.getAttribute('aria-pressed')])")
    assert said == [["", f"{t(f, 'courses.filter.all')}{live}", "true"]] + [[k, f"{t(f, 'courses.group.' + k)}{n}", "false"] for k, n in opened.items()], said
    assert sum(opened.values()) == live, opened
    assert f.js("(() => { const g = document.querySelector('[data-course-filters]'); return g.getAttribute('role') === 'group' && g.getAttribute('aria-label').trim().length > 3; })()"), "the chips aren't a named group"
    drawn = "[...document.querySelectorAll('#home-courses-list > [data-course-group]')].map((g) => g.dataset.courseGroup)"
    pressed = f"{CHIPS}.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.courseFilter)"
    for g in groups:
        f.run(f"document.querySelector('[data-course-filter={g['key']}]').click()")
        f.wait(f"{drawn}.join() === {g['key']!r} && {pressed}.join() === {g['key']!r} && {CARDS}.length === {len(g['ids'])}", what=f"only {g['key']}")
        f.js("new Promise((r) => setTimeout(r, 400))")
        assert f.js(f"(() => {{ const r = document.querySelector('[data-course-filters]').getBoundingClientRect(); const c = document.querySelector('[data-course-filter={g['key']}]').getBoundingClientRect(); return c.left >= r.left - 1 && c.right <= r.right + 1; }})()"), f"{g['key']}'s chip is out of sight"
        f.no_sideways(f"only {g['key']}")
    f.js("document.querySelector('[data-home-courses]').scrollIntoView({ block: 'start' })")
    f.shot("chip-chosen")
    # Kept while the list is closed and opened again; by the keyboard, focus stays on the chip; chosen again, it's All.
    f.run("document.querySelector('[data-all-courses]').click()")
    f.wait("!document.querySelector('[data-course-filter]')", what="closed")
    f.run("document.querySelector('[data-all-courses]').click()")
    f.wait(f"{pressed}.join() === 'styles'", what="the chip kept")
    f.run("document.querySelector('[data-course-filter=styles]').focus()")
    f.press("Enter")
    f.wait(f"{pressed}.join() === '' && {drawn}.length === 3 && document.activeElement?.dataset.courseFilter === 'styles'", what="every group again, focus kept")
    f.run("document.activeElement.blur()")


ROW = f"{CARDS}.map((c) => c.dataset.courseCard)"
# Progress in the courses, kept on the device: `done` finished (in this order, the last sung latest), `under` with a lesson sung after them.
SEED = """const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js'); const { courseLessons } = await import('/js/courses.js');
    const list = (await (await fetch('/course/plus/courses.json')).json()).courses; let at = Date.now() - 10 * 86400000;
    const done = DONE ?? list.filter((c) => c.status === 'live' && !LEFT.includes(c.id)).map((c) => c.id); const courses = {};
    for (const id of [...done, ...UNDER]) {
        const lessons = courseLessons(await (await fetch('/course/plus/' + list.find((c) => c.id === id).file)).json());
        courses[id] = { lessons: Object.fromEntries((done.includes(id) ? lessons : lessons.slice(0, 2)).map((l) => [l.lesson.id, { stars: 2, bestPercent: 80, at: at += 60000 }])) };
    }
    const progress = { ...emptyProgress(), startedAt: Date.now() - 30 * 86400000, home: 57, courses };"""


def seed(done=None, under=(), left=()):
    return SEED.replace("DONE", json.dumps(done)).replace("LEFT", json.dumps(list(left))).replace("UNDER", json.dumps(list(under)))


def nexts(f):
    """Home's closed row is the next courses to take, one from each category (Hillel, 2026-12-07: "not any finished courses", "one of each color")."""
    cat = {g["key"]: g["ids"] for g in f.js("(await import('/js/courses.js')).groupCourses((await import('/js/stores/learning.js')).learning.catalogue).map((g) => ({ key: g.key, ids: g.entries.filter((e) => e.status === 'live').map((e) => e.id) }))")}
    skills, harmony, styles = cat["skills"], cat["harmony"], cat["styles"]
    for label, kept, want in (
        ("next-none-started", seed(done=[]), FIRST),
        # Counterpoint, sung last and under way, leads; then Your voice's next after Breath, and Styles' first.
        ("next-finished-and-under-way", seed(done=["breath"], under=["counterpoint"]), ["counterpoint", skills[skills.index("breath") + 1], styles[0]]),
        ("next-finished", seed(done=[harmony[0], skills[0]]), [skills[1], harmony[1], styles[0]]),
        # Your voice all finished: Harmony has its place too.
        ("next-category-finished", seed(done=skills), [harmony[0], harmony[1], styles[0]]),
        ("next-two-left", seed(left=["scat", "yodel"]), ["scat", "yodel"]),
        ("next-one-left", seed(left=["yodel"], under=["yodel"]), ["yodel"]),
        ("next-all-finished", seed(), []),
    ):
        f.run(f"{kept} await db.put('learning', progress, 'progress'); await db.get('learning', 'progress');")
        f.go("/?api=mock&scenario=&as=admin", "document.querySelector('[data-home-courses] [data-all-courses]')")
        got = f.js(ROW)
        assert got == want, f"{label}: {got}, not {want}"
        colours = set(f.js(f"{CARDS}.map((c) => getComputedStyle(c.querySelector('a [data-course-dot]')).backgroundColor)"))
        assert len(colours) == len({key for key, ids in cat.items() for i in ids if i in want}), f"{label}: not one colour a category: {colours}"
        assert len(colours) == 3 or label not in ("next-none-started", "next-finished-and-under-way", "next-finished"), f"{label}: not one of each colour: {colours}"
        assert not f.js(f"{CARDS}.some((c) => !c.querySelector('a'))"), f"{label}: a course still to come in the row"
        # The row is full: as many across as there are, on a wide screen.
        if f.size == "desktop" and want:
            edges = f.js("(() => { const l = document.querySelector('#home-courses-list'); const r = (e) => e.getBoundingClientRect(); return [r(l).left, r(l).right, r(l.firstElementChild).left, r(l.lastElementChild).right]; })()")
            assert abs(edges[0] - edges[2]) < 1 and abs(edges[1] - edges[3]) < 1, f"{label}: the row isn't full: {edges}"
        assert f.js(f"document.querySelector('[data-all-courses]').textContent.match(/\\d+/)[0] === String({LIVE})"), f"{label}: See all's count"
        if not want:
            assert f.js("document.querySelector('#home-courses-list').getClientRects().length === 0 && !!document.querySelector('#band-courses').getClientRects().length"), "all finished: room kept for cards, or no heading"
        f.no_sideways(label)
        for lang in ("es", "en"):
            f.run(f"await (await import('/js/i18n.js')).chooseLanguage({lang!r})")
            rows = f.js("[...document.querySelectorAll('[data-home-courses] [data-course-foot-row]')].map((r) => Math.abs((([a, b]) => a.top + a.bottom - b.top - b.bottom)([...r.children].map((c) => c.getBoundingClientRect()))) / 2)")
            assert all(r < 6 for r in rows), f"{label}, {lang}: a card's foot isn't one row: {rows}"
        f.js("document.querySelector('[data-home-courses]').scrollIntoView({ block: 'center' })")
        f.shot(label)
    # All finished: See all still lists every course, finished ones too, and See less closes it again.
    toggle = "document.querySelector('[data-all-courses]')"
    f.run(f"{toggle}.click()")
    f.wait(f"{CARDS}.length === (await import('/js/stores/learning.js')).learning.catalogue.length && {CARDS}.filter((c) => c.querySelector('[data-course-done]')).length > 20", timeout=20, what="every course, finished ones too")
    # A finished course says Done with a tick, no bar, and Sing again, on one row.
    for lang in ("es", "en"):
        f.run(f"await (await import('/js/i18n.js')).chooseLanguage({lang!r})")
        for width in (390, 360, 320) if f.size == "phone" else (1440, 900):
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 2 if f.size == "phone" else 1, "mobile": SIZES[f.size][2]})
            f.wait(f"innerWidth === {width}", what=f"{width} wide")
            said = f.js("[...document.querySelectorAll('#home-courses-list [data-course-row]')].map((c) => ({ done: c.querySelector('[data-course-done]')?.textContent.trim(), tick: !!c.querySelector('[data-course-done] svg'), way: c.querySelector('[data-course-status]').textContent.trim(), bar: !!c.querySelector('[data-course-progress]'), count: /\\d/.test(c.querySelector('[data-course-foot]').textContent), off: ((([a, b]) => Math.abs(a.top + a.bottom - b.top - b.bottom) / 2)([...c.querySelector('[data-course-foot-row]').children].map((e) => e.getBoundingClientRect()))) }))")
            wrong = [c for c in said if c["done"] != t(f, "courses.done") or c["way"] != t(f, "courses.again") or not c["tick"] or c["bar"] or c["count"] or c["off"] > 6]
            assert len(said) > 20 and not wrong, f"finished courses at {width}, {lang}: {wrong[:2]}"
            f.no_sideways(f"finished courses at {width}, {lang}")
    whole(f, "[data-home-courses]", "all-finished-open", width)
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": SIZES[f.size][0], "height": SIZES[f.size][1], "deviceScaleFactor": 2 if SIZES[f.size][2] else 1, "mobile": SIZES[f.size][2]})
    f.run(f"{toggle}.click()")
    f.wait(f"{CARDS}.length === 0 && {toggle}.getAttribute('aria-expanded') === 'false'", what="no cards again")
    # Progress that arrives once the row is drawn (the account's, late) never swaps the cards; the next visit to Home has it.
    f.run(f"{seed(done=[])} await db.put('learning', progress, 'progress'); await db.get('learning', 'progress');")
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('[data-home-courses] [data-course-card]')")
    f.run(f"{seed(done=[FIRST[0]])} (await import('/js/stores/learning.js')).learning.progress = progress;")
    f.js("new Promise((r) => setTimeout(r, 1000))")
    assert f.js(ROW) == FIRST, f"swapped under someone: {f.js(ROW)}"
    away_and_back(f)
    f.wait(f"{CARDS}.length === 3 && !{ROW}.includes({FIRST[0]!r})", what="the next visit, without the finished one")
    f.run(f"{seed(done=[])} await db.put('learning', progress, 'progress'); await db.get('learning', 'progress');")
    # Signed in, the account's progress is waited for (its sync marks it in; the mock never syncs, so it's never waited for here).
    assert f.js("(await import('/js/stores/learning.js')).progressComing()") is False


def away_and_back(f):
    f.run("(await import('/js/router.js')).navigate('/settings')")
    f.wait("location.pathname === '/settings' && !document.querySelector('[data-home-courses]')", what="away")
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("document.querySelector('[data-home-courses]')", what="Home again")


def journey(f):
    f.path_offered()  # past week one, without the plan (js/one-path.js)
    # A new singer's first week: no Plus courses on Home yet (Hillel: "Yes, hide in week one").
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.wait("document.querySelector('[data-workout-step], [data-new-song], main')", what="Home")
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js("!!document.querySelector('[data-home-courses]')"), "Plus courses in the first week"
    # A member who started weeks ago, before launch: every course is still to come.
    f.run("const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js'); await db.put('learning', { ...emptyProgress(), startedAt: Date.now() - 30 * 86400000 }, 'progress');")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-home-courses]')")
    # Past the first week Home has one pick: with no challenge today it's the workout, and its band shows.
    # Once it has come: taken away while it's on its way, it would arrive after and be the pick again.
    f.wait("import('/js/daily-pick.js').then(({ dailyPick }) => dailyPick.asked && !dailyPick.loading)", what="today's challenge asked for")
    f.run("const p = await import('/js/daily-pick.js'); p.dailyPick.today = null;")
    # Today's workout says how many steps and why each (the UX review, item 5d).
    f.wait("document.querySelector('[data-workout-why]')?.textContent.trim()", what="the workout's why")
    why = f.js("document.querySelector('[data-workout-why]').textContent.trim()")
    assert why.endswith(".") and ":" in why, why
    f.run("document.querySelector('[data-workout-why]').scrollIntoView({ block: 'center' })")
    f.shot("workout-why")
    title = t(f, "courses.homeTitle")
    assert f.js("document.querySelector('#band-courses').textContent.trim()") == title, "the band's name"
    # None to take yet: no row, and See all lists them, each Coming soon.
    soon = t(f, "courses.soon")
    assert not f.js(f"{CARDS}.length"), "a course still to come in the row"
    f.run("document.querySelector('[data-all-courses]').click()")
    f.wait(f"{CARDS}.length > 20", what="every course")
    statuses = f.js(f"{CARDS}.map((c) => c.querySelector('[data-course-status]').textContent.trim())")
    assert all(s == soon for s in statuses), f"before launch, a member sees: {statuses}"
    assert not f.js(f"{CARDS}.some((c) => c.querySelector('a'))"), "a course still to come opens"
    # Staff see the live ones, which open their course.
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('[data-home-courses]')")
    f.wait(f"document.querySelector('[data-course-card={FIRST[0]}] a')", what="a course open for staff")
    f.js("document.querySelector('[data-home-courses]').scrollIntoView({ block: 'start' })")
    f.shot("courses")
    # One row of three, for someone with no course under way each path's first, and All courses to the Learn page.
    shown = f.js(f"{CARDS}.map((c) => c.dataset.courseCard)")
    assert shown == FIRST, f"not each path's first: {shown}"
    assert f.js("!!document.querySelector('[data-all-courses]')"), "All courses"
    # See all opens every course here (Hillel, 2026-12-03: "clicking see all courses should expand to show all on the main app
    # page"), not the Learn page, and reads See less; See less goes back to the row, focus kept on it.
    toggle = "document.querySelector('[data-all-courses]')"
    # See all says how many there are to take; open, it lists those still to come too.
    live, total = f.js(LIVE), f.js(f"{CATALOGUE}.length")
    assert int(f.js(f"{toggle}.textContent.match(/\\d+/)[0]")) == live, "See all's count isn't the courses open"
    f.run(f"{toggle}.click()")
    f.wait(f"location.pathname === '/' && {CARDS}.length === {total} && {toggle}.getAttribute('aria-expanded') === 'true'", what="every course on Home")
    assert f.js(f"{toggle}.textContent.trim()") == t(f, "home.songs.showFewer"), "no See less once open"
    # By group (Hillel, 2026-12-06: "group the courses by category, now it looks random"), as the catalogue has them: a
    # heading each, its courses along its path (the catalogue's `order`; Hillel, 2026-12-07: "so the user is
    # building skills") with those still to come last, every course once.
    want = f.js("(await import('/js/courses.js')).groupCourses((await import('/js/stores/learning.js')).learning.catalogue).map((g) => ({ key: g.key, ids: [...g.entries.filter((e) => e.status === 'live'), ...g.entries.filter((e) => e.status !== 'live')].map((e) => e.id) }))")
    assert [g["key"] for g in want] == ["skills", "harmony", "styles"], want
    order = f.js("Object.fromEntries((await import('/js/stores/learning.js')).learning.catalogue.map((c) => [c.id, (c.status === 'live' ? 0 : 1000) + c.order]))")
    assert all(sorted(g["ids"], key=order.get) == g["ids"] for g in want), f"not along the paths: {want}"
    got = f.js("""[...document.querySelectorAll('#home-courses-list > [data-course-group]')].map((g) => ({ key: g.dataset.courseGroup, words: g.querySelector('h3').textContent.trim(), blurb: g.querySelector('[data-course-heading] p').textContent.trim(), ids: [...g.querySelectorAll('[data-course-card]')].map((li) => li.dataset.courseCard) }))""")
    assert [(g["key"], g["ids"]) for g in got] == [(g["key"], g["ids"]) for g in want], f"not grouped as the catalogue: {got}"
    assert [(g["words"], g["blurb"]) for g in got] == [(t(f, "courses.group." + g["key"]), t(f, "courses.blurb." + g["key"])) for g in got], got
    ids = [i for g in got for i in g["ids"]]
    assert len(ids) == len(set(ids)) == total, f"every course once: {len(ids)} of {total}"
    chips(f, got, live)
    grouped(f, got)
    f.js("document.querySelector('[data-home-courses]').scrollIntoView({ block: 'start' })")
    f.shot("courses-all")
    f.run(f"window.scrollBy(0, 1200); {toggle}.click()")
    f.wait(f"{CARDS}.length === 3 && {toggle}.getAttribute('aria-expanded') === 'false' && document.activeElement === {toggle}", what="the row again, focus kept")
    f.wait("document.querySelector('[data-home-courses]').getBoundingClientRect().top >= -1", what="the section's top in view")
    # A course under way comes first.
    f.run("""const s = await import('/js/stores/learning.js'); await s.loadLearning();
        const p = s.learning.progress; s.learning.progress = { ...p, courses: { ...(p.courses ?? {}), counterpoint: { lessons: { [Object.keys((await s.loadPlusCourses(), s.learning.courses.counterpoint.units[0].lessons.reduce((o, l) => ({ ...o, [l.id]: 1 }), {})))[0]]: { stars: 2, bestPercent: 80, at: Date.now() } } } } };""")
    away_and_back(f)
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
    # Every tile goes somewhere of its own: a phone's row led Home from every one of them for three weeks (2026-12-02 to 22).
    ways = f.js("[...document.querySelectorAll('[data-home-explore] [data-explore-tile]')].filter((li) => li.getClientRects().length).map((li) => li.querySelector('a').getAttribute('href'))")
    assert len(ways) == len(tiles) and "/" not in [way for tile, way in zip(tiles, ways) if tile != "gift"], f"Explore's tiles lead to: {dict(zip(tiles, ways))}"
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
    # The singing test (its card left Home with Hillel's drawing, 2026-12-25): Home's Your voice opens the page, and the test
    # is there with its way in at 44 px; on a computer the top of the page has a way down to it.
    f.run("sessionStorage.setItem('stackapella.mockSingingTest', '1'); localStorage.removeItem('stackapella.singingTests')")
    f.run("""const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js');
        const p = (await db.get('learning', 'progress')) ?? emptyProgress(); await db.put('learning', { ...p, home: 57 }, 'progress'); await db.get('learning', 'progress');""")
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('[data-home-courses]')")
    voice = "[...document.querySelectorAll('[data-voice-tile], [data-voice-strip] a')].find((a) => a.getClientRects().length)"
    f.wait(f"{voice}", what="Your voice on Home")
    assert not f.js("document.querySelector('[data-voice-pair] a[href=\"/voice/test\"], [data-voice-strip] a[href=\"/voice/test\"]')"), "the singing test is on Home's Your voice"
    f.run(f"{voice}.click()")
    take = "document.querySelector('[data-st-take]')"
    f.wait(f"location.pathname === '/voice' && {take}", what="the singing test's card on Your voice")
    if f.size == "desktop":
        f.run("document.querySelector('[data-voice-test-jump]').click()")
        f.wait("document.activeElement?.id === 'st-card-heading'", what="the way down to the test")
    else:
        assert f.js("document.querySelector('[data-st-card]').getBoundingClientRect().top < document.querySelector('[aria-labelledby=history-heading]').getBoundingClientRect().top"), "the test comes after the history on a phone"
    assert f.js(f"{take}.getBoundingClientRect().height") >= 43.5, "the test's way in under 44 px"
    f.run(f"{take}.scrollIntoView({{ block: 'center' }})")
    f.shot("voice-test")
    f.run(f"{take}.click()")
    f.wait("location.pathname === '/voice/test'", what="the singing test")
    f.run("sessionStorage.removeItem('stackapella.mockSingingTest')")
    first = f"document.querySelector('[data-course-card={FIRST[0]}] a')"
    f.go("/?api=mock&scenario=&as=admin", first)
    nexts(f)
    f.go("/?api=mock&scenario=&as=admin", first)
    f.run(f"{first}.click()")
    f.wait(f"location.pathname === '/learn/c/{FIRST[0]}'", what="the course's page")

    # Back the next day in the first week (onboarding step 7): the course card says what yesterday gave.
    f.run("""const day = 86400000; const y = new Date(Date.now() - day); y.setHours(12, 0, 0, 0);
        const d = new Date(Date.now() - 2 * day); const arrived = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, variant: null, arrived }));
        const db = await import('/js/db.js'); const { emptyProgress } = await import('/js/course.js');
        await db.put('learning', { ...emptyProgress(), startedAt: Date.now() - 2 * day, home: 57, range: { low: 52, high: 64 }, lessons: { '1-comfortable': { stars: 3, bestPercent: 95, at: +y }, '1-match': { stars: 2, bestPercent: 80, at: +y } } }, 'progress');""")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-welcome]')")
    # (It counts lessons, never stars.)
    welcome = t(f, "home.lead.welcomeYesterdaySerious", {"note": "A3", "lessons": 2})
    assert f.js("document.querySelector('[data-welcome]').textContent.trim()") == welcome, f.js("document.querySelector('[data-welcome]').textContent")
    f.shot("welcome-back")
    # Day 2: Start workout is the strip's primary button again.
    f.wait("document.querySelector('[data-start-workout]')", what="the workout's Start")
    assert f.js("document.querySelector('[data-start-workout]').classList.contains('btn-primary')"), "day 2: Start workout is primary"
    # The day the course started (the lead's F20): Continue lesson is the one primary action, so Start is secondary.
    # (The day one's week starts on is the first day sung, js/first-week.js: its lessons sung today too, not only started.)
    f.run("""const db = await import('/js/db.js'); const kept = await db.get('learning', 'progress'); const now = Date.now() - 60000;
        const lessons = Object.fromEntries(Object.entries(kept.lessons ?? {}).map(([id, l]) => [id, { ...l, at: now }]));
        await db.put('learning', { ...kept, startedAt: now, lessons }, 'progress');""")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-start-workout]')")
    assert f.js("document.querySelector('[data-start-workout]').classList.contains('btn-secondary')"), "day 0: Start workout is secondary"
    # Day 7 (onboarding step 11): the first week's card, its plain facts, put away with Got it.
    # (Home shows one card a visit and a phone's install offer comes first, js/home-card-slot.js: it's put away here, or which
    # of the two showed was a race, 2026-12-22.)
    f.run("""const { readLedger } = await import('/js/asks.js'); localStorage.setItem('stackapella.asks', JSON.stringify({ ...readLedger(), stopped: ['install', 'install_songs'] }));
        const day = 86400000; const d = new Date(Date.now() - 7 * day); const arrived = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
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
