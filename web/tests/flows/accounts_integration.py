"""M3's accounts, against the real server (API=http://127.0.0.1:8000 tool/flows.sh accounts_integration), end to end with email
and a password, as the privacy policy says it:

1. Sign up, verify from the email's link (the local server writes mail to its log, storage/logs/laravel.log), out and in again.
2. Some of everything: yes to news by email, a picture, a song with a take and an earlier one, a shared song, a deleted one.
3. Download my data: asked for in Settings, opened from the email, downloaded by its button. Everything above is in it, and
   each recording's link gives the recording.
4. Another account signs in in a second tab. Delete account, asked for in the first, is refused, and so is anything else that
   says it's for the first account.
5. Deleted by its own person: signed out, the songs still on the device. On the server no row points at them, their address is
   nowhere, every file they made is gone, their shared page and the data's links too; the other account has all of its own.

Google and Apple need real keys, so they're on Hillel's device pass. Each run makes a new account, so it can run again without
reseeding, but sign-ups are limited to 5 an hour from one address and a run makes two. Needs the queue worker (the mail, the
export and the files' deletion are jobs), and FLOW_SERVER, the server's folder, for its log and its database.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
ACCOUNT = "(await import('/js/stores/account.js'))"
# The server the flow runs against (FLOW_SERVER, its `server` folder; the backend worktree by default):
# its log is where the mail driver writes the verification links.
LOG = Path(os.environ.get("FLOW_SERVER", Path.home() / "Code/stackapella-backend/server")) / "storage/logs/laravel.log"
SERVER = LOG.parents[2]
PASSWORD = "a-long-flow-password-2026"


def t(f, key, values=None):
    import json
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def mailed(after, email, link):
    """What `link` (a pattern with one group) finds in the newest mail to `email` written to the log after `after` bytes."""
    deadline = time.time() + 90  # the mail is a queued job
    while time.time() < deadline:
        text = LOG.read_bytes()[after:].decode(errors="replace")
        if email in text:
            found = re.findall(link, text[text.index(email):])
            if found:
                return found[0]
        time.sleep(0.5)
    raise AssertionError(f"no mail for {email} with {link} in {LOG}")


def verify_link(after, email):
    return mailed(after, email, r"/verify\?token=([A-Za-z0-9._~%-]+)")


def sign_in(f, email, password):
    f.go("/signin?api=real", "document.querySelector('form')")
    f.type("input[type=email]", email)
    f.run("document.querySelector('form').requestSubmit()")
    f.wait("document.querySelector('input[autocomplete=current-password]')", what="the password step")
    f.type("input[autocomplete=current-password]", password)
    f.run("document.querySelector('form').requestSubmit()")


def signed_in(f, email):
    """Signed in here, as far as the server goes too: no answer to the last one's requests, still on its way as they signed out, brings their session back."""
    sign_in(f, email, PASSWORD)
    f.wait(f"{ACCOUNT}.account.me?.email === {json.dumps(email)}", timeout=20, what=f"{email} signed in")
    f.wait("!location.pathname.startsWith('/signin')", timeout=20, what="past the sign-in page")
    time.sleep(1)
    now = f.js("fetch('/api/account', { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((r) => r.data?.email ?? null)")
    assert now == email, f"{email} signed in, and the server has {now}"


def server(php):
    """What `php`, run in the server's own app, answers (its last expression, as JSON)."""
    done = subprocess.run(["php", "artisan", "tinker", "--execute", f"echo '<<<'.json_encode((function () {{ {php} }})()).'>>>';"], cwd=SERVER, check=True, capture_output=True, text=True)
    return json.loads(re.search(r"<<<(.*)>>>", done.stdout, re.S).group(1))


def files():
    """Every file the server keeps, private and public."""
    return set(server("return [...array_map(fn ($f) => 'private/'.$f, Storage::disk('private')->allFiles()), ...array_map(fn ($f) => 'media/'.$f, Storage::disk('media')->allFiles())];"))


def pointing_at(user):
    """How many rows point at the account, by table and column: every column that can (App\\Support\\Accounts\\PersonalData)."""
    return server(f"""$left = array_filter(['users.id' => DB::table('users')->where('id', {user})->count()]);
        foreach (array_keys(App\\Support\\Accounts\\PersonalData::COLUMNS) as $column) {{ [$table, $name] = explode('.', $column); $n = DB::table($table)->where($name, {user})->count(); if ($n > 0) $left[$column] = $n; }}
        return (object) $left;""")


def holding(words):
    """The columns, of every table, that have `words` in them anywhere."""
    return server(f"""$found = [];
        foreach (DB::select("select table_name as t, column_name as c from information_schema.columns where table_schema = database() and data_type in ('char', 'varchar', 'text', 'mediumtext', 'longtext', 'json')") as $one)
            if (DB::table($one->t)->where(DB::raw("cast(`{{$one->c}}` as char)"), 'like', '%{words}%')->exists()) $found[] = "{{$one->t}}.{{$one->c}}";
        return $found;""")


def deletions():
    """How many deleted accounts the server has noted, without whose."""
    return server("return DB::table('security_events')->where('type', 'account_deleted')->whereNull('user_id')->count();")


def answer(url):
    try:
        with urllib.request.urlopen(url, timeout=30) as got:
            return got.status, got.read()
    except urllib.error.HTTPError as error:
        return error.code, b""


def download(f, click, folder):
    """The file a click on the page downloads."""
    f.chrome.send("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": folder})
    f.run(click)
    deadline = time.time() + 60
    while time.time() < deadline:
        there = list(Path(folder).iterdir())
        got = [one for one in there if one.suffix != ".crdownload" and not one.name.startswith(".")]
        if got and len(there) == len(got):  # and nothing of the browser's own beside it any more
            return got[0]
        time.sleep(0.2)
    raise AssertionError("nothing was downloaded")


def kept_title(f):
    """A song's title that's in no other run's account."""
    f.stamp = getattr(f, "stamp", None) or f"{f.size}-{int(time.time())}"
    return f"Kept with two takes {f.stamp}"


def some_of_everything(f, helpers):
    """Yes to news, a picture, a song with a take and an earlier one, a shared one, and a deleted one. Their ids, and the shared page's address."""
    f.go("/settings?api=real", "document.querySelector('[data-emailed], #data')")
    f.wait("document.querySelector('[data-email-kind=news] [role=switch]')", timeout=20, what="the switch for news")
    f.run("document.querySelector('[data-email-kind=news] [role=switch]').click()")
    f.wait(f"{ACCOUNT}.account.me.newsEmails?.on === true", what="yes to news")
    f.run("""const canvas = Object.assign(document.createElement('canvas'), { width: 300, height: 300 }); const at = canvas.getContext('2d'); at.fillStyle = '#7a5cd6'; at.fillRect(0, 0, 300, 300);
        const file = new File([await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9))], 'me.jpg', { type: 'image/jpeg' });
        const { api } = await import('/js/api.js'); await api.account.avatar.update(file);""")
    kept, part = helpers.new_song(f, kept_title(f), 220)
    helpers.synced(f, "the first take went up")
    helpers.sing(f, 330, part, kept)
    helpers.synced(f, "the second take went up")
    deleted, _ = helpers.new_song(f, "In Recently deleted", 262)
    helpers.synced(f, "the third went up")
    f.run(f"await {helpers.PROJECTS}.deleteProject({json.dumps(deleted)})")
    helpers.synced(f, "the delete went up")
    shared, _ = helpers.new_song(f, "Shared by link", 196)
    helpers.synced(f, "the shared one went up")
    f.go(f"/p/{shared}?api=real", "document.querySelector('#app')")
    f.wait("(await import('/js/stores/session.js')).session.parts.length === 1 && document.querySelector('header')", what="the studio")
    f.js("(await import('/js/audio.js')).unlock()")
    f.click_t("share.title")
    f.wait_text(t(f, "share.who"))
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait_text(t(f, "share.done"), timeout=180)
    page = f.js("document.querySelector('[role=dialog] input[readonly]').value")
    return kept, deleted, shared, os.environ.get("API", "http://127.0.0.1:8000") + page[page.index("/h/"):]


def the_data(f, email, mail, songs):
    """Download my data, from Settings and its email to the file, and what's in it. The links in it."""
    kept, deleted, shared, page = songs
    f.go("/settings?api=real", "document.querySelector('#data')")
    f.click_t("settings.export.request")
    f.wait_text(t(f, "settings.export.preparing"))
    f.shot("export-asked")
    # The email's own button: Settings, at Your data, ready.
    f.go(mailed(mail, email, r"https?://[^/\s\"]+(/account/export)\b") + "?api=real", "document.querySelector('#app')")
    f.wait("location.pathname + location.hash === '/settings#data' && document.querySelector('#data a.btn-primary[href]')", timeout=30, what="the data ready to download")
    assert email in f.js("document.querySelector('[data-emailed=data]').textContent"), "whose data it is"
    f.shot("export-ready")
    link = f.js("document.querySelector('#data a.btn-primary[href]').href")
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        data = zipfile.ZipFile(download(f, "document.querySelector('#data a.btn-primary[href]').click()", folder))
        assert data.testzip() is None, "the file is whole"
        inside = {name: data.read(name) for name in data.namelist()}
    has = lambda name: json.loads(inside[name])
    me = has("account.json")
    assert (me["name"], me["email"], me["birthMonth"], me["birthYear"]) == ("Flow Singer", email, 4, 1990), me
    news = me["newsEmails"]
    assert news["on"] and news["where"] == "settings" and news["since"] and t(f, "newsEmails.title") in news["said"], news
    assert inside["avatar.jpg"][:2] == b"\xff\xd8", "their picture"
    projects = {one["id"]: one for one in has("projects.json")}
    assert {kept: kept_title(f), deleted: "In Recently deleted", shared: "Shared by link"} == {one: p["title"] for one, p in projects.items()}, projects.keys()
    assert [projects[one]["inBin"] for one in (kept, deleted, shared)] == [False, True, False], "which are in Recently deleted"
    assert [len(projects[one]["takes"]) for one in (kept, deleted, shared)] == [2, 1, 1], "every take, the earlier one too"
    assert projects[kept]["parts"][0]["currentTakeId"] in {take["id"] for take in projects[kept]["takes"]}, "which one plays"
    links = [take["flac"] for p in projects.values() for take in p["takes"]]
    for take in links:
        status, sound = answer(take)
        # FLAC's own header: how many samples there are, in 36 bits.
        assert status == 200 and sound[:4] == b"fLaC" and int.from_bytes(sound[21:26], "big") & 0xFFFFFFFFF == 48000, f"a take's link: {status}, {sound[:26]}"
    mixes = has("shared-harmonies.json")
    assert len(mixes) == 1 and mixes[0]["title"] == "Shared by link" and mixes[0]["page"].endswith(page[page.index("/h/"):]) and answer(mixes[0]["mix"])[0] == 200, mixes
    assert any(one["type"] == "sign_in" for one in has("sign-ins.json")), has("sign-ins.json")
    # Every list the policy's audit names is there, if only to say there's nothing; and no secret.
    named = set(server("return array_values(array_diff(array_unique(array_filter(array_column(App\\Support\\Accounts\\PersonalData::COLUMNS, 0))), App\\Support\\Accounts\\PersonalData::SOMETIMES));"))
    assert named <= set(inside), f"not in the file: {named - set(inside)}"
    secret = server(f"$u = DB::table('users')->where('email', '{email}')->first(); return array_values(array_filter([$u->password, $u->remember_token]));")
    assert secret and not any(one.encode() in body for one in secret for body in inside.values()), "a secret in the file"
    print(f"     The data: {len(inside)} files, {len(projects)} songs, {len(links)} takes that download, the news answer, the picture and the shared song")
    return [link, *links, mixes[0]["mix"]]


def delete_form(f, email):
    f.click_t("settings.delete.button")
    f.wait("document.querySelector('[role=dialog] form')", what="the delete form")
    assert email in f.js("document.querySelector('[data-delete-whose]').textContent"), "whose account it deletes"
    f.type("[role=dialog] input[type=password]", PASSWORD)
    f.type("[role=dialog] input[autocomplete=off]", t(f, "settings.delete.word"))


def refused_from_another(f, helpers, user, email):
    """Someone else signs in in a second tab: nothing asked for as the first account reaches either of them."""
    other = f"other-{f.size}-{int(time.time())}@example.com"
    helpers.account(other)
    mine = f.js(f"{ACCOUNT}.account.me.id")
    before = pointing_at(user)
    f.go("/settings?api=real", "document.querySelector('#data')")
    f.run(helpers.HAND)
    delete_form(f, email)
    tab = helpers.second_tab(f)
    signed_in(tab, other)
    # Their own song, to see it's still there at the end.
    song, _ = helpers.new_song(tab, "The other's", 294)
    helpers.synced(tab, "the other's song went up")
    f.shot("deleting-as-another-signs-in")
    # The first tab may find out by itself just before (its own sync is refused too) and close the dialog: then there's nothing to press, and what it
    # was refused says the same. The delete itself is asked for as the first account below, whichever it was.
    pressed = f.js("(() => { const form = document.querySelector('[role=dialog] form'); if (form) { window.__net.no = []; form.requestSubmit(); } return !!form; })()")
    print(f"     The first tab {'is told as it asks to delete' if pressed else 'knew before it asked'}")
    f.wait("window.__net.no.includes('another_account')", timeout=20, what="Delete account refused")
    f.wait(f"{ACCOUNT}.account.me?.email === {json.dumps(other)} && location.pathname === '/' && !document.querySelector('[role=dialog]')", timeout=30, what="the first tab knows who's signed in, and asks nothing more")
    f.shot("deleting-refused")
    for method, path in (("DELETE", "/api/account"), ("POST", "/api/account/export"), ("GET", "/api/sync?since=0"), ("DELETE", f"/api/projects/{song}")):
        said = f.js(f"""(async () => {{ const token = decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)[1]);
            const answer = await fetch({json.dumps(path)}, {{ method: {json.dumps(method)}, headers: {{ Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': token, 'X-Account': {json.dumps(mine)} }}, body: {json.dumps(method)} === 'GET' ? undefined : JSON.stringify({{ password: {json.dumps(PASSWORD)} }}) }});
            return `${{answer.status}} ${{(await answer.json()).code}}`; }})()""")
        assert said == "409 another_account", f"{method} {path}: {said}"
    now = pointing_at(user)
    for one in ("users.id", "projects.user_id", "takes.user_id", "parts.created_by", "harmonies.user_id", "data_exports.user_id"):
        assert now.get(one) == before.get(one), f"{one}: {before.get(one)}, then {now.get(one)}"
    tab.chrome.send("Page.close")
    print("     Another account in a second tab: Delete account and the rest refused, both accounts whole")
    return other, song


def journey(f):
    import sync_two_devices_integration as helpers  # it takes this one's own from here
    f.expected_errors += [
        "401 (Unauthorized) http://127.0.0.1",  # signed out, and the deleted account
        "419 (Unknown Status Code) http://127.0.0.1",  # a first CSRF token, retried
        "422 (Unprocessable Content) http://127.0.0.1",  # the deleted account's sign-in
        "404 (Not Found) http://127.0.0.1",  # templates and other optional lookups
        "409 (Conflict) http://127.0.0.1",  # the first account's requests, with another signed in
        "429 (Too Many Requests) http://127.0.0.1:",  # so many takes a minute: sent again once the server lets them
        "ERR_CONNECTION_REFUSED http://127.0.0.1:8000/media/avatars/",  # the picture, where the test server isn't at its .env.example's address
    ]
    email = f"flow-{f.size}-{int(time.time())}@example.com"
    news = server("return app(App\\Support\\Flags::class)->on('news_emails');")
    if not news:
        subprocess.run(["php", "artisan", "app:flag", "news_emails", "on", "--reason=accounts_integration"], cwd=SERVER, check=True, capture_output=True)
    try:
        whole(f, helpers, email)
    finally:
        if not news:
            subprocess.run(["php", "artisan", "app:flag", "news_emails", "off", "--reason=accounts_integration"], cwd=SERVER, check=True, capture_output=True)


def whole(f, helpers, email):
    had = files()
    # Sign up: the email's link verifies the address and signs in.
    before = LOG.stat().st_size if LOG.exists() else 0
    f.go("/signin?mode=signup&api=real", "document.querySelector('form')")
    f.type("input[autocomplete=name]", "Flow Singer")
    f.type("input[type=email]", email)
    f.type("input[autocomplete=new-password]", PASSWORD)
    f.run("const [m, y] = document.querySelectorAll('form fieldset select'); m.value = '4'; m.dispatchEvent(new Event('change')); y.value = '1990'; y.dispatchEvent(new Event('change'));")
    time.sleep(2.5)  # a form sent in under 2 seconds is taken for a bot: the same answer, and nothing happens
    f.run("document.querySelector('form').requestSubmit()")
    f.wait_text(t(f, "auth.sent.title"), timeout=20)
    f.shot("sent")
    token = verify_link(before, email)
    f.go(f"/verify?token={token}&api=real", "document.querySelector('#app')")
    f.shot("verify")
    f.wait(f"{ACCOUNT}.account.me?.email === {json.dumps(email)}", timeout=20, what="signed in, verified")

    # Out and back in with the password.
    f.run(f"await {ACCOUNT}.signOut()")
    f.wait(f"!{ACCOUNT}.account.me", what="signed out")
    signed_in(f, email)

    songs = some_of_everything(f, helpers)
    kept, deleted, shared, page = songs
    links = the_data(f, email, LOG.stat().st_size, songs)
    user = server(f"return DB::table('users')->where('email', '{email}')->value('id');")
    other, theirs = refused_from_another(f, helpers, user, email)

    # Its own person, signed in again, deletes it: a typed word and the password.
    f.run(f"await {ACCOUNT}.signOut()")
    signed_in(f, email)
    helpers.synced(f, "all of it here again")
    f.wait(f"(async () => {{ const db = {helpers.DB}; return (await Promise.all({json.dumps([kept, shared])}.map((id) => db.get('projects', id)))).every((p) => p && !p.awayFor); }})()", timeout=30, what="the songs here again")
    assert answer(page)[0] == 200 and all(answer(link)[0] == 200 for link in links), "every link still answers"
    f.go("/settings?api=real", "document.querySelector('#data')")
    f.shot("before-deleting")
    delete_form(f, email)
    f.shot("deleting")
    noted = deletions()
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait(f"location.pathname === '/' && !{ACCOUNT}.account.me", timeout=30, what="deleted and signed out")
    f.wait_text(t(f, "settings.delete.done"))
    f.shot("deleted")

    # "Songs on this device stay here", with their sound.
    for one in (kept, shared):
        here = helpers.song(f, one)
        assert here and all(p["sound"] for p in here["parts"].values()), f"on the device after: {here}"

    # On the server: no row, no address, no file.
    left = pointing_at(user)
    assert not left, f"rows still pointing at the account: {left}"
    still = holding(email)
    assert not still, f"their address is still in {still}"
    assert not holding(kept_title(f)), "their song's title is still there"
    deadline = time.time() + 90  # the recordings go in a job
    while (more := files() - had - others_files(other)) and time.time() < deadline:
        time.sleep(1)
    assert not more, f"files still there: {sorted(more)}"
    assert answer(page)[0] in (404, 410), f"the shared page: {answer(page)[0]}"
    for link in links:
        assert answer(link)[0] in (403, 404, 410), f"{answer(link)[0]}: {link.split('?')[0]}"
    assert deletions() == noted + 1, "that an account was deleted is kept, without whose"
    assert pointing_at(server(f"return DB::table('users')->where('email', '{other}')->value('id');")).get("projects.user_id") == 1, "the other account's song"
    print("     Deleted: no row, no address and no file left of it; the songs stay on the device, the other account is whole")

    # The password no longer signs in.
    sign_in(f, email, PASSWORD)
    f.wait("document.querySelector('[role=alert], .text-bad, [class*=bad]')", timeout=20, what="the sign-in refused")
    assert not f.js(f"{ACCOUNT}.account.me"), "a deleted account signed in"
    f.shot("gone")


def others_files(email):
    """The files of an account that's still there."""
    return set(server(f"$id = DB::table('users')->where('email', '{email}')->value('id'); return DB::table('takes')->where('user_id', $id)->get(['file_key', 'upload_key'])->flatMap(fn ($one) => array_filter([$one->file_key, $one->upload_key]))->map(fn ($key) => 'private/'.$key)->values();"))


if __name__ == "__main__":
    run("accounts_integration", journey)
