"""Two devices at once on one account, against the real server and its queue worker
(API=http://127.0.0.1:8000 FLOW_SERVER=.../server tool/flows.sh sync_two_devices_integration): what the
fake account of tests/sync.test.js can't show, since only a browser has real transactions.

A. The same part sung on both while the first one's take comes down: once Keep mine, once Use theirs. The
   same take, version and sound on both after, and nothing left to do.
B. A song deleted on one while the other, offline, has a new take and a new part in it: both reach the
   account and both devices show the song; the same once it's gone from Recently deleted too. Then a
   delete whose answer is held, Undo, and the answer let go: not in Recently deleted.
C. Use theirs for a title while a take waits in the song: the take stays, and goes up.
D. Another account signs in on the device while a take of the first one's comes down: nothing of hers is
   written after that.
E. A song deleted on the phone while the Mac has a take in it that the account can't make anything of: it stays
   deleted, also once the Mac opens the app again, and the Mac keeps the take.
F. A backup restored under another account, and the song renamed: it's there, and goes up as that account's own.
G. Two tabs of one browser: the first one's run is held with a new song and a new take, another account signs in
   in the second, and the run goes on. The other account has none of it, and all of its own songs come down. Asked
   for from the first tab, Delete account is refused; then that tab too knows who is signed in.
H. A backup of a device that had its take from the account, put back into the same account: in step, and later
   changes from the other device come.
I. While the other account is there, the first one's two songs aren't in the library, a search, Storage or a
   backup, nor at their own address. Signed in again, they're back, with the takes, and go up.
Then three quiet minutes (QUIET seconds): no device sends or changes anything.
"""
import copy
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import Flow, run  # noqa: E402
from cdp import WebSocket  # noqa: E402
from accounts_integration import LOG, PASSWORD, sign_in, t  # noqa: E402
from sync_integration import CLOUD, DB, EXPECTED, PROJECTS  # noqa: E402

SERVER = LOG.parents[2]
QUIET = int(os.environ.get("QUIET", "180"))
ACCOUNT = "(await import('/js/stores/account.js'))"

# The page's own requests, with a hand on them: no connection, uploads that don't get through, an answer held back.
HAND = """
if (!window.__net) {
    const net = (window.__net = { off: false, noUpload: false, holdTake: false, holdDelete: false, holdSave: false, held: 0, sent: [], no: [], wrong: 0 });
    const real = window.fetch.bind(window);
    const until = async (key) => { net.held++; while (net[key]) await new Promise((r) => setTimeout(r, 40)); };
    window.fetch = async (what, init = {}) => {
        const url = String(what?.url ?? what);
        const method = (init.method ?? what?.method ?? 'GET').toUpperCase();
        if (net.off) throw new TypeError('Failed to fetch');
        if (method !== 'GET') net.sent.push(`${method} ${new URL(url, location.href).pathname}`);
        if (net.holdSave && method === 'PUT' && url.includes('/api/projects/')) await until('holdSave'); // made, not sent
        const answer = await real(what, init);
        if (answer.status === 422) net.wrong++;
        if (answer.status === 409) net.no.push((await answer.clone().json()).code);
        if (net.holdTake && method === 'GET' && url.includes('private-media')) await until('holdTake');
        if (net.holdDelete && method === 'DELETE' && url.includes('/projects/')) await until('holdDelete');
        return answer;
    };
    // A take's file goes up by XMLHttpRequest (js/silence.js, sendFile): the same hand on it.
    const { open, send } = XMLHttpRequest.prototype;
    XMLHttpRequest.prototype.open = function (method, url, ...more) {
        this.goes = [method.toUpperCase(), new URL(url, location.href).pathname];
        return open.call(this, method, url, ...more);
    };
    XMLHttpRequest.prototype.send = function (body) {
        const [method, path] = this.goes;
        if (net.off || (net.noUpload && method === 'PUT' && path.includes('/upload/'))) return void setTimeout(() => this.onerror?.(new ProgressEvent('error')));
        if (method !== 'GET') net.sent.push(`${method} ${path}`);
        return send.call(this, body);
    };
}
"""


def account(email):
    make = f'$u = App\\Models\\User::factory()->create(["email" => "{email}", "password" => bcrypt("{PASSWORD}"), "birth_month" => 5, "birth_year" => 1990]); echo $u->id;'
    subprocess.run(["php", "artisan", "tinker", "--execute", make], cwd=SERVER, check=True, capture_output=True)


def signed_in(f, email):
    sign_in(f, email, PASSWORD)
    f.wait(f"{ACCOUNT}.account.me?.email === {json.dumps(email)}", timeout=30, what="signed in")
    f.wait("!location.pathname.startsWith('/signin')", timeout=20, what="past the sign-in page")
    f.run(HAND)
    synced(f, "the first sync")


def net(f, **what):
    f.run(f"Object.assign(window.__net, {json.dumps(what)});")


def synced(f, what):
    """Runs the sync until nothing waits, and nothing is to be looked at again (a take still being made ready is), on a device that's theirs by now, with
    every recording's sound in its place. While the last one's songs leave, what's made here leaves the lists for a moment too, with what waits of it, and
    its sound comes back after its row: read then, it's all saved, and not all there (2026-12-28)."""
    end = time.time() + 90
    while True:
        f.run(f"await {CLOUD}.syncNow()")
        left = f.js(f"(async () => ({{ out: (await {DB}.all('outbox')).map((e) => e.key), again: (await {DB}.get('meta', 'recheck')) ?? [], theirs: (await {DB}.get('meta', 'owner')) === {ACCOUNT}.account.me?.id, silent: (await Promise.all((await {DB}.all('parts')).filter((p) => p.frames > 0 && p.takeId).map(async (p) => ((await {DB}.get('audio', p.id)) ? null : p.id)))).filter(Boolean) }}))()")
        if left["theirs"] and not left["out"] and not left["again"] and not left["silent"]:
            return
        assert time.time() < end, f"{what}: {left}"
        time.sleep(1)


def new_song(f, title, hz):
    return f.js(f"""(async () => {{
        const project = await {PROJECTS}.createProject({{ title: {json.dumps(title)}, bpm: 90 }});
        return [project.id, await {sing_js(hz, 'crypto.randomUUID()', 'project.id')}];
    }})()""")


def sing_js(hz, part, project, level=0.3):
    """A second of a tone as a part's take, saved as the app saves one."""
    return f"""(async (id, projectId) => {{
        const samples = new Float32Array(48000).map((_, i) => {level} * Math.sin((2 * Math.PI * {hz} * i) / 48000));
        const had = await {DB}.get('parts', id);
        const saved = await {PROJECTS}.savePart({{ ...(had ?? {{ id, projectId, name: 'Lead', color: '#f2a06b', order: 0, volume: 1, pan: 0, muted: false, solo: false, createdAt: Date.now() }}),
            offsetSeconds: 0, nudgeSeconds: 0, sampleRate: 48000, frames: samples.length, framesPerPeak: 512, peaks: null }}, samples);
        if (!saved) throw new Error('The take was not saved');
        return id;
    }})({part}, {project})"""


def sing(f, hz, part, project, level=0.3):
    return f.js(sing_js(hz, json.dumps(part) if part else "crypto.randomUUID()", json.dumps(project), level))


class Sound(list):
    """A take's samples, 16-bit. Two are alike when no sample is more than one step off: a take is rounded once more on its way through the WAV."""

    def __eq__(self, other):
        return isinstance(other, Sound) and len(self) == len(other) and self.off(other) <= 1

    def __ne__(self, other):
        return not self == other

    def off(self, other):
        return max((abs(a - b) for a, b in zip(self, other)), default=0)

    def __repr__(self):
        return f"{len(self)} samples, {self[1000:1004]}"


def song(f, project):
    """What a device has of a song: its title, and each part's take, version and sound."""
    found = f.js(f"""(async () => {{
        const project = await {DB}.get('projects', {json.dumps(project)});
        const parts = await {DB}.allBy('parts', 'projectId', {json.dumps(project)});
        const sound = async (id) => {{ const s = await {DB}.get('audio', id); return s ? [...(s instanceof Int16Array ? s : {DB}.toInt16(s))] : null; }};
        return project && {{ title: project.title, version: project.version, parts: Object.fromEntries(await Promise.all(parts.map(async (p) => [p.id, {{ take: p.takeId, synced: p.syncedTakeId, version: p.version, sound: await sound(p.id), kept: (p.keptTakes ?? []).length }}]))) }};
    }})()""")
    for part in (found or {"parts": {}})["parts"].values():
        part["sound"] = Sound(part["sound"] or [])
    return found


def same(phone, mac, project, what):
    a, b = song(phone, project), song(mac, project)
    for s in (a, b):
        for p in (s or {"parts": {}})["parts"].values():
            p.pop("kept")
    assert a and b, f"{what}: the phone {a}, the Mac {b}"
    off = {part: p["sound"].off(b["parts"][part]["sound"]) for part, p in a["parts"].items() if part in b["parts"]}
    assert a == b, f"{what}: the phone {a}, the Mac {b}, the sounds {off} steps apart"
    assert all(p["sound"] and p["take"] == p["synced"] for p in a["parts"].values()), f"{what}: {a}"
    print(f"     {what}: the sounds at most {max(off.values(), default=0)} of 32768 apart")
    return a


def ask(f, answer):
    f.wait(f"{CLOUD}.cloud.conflicts.length === 1", timeout=30, what="asked which to keep")
    f.click_t(f"cloud.conflict.{answer}")
    f.wait(f"!{CLOUD}.cloud.conflicts.length", timeout=30, what=f"answered: {answer}")


def binned(f):
    return f.js("(async () => JSON.stringify((await (await import('/js/api.js')).api.bin.list()).data))()")


def both_sung(phone, mac):
    songs = []
    for n, answer in enumerate(("mine", "theirs")):
        project, part = new_song(phone, f"Both sang, {answer}", 220)
        synced(phone, "a new song")
        synced(mac, "a new song on the Mac")
        sing(phone, 247 + n, part, project)
        synced(phone, "the phone's new take")
        theirs = song(phone, project)["parts"][part]
        net(mac, holdTake=True, held=0)
        mac.run(f"window.__sync = {CLOUD}.syncNow();")
        mac.wait("window.__net.held > 0", timeout=60, what="the phone's take on its way down")
        sing(mac, 330 + n, part, project)
        mine = song(mac, project)["parts"][part]
        net(mac, holdTake=False)
        mac.run("await window.__sync;")
        now = song(mac, project)["parts"][part]
        assert now["sound"] == mine["sound"] and now["take"] == mine["take"], f"the Mac's new take was written over: {now}"
        mac.run(f"void {CLOUD}.syncNow();")
        mac.shot(f"a-{answer}") if n == 0 else None
        ask(mac, answer)
        synced(mac, "answered")
        synced(phone, "the answer on the phone")
        synced(mac, "the Mac once more")
        end = same(phone, mac, project, f"both sang, {answer}")["parts"][part]
        wants = mine if answer == "mine" else theirs
        assert end["sound"] == wants["sound"] and end["take"] == wants["take"], f"{answer}: {end}, not {wants}"
        print(f"     A {answer}: the same take, version and sound on both")
        songs.append(project)
    return songs


def deleted_elsewhere(phone, mac):
    songs = []
    for purged in (False, True):
        project, part = new_song(phone, "Deleted for good" if purged else "Deleted", 262)
        synced(phone, "a new song")
        synced(mac, "a new song on the Mac")
        net(mac, off=True)
        sing(mac, 392, part, project)
        extra = sing(mac, 440, None, project)
        had = song(mac, project)["parts"]
        phone.run(f"await {PROJECTS}.deleteProject({json.dumps(project)});")
        synced(phone, "the delete")
        assert project in binned(phone), "in Recently deleted"
        if purged:
            phone.run(f"await (await import('/js/api.js')).api.bin.purge('project', {json.dumps(project)});")
        net(mac, off=False)
        synced(mac, "back online")
        synced(phone, "the song on the phone again")
        found = mac.js(f"(async () => (await {DB}.all('projects')).filter((p) => p.title === {json.dumps('Deleted for good' if purged else 'Deleted')}).map((p) => p.id))()")
        assert len(found) == 1 and (found[0] != project) == purged, f"the song on the Mac: {found}, it was {project}"
        end = same(phone, mac, found[0], f"deleted elsewhere (for good: {purged})")
        sounds = [p["sound"] for p in end["parts"].values()]
        assert len(sounds) == 2 and all(had[one]["sound"] in sounds for one in (part, extra)), f"its takes: {end}"
        assert found[0] not in binned(phone), "still in Recently deleted"
        print(f"     B deleted elsewhere, for good {purged}: both takes reached the account and both devices")
        songs.append(found[0])
    # A delete under way, and Undo before its answer is here.
    project, part = new_song(phone, "Undone", 294)
    synced(phone, "a new song")
    synced(mac, "a new song on the Mac")
    before = song(phone, project)
    net(phone, holdDelete=True, held=0)
    phone.run(f"window.__undo = await {PROJECTS}.deleteProject({json.dumps(project)}); window.__sync = {CLOUD}.syncNow();")
    phone.wait("window.__net.held > 0", timeout=30, what="the delete answered, not heard")
    assert project in binned(mac), "the account has deleted it by now"
    phone.run("await window.__undo();")
    net(phone, holdDelete=False)
    phone.run("await window.__sync;")
    synced(phone, "undone")
    synced(mac, "undone, on the Mac")
    assert project not in binned(phone), "in Recently deleted after Undo"
    assert same(phone, mac, project, "undone")["parts"][part]["sound"] == before["parts"][part]["sound"], "its take"
    print("     B undone while the delete was under way: not in Recently deleted, on both devices")
    return [*songs, project]


def title_theirs(phone, mac):
    project, part = new_song(phone, "Title", 349)
    synced(phone, "a new song")
    synced(mac, "a new song on the Mac")
    rename = "const p = await DB.get('projects', ID); await STORE.saveProject({ ...p, title: TITLE });".replace("DB", DB).replace("STORE", PROJECTS).replace("ID", json.dumps(project))
    phone.run(rename.replace("TITLE", "'Title of the phone'"))
    synced(phone, "the phone's title")
    net(mac, noUpload=True)
    mac.run(rename.replace("TITLE", "'Title of the Mac'"))
    sing(mac, 523, part, project)
    mine = song(mac, project)["parts"][part]
    mac.run(f"await {CLOUD}.syncNow()")
    ask(mac, "theirs")
    assert f'project:{project}' not in mac.js(f"(async () => (await {DB}.all('outbox')).map((e) => e.key))()"), "the title is still on its way up"
    assert mac.js(f"(async () => (await {DB}.all('outbox')).length)()") == 1, "the take isn't waiting any more, so there's nothing to see here"
    now = song(mac, project)
    assert now["title"] == "Title of the phone" and now["parts"][part]["take"] == mine["take"] and now["parts"][part]["sound"] == mine["sound"] and now["parts"][part]["synced"] != mine["take"], f"after Use theirs: {now}"
    net(mac, noUpload=False)
    synced(mac, "the take after it")
    synced(phone, "the take on the phone")
    end = same(phone, mac, project, "a title settled")
    assert end["title"] == "Title of the phone" and end["parts"][part]["sound"] == mine["sound"], f"{end}"
    print("     C a title with Use theirs: the take waiting stayed, and went up")
    return [project]


def quiet(phone, mac, songs):
    before = [(song(phone, s), song(mac, s)) for s in songs]
    for f in (phone, mac):
        f.run("window.__net.sent.length = 0;")
    end = time.time() + QUIET
    while time.time() < end:
        time.sleep(min(15, max(0.1, end - time.time())))
        for f, who in ((phone, "phone"), (mac, "Mac")):
            f.run(f"await {CLOUD}.syncNow()")
            left = f.js(f"(async () => ({{ sent: window.__net.sent.filter((s) => /projects|parts|takes/.test(s)), out: (await {DB}.all('outbox')).length, again: ((await {DB}.get('meta', 'recheck')) ?? []).length, asked: {CLOUD}.cloud.conflicts.length }}))()")
            assert left == {"sent": [], "out": 0, "again": 0, "asked": 0}, f"the {who} isn't quiet: {left}"
    assert before == [(song(phone, s), song(mac, s)) for s in songs], "something changed by itself"
    print(f"     quiet for {QUIET} seconds")


def another_account(phone, mac, other):
    project, part = new_song(phone, "Hers", 587)
    synced(phone, "a new song")
    net(mac, holdTake=True, held=0)
    mac.run(f"window.__sync = {CLOUD}.syncNow();")
    mac.wait("window.__net.held > 0", timeout=60, what="her take on its way down")
    mac.run(f"""const {{ signOut, signedIn }} = {ACCOUNT}; const {{ api }} = await import('/js/api.js');
        await signOut(); const {{ data }} = await api.auth.signin({{ email: {json.dumps(other)}, password: {json.dumps(PASSWORD)} }}); signedIn(data?.user ?? data);""")
    mac.wait(f"{ACCOUNT}.account.me?.email === {json.dumps(other)}", timeout=20, what="the other account signed in")
    mac.wait(f"(await {DB}.get('meta', 'owner')) === {ACCOUNT}.account.me.id", timeout=20, what="the device is theirs")
    mac.run("window.__net.sent.length = 0;")
    net(mac, holdTake=False)
    mac.run("await window.__sync;")
    synced(mac, "the other account")
    left = mac.js(f"(async () => ({{ songs: (await {DB}.all('projects')).map((p) => p.title), parts: (await {DB}.all('parts')).length, sent: window.__net.sent.filter((s) => /projects|parts|takes/.test(s)) }}))()")
    assert left == {"songs": [], "parts": 0, "sent": []}, f"hers on the other's device: {left}"
    theirs = mac.js("(async () => (await (await import('/js/api.js')).api.sync.pull({})).data.projects.length)()")
    assert theirs == 0, f"{theirs} of her songs in the other account"
    assert song(phone, project)["parts"][part]["sound"], "hers is hers"
    print("     D another account while a take came down: nothing of the first one's written or sent")


def refused_and_deleted(phone, mac):
    project, part = new_song(phone, "Refused", 311)
    synced(phone, "a new song")
    synced(mac, "a new song on the Mac")
    net(mac, off=True)
    sing(mac, 415, part, project)
    # As js/sync.js notes a take the account couldn't make anything of; that it does is tests/sync.test.js's.
    mac.run(f"const p = await {DB}.get('parts', {json.dumps(part)}); await {DB}.put('parts', {{ ...p, takeRefused: {{ id: p.takeId, why: 'processing_error' }} }});")
    mine = song(mac, project)["parts"][part]
    phone.run(f"await {PROJECTS}.deleteProject({json.dumps(project)});")
    synced(phone, "the delete")
    net(mac, off=False)
    synced(mac, "back online")
    mac.go("/")
    mac.run(HAND)
    synced(mac, "the app opened again")
    synced(phone, "the phone after it")
    assert project in binned(phone) and song(phone, project) is None, "a take that can't go up brought its song back"
    now = song(mac, project)
    assert now and now["parts"][part]["sound"] == mine["sound"], f"the take on the Mac: {now}"
    print("     E deleted on the phone, a refused take in it on the Mac: it stays deleted, and the Mac keeps the take")
    return project, part, mine["sound"]


def backup(f):
    return f.js("(async () => { const b = new Uint8Array(await (await (await import('/js/backup.js')).makeBackup()).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); })()")


def back_into_the_account(phone, mac):
    project, part = new_song(phone, "Back into the account", 311)
    sing(phone, 311, part, project, level=0.9)  # loud: on its way down it's rounded to other samples than went up
    synced(phone, "a loud song")
    synced(mac, "a loud song on the Mac")
    was = same(phone, mac, project, "a loud take")["parts"][part]
    file = backup(mac)
    mac.run(f"""const db = {DB}; await db.remove('projects', {json.dumps(project)}); await db.remove('parts', {json.dumps(part)}); await db.remove('audio', {json.dumps(part)});
        const {{ readBackup, restoreBackup }} = await import('/js/backup.js');
        const file = await readBackup(Uint8Array.from(atob({json.dumps(file)}), (c) => c.charCodeAt(0)));
        file.index.records.projects = file.index.records.projects.filter((p) => p.id === {json.dumps(project)});
        await restoreBackup(file);
        await {PROJECTS}.saveProject(await db.get('projects', {json.dumps(project)}));
        await {PROJECTS}.savePart(await db.get('parts', {json.dumps(part)}));""")
    mac.go("/")
    mac.run(HAND)
    synced(mac, "put back")
    assert mac.js("window.__net.wrong") == 1, "the account took it as the same sound: nothing tried"
    synced(phone, "the song put back, on the phone")
    now = same(phone, mac, project, "put back from a backup")["parts"][part]
    assert now["take"] == was["take"], f"another take: {was['take']}, {now['take']}"
    phone.run(f"await {PROJECTS}.saveProject({{ ...(await {DB}.get('projects', {json.dumps(project)})), title: 'Later' }})")
    synced(phone, "a later change")
    synced(mac, "a later change on the Mac")
    assert song(mac, project)["title"] == "Later", "the other device's change never came"
    print("     H a backup put back into the same account: in step, its take the one that was there, and a later change came")


def from_a_backup(phone, mac):
    project, part = new_song(phone, "From a backup", 466)
    synced(phone, "a new song")
    was = song(phone, project)["parts"][part]
    file = backup(phone)
    before = mac.js(f"(async () => (await {DB}.all('projects')).length)()")
    assert before == 0, f"{before} songs on the Mac before"
    mac.run(f"""const {{ readBackup, restoreBackup }} = await import('/js/backup.js');
        const file = await readBackup(Uint8Array.from(atob({json.dumps(file)}), (c) => c.charCodeAt(0)));
        file.index.records.projects = file.index.records.projects.filter((p) => p.id === {json.dumps(project)}); // the others are more takes than an hour allows
        await restoreBackup(file);
        await {PROJECTS}.saveProject({{ ...(await {DB}.get('projects', {json.dumps(project)})), title: 'Renamed' }});""")
    mac.go("/")
    mac.run(HAND)
    synced(mac, "restored")
    found = mac.js(f"(async () => (await {DB}.all('projects')).filter((p) => p.title === 'Renamed').map((p) => p.id))()")
    assert len(found) == 1 and found[0] != project, f"the renamed song: {found}"
    now = list(song(mac, found[0])["parts"].values())
    assert len(now) == 1 and now[0]["sound"] == was["sound"] and now[0]["take"] == now[0]["synced"], f"its take: {now}"
    theirs = mac.js("(async () => (await (await import('/js/api.js')).api.sync.pull({})).data.projects.filter((p) => !p.binnedAt).map((p) => p.id))()")
    assert found[0] in theirs and project not in theirs, f"on the account: {theirs}"
    assert song(phone, project)["parts"][part]["sound"] == was["sound"], "the phone's is the phone's"
    print("     F restored from a backup under another account and renamed: there, and that account's own")


def second_tab(f):
    """Another tab of the same browser, as a flow of its own."""
    port = (Path(f.chrome.profile) / "DevToolsActivePort").read_text().split()[0]
    page = json.load(urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{port}/json/new?about:blank", method="PUT"), timeout=10))
    tab = copy.copy(f)
    tab.chrome = chrome = copy.copy(f.chrome)
    chrome.ws, chrome.next_id, chrome.replies, chrome.errors, chrome.warnings = WebSocket(page["webSocketDebuggerUrl"]), 0, {}, [], []
    if chrome.cdn:
        chrome.send("Fetch.enable", {"patterns": [{"urlPattern": "https://cdn.jsdelivr.net/*", "requestStage": "Request"}]})
    for domain in ("Runtime", "Page", "Log"):
        chrome.send(f"{domain}.enable")
    tab.as_person()
    return tab


def unseen(tab, titles, *songs):
    """Nothing of `songs` ("Hers, ...") anywhere the one signed in could come by it. `titles`: their own, of which Home shows the latest few."""
    own = f"{json.dumps(titles)}.some((title) => document.body.innerText.includes(title))"
    for path in ("/", "/storage"):
        tab.go(path)
        tab.wait(own, timeout=30, what="their own songs")
        assert "Hers," not in tab.js("document.body.innerText"), f"at {path}"
        if path == "/storage":
            tab.wait("document.querySelector('[data-songs-away]')", what="how many of someone else's are here")
            assert tab.js("document.querySelector('[data-songs-away]').textContent.trim()") == t(tab, "cloud.storage.away", {"count": len(songs)}), "how many"
        tab.shot(f"i-{path[1:] or 'home'}")
    tab.go("/").wait(own, timeout=30, what="their own songs")
    if tab.js("!!document.querySelector('input[type=search]')"):
        tab.type("input[type=search]", "Hers")
        time.sleep(1)
        assert "Hers," not in tab.js("document.body.innerText"), "found by a search"
    for song_id in songs:
        tab.go(f"/p/{song_id}")
        tab.wait_text(t(tab, "studio.missing"), timeout=30)
    held = tab.js(f"(async () => {{ const {{ makeBackup, readBackup }} = await import('/js/backup.js'); const {{ index, audio }} = await readBackup(new Uint8Array(await (await makeBackup()).arrayBuffer())); return JSON.stringify([index.records.projects.map((p) => p.title), [...audio.keys()].length, index.records.parts.length]); }})()")
    assert "Hers," not in held, f"in a backup: {held}"


def two_tabs(phone, mac, email, hers, refused=None):
    """`mac` is signed in as someone else than the phone; the phone's account signs in in its second tab."""
    listed = "(async () => (await (await import('/js/api.js')).api.sync.pull({})).data.projects.map((p) => [p.id, p.version, p.binnedAt]).sort())()"
    before = phone.js(listed)
    old, part = new_song(mac, "Hers, old", 277)
    synced(mac, "a song of hers")
    mac.run("window.__net.no.length = 0;")
    net(mac, holdSave=True, held=0)
    sing(mac, 370, part, old)
    take = song(mac, old)["parts"][part]
    new, _ = new_song(mac, "Hers, new", 494)
    mac.run(f"void {CLOUD}.syncNow();")
    mac.wait("window.__net.held > 0", timeout=60, what="her new song on its way")
    tab = second_tab(mac)
    # Not in the app: opened there first, this tab would send her songs up itself while she's still signed in. She signs out herself, noted as the app does
    # (stores/account.js, signedOutHere): what's saved leaves the device.
    tab.chrome.goto(tab.base + "/js/api-mode.js")
    tab.run(f"""const {{ api }} = await import('/js/api.js');
        const {{ data }} = await api.account.show(); await api.auth.signout(); localStorage.setItem('stackapella.signedOutHere', data.id); await api.auth.signin({{ email: {json.dumps(email)}, password: {json.dumps(PASSWORD)} }});""")
    tab.go("/")
    tab.run(HAND)
    tab.wait(f"(await {DB}.get('meta', 'owner')) === {ACCOUNT}.account.me?.id && {ACCOUNT}.account.me.email === {json.dumps(email)}", timeout=30, what="the device is the other's")
    # Her tab doesn't know yet who is signed in: what it asks for is for her account, and never done to the other's.
    no = mac.js(f"(async () => {{ try {{ await (await import('/js/api.js')).api.account.delete({{ password: {json.dumps(PASSWORD)} }}); return 'deleted'; }} catch (error) {{ return `${{error.status}} ${{error.code}}`; }} }})()")
    assert no == "409 another_account", f"Delete account, from her tab: {no}"
    mac.wait(f"{ACCOUNT}.account.me?.email === {json.dumps(email)}", timeout=30, what="her tab knows who is signed in")
    net(mac, holdSave=False)
    mac.wait("window.__net.no.includes('another_account')", timeout=30, what="the server's no")
    for _ in range(2):
        mac.run(f"await {CLOUD}.syncNow()")
        synced(tab, "the other's songs")
    assert phone.js(listed) == before, f"in the other's account: {phone.js(listed)}, before {before}"
    here = tab.js(f"(async () => {{ const me = {ACCOUNT}.account.me.id; return (await {DB}.all('projects')).map((p) => [p.id, p.accountId === me]).sort(); }})()")
    wanted = sorted([one[0], True] for one in before if not one[2])
    if refused:  # E's: a take that can't go up was put away while someone else was signed in, and is back with its own
        project, one, sound = refused
        wanted = sorted([*wanted, [project, True]])
        assert song(tab, project)["parts"][one]["sound"] == sound, "the refused take, back from where it was put away"
    assert here == wanted, f"on the device: {here}, on the account: {wanted}"
    for project, _, gone in before:
        if not gone and song(phone, project):
            same(phone, tab, project, "the other's song, in the second tab")
    print("     G two tabs: nothing of hers in the other's account, and all of the other's came down")
    unseen(tab, [song(phone, one[0])["title"] for one in before if not one[2] and song(phone, one[0])], old, new)
    # What of the other's is only here: a take that lost to one of another device's was never sent, nor were the earlier ones of a song made again after it was deleted for good.
    lost = tab.js(f"(async () => {{ const parts = (await {DB}.all('parts')).filter((p) => p.keptTakes?.some((one) => !one.synced)); return Promise.all([...new Set(parts.map((p) => p.projectId))].map(async (id) => [id, (await {DB}.get('projects', id)).title])); }})()")
    print(f"     earlier takes that never went up, in: {sorted(title for _, title in lost)}")
    assert {title for _, title in lost} <= {"Both sang, mine", "Both sang, theirs", "Deleted for good"}, f"in these alone: {lost}"
    only_here = sorted({*(one for one, _ in lost), *([refused[0]] if refused else [])})
    mac.go("/robots.txt")  # the first tab is closed, as far as the app goes
    tab.chrome.goto(tab.base + "/js/api-mode.js")
    tab.run(f"""const {{ api }} = await import('/js/api.js');
        const {{ data }} = await api.account.show(); await api.auth.signout(); localStorage.setItem('stackapella.signedOutHere', data.id); await api.auth.signin({{ email: {json.dumps(hers)}, password: {json.dumps(PASSWORD)} }});""")
    tab.go("/")
    tab.run(HAND)
    tab.wait(f"(await {DB}.get('meta', 'owner')) === {ACCOUNT}.account.me?.id && {ACCOUNT}.account.me.email === {json.dumps(hers)}", timeout=30, what="she's back")
    synced(tab, "hers after all")
    tab.go("/storage")
    tab.wait_text("Hers, new", timeout=30)
    line = "document.querySelector('[data-songs-away]')?.textContent.trim() ?? ''"
    if only_here:  # the other's, put away again now
        tab.wait(f"({line}) !== ''", what="the other's are here")
    assert tab.js(line) == (t(tab, "cloud.storage.away", {"count": len(only_here)}) if only_here else ""), f"her own, said to be another's: {tab.js(line)}"
    for project, sung in ((old, take), (new, None)):
        parts = list((song(tab, project) or {"parts": {}})["parts"].values())
        assert len(parts) == 1 and parts[0]["take"] == parts[0]["synced"] and (not sung or parts[0]["sound"] == sung["sound"]), f"hers, {project}: {parts}"
    there = tab.js("(async () => (await (await import('/js/api.js')).api.sync.pull({})).data.projects.map((p) => p.id))()")
    away = tab.js(f"(async () => (await {DB}.keys('meta')).filter((k) => String(k).startsWith('away:')).map((k) => k.split(':')[2]).sort())()")
    assert old in there and new in there and away == only_here, f"on her account: {there}, put away: {away}"
    assert phone.js(listed) == before, "in the other's account after all"
    tab.chrome.ws.sock.close()
    print("     I unseen while the other was there, and back with hers: both songs on her account, with their takes")


def journey(phone):
    phone.expected_errors += [*EXPECTED, "Failed to fetch"]
    stamp = int(time.time())
    email, other = f"two-{stamp}@example.com", f"other-{stamp}@example.com"
    account(email)
    account(other)
    mac = Flow(phone.base, "desktop", phone.name)
    mac.expected_errors += [*EXPECTED, "Failed to fetch", "status of 422 "]  # H: a take the account has already, and says so
    try:
        signed_in(phone, email)
        signed_in(mac, email)
        songs = both_sung(phone, mac) + deleted_elsewhere(phone, mac) + title_theirs(phone, mac)
        quiet(phone, mac, songs)
        mac.shot("both")
        refused = refused_and_deleted(phone, mac)
        back_into_the_account(phone, mac)
        another_account(phone, mac, other)
        from_a_backup(phone, mac)
        two_tabs(phone, mac, email, other, refused)
    except Exception:
        mac.shot("mac-failed")
        mac.chrome.close()
        raise
    mac.close()


if __name__ == "__main__":
    run("sync_two_devices_integration", journey, sizes=("phone",))
