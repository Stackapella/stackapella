"""An account deleted while the device's songs are still changing hands, against the real server
(API=http://127.0.0.1:8000 FLOW_SERVER=.../server tool/flows.sh account_gone_integration). Another tab holds the songs' line, as one that's
slow or frozen does, so the deletion waits.

1. The dialog stays busy to the end and says what it's doing, and a second Delete does nothing. What never went up is no one's again before the
   wait is over: that tab is closed in the middle of it, and the song goes into the next account that signs in, with its sound.
2. Someone else signs in in another tab during the wait: the tab the account was deleted in has them, signed in, and says nothing of a deletion, on Home.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from accounts_integration import ACCOUNT, PASSWORD, delete_form, server, signed_in, t  # noqa: E402
from sync_integration import EXPECTED  # noqa: E402
from sync_two_devices_integration import DB, HAND, account, new_song, second_tab, song, synced  # noqa: E402

API = "(await import('/js/api.js')).api"
LOCK = "stackapella.moving"


def only_here(f, gone, other, title, hz):
    """`gone` made a song here that never went up, and it's put away while `other` is signed in. Signed out again."""
    signed_in(f, gone)
    f.wait(f"(async () => (await {DB}.get('meta', 'owner')) === {ACCOUNT}.account.me.id)()", timeout=30, what="the device is theirs")  # a song made before goes out and comes back with the rest
    f.run(HAND + "window.__net.off = true;")
    project, part = new_song(f, title, hz)
    was = song(f, project)
    assert was["parts"][part]["sound"], "sung"
    f.run("window.__net.off = false;")
    f.run(f"await {ACCOUNT}.signOut()")
    signed_in(f, other)
    f.wait(f"(async () => (await {DB}.keys('meta')).some((key) => String(key).startsWith('away:') && String(key).endsWith({json.dumps(project)})))()", timeout=20, what="put away")
    f.run(f"await {ACCOUNT}.signOut()")
    return was["parts"][part]["sound"]


def deletes(f, holder, gone, title):
    """Signed in again with the songs' line held in `holder`, `gone` deletes the account: as far as the server's yes."""
    holder.run(f"void navigator.locks.request({LOCK!r}, () => new Promise((free) => (window.__free = free))); while (!window.__free) await new Promise((r) => setTimeout(r, 20));")
    signed_in(f, gone)
    f.go("/settings?api=real", "document.querySelector('#data')")
    f.run(HAND)
    delete_form(f, gone)
    assert f.js(f"(async () => !(await {DB}.all('projects')).some((p) => p.title === {json.dumps(title)} && !p.awayFor))()"), "the song isn't back yet"
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    for _ in range(100):
        if not server(f"return DB::table('users')->where('email', '{gone}')->count();"):
            return
    raise AssertionError("never deleted")


def busy(f):
    return f.js("(() => { const form = document.querySelector('[role=dialog] form'); return !!form && [...form.querySelectorAll('.btn-danger, .btn-secondary')].every((one) => one.disabled); })()")


def journey(f):
    f.expected_errors += [*EXPECTED, "Failed to fetch", "401 (Unauthorized) http://127.0.0.1", "409 (Conflict) http://127.0.0.1"]
    stamp = f"{f.size}-{int(time.time())}"
    one, two, other = (f"{name}-{stamp}@example.com" for name in ("gone", "gone-too", "other"))
    for email in (one, two, other):
        account(email)
    holder = second_tab(f)
    holder.go("/", "document.querySelector('#app header')")

    title = f"Only here {stamp}"
    sound = only_here(f, one, other, title, 262)
    tab = second_tab(f)
    deletes(tab, holder, one, title)
    assert busy(tab), "the dialog is still at it"
    tab.wait("document.querySelector('[data-deleting]').textContent.trim()", timeout=5, what="it says what it's doing")
    assert tab.js("document.querySelector('[data-deleting]').textContent.trim()") == t(tab, "settings.delete.working")
    tab.shot("deleting")
    tab.run("document.querySelector('[role=dialog] form').requestSubmit()")
    assert tab.js("window.__net.sent.filter((one) => one === 'DELETE /api/account').length") == 1 and busy(tab), "a second Delete"
    free = f"(async () => (await {DB}.all('projects')).some((p) => p.title === {json.dumps(title)} && !p.awayFor && !p.accountId))()"
    tab.wait(free, timeout=3, what="no one's again, before the wait is over")
    assert busy(tab), "it was over by then: nothing was seen"
    tab.chrome.send("Page.close")
    holder.run("window.__free()")
    signed_in(f, other)
    synced(f, "the song goes up")
    project = f.js(f"(async () => (await {DB}.all('projects')).find((p) => p.title === {json.dumps(title)})?.id)()")
    now = song(f, project)
    assert [p["sound"] for p in now["parts"].values()] == [sound], "with its sound"
    assert server(f"return DB::table('projects')->join('users', 'users.id', '=', 'projects.user_id')->where('projects.title', '{title}')->pluck('users.email');") == [other], "in the next one's account"
    f.run(f"await {ACCOUNT}.signOut()")
    print("     1 closed in the middle of it: the song is in the next account, with its sound")

    title = f"Only here too {stamp}"
    only_here(f, two, other, title, 330)
    deletes(f, holder, two, title)
    assert busy(f), "the dialog is still at it"
    holder.run(f"""{ACCOUNT}.signedIn((await {API}.auth.signin({{ email: {json.dumps(other)}, password: {json.dumps(PASSWORD)}, remember: true }})).data, 'password');""")
    assert busy(f), "it was over by then: nothing was seen"
    f.wait("!document.querySelector('[role=dialog] form')", timeout=20, what="over")
    f.wait(f"{ACCOUNT}.account.me?.email === {json.dumps(other)}", timeout=10, what="whoever signed in meanwhile")
    assert t(f, "settings.delete.done") not in f.js("document.body.innerText"), "told that the account was deleted"
    assert holder.js(f"{ACCOUNT}.lastHere() === {ACCOUNT}.account.me.id"), "forgotten by the other tab"
    holder.run("window.__free()")
    f.wait("location.pathname === '/' && document.querySelector('#home-yours')", timeout=20, what="Home, as they see it")
    f.shot("someone-else")
    print("     2 someone else signed in meanwhile: they're who's here in both tabs")


if __name__ == "__main__":
    run("account_gone_integration", journey)
