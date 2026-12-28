"""An account deleted while the device's songs are still changing hands, against the real server
(API=http://127.0.0.1:8000 FLOW_SERVER=.../server tool/flows.sh account_gone_integration). Another tab holds the songs' line, as one that's
slow or frozen does, so the deletion waits.

1. The dialog stays busy to the end and says what it's doing, and a second Delete does nothing. What never went up is no one's again before the
   wait is over: that tab is closed in the middle of it. Opened again before the server has answered, the app takes them for signed in still, and the song
   doesn't go back to them: it goes into the next account that signs in, with its sound.
2. Someone else signs in in another tab during the wait: the tab the account was deleted in has them, signed in, and says nothing of a deletion, on Home.
   What never went up is theirs from then on, also as they sign out again at once: never whoever's signs in after them.
3. A song that was all saved is still here with its sound once the account is deleted. Someone else signs in: it's nowhere to be seen, and Storage says
   how many there are. Signed out, it's back, and it's deleted there.
4. A song that's all in the account and not on the device (someone else was here in between) comes down before the account is deleted. While its sound can't,
   the dialog names it and the account is still there, after Try again too. Once it can, nothing is deleted while it's on its way, and then the song is here,
   whole, with the account gone.
5. An account deleted on another device: here it's only a session that ended. Someone else signs in: the song that was all saved is put away, whole, and
   Storage says there's one; signed out by the person themselves instead (step 4), it leaves the device as before.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from accounts_integration import ACCOUNT, PASSWORD, delete_form, server, signed_in, t  # noqa: E402
from sync_integration import EXPECTED  # noqa: E402
from sync_two_devices_integration import CLOUD, DB, HAND, account, new_song, second_tab, song, synced  # noqa: E402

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
    f.expected_errors += [*EXPECTED, "Failed to fetch", "401 (Unauthorized) http://127.0.0.1", "409 (Conflict) http://127.0.0.1", "ERR_BLOCKED_BY_CLIENT", "/private-media/"]
    stamp = f"{f.size}-{int(time.time())}"
    one, two, three, four, five, other = (f"{name}-{stamp}@example.com" for name in ("gone", "gone-too", "gone-saved", "gone-away", "gone-there", "other"))
    for email in (one, two, three, four, five, other):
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
    # Opened again before the server has said that she isn't signed in any more: the browser still has her as who was here last.
    f.chrome.send("Network.enable")
    f.chrome.send("Network.setBlockedURLs", {"urls": ["*/api/account"]})
    f.go("/", "document.querySelector('#app header')")
    f.wait(f"(async () => {ACCOUNT}.account.me?.email === {json.dumps(one)} && (await {DB}.get('meta', 'owner')) === {ACCOUNT}.account.me.id && !(await {DB}.get('meta', 'moving')))()", timeout=30, what="opened as whoever was here last")
    f.run(f"await {CLOUD}.movedInNow()")
    assert f.js(free), "the deleted account's again"
    f.chrome.send("Network.setBlockedURLs", {"urls": []})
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
    f.wait(f"(async () => {{ const me = {ACCOUNT}.account.me.id; return (await {DB}.all('projects')).some((p) => p.title === {json.dumps(title)} && p.accountId === me); }})()", timeout=5, what="theirs, with the songs' line still held")
    holder.run("window.__free()")
    f.wait("location.pathname === '/' && document.querySelector('#home-yours')", timeout=20, what="Home, as they see it")
    f.shot("someone-else")
    f.wait(f"(async () => (await {DB}.get('meta', 'owner')) === {ACCOUNT}.account.me.id)()", timeout=20, what="the device is theirs")
    print("     2 someone else signed in meanwhile: they're who's here in both tabs")

    f.run(f"await {ACCOUNT}.signOut()")
    theirs, title = title, f"All saved {stamp}"
    signed_in(f, three)
    f.run(HAND)
    project, part = new_song(f, title, 294)
    synced(f, "all of it is saved")
    sound = song(f, project)["parts"][part]["sound"]
    assert server(f"return DB::table('projects')->where('title', '{title}')->count();"), "in the account"
    f.go("/settings?api=real", "document.querySelector('#data')")
    delete_form(f, three)
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait(f"!{ACCOUNT}.account.me && location.pathname === '/'", timeout=30, what="deleted")
    assert not server(f"return DB::table('projects')->where('title', '{title}')->count();"), "gone from the server with the account"

    def shows(when):
        seen = f"[...document.querySelectorAll('main li')].some((one) => one.innerText.includes({json.dumps(title)}))"
        f.go("/storage").wait(seen, timeout=20, what=f"the song is listed {when}")
        now = song(f, f.js(f"(async () => (await {DB}.all('projects')).find((p) => p.title === {json.dumps(title)} && !p.awayFor)?.id)()"))
        assert [one["sound"] for one in now["parts"].values()] == [sound], f"with its sound {when}"

    shows("once the account is deleted")
    signed_in(f, other)
    f.go("/storage").wait("document.querySelector('[data-songs-deleted]')", timeout=20, what="how many deleted accounts' songs are here")
    assert f.js("document.querySelector('[data-songs-deleted]').textContent.trim()") == t(f, "cloud.storage.fromDeleted", {"count": 1})
    assert title not in f.js("document.body.innerText") and not f.js("!!document.querySelector('[data-songs-away]')"), "nothing else of it"
    f.shot("deleted-accounts-song")
    assert not server(f"return DB::table('projects')->where('title', '{title}')->count();"), "never in the next account"
    synced(f, "their own")
    assert server(f"return DB::table('projects')->join('users', 'users.id', '=', 'projects.user_id')->where('projects.title', '{theirs}')->pluck('users.email');") == [other], "step 2's song is in the account of whoever signed in next, and in no other"
    f.run(f"await {ACCOUNT}.signOut()")
    f.wait(f"(async () => (await {DB}.all('projects')).some((p) => p.title === {json.dumps(title)} && !p.awayFor))()", timeout=20, what="back as they sign out")
    shows("with no one signed in")
    f.run(f"const row = [...document.querySelectorAll('main li')].find((one) => one.innerText.includes({json.dumps(title)})); row.querySelector('button').click();")
    f.wait(f"[...document.querySelectorAll('main li button')].some((one) => one.textContent.trim() === {json.dumps(t(f, 'confirm.deleteProject.action'))})", what="its Delete").click_t("confirm.deleteProject.action")
    f.wait("document.querySelector('[role=dialog] .btn-danger')", what="asked first").run("document.querySelector('[role=dialog] .btn-danger').click()")
    f.wait(f"(async () => !(await {DB}.all('projects')).some((p) => p.title === {json.dumps(title)}) && !(await {DB}.get('parts', {json.dumps(part)})) && !(await {DB}.get('audio', {json.dumps(part)})))()", timeout=20, what="deleted, with its sound")
    print("     3 a saved song outlives its account here: hidden from the next one, back when no one is signed in, and deleted there")

    title = f"Not here {stamp}"
    signed_in(f, four)
    f.run(HAND)
    project, part = new_song(f, title, 349)
    synced(f, "all of it is saved")
    sound = song(f, project)["parts"][part]["sound"]
    assert sound, "sung"
    f.run(f"await {ACCOUNT}.signOut()")
    signed_in(f, other)
    f.wait(f"(async () => !(await {DB}.get('projects', {json.dumps(project)})) && (await {DB}.get('meta', 'owner')) === {ACCOUNT}.account.me.id)()", timeout=20, what="it left the device, safe in its account")
    f.run(f"await {ACCOUNT}.signOut()")
    f.chrome.send("Network.enable")  # without it Chrome takes the list and blocks nothing
    f.chrome.send("Network.setBlockedURLs", {"urls": ["*/private-media/*"]})
    signed_in(f, four)
    f.go("/settings?api=real", "document.querySelector('#data')")
    f.run(HAND)
    delete_form(f, four)
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    named = f"document.querySelector('[data-delete-left]')?.textContent.includes({json.dumps(title)}) && !document.querySelector('[role=dialog] .btn-danger').disabled"
    f.wait(named, timeout=90, what="named: its sound can't come down")
    assert t(f, "settings.delete.left", {"count": 1}) in f.js("document.querySelector('[data-delete-left]').textContent"), "what becomes of it"
    f.shot("not-all-here")
    there = f"return DB::table('users')->where('email', '{four}')->count();"
    assert server(there) == 1, "deleted all the same"
    f.run("document.querySelector('[data-delete-left] button').click()")
    f.wait(f"!({named})", timeout=10, what="tried again")
    f.wait(named, timeout=90, what="named again: it still can't")
    f.run("[...document.querySelectorAll('[role=dialog] .btn-secondary')].at(-1).click()")
    f.wait("!document.querySelector('[role=dialog]')", what="called off")
    f.run("window.__net.holdTake = true; window.__net.held = 0;")
    f.chrome.send("Network.setBlockedURLs", {"urls": []})
    delete_form(f, four)
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait("window.__net.held > 0", timeout=60, what="the sound on its way")
    f.wait(f"document.querySelector('[data-deleting]').textContent.trim() === {json.dumps(t(f, 'settings.delete.bringing'))}", timeout=10, what="it says what it's doing")
    f.shot("bringing")
    time.sleep(5)
    assert server(there) == 1 and not f.js("window.__net.sent.includes('DELETE /api/account')"), "deleted while the sound was on its way"
    f.run("window.__net.holdTake = false;")
    f.wait(f"!{ACCOUNT}.account.me && location.pathname === '/'", timeout=60, what="deleted")
    assert not server(f"return DB::table('users')->where('email', '{four}')->count();"), "the account is gone"
    shows("once its account is deleted")
    print("     4 a song that wasn't on the device is named, comes down, and outlives its account")

    title = f"Deleted there {stamp}"
    signed_in(f, five)
    f.run(HAND)
    project, part = new_song(f, title, 392)
    synced(f, "all of it is saved")
    sound = song(f, project)["parts"][part]["sound"]
    assert sound, "sung"
    who = f.js(f"{ACCOUNT}.account.me.id")
    server(f"app(App\\Actions\\Users\\DeleteAccount::class)->handle(App\\Models\\User::where('email', '{five}')->firstOrFail(), null); return true;")
    f.go("/", "document.querySelector('#app header')")
    f.wait(f"{ACCOUNT}.account.loaded && !{ACCOUNT}.account.me", timeout=20, what="signed out, and no more than that")
    signed_in(f, other)
    f.wait(f"(async () => (await {DB}.get('meta', 'owner')) === {ACCOUNT}.account.me.id)()", timeout=30, what="the device is theirs")
    synced(f, "their own")
    assert not f.js(f"(async () => !!(await {DB}.get('projects', {json.dumps(project)})))()"), "in the next one's lists"
    kept = f.js(f"(async () => {{ const row = await {DB}.get('meta', 'away:' + {json.dumps(who)} + ':' + {json.dumps(project)}); const at = (await {DB}.keys('meta')).find((key) => String(key).startsWith('awaySound:' + {json.dumps(who)} + ':' + {json.dumps(project)})); const held = at && (await {DB}.get('meta', at)).sound; return {{ title: row?.project.title, parts: row?.parts.length, sound: held ? held.length : 0 }}; }})()")
    assert kept["title"] == title and kept["parts"] == 1 and kept["sound"] > 0, f"put away, whole: {kept}"
    f.go("/storage").wait("document.querySelector('[data-songs-away]')", timeout=20, what="how many of another account's are here")
    assert f.js("document.querySelector('[data-songs-away]').textContent.trim()") == t(f, "cloud.storage.away", {"count": 1})
    f.shot("another-accounts-song")
    print("     5 deleted on another device: the song that was all saved is put away here, whole")


if __name__ == "__main__":
    run("account_gone_integration", journey)
