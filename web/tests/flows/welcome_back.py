"""Our host's welcome back on Home (js/welcome-back.js): the first visit on a day after a day or more away, one spoken line in a
slim row over the lead card, the lessons' own player. back-3 after a week away, else back-1 and back-2 in turn; once a day,
kept with its Replay once played or skipped (Hillel, 2026-12-14), not shown again that day; only for someone who has sung, in English, with the clip recorded. Switched off, previewed with
?welcomeback=1. Both skins.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from voice_clips import prepare  # noqa: E402

SAY = {1: "You're back! I kept your note warm.", 2: "Oh good, it's you. I was just humming.", 3: "Been a while? I didn't notice. I'm a recording."}
ROW = "document.querySelector('[data-welcome-back]')"
VISIT = iter(range(1000))
DAY = 86400000


def clips(kind="ok"):
    n = next(VISIT)
    return [{"slot": f"stackapella-course.back-{i}", "url": f"/voice-test/back-{i}-{n}-{kind}", "durationSeconds": 3, "credit": "Daniella", "creditHandle": None, "creditStyle": "spoken", "language": "en", "say": SAY[i], "asked": True} for i in (1, 2, 3)]


def visit(f, away, sung=True, listed=True, lang="en", preview=True, new_tab=True, offered_today=False):
    """Home on a visit `away` days after the last: a new tab unless `new_tab` is False (the same tab's later visit)."""
    made = clips() if listed else []
    lessons = {"1-comfortable": {"stars": 2, "bestPercent": 80, "at": "AT"}} if sung else {}
    f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const db = await import('/js/db.js');
        const lessons = JSON.parse({json.dumps(json.dumps(lessons))}.replace('"AT"', String(Date.now() - 9 * {DAY})));
        await db.put('learning', {{ ...emptyProgress(), startedAt: Date.now() - 20 * {DAY}, home: 57, range: {{ low: 50, high: 67 }}, lessons, xp: {{ total: 300, days: {{}} }} }}, 'progress');
        const day = (at) => new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        localStorage.setItem('stackapella.lastVisit', day(Date.now() - {away} * {DAY}));
        localStorage.setItem('stackapella.voiceClips', JSON.stringify({json.dumps({"stackapella-course": made})}));
        // A new tab is a new day (the last offer yesterday), unless it's offered today already.
        if ({json.dumps(offered_today)}) localStorage.setItem('stackapella.welcomeBack', day(Date.now()));
        else if ({json.dumps(new_tab)}) localStorage.setItem('stackapella.welcomeBack', day(Date.now() - {DAY}));
        if ({json.dumps(new_tab)}) {{ sessionStorage.removeItem('stackapella.daysAway'); sessionStorage.removeItem('stackapella.welcomeBackSlot'); sessionStorage.removeItem('stackapella.welcomeBackPreview'); }}""")
    f.go(f"/settings?api=mock&scenario=&as=member&lang={lang}" + ("&welcomeback=1" if preview else ""), "document.querySelector('#app header')")
    prepare(f)
    # The list Home asks for again says the same as the one kept (one without a clip would take it down).
    # A learner in no choir group (the mock member directs one), so the row is over the plan, as most see it.
    # And the list kept here is put back as the visit set it: the page may have asked the stock mock for it before the line
    # above answered instead (a race under load, 2026-12-14: Home chose back-1, then found no such clip).
    f.run(f"window.clipData = {json.dumps(made)}; const {{ voices }} = await import('/js/voice-clips.js'); voices.lists = {{ ...voices.lists, 'stackapella-course': {json.dumps(made)} }}; const {{ api }} = await import('/js/api.js'); api.groups.list = async () => ({{ data: [] }}); (await import('/js/router.js')).navigate('/')")
    f.wait("document.querySelector('[data-plan], [data-home-song]')", what="Home's lead card")
    time.sleep(0.8)


def shows(f):
    return f.js(f"{ROW} && !{ROW}.classList.contains('invisible') ? {ROW}.dataset.slot.split('.').pop() : null")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    # Switched off (only while the switch is: ?welcomeback=0 can't turn it off once on, 2026-12-14): nothing.
    if not f.js("(await import('/js/welcome-back.js')).WELCOME_BACK"):
        visit(f, 2, preview=False)
        assert shows(f) is None, "switched off, yet a line"
    # Back after two days: back-1, its words and her name, over the lead card; nothing moved under it.
    visit(f, 2)
    try:
        f.wait(f"{ROW} && !{ROW}.classList.contains('invisible')", timeout=20, what="the line, two days away (Home may still be reading its clips under load)")
    except Exception:
        # What Home had instead, for the next look at a failure only the land chain has shown (2026-12-14).
        print("    welcome_back state:", f.js("JSON.stringify({ path: location.pathname, row: !!document.querySelector('[data-welcome-back]'), cards: [...document.querySelectorAll('[data-home-card], [data-card-slot], [data-plan] h2, [data-plan] h3')].map((e) => e.textContent.trim().slice(0, 40)).slice(0, 4), session: Object.fromEntries(['stackapella.daysAway', 'stackapella.welcomeBackSlot', 'stackapella.welcomeBackPreview'].map((k) => [k, sessionStorage.getItem(k)])), local: Object.fromEntries(['stackapella.welcomeBack', 'stackapella.lastVisit'].map((k) => [k, localStorage.getItem(k)])) })"))
        raise
    assert shows(f) == "back-1", f"two days away: {shows(f)}"
    # With the plan, a chip at the end of its header row (option B, 2026-12-20: "lots of dead space"); else over the lead.
    if f.js("!!document.querySelector('[data-plan]')"):
        assert f.js(f"!!{ROW}.closest('[data-plan-header]') && {ROW}.matches('[data-voice-chip]')"), "the quick word isn't the plan header's chip"
        f.shot("chip")
    else:
        assert f.js(f"{ROW}.compareDocumentPosition(document.querySelector('[data-home-song]')) & Node.DOCUMENT_POSITION_FOLLOWING"), "the row is under the lead card"
    assert "Daniella" in f.js(f"{ROW}.innerText"), "no credit"
    f.no_sideways("row")
    f.shot("back-1")
    # Played: her words as captions, then heard out, it offers Replay; and it's gone on Home again in this tab.
    f.run(f"{ROW}.querySelector('[data-voice-play]').click()")
    f.wait(f"{ROW}.querySelector('[data-voice-captions]').textContent.includes('kept your note warm')", timeout=6, what="the captions")
    f.shot("back-1-playing")
    f.wait(f"{ROW}.querySelector('[data-voice-replay]')", timeout=12, what="Replay once heard")
    f.shot("back-1-heard")
    f.run("const { navigate } = await import('/js/router.js'); navigate('/settings'); await new Promise((r) => setTimeout(r, 300)); navigate('/')")
    time.sleep(0.8)
    assert shows(f) is None, "back after it was heard"
    # A new tab the same day: nothing.
    visit(f, 0, offered_today=True)
    assert shows(f) is None, "twice in a day"
    # The next day, a day away: back-2, its turn. Skipped: Replay.
    visit(f, 1)
    assert shows(f) == "back-2", f"the next day: {shows(f)}"
    f.run(f"{ROW}.querySelector('[data-voice-play]').click()")
    f.wait(f"{ROW}.querySelector('[data-voice-skip]:not(.invisible)')", timeout=6, what="Skip")
    f.run(f"{ROW}.querySelector('[data-voice-skip]').click()")
    f.wait(f"{ROW}.querySelector('[data-voice-replay]')", timeout=4, what="Replay once skipped")
    # Shown but not played: the same line on Home again in this tab.
    visit(f, 3)
    assert shows(f) == "back-1", f"in turn: {shows(f)}"
    visit(f, 3, new_tab=False)
    assert shows(f) == "back-1", "lost before it was played"
    # A week away: back-3.
    visit(f, 9)
    assert shows(f) == "back-3", f"a week away: {shows(f)}"
    f.shot("back-3")
    # Never sung, not recorded, in Spanish, or opened today: nothing.
    for why, kw in (("never sung", {"sung": False}), ("not recorded", {"listed": False}), ("Spanish", {"lang": "es"}), ("first visit today", {"away": 0})):
        visit(f, kw.pop("away", 4), **kw)
        assert shows(f) is None, f"a line: {why}"


if __name__ == "__main__":
    run("welcome_back", journey)
