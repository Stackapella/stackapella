"""The lesson-2 account wall (Hillel, 2026-11-06: a free account "after lesson 1 of any course") is
counted as the course's account ask, like the others: ask_acct_course_shown when a guest meets it,
_not for its Back to the course, and _yes for Make a free account, which opens sign-up for the course
and comes back to the lesson. It's a wall, not a nudge: meeting it never touches the asks' ledger.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_a11y import checked  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
WALL = "document.querySelector('[data-needs-account]')"
FIRSTS = "JSON.parse(localStorage.getItem('stackapella.funnel') || '{}').firsts || {}"
I18N = "(await import('/js/i18n.js'))"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"


def journey(f):
    # A guest (a fresh browser, as course.py starts) who has opened the app, then straight to lesson 2.
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.go("/learn/1-match", WALL)
    f.wait(f"({FIRSTS}).ask_acct_course_shown && ({FIRSTS}).ask_acct_course_lesson_shown", what="the wall counted shown, and where: a lesson")
    # What it says (one component, CourseWall): why, what comes with the account, free with no card, and a way in
    # for someone who has one. No title card's fanfare before it, and no step count over it.
    text = f.js(f"{WALL}.innerText")
    for key in ("courses.wall.title", "courses.wall.haveAccount", "courses.wall.signInLink", "courses.wall.notRightNow"):
        assert t(f, key) in text, f"the wall says {key}: {text}"
    assert t(f, "courses.wall.lineNote") in text or t(f, "courses.wall.linePlace") in text, f"the wall's one line: {text}"
    assert not f.js("document.querySelector('[data-step-bars]')"), "a step count over the wall"
    assert f.js(f"{WALL}.dataset.wallArm") in (None, ""), "arm a (no experiment running): the wall as it is"
    assert "acct_course" not in (f.js("localStorage.getItem('stackapella.asks')") or ""), "the wall wrote to the asks' ledger"
    # What waits, named (docs/retention-plan.md, idea 2), in the wall's one line.
    expected = f.js("(async () => (await import('/js/next-up.js')).nextUpLine('1-match'))()")
    assert expected and f.js("document.querySelector('[data-wall-next]')?.textContent.trim()") == expected, expected
    # Hillel's design (2026-12-14): one primary (the first sign-up way), the rest outline buttons, Sign in centred; no take
    # for a guest who never held a note here (the take is lesson 1's, nothing stands in); and under a hairline, Not right
    # now, which opens the ways back for later as two cards, the song and the way back to the course.
    assert f.js(f"{WALL}.querySelectorAll('.btn-primary').length") == 1, "not one primary on the wall"
    assert not f.js("document.querySelector('[data-wall-take]')"), "a take with no note held"
    assert not f.js("document.querySelector('[data-wall-later]')"), "the gentler ways show before Not right now"
    assert not f.js("document.querySelector('[data-wall-back]')"), "the way back shows before Not right now"
    f.run("globalThis.countsSent = []")
    f.run("document.querySelector('[data-wall-not-now]').click()")
    f.wait("document.querySelector('[data-wall-later]') && document.querySelector('[data-wall-not-now]').getAttribute('aria-expanded') === 'true'", what="the gentler ways")
    f.wait(f"{SENT}.then((kinds) => kinds.includes('cal_tomorrow_shown:wall'))", what="the wall's way back counted shown, once open")
    assert f.js("document.querySelectorAll('[data-wall-later] [data-wall-back]').length") == 1, "the way back, once"
    f.run("document.querySelector('[data-wall-back] [data-calendar]').click()")
    f.wait("document.querySelectorAll('[data-wall-back] [data-calendar-at]').length === 2", what="morning or evening")
    f.run("document.querySelector('[data-calendar-at=morning]').click()")
    f.wait("document.querySelector('[data-wall-back] [data-tomorrow-added]')", what="the entry made")
    f.wait(f"{SENT}.then((kinds) => kinds.includes('cal_tomorrow_tap:wall') && kinds.includes('cal_at:morning'))", what="the calendar entry counted by place and time")
    f.shot("wall")
    # Back to the course: its Not now, a plain count each time.
    f.run("globalThis.countsSent = []")
    f.run("document.querySelector('[data-needs-account-not]').click()")
    f.wait("location.pathname !== '/learn/1-match'", what="back to the course")
    f.wait(f"{SENT}.then((kinds) => kinds.includes('ask_acct_course_not'))", what="Back to the course counted as Not now")
    # Again, and Make a free account: counted yes, sign-up for the course, back to this lesson after.
    f.go("/learn/1-match", WALL)
    f.run("document.querySelector('[data-needs-account-yes]').click()")
    f.wait("location.pathname === '/signin'", what="sign-up")
    query = f.js("Object.fromEntries(new URLSearchParams(location.search))")
    assert query == {"mode": "signup", "for": "course", "next": "/learn/1-match"}, json.dumps(query)
    assert f.js(f"({FIRSTS}).ask_acct_course_yes") is True, "Make a free account not counted yes"
    assert "acct_course" not in (f.js("localStorage.getItem('stackapella.asks')") or ""), "the wall wrote to the asks' ledger"
    # Already have an account: the wall's sign-in link opens sign-in, back to this lesson after (Sentry, 2026-11-10: its
    # template called navigate without having it, so the click did nothing and threw "navigate is not a function").
    f.go("/learn/1-match", WALL)
    f.run("document.querySelector('[data-wall-sign-in]').click()")
    f.wait("location.pathname === '/signin'", what="sign-in from the wall")
    query = f.js("Object.fromEntries(new URLSearchParams(location.search))")
    assert query == {"next": "/learn/1-match"}, json.dumps(query)
    # The map's face of the same wall: lesson 1 starred, lesson 2 is up next, and its sheet asks for the
    # account, counted shown (this device's first shown reset to see it), and its button counted yes.
    f.run("""const { emptyProgress } = await import('/js/course.js'); const db = await import('/js/db.js');
        await db.put('learning', { ...emptyProgress(), startedAt: Date.now(), home: 57, lessons: { '1-comfortable': { stars: 3, bestPercent: 95, at: Date.now() } } }, 'progress');
        const kept = JSON.parse(localStorage.getItem('stackapella.funnel')); delete kept.firsts.ask_acct_course_shown; delete kept.firsts.ask_acct_course_yes;
        localStorage.setItem('stackapella.funnel', JSON.stringify(kept));""")
    f.go("/learn", "document.querySelector('[data-up-next] [data-needs-account]')")
    f.wait(f"({FIRSTS}).ask_acct_course_shown && ({FIRSTS}).ask_acct_course_map_shown", what="the map's wall counted shown, as the map's")
    # What it keeps: lesson 1's stars, or with stars and badges off its lessons, never stars (the retention walk, 2026-11-11:
    # it said "Your 3 stars from this course so far" to someone who sees none).
    wall = "document.querySelector('[data-up-next] [data-needs-account]').innerText"
    keep = t(f, "courses.wall.keepStars", {"count": 3})
    assert keep in f.js(wall), f"the map's wall keeps lesson 1's stars: {keep} in {f.js(wall)}"
    f.run("await (await import('/js/stores/appearance.js')).setRewards(false)")
    keep = t(f, "courses.wall.keepLessons", {"count": 1})
    f.wait(f"{wall}.includes({json.dumps(keep)})", what="with stars off, the wall keeps the lesson")
    assert not re.search(r"\bstars?\b", f.js(wall), re.I), f"stars off, and the wall says stars: {f.js(wall)}"
    f.shot("map-wall")
    f.run("document.querySelector('[data-up-next] [data-needs-account-yes]').click()")
    f.wait("location.pathname === '/signin'", what="sign-up from the map")
    assert f.js(f"({FIRSTS}).ask_acct_course_yes") is True, "the map's Make a free account not counted yes"
    assert f.js(f"({FIRSTS}).ask_acct_course_map_yes") is True, "the map's yes not counted as the map's"
    # The home's lead card, for this guest coming back: the same ask in place of Continue (or PRESS START), with the
    # lesson it opens still named above it (the first-week walk, 2026-11-08: Continue led straight into the wall).
    f.go("/", "document.querySelector('#app header')")
    f.wait("document.querySelector('[data-unit-progress]') && document.querySelector('[data-needs-account]')", what="the home's ask")
    f.wait(f"({FIRSTS}).ask_acct_course_home_shown", what="the home's ask counted as the home's")
    assert not f.js("document.querySelector('[data-press-start]')"), "PRESS START still leads a guest into the wall"
    assert t(f, "home.lead.continueLesson") not in f.js("document.querySelector('#lead-title').closest('section').innerText"), "Continue lesson still shown to a walled guest"
    assert f.js("document.querySelector('#lead-title')?.textContent") == "Match a note", "the lesson the account opens, named"
    lead = f.js("document.querySelector('#lead-title').closest('section').innerText")
    assert not re.search(r"\bstars?\b", lead, re.I), f"stars off, and the home's ask says stars: {lead}"
    f.run("await (await import('/js/stores/appearance.js')).setRewards(true)")
    f.wait("document.querySelector('[data-needs-account]')", what="the ask still there with stars on")
    f.shot("home-wall")
    # Google and Apple on the wall itself, the email way a link to sign-up (wall1's arm b, for everyone since 2026-11-12).
    f.wait(f"{WALL}.querySelector('[data-wall-provider]')", what="Google and Apple on the home's ask too")
    f.go("/learn/1-match", WALL)
    f.wait(f"{WALL}.querySelector('[data-wall-provider]')", what="Google and Apple on the wall")
    f.shot("wall-providers")
    shown = f.js(f"[...{WALL}.querySelectorAll('[data-wall-provider]')].map((b) => b.dataset.wallProvider).sort().join()")
    assert shown == "apple,google", f"Google and Apple, as the server offers them: {shown}"
    f.run("HTMLFormElement.prototype.submit = function () { window.__left = { action: this.getAttribute('action'), intended: this.querySelector('[name=intended]')?.value }; };")
    f.run(f"{WALL}.querySelector('[data-wall-provider=google]').click()")
    f.wait("window.__left", what="Google's sign-in started")
    left = f.js("window.__left")
    assert left == {"action": "/auth/google", "intended": "/learn/1-match"}, f"to Google and back to lesson 2: {left}"
    wall_take(f)
    guest_sings_first(f)
    wall2_later(f)
    member_never_walled(f)


def wall_take(f):
    """Their own note on the wall (Hillel's design, 2026-12-14): lesson 1's kept note (js/day-one-note.js) as "Your note in a chord ·
    A3", what plays' length, and bars that fill as it plays on the audio clock."""
    f.run("""const db = await import('/js/db.js'); const sr = 48000; const samples = new Float32Array(sr * 2);
        for (let i = 0; i < samples.length; i++) samples[i] = 0.3 * Math.sin(2 * Math.PI * 220 * i / sr);
        await db.put('meta', { samples, sampleRate: sr, note: 57, at: Date.now() }, 'dayOneNote');""")
    f.go("/learn/1-match?api=mock&scenario=&as=signedOut", WALL)
    f.wait("document.querySelector('[data-wall-take]')", what="their note on the wall")
    said = f.js("document.querySelector('[data-wall-take]').innerText")
    assert t(f, "courses.wall.takeChord", {"note": "A3"}) in said and "0:08" in said, said  # the grand chord's eight seconds
    f.js("(await import('/js/audio.js')).unlock()")
    # Played inside its chord (Hillel, 2026-12-14): their note and three guide voices, in js/grand-chord.js's short cadence, the bars filling over it.
    f.run("""const { engine } = await import('/js/audio.js'); window.wallBuffers = []; const make = engine.toBuffer.bind(engine);
        engine.toBuffer = (samples, rate) => { window.wallBuffers.push(samples); return make(samples, rate); };""")
    f.run("document.querySelector('[data-wall-take-play]').click()")
    f.wait("document.querySelectorAll('[data-wall-take-bars] [data-played]').length > 0", what="the bars filling as it plays")
    # What plays is the chord, not the bare hum: the cadence's eight seconds, and the guides are heard in it from 0.8 s. The
    # 220 Hz hum is at zero every 1200 samples, so between 1.25 s and 1.75 s anything there is the guides.
    heard = f.js("(() => { const played = window.wallBuffers.at(-1); let most = 0; for (let i = 60000; played && i <= 84000; i += 1200) most = Math.max(most, Math.abs(played[i])); return [played?.length, most]; })()")
    assert heard[0] == 384000 and heard[1] > 0.01, f"the hum played bare, not in its chord: {heard}"
    f.no_sideways("the wall's take")
    f.shot("wall-take")
    f.run("await (await import('/js/db.js')).remove('meta', 'dayOneNote')")


def guest_sings_first(f):
    """A guest back the next day sings their chord again on Home before the wall (docs/coming-back-plan.md change 2): the
    welcome with their note, Hear the chord, the result, then the wall as now. Not today shows the wall at once."""
    def back_tomorrow():
        f.run("""const { emptyProgress } = await import('/js/course.js'); const db = await import('/js/db.js');
            const day = Date.now() - 86400000;
            await db.put('learning', { ...emptyProgress(), startedAt: day, home: 57, lessons: { '1-comfortable': { stars: 3, bestPercent: 95, at: day } }, chordAgain: [{ date: new Date(day - new Date(day).getTimezoneOffset() * 60000).toISOString().slice(0, 10), inTuneSeconds: 2.5, centsOff: 20 }] }, 'progress');
            localStorage.removeItem('stackapella.chordAgainSkip');""")
        f.go("/", "document.querySelector('[data-unit-progress]') && document.querySelector('[data-lead] [data-chord-again]')")
    back_tomorrow()
    lead = "document.querySelector('[data-lead]')"
    said = f.js(f"{lead}.querySelector('[data-chord-again]').innerText")
    assert t(f, "chordMoment.week.welcome", {"note": "A3"}) in said, f"the welcome with their note: {said!r}"
    assert not f.js(f"!!{lead}.querySelector('[data-needs-account]')"), "the wall before the chord"
    assert not f.js(f"!!{lead}.querySelector('[data-welcome]')"), "two welcomes"
    sent = f.js("(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()")
    assert "chord_again_shown:home" in sent, [k for k in sent if k.startswith("chord")]
    f.no_sideways("the chord before the wall")
    f.run(f"{lead}.querySelector('[data-chord-again]').scrollIntoView({{ block: 'center' }})")
    f.shot("home-chord-first")
    checked(f, "course_wall-home-chord-first")
    f.run(f"const a = {AUDIO}; await a.unlock(); a.engine.setLoopback(true);")
    f.run(f"{lead}.querySelector('[data-chord-again-start]').click()")
    f.wait(f"{lead}.querySelector('[data-chord-again][data-phase=result]')", timeout=30, what="the chord's result on Home")
    f.wait(f"{lead}.querySelector('[data-needs-account]')", what="the wall after the chord")
    f.shot("home-chord-then-wall")
    checked(f, "course_wall-home-chord-then-wall")
    # Not today: the wall at once, and the chord not offered again today.
    f.run("""const db = await import('/js/db.js'); const p = await db.get('learning', 'progress'); p.chordAgain = p.chordAgain.slice(0, 1); await db.put('learning', p, 'progress');""")
    f.go("/", "document.querySelector('[data-lead] [data-chord-again]')")
    f.run(f"{lead}.querySelector('[data-chord-again-skip]').click()")
    f.wait(f"{lead}.querySelector('[data-needs-account]') && !{lead}.querySelector('[data-chord-again]')", what="the wall after Not today")
    f.go("/", "document.querySelector('[data-lead] [data-needs-account]')")
    assert not f.js(f"!!{lead}.querySelector('[data-chord-again]')"), "offered again after Not today"


def wall2_later(f):
    """wall2's arm b (previewed; docs/improvement-log.md row 12): a guest sings lessons 1.2 and 1.3, and meets the wall
    before 1.4, after the first session's three wins; the map and Home say so too."""
    f.go("/?x=wall2-b", "document.querySelector('#app header')")
    f.go("/learn/1-match", "document.querySelector('main h1')")
    f.wait(f"!{WALL} && document.querySelector('[data-step-bars]')", what="lesson 1.2 open to a guest in arm b")
    f.go("/learn/1-high-low", "document.querySelector('main h1')")
    f.wait(f"!{WALL} && document.querySelector('[data-step-bars]')", what="lesson 1.3 open to a guest in arm b")
    f.go("/learn/1-breath", WALL)
    f.shot("wall2-b")
    f.run("sessionStorage.removeItem('stackapella.experimentPreview')")
    f.go("/learn/1-match", WALL)


# Whether the wall ever drew, from the first moment a page loads (a flash of one frame counts).
WATCH_WALL = """window.__wallSeen = false; new MutationObserver(() => { if (document.querySelector('[data-needs-account]')) window.__wallSeen = true; }).observe(document, { childList: true, subtree: true });"""


def member_never_walled(f):
    """A member who opens a later lesson directly (a lesson page's Sing this lesson) on a device that kept no account:
    the lesson waits for the account, and the wall never flashes before it comes (the coordinator, 2026-11-08)."""
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": WATCH_WALL})
    # The free course's lesson 2 as a member; a Plus course's second lesson as the mock's admin (the mock shows Plus
    # courses to staff), signed in all the same.
    for who, lesson in (("member", "1-match"), ("admin", "vib-1-easy")):
        f.go(f"/?api=mock&scenario=&as={who}", "document.querySelector('#app header')")
        f.go(f"/learn/{lesson}", "document.querySelector('main h1')")
        f.wait("document.querySelector('[data-step-bars], [data-go-on]')", what=f"{lesson} open for the member")
        assert not f.js("window.__wallSeen"), f"the account wall flashed for a member opening {lesson} directly"
        assert not f.js("document.querySelector('[data-account-checking]')"), f"{lesson} still says it's checking the account"


if __name__ == "__main__":
    run("course_wall", journey)
