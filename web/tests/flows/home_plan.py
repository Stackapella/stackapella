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
    label = f.js(f"{plan}.querySelector('[data-plan-step-label] .sr-only').textContent.trim()")
    assert label.startswith(t(f, "home.plan.step", {"n": 1, "kind": t(f, "home.plan.kind.lesson")})), label
    if f.size == "desktop":
        # The side panel's slot with AI off: the last lesson's fact, said where it comes from.
        f.wait("document.querySelector('[data-plan-side] [data-side-slot=fact]')", what="From your last lesson")
        assert t(f, "home.plan.fromLesson") in f.js("document.querySelector('[data-side-slot=fact]').textContent"), "the slot's heading"  # textContent: the eyebrow is capitals by CSS
    else:
        f.no_sideways("the plan")
    f.run(f"{plan}.scrollIntoView({{ block: 'start' }})")
    f.shot("plan-ai-off")

    # AI on: the AI choir's offer is the slot (desktop) or under the plan (a phone), never a card, never Explore's tile too.
    f.run("sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.setItem('stackapella.mockAiFeatures', '1'); localStorage.removeItem('stackapella.aiFirstShown')")
    learner_home(f)
    f.wait("document.querySelector('[data-choir-panel]')", what="the AI choir's offer")
    if f.size == "desktop":
        assert f.js("!!document.querySelector('[data-plan-side] [data-side-slot=choir] [data-choir-panel]')"), "the offer isn't the side slot"
        assert not f.js("!!document.querySelector('[data-plan-side] [data-side-slot=fact]')"), "the fact beside the AI offer"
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

    # A director (the mock member directs a group): Your choir leads, so the plan has no primary, the steps still numbered.
    f.go(HOME, "document.querySelector('[data-plan]') && document.querySelector('[data-your-choir]')")
    assert f.js(f"{plan}.querySelectorAll('.btn-primary').length") == 0, "a primary in a director's plan"
    assert f.js(f"{plan}.querySelectorAll('[data-plan-mark]').length") >= 1, "the steps' numbers"
    f.run(f"{plan}.scrollIntoView({{ block: 'start' }})")
    f.shot("plan-director")


if __name__ == "__main__":
    run("home_plan", journey)
