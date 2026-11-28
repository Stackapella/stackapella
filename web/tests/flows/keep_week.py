"""keep1, the first-week keep row (docs/account-nudges-plan.md, N1): a guest back on day 8 with something to keep sees
Home's "Your first week" card. In arm b it carries the keep row ("Keep this week: your note, ... on any device. It's
free."), Make a free account opens sign-up for the week, and Not now puts the whole card away and holds the asks back.
Arm a is the card as it was. Signed in, there's no row.

One account ask at a time (2026-11-26): while Home's lead holds the course wall (a guest whose next lesson needs an
account: with GUEST_LESSONS 1, any guest past lesson 1), the wall is the ask and the keep row doesn't show beside it.
So the row is checked for a guest with a song recorded here who hasn't sung lesson 1 yet (the lead has no wall), and
its absence beside the wall for one with three lessons starred. keep1 stalled from 11-26 for that reason and was
stopped (docs/decisions.md, 2026-11-28).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
CARD = "document.querySelector('[data-first-week]')"
KEEP = "document.querySelector('[data-first-week-keep]')"
SETUP = """const day = 86400000; const d = new Date(Date.now() - 8 * day); const arrived = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, variant: null, arrived }));
    for (const k of ['firstWeekSeen', 'experiments']) localStorage.removeItem('stackapella.' + k);
    localStorage.setItem('stackapella.asks', JSON.stringify({ stopped: ['install'] })); // Home's install card asks first; put away here
    const { dayOf, emptyProgress } = await import('/js/course.js'); const db = await import('/js/db.js');
    const practice = { [dayOf(Date.now() - 7 * day)]: 400, [dayOf(Date.now() - 2 * day)]: 600 };
    await db.put('learning', { ...emptyProgress(), startedAt: Date.now() - 8 * day, home: 57, range: { low: 45, high: 62 }, practice, xp: { total: 120, days: {} },
        lessons: { '1-comfortable': { stars: 3, bestPercent: 95, at: Date.now() - 7 * day }, '1-match': { stars: 3, bestPercent: 90, at: Date.now() - 7 * day }, '1-high-low': { stars: 2, bestPercent: 80, at: Date.now() - 2 * day } } }, 'progress');"""
# The same week with no wall in Home's lead: lesson 1 not sung yet (open to a guest), and a song recorded here instead
# of three starred lessons (what makes the week worth keeping).
# The install card's songs ask (install_songs) would take the day's one ask for a guest with a song here: put away too.
SETUP_SONG = SETUP.replace("{ stopped: ['install'] }", "{ stopped: ['install', 'install_songs'] }").replace("lessons: { '1-comfortable': { stars: 3, bestPercent: 95, at: Date.now() - 7 * day }, '1-match': { stars: 3, bestPercent: 90, at: Date.now() - 7 * day }, '1-high-low': { stars: 2, bestPercent: 80, at: Date.now() - 2 * day } } }", "lessons: {} }") + """
    await db.put('projects', { id: 'keep-week-song', title: 'My song', createdAt: Date.now() - 3 * day, updatedAt: Date.now() - 3 * day });
    await db.put('parts', { id: 'keep-week-part', projectId: 'keep-week-song', order: 0, name: 'Melody', color: '#f59e0b', offsetSeconds: 0, sampleRate: 48000, frames: 48000 * 4, peaks: [] });"""
WALL = "document.querySelector('#app main [data-needs-account]')"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def home(f, arm, who="signedOut"):
    f.go(f"/?api=mock&scenario=&as={who}&x=keep1-{arm}", "document.querySelector('#app header')")


def journey(f):
    # Three lessons starred: Home's lead holds the course wall, and the keep row waits (one account ask at a time).
    home(f, "b")
    f.run(SETUP)
    home(f, "b")
    f.wait(f"{CARD} && {WALL}", what="the week's card and the lead's wall")
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js(f"!!{KEEP}"), "the keep row beside the course wall"
    f.shot("beside-wall")

    # A song recorded here, lesson 1 still to sing: no wall, so the keep row shows.
    f.run(SETUP_SONG)
    home(f, "b")
    f.wait(KEEP, what="the keep row (arm b)")
    assert not f.js(f"!!{WALL}"), "a wall in the lead"

    f.run(f"{CARD}.scrollIntoView({{ block: 'center' }})")
    what = [t(f, "wrap.week.keepNote"), t(f, "wrap.week.keepSongs")]
    line = t(f, "wrap.week.keep", {"what": f.js(f"{I18N}.formatList({json.dumps(what)})")})
    assert f.js(f"{KEEP}.textContent").find(line) >= 0, f"{f.js(f'{KEEP}.textContent')!r} lacks {line!r}"
    assert f.js("document.querySelector('[data-first-week-account]').classList.contains('btn-secondary')"), "Home's own action stays the one primary"
    assert not f.js("!!document.querySelector('[data-first-week-done]')"), "Not now replaces Got it"
    f.shot("keep-row")
    f.run("document.querySelector('[data-first-week-account]').click()")
    f.wait("location.pathname === '/signin' && new URLSearchParams(location.search).get('for') === 'week'", what="sign-up, for the week")
    f.wait_text(t(f, "auth.reason.week"))
    home(f, "b")
    f.wait(KEEP, what="the keep row again today")
    f.run("document.querySelector('[data-first-week-not-now]').click()")
    f.wait(f"!{CARD}", what="Not now puts the card away")
    assert f.js("JSON.parse(localStorage.getItem('stackapella.asks')).nots") == 1, "the Not now kept in the ledger"
    # Drawn for real (no preview), as the started keep1 runs: the arm kept, the row shown and counted.
    f.run(SETUP_SONG)
    f.run("sessionStorage.removeItem('stackapella.experimentPreview'); sessionStorage.setItem('stackapella.mockExperiments', JSON.stringify([{ id: 'keep1', arms: [{ arm: 'b', weight: 1 }], enrol: true, audience: { signedIn: false, firstWeek: true }, excludes: [] }]));")
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.wait(KEEP, what="the keep row, drawn into arm b")
    assert f.js("JSON.parse(localStorage.getItem('stackapella.experiments') || '{}').keep1") == "b", "the arm kept"
    assert f.js("JSON.parse(localStorage.getItem('stackapella.funnel')).firsts.ask_acct_week_shown") is True, "acct_week shown counted"
    assert f.js("(await import('/js/usage.js')).KINDS.has('ask_acct_week_shown') && (await import('/js/usage.js')).KINDS.has('ask_acct_week_not')"), "the kinds the server takes"
    f.run("sessionStorage.removeItem('stackapella.mockExperiments');")
    # Arm a: the card as it was, Got it and no row.
    f.run(SETUP_SONG)
    home(f, "a")
    f.wait(f"{CARD} && document.querySelector('[data-first-week-done]')", what="the plain card (arm a)")
    assert not f.js(f"!!{KEEP}"), "no keep row in arm a"
    f.shot("arm-a")
    # Signed in: nothing to keep this way.
    f.run(SETUP_SONG)
    home(f, "b", "member")
    f.wait("document.querySelector('main')", what="Home")
    f.js("new Promise((r) => setTimeout(r, 600))")
    assert not f.js(f"!!{KEEP}"), "a keep row signed in"


if __name__ == "__main__":
    run("keep_week", journey)
