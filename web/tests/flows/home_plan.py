"""Home v2's plan for today (home-v2-spec.md section 2, from Hillel's mockup), for a learner past week one in no choir
group: "Your plan for today" with its meta, Step 1 the lesson and Step 2 the day's pick, one primary on the first step
not done today, and the side panel (from 1024 px) with the week, Your voice and its slot: with AI off, "From your last
lesson" and that lesson's fact; with AI on, the AI choir's offer there instead (and never as a card or Explore's tile
as well). Both skins, phone and desktop.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from safari_risk import away  # noqa: E402

HOME = "/?api=mock&scenario=&as=member"
UNIT1 = ["1-comfortable", "1-match", "1-high-low", "1-breath", "1-challenge"]


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def learner_home(f):
    """Home for a learner in no choir group (the mock member directs one): the groups list emptied, then Home again."""
    f.go(HOME, "document.querySelector('#app header')")
    f.run("""const { api } = await import('/js/api.js'); api.groups.list = async () => ({ data: [] });
        (await import('/js/router.js')).navigate('/settings');""")
    f.wait("location.pathname === '/settings'", what="away from Home")
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("document.querySelector('[data-plan]') && !document.querySelector('[data-your-choir]')", what="the plan, no choir to direct")


def journey(f):
    f.go(HOME, "document.querySelector('#app header')")
    # Twelve days in, unit 1 starred a week ago (1-challenge, its last, carries a fact), nothing sung today.
    f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const db = await import('/js/db.js');
        const at = (i) => Date.now() - 7 * 86400000 + i * 60000;
        const lessons = Object.fromEntries({json.dumps(UNIT1)}.map((id, i) => [id, {{ stars: 2, bestPercent: 80, at: at(i) }}]));
        await db.put('learning', {{ ...emptyProgress(), startedAt: Date.now() - 12 * 86400000, home: 57, range: {{ low: 50, high: 67 }}, lessons, xp: {{ total: 300, days: {{}} }} }}, 'progress');
        await db.get('learning', 'progress');
        localStorage.setItem('stackapella.weekSongAsked', '1');""")
    learner_home(f)
    plan = "document.querySelector('[data-plan]')"
    assert f.js(f"{plan}.querySelector('[data-plan-title]').textContent.trim()") == t(f, "home.plan.title")
    meta = f.js(f"{plan}.querySelector('[data-plan-meta]').textContent.trim()")
    assert meta.startswith(t(f, "home.plan.twoSteps", {"minutes": "~"}).split("~")[0]) or meta.startswith(t(f, "home.plan.oneStep", {"minutes": "~"}).split("~")[0]), meta
    # One primary in the plan, on the first step not done today: nothing sung today, so the lesson's.
    assert f.js(f"{plan}.querySelectorAll('.btn-primary').length") == 1, "not one primary in the plan"
    assert f.js(f"!!{plan}.querySelector('[data-plan-step=lesson][data-plan-primary] .btn-primary')"), "the lesson doesn't hold the primary"
    # One label a step (the home-top review's bug 2, 2026-12-20): "Step 1" for a screen reader, then the eyebrow as seen,
    # never both read; nothing in a step's label hidden from a screen reader but its mark.
    label = f.js(f"{plan}.querySelector('[data-plan-step-label] .sr-only').textContent.trim()")
    assert label == t(f, "home.plan.stepNumber", {"n": 1}), label
    assert not f.js(f"!!{plan}.querySelector('[data-plan-step-label] [aria-hidden]:not([data-plan-mark]), [data-today-eyebrow] [aria-hidden]:not([data-plan-mark])')"), "a label hidden and said twice"
    # The steps in the page in their numbers' order (bug 1): Tab, a screen reader and a text view meet Step 1 first.
    numbers = f.js(f"[...{plan}.querySelectorAll('[data-plan-step] [data-plan-mark]')].map((m) => m.textContent.trim()).filter((n) => /^\\d$/.test(n))")
    assert numbers == sorted(numbers), f"steps out of order in the page: {numbers}"
    # The length is what's shown (bug 3): the lesson's "about N min", plus the workout's in its card when it's a step.
    # Read together, once they agree: today's song can come in between two reads, and the step and the length change with it.
    shown = f"""[...{plan}.querySelectorAll('[data-plan-step=lesson] [data-lesson-line]')].reduce((sum, el) => sum + (Number((el.textContent.match(/(\\d+) min/) ?? [])[1]) || 0), 0) + (document.querySelector('[data-plan-step=pick] [data-today=workout], [data-plan-step=pick] [data-today=gap]') ? Number((document.querySelector('#band-workout')?.closest('section')?.textContent.match(/(\\d+) min/) ?? [])[1]) || 0 : 0)"""
    said = f"Number(({plan}.querySelector('[data-plan-meta]').textContent.match(/\\d+/) ?? [0])[0])"
    f.wait(f"({said}) === ({shown})", what="the plan's length, the same as its steps show")
    # The eyebrow never breaks inside a name (Hillel, 2026-12-03: "it breaks oddly"): "Unit 2 · Steady notes", each part
    # whole, a break only after a dot; one line from 900 px.
    parts = "document.querySelector('[data-eyebrow-parts]')"
    lines = "((el) => new Set([...el.getClientRects()].map((r) => Math.round(r.top))).size)"
    assert f.js(f"[...{parts}.children].every((s) => {lines}(s) === 1)"), f"a name broken in the eyebrow: {f.js(parts + '.innerText')}"
    assert not f.js(f"{parts}.innerText").upper().startswith(t(f, "home.plan.kind.lesson").upper()), "the eyebrow still says Lesson"
    if f.size == "desktop":
        assert f.js(f"{lines}({parts})") == 1, f"the eyebrow on two lines: {f.js(parts + '.innerText')}"
    # The featured panel with AI off (Hillel, 2026-12-03: "if AI is disabled have a backup panel instead"): its first
    # backup, the last lesson's fact, said where it comes from.
    f.wait("document.querySelector('[data-plan-featured] [data-side-slot=fact]')", what="From your last lesson")
    assert t(f, "home.plan.fromLesson") in f.js("document.querySelector('[data-side-slot=fact]').textContent"), "the slot's heading"  # textContent: the eyebrow is capitals by CSS
    box = lambda sel: f.js(f"(() => {{ const r = document.querySelector({sel!r}).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.bottom), Math.round(r.width)]; }})()")
    # The lesson and a 2x2 (Hillel, 2026-12-03: "the first column is full height ... four panels 2x2 next to it"): the
    # grid's panels and their parts, so input.css can line them up (row 1: head, band, foot; row 2: label, figure, band,
    # text, foot), and always four beside the lesson.
    parts = lambda sel: f.js(f"[...document.querySelector({sel!r}).children].map((c) => Object.keys(c.dataset).find((k) => k.startsWith('plan')) ?? c.tagName)")
    assert parts("[data-plan-col]") == ["planHead", "planBand", "planFoot"], parts("[data-plan-col]")
    assert parts("[data-plan-featured]") == ["planHead", "planBand", "planFoot"], parts("[data-plan-featured]")
    assert parts("[data-week-rail]") == ["planLabel", "planFigure", "planBand", "planText", "planFoot"], parts("[data-week-rail]")
    beside = f.js("[...document.querySelector('[data-plan-grid]').children].filter((c) => c.matches('[data-plan-panel]:not([data-plan-col]), [data-voice-pair]')).length")
    assert beside == 4, f"{beside} panels beside the lesson"
    # Your voice and the singing test as two cards (Hillel's 1c): the voice card one link, its type and notes (D3 to G4:
    # Tenor), and where it's most comfortable; the test card beside it with its one pill.
    assert f.js("document.querySelector('[data-voice-card]').tagName") == "A", "the voice card isn't one link"
    assert f.js("document.querySelector('[data-voice-name]').textContent.trim()") == t(f, "parts.tenor"), f.js("document.querySelector('[data-voice-name]').textContent")
    assert f.js("!document.querySelector('[data-voice-card] a, [data-voice-card] button')"), "a link inside the voice card"
    if f.size == "desktop":
        pass
    else:
        f.no_sideways("the plan")
    f.run(f"{plan}.scrollIntoView({{ block: 'start' }})")
    f.shot("plan-ai-off")

    # The second backup: with no fact yet (unit 1's first four lessons carry none), this week's song, picked today.
    f.run(f"""const db = await import('/js/db.js'); const p = await db.get('learning', 'progress');
        const lessons = Object.fromEntries(Object.entries(p.lessons).filter(([id]) => id !== '1-challenge'));
        await db.put('learning', {{ ...p, lessons }}, 'progress'); await db.get('learning', 'progress');
        const day = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        localStorage.setItem('stackapella.weekSong', JSON.stringify({{ song: 'amazing-grace', part: 'tenor', title: 'Amazing Grace', partName: 'Tenor', picked: day, phrase: 0 }}));""")
    learner_home(f)
    f.wait("document.querySelector('[data-plan-featured][data-featured=week-song]')", what="this week's song as the backup")
    assert "Amazing Grace" in f.js("document.querySelector('[data-plan-featured]').textContent"), "the week song's title"
    assert f.js("!!document.querySelector('[data-plan-featured] [data-featured-go]')"), "its one action"
    f.run(f"{plan}.scrollIntoView({{ block: 'start' }})")
    f.shot("plan-ai-off-week-song")
    f.run("localStorage.removeItem('stackapella.weekSong')")

    # AI on: the AI choir's offer is the slot (desktop) or under the plan (a phone), never a card, never Explore's tile too.
    f.run("sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.setItem('stackapella.mockAiFeatures', '1'); localStorage.removeItem('stackapella.aiFirstShown')")
    learner_home(f)
    f.wait("document.querySelector('[data-choir-panel]')", what="the AI choir's offer")
    if f.size == "desktop":
        assert f.js("!!document.querySelector('[data-plan-featured] [data-side-slot=choir] [data-choir-panel]')"), "the AI choir isn't the featured panel"
        assert not f.js("!!document.querySelector('[data-plan-featured] [data-side-slot=fact]')"), "the fact beside the AI choir"
    # The mock's AI choir has a song ready: the slot's news (as Hillel saw it, 2026-12-03), and Explore leaves its AI choir
    # tile out then too, as beside the offer, the reserve in its place.
    f.wait("document.querySelector('[data-choir-panel]')?.dataset.choirPanelState === 'ready'", what="the AI choir's ready news")
    TILES = "[...document.querySelectorAll('[data-home-explore] [data-explore-tile]')].filter((li) => li.getClientRects().length).map((li) => li.dataset.exploreTile)"
    f.wait(f"document.querySelector('[data-home-explore]') && !{TILES}.includes('ai_choir')", what="Explore without its AI tile beside the ready news")
    tiles = f.js(TILES)
    assert len(tiles) >= 2, f"Explore's row short with the ready news: {tiles}"
    f.run(f"{plan}.scrollIntoView({{ block: 'start' }})")
    f.shot("plan-ai-on")
    f.run("sessionStorage.removeItem('stackapella.mockOwnChoir'); sessionStorage.removeItem('stackapella.mockAiFeatures')")

    # A director (the mock member directs a group): Your choir leads the page, and the plan still holds the one primary.
    f.go(HOME, "document.querySelector('[data-plan]') && document.querySelector('[data-your-choir]')")
    assert f.js("document.querySelectorAll('[data-your-choir] .btn-primary, [data-plan] .btn-primary').length") == 1 and f.js(f"!!{plan}.querySelector('.btn-primary')"), "not one primary, a director's plan's"
    assert f.js(f"{plan}.querySelectorAll('[data-plan-mark]').length") >= 1, "the steps' numbers"
    f.run(f"{plan}.scrollIntoView({{ block: 'start' }})")
    f.shot("plan-director")


# Nothing in a plan panel wider than its panel (Hillel's 364 px phone, 2026-12-04: "on mobile the steps are too wide for
# screen"): every visible descendant inside its panel's edges.
OVER = """(() => [...document.querySelectorAll('[data-plan-panel], [data-week-rail], [data-voice-tile]')].filter((p) => p.getClientRects().length).flatMap((p) => {
    const r = p.getBoundingClientRect();
    return [...p.querySelectorAll('*')].filter((el) => { if (!el.getClientRects().length) return false; if (el.closest('.pa-song')) return false; const b = el.getBoundingClientRect(); return b.width && (b.left < r.left - 0.5 || b.right > r.right + 0.5); })
        .map((el) => el.tagName + ' ' + Object.keys(el.dataset).join(','));
}).slice(0, 6))()"""


def narrow(f):
    """At 320 and 360 px, with a unit of 4 lessons (unit 2) and of 5 (unit 1), nothing sticks out of its panel."""
    for width in (320, 360):
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 800, "deviceScaleFactor": 2, "mobile": True})
        for starred in (UNIT1, []):
            f.go(HOME, "document.querySelector('#app header')")
            f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const db = await import('/js/db.js');
                const lessons = Object.fromEntries({json.dumps(starred)}.map((id, i) => [id, {{ stars: 2, bestPercent: 80, at: Date.now() - 7 * 86400000 + i * 60000 }}]));
                await db.put('learning', {{ ...emptyProgress(), startedAt: Date.now() - 12 * 86400000, home: 57, range: {{ low: 50, high: 67 }}, lessons, xp: {{ total: 300, days: {{}} }} }}, 'progress');
                await db.get('learning', 'progress');""")
            learner_home(f)
            gems = f.js("document.querySelectorAll('[data-plan-col] [data-lesson-path] > li:not([aria-hidden])').length")
            over = f.js(OVER)
            assert not over, f"wider than its panel at {width} px with {gems} gems: {over}"


# No two text or gem boxes inside one plan panel overlap (Hillel's iPhone, 2026-12-04: the lesson as step 2 had its gems
# drawn over its title): every element with its own words, and every gem, against every other, ancestors aside.
OVERLAP = """(() => [...document.querySelectorAll('[data-plan-grid] > [data-plan-panel]')].filter((p) => p.getClientRects().length).flatMap((p) => {
    const boxes = [...p.querySelectorAll('*')].filter((el) => el.getClientRects().length && (el.matches('[data-node]') || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())))
        .filter((el) => !el.closest('.sr-only')).map((el) => {
            // Words by their own extent (a Range), which a word too long for its column overflows past the element's box.
            if (el.matches('[data-node]')) return { el, r: el.getBoundingClientRect() };
            const range = document.createRange(); range.selectNodeContents(el); return { el, r: range.getBoundingClientRect() };
        }).filter((b) => b.r.width > 1 && b.r.height > 1);
    const hits = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (x > 2 && y > 2) hits.push((a.el.textContent.trim().slice(0, 20) || a.el.tagName) + ' / ' + (b.el.textContent.trim().slice(0, 20) || b.el.tagName));
    }
    return hits;
}).slice(0, 6))()"""


def back_after_days(f):
    """Back after days away (the workout is step 1 and takes the column, the lesson is step 2), unit 1's five gems, at 320,
    360 and 390 px: the lesson panel as it is when it's step 1, nothing out of its panel and nothing over anything."""
    for width in (320, 360, 390):
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 800, "deviceScaleFactor": 2, "mobile": True})
        f.go(HOME, "document.querySelector('#app header')")
        f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const db = await import('/js/db.js');
            await db.put('learning', {{ ...emptyProgress(), startedAt: Date.now() - 12 * 86400000, home: 57, range: {{ low: 50, high: 67 }}, lessons: {{}}, xp: {{ total: 0, days: {{}} }} }}, 'progress');
            await db.get('learning', 'progress');""")
        away(f, 5)
        learner_home(f)
        f.wait("document.querySelector('[data-plan-col][data-plan-step=pick]') && document.querySelector('[data-plan-step=lesson]:not([data-plan-col])')", what=f"the workout first, the lesson second, at {width}")
        f.wait("!document.querySelector('[data-plan-grid] [data-loading]')", what="the plan settled")
        over, hits = f.js(OVER), f.js(OVERLAP)
        assert not over, f"wider than its panel at {width} px, back after days away: {over}"
        assert not hits, f"overlapping at {width} px, back after days away: {hits}"
        # The featured band never offers what step 1 does: the workout starts with a warm-up, so no Warm-ups backup; with no
        # lesson finished yet, a fact from the lessons ahead.
        kind = f.js("document.querySelector('[data-plan-featured]').dataset.featured")
        assert kind in ("fact", "week-song", "phrases") and not f.js("!!document.querySelector('[data-plan-featured] a[href=\"/warmup\"]')"), f"Warm-ups beside the workout at {width} px: {kind}"
        # The lesson as step 2 stacks as it does as step 1: its foot (gems, Continue) under its head, never beside it.
        side = f.js("(() => { const p = document.querySelector('[data-plan-step=lesson]'); const h = p.querySelector('[data-plan-head]').getBoundingClientRect(), g = p.querySelector('[data-plan-foot]').getBoundingClientRect(); return [Math.round(h.bottom), Math.round(g.top)]; })()")
        assert side[1] >= side[0] - 1, f"the lesson's foot beside its head at {width} px: head ends {side[0]}, foot starts {side[1]}"
        f.run("document.querySelector('[data-plan]').scrollIntoView({ block: 'start' })")
        f.shot(f"gap-w{width}")


def journeys(f):
    f.path_offered()  # past week one, without the plan (js/one-path.js)
    journey(f)
    if f.size != "desktop":
        narrow(f)
        back_after_days(f)


if __name__ == "__main__":
    run("home_plan", journeys)
