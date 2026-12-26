"""Signed out stays signed out, against the real server
(API=http://127.0.0.1:8000 FLOW_SERVER=.../server tool/flows.sh signed_out_stays_integration).

Ben's session has run out, and the app's requests are each given one by his sign-in cookie: every answer carries a session and that cookie. One of them is slow.
He signs out in Settings before it's in, and Ann signs in in the same browser. In the tab he signs out in and in another one; an answer that comes while the
sign-out waits, and one that's far too late. Each time the browser is Ann's, for as long as it's looked at and after a reload, in both tabs.

Then what else can come between: the tab closed while the sign-out waits, two tabs signing out at once, and a new password, whose cookie the late answer's isn't.
"""
import base64
import json
import sys
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from accounts_integration import PASSWORD, sign_in  # noqa: E402
from sync_two_devices_integration import ACCOUNT, account, second_tab, t  # noqa: E402

API = "(await import('/js/api.js')).api"
CDN = [{"urlPattern": "https://cdn.jsdelivr.net/*", "requestStage": "Request"}]
SLOW = "/api/usage"
NEXT = "another-long-flow-password-2026"
STAYS = 10  # s it's looked at after Ann has signed in


def says(f):
    """Who the server says this browser is."""
    return f.js("fetch('/api/account', { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((r) => r.data?.email ?? null)")


def comes(f, email):
    for _ in range(4):
        sign_in(f, email, PASSWORD)
        try:
            f.wait("!location.pathname.startsWith('/signin')", timeout=15, what="past the sign-in page")
            break
        except AssertionError:
            time.sleep(20)  # so many sign-ins from one place: the server asks for a moment
    f.wait(f"{ACCOUNT}.account.me?.email === {json.dumps(email)}", timeout=20, what=f"{email} signed in")


def slow_answer(f):
    """The answer the server gives a request with only this browser's sign-in cookie: its status, its headers, its words."""
    cookies = f.chrome.send("Network.getCookies", {"urls": [f.base]})["cookies"]
    kept = "; ".join(f"{c['name']}={c['value']}" for c in cookies if c["name"].startswith("remember_"))
    assert kept, "no sign-in cookie"
    with urllib.request.urlopen(urllib.request.Request(f.base + SLOW, headers={"Accept": "application/json", "Cookie": kept, "User-Agent": f.js("navigator.userAgent")}), timeout=30) as answer:
        headers = [{"name": name, "value": value} for name, value in answer.getheaders() if name.lower() in ("set-cookie", "content-type")]
        names = {h["value"].split("=")[0] for h in headers if h["name"].lower() == "set-cookie"}
        assert any(n.startswith("remember_") for n in names) and any(n.endswith("session") for n in names), f"it carries {names}"
        return {"responseCode": 200, "responseHeaders": headers, "body": base64.b64encode(answer.read()).decode()}


@contextmanager
def held(slow):
    """A request under way in the tab `slow`, whose answer comes when `deliver` says: whether the browser still wanted it. The answer is made beforehand."""
    answer = slow_answer(slow)
    asked = []
    event = slow.chrome.on_event

    def on_event(message):
        if message.get("method") == "Fetch.requestPaused" and SLOW in message["params"]["request"]["url"]:
            asked.append(message["params"]["requestId"])
        else:
            event(message)

    def deliver():
        try:
            slow.chrome.send("Fetch.fulfillRequest", {"requestId": asked[0], **answer})
            return True
        except RuntimeError as error:  # the app ended the request: the browser no longer knows it
            assert "Invalid InterceptionId" in str(error), error
            return False

    slow.chrome.on_event = on_event
    slow.chrome.send("Fetch.enable", {"patterns": [{"urlPattern": f"*{SLOW}*", "requestStage": "Request"}, *(CDN if slow.chrome.cdn else [])]})
    closed = False
    try:
        slow.js(f"(async () => {{ void {API}.usage.show().catch(() => null); }})()")
        for _ in range(50):
            if asked:
                break
            slow.js("1")
            time.sleep(0.1)
        assert len(asked) == 1, f"{len(asked)} requests held"
        yield deliver
    except Closed:
        closed = True
    finally:
        slow.chrome.on_event = event
        if not closed:
            slow.chrome.send("Fetch.enable", {"patterns": CDN}) if slow.chrome.cdn else slow.chrome.send("Fetch.disable")


class Closed(Exception):
    """The tab with the held request is gone."""


def in_settings(f, email, button="settings.signOut"):
    f.go("/settings").wait(f"{ACCOUNT}.account.me?.email === {json.dumps(email)} && document.body.innerText.includes({json.dumps(t(f, button))})", timeout=20, what=f"Settings, as {email}")
    time.sleep(1.5)


def stays(f, email, what):
    """The browser is this account's, for as long as it's looked at."""
    end = time.time() + STAYS
    while time.time() < end:
        assert says(f) == email, f"{what}: {STAYS - (end - time.time()):.0f} s later the browser is {says(f)}, not {email}"
        time.sleep(1)


def held_over(first, slow, late, out, ben, ann, what):
    """Ben, with a request under way in the tab `slow`, signs out in `first` by the button `out`; its answer comes `late` s after that."""
    comes(first, ben)
    in_settings(slow, ben)
    in_settings(first, ben, out)
    with held(slow) as deliver:
        began = time.time()
        first.click_t(out)
        time.sleep(late)
        if late < 3:
            assert first.js(f"{ACCOUNT}.account.me?.email") == ben, "the sign-out didn't wait for the answer under way"
            assert t(first, "settings.signingOut") in first.js("document.body.innerText"), "nothing says it's under way"
        came = "came in" if deliver() else "had been ended"
        first.wait(f"!{ACCOUNT}.account.me", timeout=20, what="Ben signed out")
        took = time.time() - began
    assert says(first) is None, f"{what}: signed out, and the server says {says(first)}"
    comes(first, ann)
    stays(first, ann, f"{what}, Ann signed in")
    for tab in (first, slow):
        tab.go("/settings").wait(f"document.body.innerText.includes({json.dumps(ann)})", timeout=20, what=f"{what}: Ann after a reload")
        assert says(tab) == ann, f"{what}: after a reload the browser is {says(tab)}"
    print(f"     {what}: the slow answer {came}, {'as the sign-out waited' if late < 3 else f'signed out in {took:.0f} s at most'}; Ann {STAYS} s later and after a reload")
    first.run(f"await {ACCOUNT}.signOut()")


def closed_meanwhile(first, ben):
    """Sign out, and the tab closed while it waits: signed out all the same."""
    comes(first, ben)
    tab = second_tab(first)
    in_settings(tab, ben)
    with held(tab):
        tab.click_t("settings.signOut")
        time.sleep(0.5)
        assert says(first) == ben, "it didn't wait"
        tab.chrome.send("Page.close")
        tab.chrome.ws.sock.close()
        raise Closed
    first.wait(f"!{ACCOUNT}.account.me", timeout=20, what="the tab that's still open signed out too")
    stays(first, None, "the tab closed while the sign-out waited")
    print(f"     the tab closed while the sign-out waited: signed out, {STAYS} s later too, and the tab that's still open says so")


def both_at_once(first, tab, ben):
    """Signed out in two tabs at once, behind a request with no answer: done in both, and neither says it failed."""
    comes(first, ben)
    in_settings(tab, ben)
    in_settings(first, ben)
    with held(tab):
        for f in (first, tab):
            f.js("(async () => { const { toasts } = await import('/js/components/ui.js'); window.__bad = []; setInterval(() => toasts.list.forEach((one) => one.tone === 'error' && window.__bad.push(one.message)), 100); })()")
            f.click_t("settings.signOut")
        for f in (first, tab):
            f.wait(f"!{ACCOUNT}.account.me && location.pathname === '/'", timeout=20, what="signed out in both tabs")
        time.sleep(1)
        for f in (first, tab):
            assert not f.js("window.__bad.length"), f"said to have failed: {f.js('window.__bad')}"
    assert says(first) is None, says(first)
    print("     signed out in two tabs at once, behind a request with no answer: done in both, no error shown")


def new_password(first, slow, late, ben, what):
    """A new password makes a new sign-in cookie; an answer under way carries the old one. Still signed in, also once the session is over."""
    comes(first, ben)
    in_settings(slow, ben)
    in_settings(first, ben)
    change = "void " + API + ".account.password.update({{ currentPassword: {0}, password: {1} }}).then(() => (window.__changed = true), (error) => (window.__changed = `${{error.status}} ${{error.code}}`));"
    with held(slow) as deliver:
        first.js("(async () => { window.__changed = null; " + change.format(json.dumps(PASSWORD), json.dumps(NEXT)) + " })()")
        time.sleep(late)
        came = "came in" if deliver() else "had been ended"
        first.wait("window.__changed !== null", timeout=20, what="the password changed")
        assert first.js("window.__changed") is True, first.js("window.__changed")
    stays(first, ben, what)
    cookies = first.chrome.send("Network.getCookies", {"urls": [first.base]})["cookies"]
    for name in [c["name"] for c in cookies if c["name"].endswith("session")]:
        first.chrome.send("Network.deleteCookies", {"name": name, "url": first.base})
    assert says(first) == ben, f"{what}: once the session is over the browser is {says(first)}"
    print(f"     {what}: the slow answer {came}; Ben is still signed in {STAYS} s later, and by the new cookie alone")
    first.run("(async () => { " + change.format(json.dumps(NEXT), json.dumps(PASSWORD)).replace("void ", "await ", 1) + " })()")
    first.run(f"await {ACCOUNT}.signOut()")


def journey(f):
    f.expected_errors += ["401 (Unauthorized) http://127.0.0.1", "404 (Not Found) http://127.0.0.1", "419 (Unknown Status Code) http://127.0.0.1", "409 (Conflict) http://127.0.0.1", "429 (Too Many Requests) http://127.0.0.1", "The sync did not run", "The account could not be checked", "ApiError"]
    ben, ann = (f"{name}-{f.size}-{int(time.time())}@example.com" for name in ("ben", "ann"))
    account(ben)
    account(ann)
    f.go("/?api=real")
    tab = second_tab(f)
    try:
        for late in (1.5, 9):
            for slow, where in ((f, "in the same tab"), (tab, "in another tab")):
                held_over(f, slow, late, "settings.signOut", ben, ann, f"an answer {late} s late {where}")
        closed_meanwhile(f, ben)
        both_at_once(f, tab, ben)
        new_password(f, tab, 1.5, ben, "a new password, an answer 1.5 s late in another tab")
        new_password(f, f, 9, ben, "a new password, an answer 9 s late in the same tab")
        held_over(f, tab, 1.5, "settings.signOutEverywhere", ben, ann, "signed out everywhere, an answer 1.5 s late in another tab")
        f.shot("ann")
    finally:
        tab.chrome.ws.sock.close()


if __name__ == "__main__":
    run("signed_out_stays_integration", journey, sizes=("phone",))
