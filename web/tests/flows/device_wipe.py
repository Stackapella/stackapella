"""Delete everything on this device (Settings, This device): a guest's songs, a course voice take kept
for Then and now, another account's songs that are only here and the app's keys in the browser's storage are all counted in the confirm, then
gone, and the app opens fresh on Home. Signed in, it signs out here first. The Storage page's narrower
row deletes only the course voice takes, and the stars stay.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

DB = "(await import('/js/db.js'))"
I18N = "(await import('/js/i18n.js'))"
SEED = f"""const db = {DB};
    await db.put('projects', {{ id: 'wipe-song', title: 'Kept here', bpm: 90, key: 'C', timeSignature: '4/4', countInBars: 1, metronome: true, createdAt: Date.now(), updatedAt: Date.now() }});
    await db.putAudio('course:wipe-first', new Float32Array(4800));
    await db.put('learning', {{ sampleRate: 48000, line: [], trace: [], at: Date.now() }}, 'course:wipe-first');
    localStorage.setItem('stackapella.wipeProbe', '1');"""
# Another account's two songs: one put away, one still on its way out (js/sync.js, carryAway).
AWAY = """
    await db.put('meta', { project: { id: 'gone' }, parts: [], outbox: [] }, 'away:someone-else:gone');
    await db.put('projects', { id: 'leaving', title: 'Not theirs', accountId: 'someone-else', awayFor: { account: 'someone-else', outbox: [] }, createdAt: 1, updatedAt: 1 });"""
COURSE_KEYS = f"(await {DB}.keys('learning')).filter((k) => String(k).startsWith('course:')).length"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def details(f):
    return dict(f.js("[...document.querySelectorAll('[role=dialog] dl > div')].map((row) => [row.querySelector('dt').innerText.trim(), Number(row.querySelector('dd').innerText)])"))


def wipe(f, signed_in):
    f.go(f"/settings?api=mock&as={'member' if signed_in else 'signedOut'}", "document.querySelector('[data-wipe-start]')")
    f.run(SEED + AWAY)
    f.run("document.getElementById('device').scrollIntoView()")
    f.no_sideways("the This device section")
    f.run("document.querySelector('[data-wipe-start]').click()")
    f.wait("document.querySelector('[role=dialog] dl')", what="the confirm, with what goes")
    rows = details(f)
    assert rows.get(t(f, "settings.wipe.songs"), 0) >= 1, f"the songs are counted: {rows}"
    assert rows.get(t(f, "settings.wipe.courseTakes")) == 1, f"the course voice take is counted: {rows}"
    assert (t(f, "settings.wipe.notBackedUp") in rows) == signed_in, f"not backed up, only signed in: {rows}"
    assert rows.get(t(f, "settings.wipe.away")) == 2, f"another account's songs are counted, on their own: {rows}"
    f.shot("confirm-member" if signed_in else "confirm-guest")
    f.click_t("settings.wipe.action")
    f.wait("location.pathname === '/' && !localStorage.getItem('stackapella.wipeProbe') && document.querySelector('h1')", what="a fresh Home")
    assert f.js(f"(await {DB}.all('projects')).length") == 0, "no songs left"
    assert f.js(COURSE_KEYS) == 0, "no course voice takes left"
    assert f.js(f"(await {DB}.keys('audio')).length") == 0, "no audio left"


def course_takes(f):
    f.go("/storage?api=mock&as=member", "document.querySelector('h1')")
    f.run(SEED + " const l = await import('/js/stores/learning.js'); await l.loadLearning(); await l.finishLesson('1-match', { percent: 80, stars: 2 });")
    f.go("/storage?api=mock&as=member", "document.querySelector('[data-course-takes]')")
    f.run("document.querySelector('[data-course-takes]').scrollIntoView()")
    f.shot("storage-course-takes")
    # Two of their own that aren't all back from where they were put away, for want of room: said, and in no list.
    assert not f.js("!!document.querySelector('[data-songs-waiting]')"), "nothing waits yet"
    f.run(f"const db = {DB}; const me = (await import('/js/stores/account.js')).account.me.id; await db.put('meta', {{ project: {{ id: 'w1' }}, parts: [], outbox: [] }}, `away:${{me}}:w1`); await db.put('projects', {{ id: 'w2', title: 'Half back', accountId: me, awayFor: {{ account: me, outbox: [] }}, createdAt: 1, updatedAt: 1 }});")
    f.go("/storage?api=mock&as=member", "document.querySelector('[data-songs-waiting]')")
    assert f.js("document.querySelector('[data-songs-waiting]').textContent.trim()") == t(f, "cloud.storage.waiting", {"count": 2}), "how many wait"
    assert not f.js("!!document.querySelector('[data-songs-away]')") and "Half back" not in f.js("document.body.innerText"), "their own, said to be another's or shown"
    f.run("document.querySelector('[data-songs-waiting]').scrollIntoView({ block: 'center' })")
    f.shot("storage-waiting")
    f.run(f"const db = {DB}; await db.remove('projects', 'w2'); for (const key of (await db.keys('meta')).filter((k) => String(k).startsWith('away:'))) await db.remove('meta', key);")
    f.run("document.querySelector('[data-course-takes] button').click()")
    f.click_t("cloud.storage.courseTakesAction")
    f.wait("!document.querySelector('[data-course-takes]')", what="the row gone once they're deleted")
    assert f.js(COURSE_KEYS) == 0, "the course voice takes are deleted"
    assert f.js(f"(await {DB}.all('projects')).some((p) => p.id === 'wipe-song')"), "the songs stay"
    assert f.js("(await (await import('/js/stores/learning.js')).loadLearning()).progress.lessons['1-match']?.stars") == 2, "the stars stay"


def journey(f):
    course_takes(f)
    wipe(f, signed_in=False)
    wipe(f, signed_in=True)


run("device_wipe", journey)
