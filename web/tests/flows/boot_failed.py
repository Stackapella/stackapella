"""When the app's modules can't load (Vue's CDN unreachable, a dropped line), the page says so calmly with Reload
instead of staying blank, with an email to us and the site's help for when Reload doesn't fix it (js/boot-watch.js; the coordinator, 2026-11-02).
First it asks for the start once more by itself (2026-12-27): start_again() below has each way that can go. Vue's request is refused through the
harness's own interception (tool/cdp.py), then let through again: the message shows, Reload brings the app, and on a
normal start nothing shows."""
import base64
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import Flow, run  # noqa: E402

FAILED = "document.querySelector('[data-boot-failed]')"
ONE = "/js/stores/plan.js"  # one of the modules main.js can't start without
ASK = "/?api=mock&scenario="  # the page; asked for by its path alone before a reload
# Every page from here on: no worker (its answers can't be refused from here), each start of main.js counted, and, over a reload too, what's
# sent to the counts and whether the message was ever up.
WATCHED = """if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {}); window.__starts = 0; let begun;
    Object.defineProperty(window, 'stackapellaStarted', { get: () => begun, set: (value) => { begun = value; window.__starts += 1; } });
    const kept = () => JSON.parse(sessionStorage.getItem('flow.counted') || '[]'); const send = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, body) => { if (String(url).endsWith('/api/counts')) body.text().then((text) => sessionStorage.setItem('flow.counted', JSON.stringify([...kept(), ...JSON.parse(text).events.map((e) => e.kind)]))); return send(url, body); };
    new MutationObserver(() => { if (document.querySelector('[data-boot-failed]')) sessionStorage.setItem('flow.message', '1'); }).observe(document, { childList: true, subtree: true });"""


class Start:
    """A fresh browser (a file kept from another case is never asked for, so never refused) where ONE is refused, or held back some
    seconds, by the number of the asking; or answered as another build's (`mixed`). `line`: what the page's own asking before a reload
    gets, seconds or None for no line; `page`: the same for each page, by its number. What was asked for and each page are kept."""

    def __init__(self, f, refuse=lambda n: False, hold=lambda n: 0, mixed=lambda n: False, line=0, page=lambda n: 0, script=""):
        self.flow = Flow(f.base, f.size, "boot_failed")
        self.asked, self.pages, self.held = 0, [], []
        self.refuse, self.hold, self.mixed, self.line, self.page, self.opened = refuse, hold, mixed, line, page, 0
        chrome = self.flow.chrome
        self.before, chrome.on_event = chrome.on_event, self.on_event
        chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": WATCHED + script})
        chrome.send("Fetch.enable", {"patterns": [{"urlPattern": "https://cdn.jsdelivr.net/*", "requestStage": "Request"}, {"urlPattern": "*" + ONE, "requestStage": "Request"},
                                                  {"urlPattern": self.flow.base + "/", "requestStage": "Request"}, {"urlPattern": self.flow.base + "/\\?api=*", "requestStage": "Request"}]})

    def __enter__(self):
        return self.open()

    def __exit__(self, *_):
        self.flow.chrome.close()

    def open(self):
        self.asked, self.pages, self.opened = 0, [], 0
        self.flow.js("(() => { try { sessionStorage.removeItem('flow.counted'); sessionStorage.removeItem('flow.message'); } catch { /* the first page, a blank one */ } })()")
        self.flow.chrome.send("Page.navigate", {"url": self.flow.base + ASK})
        return self

    def on_event(self, message):
        params = message.get("params", {})
        if message.get("method") == "Page.frameNavigated" and not params["frame"].get("parentId"):
            self.pages.append(params["frame"]["url"])
        path = params["request"]["url"][len(self.flow.base):] if message.get("method") == "Fetch.requestPaused" and params["request"]["url"].startswith(self.flow.base) else None
        if path not in (ONE, ASK, "/"):
            return self.before(message)
        if path == ONE:
            self.asked += 1
            wait = None if self.refuse(self.asked) else self.hold(self.asked)
            if self.mixed(self.asked):
                return self.flow.chrome.send("Fetch.fulfillRequest", {"requestId": params["requestId"], "responseCode": 200, "body": base64.b64encode(b"export const another = 'build';").decode(),
                                                                      "responseHeaders": [{"name": "Content-Type", "value": "text/javascript"}, {"name": "Cache-Control", "value": "no-store"}]})
        elif path == ASK:
            self.opened += 1
            wait = self.page(self.opened)
            if wait:  # waited out here: a page about to be replaced answers nothing till the next one comes, so watch() can't let it go
                time.sleep(wait)
                wait = 0
        else:
            wait = self.line
        if wait is None:
            return self.flow.chrome.send("Fetch.failRequest", {"requestId": params["requestId"], "errorReason": "Aborted" if path == ONE else "InternetDisconnected"})
        if not wait:  # at once: Page.navigate itself waits for the page's answer
            return self.flow.chrome.send("Fetch.continueRequest", {"requestId": params["requestId"]})
        self.held.append((time.time() + wait, params["requestId"]))

    def watch(self, seconds, until="false"):
        """Looks for `seconds`, letting each held file go when its time comes; true as soon as `until` is."""
        end = time.time() + seconds
        while time.time() < end:
            for at, request in list(self.held):
                if time.time() >= at:
                    self.held.remove((at, request))
                    self.flow.chrome.send("Fetch.continueRequest", {"requestId": request})
            try:
                if self.flow.js(until):
                    return True
            except RuntimeError:
                pass  # the page between documents
            time.sleep(0.05)
        return False

    def counted(self):
        return self.flow.js("JSON.parse(sessionStorage.getItem('flow.counted') || '[]').filter((kind) => kind.startsWith('boot_'))")

    def one_start(self, what, asked, counted, reloads=0):
        seen = f"document.querySelector('[data-boot-failed]') ? 'message' : window.__starts > 0 && document.querySelector('#app header') ? 'app' : ''"
        assert self.watch(40, seen), f"{what}: nothing came (asked {self.asked} times)"
        assert self.flow.js(seen) == "app", f"{what}: the message showed (asked {self.asked} times)"
        self.watch(4)  # past boot-watch's own check
        assert self.flow.js("window.__starts") == 1, f"{what}: started {self.flow.js('window.__starts')} times"
        assert not self.flow.js("sessionStorage.getItem('flow.message')"), f"{what}: the message showed, if only for a moment"
        assert self.asked == asked and len(self.pages) - 1 == reloads, f"{what}: asked {self.asked} times, {len(self.pages) - 1} reloads"
        assert self.counted() == counted, f"{what}: counted {self.counted()}"

    def message(self, what, asked, reloads, marked):
        assert self.watch(20, f"!!{FAILED}"), f"{what}: no message (asked {self.asked} times, {len(self.pages) - 1} reloads)"
        self.watch(5)
        assert self.asked == asked and len(self.pages) - 1 == reloads, f"{what}: asked {self.asked} times, {len(self.pages) - 1} reloads"
        assert self.counted() == ["boot_failed"], f"{what}: counted {self.counted()}"
        assert self.flow.js("!!sessionStorage.getItem('stackapella.startReloaded')") == marked, f"{what}: the ten minutes' mark is {'missing' if marked else 'set with no reload'}"


def start_again(f):
    """One of the start's files doesn't come. Refused once: the app starts by itself, once, with no message. Refused every time: one
    reload, then the message; offline, no reload. And a start that's only slow, the first asking or the second: one start, no message."""
    with Start(f, refuse=lambda n: n == 1) as start:
        start.one_start("refused once", asked=2, counted=["boot_again"])
    with Start(f, hold=lambda n: 5) as start:
        start.one_start("the first asking 5 s late", asked=1, counted=[])
    with Start(f, refuse=lambda n: n == 1, hold=lambda n: 5) as start:
        start.one_start("the second asking 5 s late", asked=2, counted=["boot_again"])
    # So late that the message is up: it goes as the app starts after all, and the app is there to use.
    with Start(f, refuse=lambda n: n == 1, hold=lambda n: 20) as start:
        assert start.watch(30, f"!!{FAILED}"), "the second asking 20 s late: no message meanwhile"
        assert start.watch(30, f"window.__starts === 1 && !{FAILED} && !!document.querySelector('#app header')?.getClientRects().length"), "the second asking 20 s late: the message stayed over the app"
        assert start.counted() == ["boot_failed", "boot_again"] and len(start.pages) == 1, f"the second asking 20 s late: counted {start.counted()}, {len(start.pages) - 1} reloads"
    with Start(f, refuse=lambda n: True) as start:
        start.message("refused every time", asked=4, reloads=1, marked=True)
        start.open().message("refused every time, again within ten minutes", asked=2, reloads=0, marked=True)
    with Start(f, refuse=lambda n: True, script="Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false, configurable: true });") as start:
        start.message("refused every time, offline", asked=2, reloads=0, marked=False)


def line_gone(f):
    """A first visit whose line goes, with no worker and the browser still calling itself online: a reload would only bring the browser's
    own error page, so the page is asked for first."""
    with Start(f, refuse=lambda n: True, line=None, page=lambda n: 0 if n == 1 else None) as start:
        start.message("the line gone", asked=2, reloads=0, marked=False)


def page_late(f):
    """The page's answer comes 8 s late: the message by then, and no reload from under it."""
    with Start(f, refuse=lambda n: True, line=8) as start:
        start.message("the page 8 s late", asked=2, reloads=0, marked=False)


def mixed_builds(f):
    """Two builds' files met, and the reload that mends it takes 6 s: no message meanwhile, and one count, not two."""
    with Start(f, mixed=lambda n: n == 1, page=lambda n: 0 if n == 1 else 6) as start:
        start.one_start("two builds met", asked=2, counted=["boot_mixed"], reloads=1)


def new_worker(f):
    """A file is refused and, before it's asked for again, another worker is in charge: the page reloads whole, and starts once."""
    with Start(f, refuse=lambda n: n == 1, script="""
        if (!sessionStorage.getItem('flow.second')) {
            let failed = false; addEventListener('error', (event) => { if (event.target instanceof HTMLScriptElement) failed = true; }, true);
            const [one, two] = [1, 2].map((n) => ({ scriptURL: `${location.origin}/sw.js?build=mock${n}` }));
            Object.defineProperty(ServiceWorkerContainer.prototype, 'controller', { get: () => (failed ? two : one), configurable: true });
            addEventListener('pagehide', () => sessionStorage.setItem('flow.second', '1'));
        }""") as start:
        start.one_start("a new worker in charge", asked=2, counted=[], reloads=1)


def journey(f):
    if getattr(f.chrome, "name", "chrome") not in ("chrome", "cdp") or not f.chrome.cdn:
        return  # the refusal needs the Chrome driver's interception
    serve = f.chrome.answer_cdn
    f.chrome.answer_cdn = lambda params: f.chrome.send("Fetch.failRequest", {"requestId": params["requestId"], "errorReason": "ConnectionRefused"})
    f.expected_errors += ["vue.esm-browser.prod.js", "ERR_CONNECTION_REFUSED", "Failed to load resource", "Failed to fetch dynamically imported module", "TypeError", "/api/counts"]
    f.chrome.send("Page.navigate", {"url": f.base + "/?api=mock&scenario="})
    f.wait(FAILED, timeout=20, what="the calm couldn't-load message")
    assert "couldn't load" in f.js(f"{FAILED}.textContent"), f.js(f"{FAILED}.textContent")
    assert not f.js("document.querySelector('.app-splash').getClientRects().length"), "the waiting logo over the message"
    # When Reload doesn't fix it: an email to us, the build in its subject when a worker served the page, and the help.
    mail = f.js(f"decodeURIComponent({FAILED}.querySelector('[data-boot-mail]').href)")
    assert mail.startswith("mailto:contact@stackapella.com?subject=Stackapella won't load"), mail
    assert f.js(f"{FAILED}.querySelector('[data-boot-help]').href").endswith("/help"), "the site's help"
    assert f.js(f"{FAILED}.querySelector('[data-boot-mail]').getBoundingClientRect().height") >= 44, "a 44 px target"
    f.shot("couldnt-load")

    # On Fly the Song's address it stands on the game's paper (js/fly-boot.js), dark on light, with nothing over it.
    f.chrome.send("Page.navigate", {"url": f.base + "/fly-the-song?api=mock&scenario="})
    f.wait(f"location.pathname === '/fly-the-song' && {FAILED}", timeout=20, what="the message on the game's paper")
    assert f.js("!!document.querySelector('[data-fly-paper]')"), "the paper under it"
    assert f.js(f"getComputedStyle({FAILED}).color") == "rgb(33, 26, 21)", "dark words on the light paper"
    assert f.js(f"(() => {{ const b = {FAILED}.querySelector('button'); const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; }})()"), "Reload can be pressed"
    f.shot("on-the-paper")
    f.chrome.send("Page.navigate", {"url": f.base + "/?api=mock&scenario="})
    f.wait(f"location.pathname === '/' && {FAILED}", timeout=20, what="the message again")

    # The line back: Reload brings the app, and no message.
    f.chrome.answer_cdn = serve
    f.run(f"{FAILED}.querySelector('button').click()")
    f.wait("window.stackapellaStarted && document.querySelector('#app header, #app main')", timeout=30, what="the app after Reload")
    time.sleep(4)
    assert not f.js(f"!!{FAILED}"), "the couldn't-load message on a normal start"
    assert not f.js("!!document.querySelector('.app-splash')"), "the waiting logo left after the app drew"
    for case in (start_again, line_gone, page_late, mixed_builds, new_worker):
        case(f)


if __name__ == "__main__":
    run("boot_failed", journey, sizes=("phone",))
