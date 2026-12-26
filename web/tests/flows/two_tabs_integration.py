"""Two real tabs of one browser, both in the app, against the real server
(API=http://127.0.0.1:8000 FLOW_SERVER=.../server tool/flows.sh two_tabs_integration): what tests/sync.test.js simulates, seen.

A. Ann has takes that haven't gone up, and a second tab open. Ben signs in in the second; then Ann again in the first, with the second still open.
   Each time both tabs come to show the songs of whoever is signed in, and only those; every sound is there.
B. The two sign in at almost the same moment, a little further apart each time: Ben's tab is at work moving the songs as Ann's begins.
C. Ben's tab is frozen in the middle of that, as a phone does it: Ann's waits, goes on, and has all of hers. Awake again, Ben's undoes nothing.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from accounts_integration import PASSWORD, sign_in  # noqa: E402
from sync_integration import CLOUD, DB, EXPECTED  # noqa: E402
from sync_two_devices_integration import ACCOUNT, HAND, account, new_song, second_tab, sing, song, synced  # noqa: E402

API = "(await import('/js/api.js')).api"
NO_UPLOAD = "flow.noUpload"
# Signed out, whoever it was: the first try may only tell this tab that someone else has signed in meanwhile.
OUT = f"for (let i = 0; i < 4 && {ACCOUNT}.account.me; i++) await {ACCOUNT}.signOut().catch(() => new Promise((r) => setTimeout(r, 500)));"
LINE = HAND + f"window.__net.noUpload = localStorage.getItem('{NO_UPLOAD}') === '1';"


def by_hand(f):
    """From the next page on, recordings go up only while the flow lets them."""
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": LINE})


def uploads(f, on):
    f.run(f"localStorage.setItem({NO_UPLOAD!r}, {'0' if on else '1'!r}); window.__net.noUpload = {json.dumps(not on)};")


def comes(f, email):
    """`email` signs in here, on the page as people do, whoever was signed in before. Told that it's a few tries, they press Sign in again when it says."""
    f.run(OUT)
    sign_in(f, email, PASSWORD)
    for _ in range(6):
        try:
            f.wait("!location.pathname.startsWith('/signin')", timeout=8, what="past the sign-in page")
            return
        except AssertionError:
            f.run("document.querySelector('form')?.requestSubmit()")
    raise AssertionError(f"{email} never signed in: {f.js('document.body.innerText')!r}")


def looked_at(f, front=True):
    """The person comes back to this tab: in front again, the app syncs, and hears from the server who is signed in."""
    if front:
        f.chrome.send("Page.bringToFront")
        f.wait("document.visibilityState === 'visible'", what="the tab in front")
    f.run(f"await {CLOUD}.syncNow().catch(() => null)")


def shows(f, email, titles, what):
    """This tab knows who is signed in, the device's songs are theirs, all of them are back, and Home lists them and no one else's."""
    f.wait(f"{ACCOUNT}.account.me?.email === {json.dumps(email)}", timeout=40, what=f"{what}: who is signed in, not {f.js(ACCOUNT + '.account.me?.email ?? null')}, {f.js('document.visibilityState')}")
    f.wait(f"""(async () => {{ const db = {DB}; const me = {ACCOUNT}.account.me.id; const keys = (await db.keys('meta')).map(String);
        return (await db.get('meta', 'owner')) === me && !keys.some((k) => k.startsWith(`away:${{me}}:`) || k.startsWith(`awaySound:${{me}}:`)) && !(await db.all('projects')).some((p) => p.awayFor); }})()""", timeout=60, what=f"{what}: the device is theirs, and nothing on its way")
    if f.js("location.pathname") != "/":
        f.go("/")
    # Home's own list of them, opened where there are more than it begins with.
    listed = "[...document.querySelectorAll('#home-yours [data-ui=cartridge-title]')].map((title) => title.textContent.trim()).sort()"
    f.wait(f"(() => {{ const all = document.querySelector('[data-yours-all]'); if (all?.getAttribute('aria-expanded') === 'false') all.click(); return JSON.stringify({listed}) === {json.dumps(json.dumps(sorted(titles), separators=(',', ':')))}; }})()", timeout=40, what=f"{what}: {titles}, and no others")


def sounds(f, songs, what):
    """Every take of these songs, the one that plays and the earlier ones, is on the device as it was sung."""
    for project, was in songs.items():
        now = song(f, project)
        assert now, f"{what}: no song {project}"
        assert {one: p["take"] for one, p in now["parts"].items()} == {one: p["take"] for one, p in was["parts"].items()}, f"{what}: the takes of {was['title']}"
        for one, p in was["parts"].items():
            assert now["parts"][one]["sound"] == p["sound"] and p["sound"], f"{what}: the sound of {was['title']}"
            assert now["parts"][one]["kept"] == p["kept"], f"{what}: the earlier takes of {was['title']}"
        lost = f.js(f"""(async () => {{ const db = {DB}; const lost = [];
            for (const p of await db.allBy('parts', 'projectId', {json.dumps(project)})) for (const kept of p.keptTakes ?? []) if (!(await db.get('audio', `take:${{kept.takeId}}`))) lost.push(kept.takeId);
            return lost; }})()""")
        assert not lost, f"{what}: no sound of an earlier take of {was['title']}: {lost}"


def ready(tab, ben, first, ann):
    """Ben, then Ann, signed in as far as the server goes, each in their own tab; the app there hears of it when the flow says (`goes`)."""
    for _ in range(5):
        for f, email in ((tab, ben), (first, ann)):
            f.run(OUT + f"""window.__me = null;
                while (!window.__me) window.__me = await {API}.auth.signin({{ email: {json.dumps(email)}, password: {json.dumps(PASSWORD)}, remember: true }}).then(({{ data }}) => data, async (error) => {{
                    if (error.status !== 429) throw error; // so many sign-ins from one place: as long as the server asks
                    await new Promise((r) => setTimeout(r, 1000 * (error.retryAfter ?? 20)));
                    return null;
                }});""")
        time.sleep(0.5)
        # An answer to something asked before, come late, can bring the cookie of the one before back.
        if first.js(f"(async () => (await {API}.account.show().catch(() => null))?.data?.email)()") == ann:
            return
    raise AssertionError("the server never had Ann as the last one")


GOES = f"{ACCOUNT}.signedIn(window.__me, 'password');"
# In the middle of it: its tab has its turn, and has written that it's at work.
MOVING = f"((await navigator.locks.query()).held.some((one) => one.name === 'stackapella.moving') && !!(await {DB}.get('meta', 'moving')))"
# Until the other tab moves the songs: whether it was seen to.
MET = f"(async () => {{ for (const end = Date.now() + 5000; Date.now() < end;) if ({MOVING}) return true; return false; }})()"


def at_once(first, tab, ann, ben, hers, songs):
    met = 0
    for apart in (0, 2, 5, 10, 20, 40):
        ready(tab, ben, first, ann)
        first.run(f"""window.__met = null; const met = {MET};
            void met.then(async (seen) => {{ await new Promise((r) => setTimeout(r, {apart})); window.__met = seen && {MOVING}; {GOES} }});""")
        tab.run(GOES)
        first.wait("window.__met !== null", timeout=15, what="signed in")
        met += bool(first.js("window.__met"))
        for one, name in ((first, "Ann's tab"), (tab, "Ben's tab")):
            looked_at(one)
            shows(one, ann, hers, f"{apart} ms after Ben's move began, {name}")
        sounds(first, songs, f"{apart} ms after Ben's move began")
    print(f"     B at almost the same moment: all of hers there each time; Ben's tab was still at it in {met} of 6")
    assert met, "never at the same time: nothing was seen"


def frozen(first, tab, ann, ben, hers, songs):
    for _ in range(8):
        ready(tab, ben, first, ann)
        first.run(f"window.__met = {MET};")
        tab.run(f"window.__froze = 0; document.addEventListener('freeze', () => window.__froze++); setTimeout(async () => {{ {GOES} }}, 150);")
        first.js("window.__met")
        tab.chrome.send("Page.setWebLifecycleState", {"state": "frozen"})
        time.sleep(0.5)
        assert tab.js("window.__froze") > 0, "the tab isn't frozen"
        caught = first.js(f"(async () => {MOVING})()")
        began = time.time()
        try:
            first.run(GOES)
            shows(first, ann, hers, "with Ben's tab frozen")
            sounds(first, songs, "with Ben's tab frozen")
        finally:
            tab.chrome.send("Page.setWebLifecycleState", {"state": "active"})
        took = time.time() - began
        time.sleep(12 if caught else 1)  # as long as Ben's tab waits before it looks again
        for one, name in ((tab, "Ben's tab"), (first, "Ann's tab")):
            looked_at(one, front=one is first)  # Chrome keeps one frozen this way out of the front from then on
            shows(one, ann, hers, f"Ben's tab awake again, {name}")
        sounds(first, songs, "Ben's tab awake again")
        if caught:
            print(f"     C frozen in the middle: all of hers there after {took:.0f} s, and after it woke")
            return
    raise AssertionError("the tab was never frozen in the middle of it")


def journey(first):
    first.expected_errors += [*EXPECTED, "Failed to fetch", "status of 429 "]  # so many sign-ins and songs in a minute: they go later
    stamp = int(time.time())
    ann, ben = f"ann-{stamp}@example.com", f"ben-{stamp}@example.com"
    account(ann)
    account(ben)
    by_hand(first)

    # Each has a song that's safe in their account, sung again since, and Ann three more that never went up.
    songs = {}
    for email, title, hz in ((ben, "His, sung again", 233), (ann, "Hers, sung again", 277)):
        first.go("/?api=real", "document.querySelector('#app header')")
        uploads(first, True)
        comes(first, email)
        project, part = new_song(first, title, hz)
        synced(first, title)
        uploads(first, False)
        sing(first, hz * 2, part, project)
        songs[email] = {project: None}
    for i, hz in enumerate((330, 370, 415)):
        project, part = new_song(first, f"Hers, new {i + 1}", hz)
        sing(first, hz * 2, part, project)
        songs[ann][project] = None
    for project in songs[ann]:
        songs[ann][project] = song(first, project)
        assert all(p["kept"] == 1 for p in songs[ann][project]["parts"].values()), "an earlier take each"
    hers, his = ["Hers, sung again", "Hers, new 1", "Hers, new 2", "Hers, new 3"], ["His, sung again"]

    tab = second_tab(first)
    by_hand(tab)
    tab.go("/")
    try:
        shows(first, ann, hers, "the first tab")
        shows(tab, ann, hers, "the second tab")
        comes(tab, ben)
        shows(tab, ben, his, "Ben in the second tab")
        for project in songs[ben]:
            songs[ben][project] = song(tab, project)
            assert [(p["kept"], p["take"] != p["synced"]) for p in songs[ben][project]["parts"].values()] == [(1, True)], "his, with the take that hasn't gone up"
        sounds(tab, songs[ben], "Ben's")
        looked_at(first)
        shows(first, ben, his, "the first tab, with Ben signed in in the second")
        tab.shot("ben-second")
        first.shot("ben-first")
        comes(first, ann)
        shows(first, ann, hers, "Ann again in the first tab")
        sounds(first, songs[ann], "Ann's")
        looked_at(tab)
        shows(tab, ann, hers, "the second tab, with Ann signed in in the first")
        first.shot("ann-first")
        tab.shot("ann-second")
        print("     A Ben in the second tab, Ann again in the first: the right songs in both each time, and every sound")
        at_once(first, tab, ann, ben, hers, songs[ann])
        frozen(first, tab, ann, ben, hers, songs[ann])
        # And his, through all of it.
        comes(tab, ben)
        shows(tab, ben, his, "Ben once more")
        sounds(tab, songs[ben], "Ben's, after all of it")
        # What waited goes up, each to its own account.
        for one, email, titles in ((tab, ben, his), (first, ann, hers)):
            comes(one, email)
            uploads(one, True)
            synced(one, f"{email}: all of it sent")
            there = one.js(f"(async () => (await {API}.sync.pull({{}})).data.projects.map((p) => p.title).sort())()")
            assert there == sorted(titles), f"in {email}'s account: {there}"
        print("     Both accounts have their own songs, and only those")
    finally:
        tab.chrome.ws.sock.close()


if __name__ == "__main__":
    run("two_tabs_integration", journey, sizes=("phone",))
