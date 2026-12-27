"""A deploy, as the browser sees it (the PWA update pass, 2026-11-14: sw.js serves a page its own build's files, and a
new build's worker waits beside it until the page asks it to take over: js/sw-update.js).
- A page left open across a deploy: a module it imports after the deploy is still its own build's (it was the new
  build's, beside the old ones: an open installed app ran two builds at once). A file only the new build has still comes
  (a dialog split off into a file of its own).
- The app opened after a deploy, before anything is tapped: the new build's worker takes over and the page reloads on
  it, with no prompt; the admin's own code is never kept, so it's always the server's.
- "A new version is ready" while the page is open: held while a take is recorded or a lesson is under way; Not now hides
  it; Refresh lands on the new build at once (its worker installed and waiting), never the old one again.
- A file the build's cache should hold and doesn't comes from the network (never a blank page).
- The kill switch (sw.js KILL, tool/sw-kill.txt here): a page stuck on a broken kept build comes back whole, from the
  network, with no worker left.
It depends on the server's `Cache-Control: no-cache` (tool/serve.php, as .do/nginx.conf).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

WEB = Path(__file__).resolve().parents[2]
PROBES = [WEB / "js" / "deploy-probe.js", WEB / "js" / "admin" / "deploy-probe.js"]
LATE = WEB / "js" / "deploy-probe-late.js"  # a module the open page imports only after the deploy
NEW = WEB / "js" / "deploy-probe-new.js"  # a file of the new build only, as a module split in two leaves
BUILD = WEB / "tool" / "mock-build.txt"
KILL = WEB / "tool" / "sw-kill.txt"
VERSION = "(await import('/js/version.js'))"
STARTED = "window.stackapellaStarted"  # the app's own modules in: its import map too (a reload in between has neither yet)
PROMPT = "document.querySelector('[data-new-version]')"
A, B = "mockaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "mockbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
WORKER = "(navigator.serviceWorker.controller?.scriptURL ?? '')"


def write(version):
    for probe in PROBES + [LATE]:
        probe.write_text(f"// A file for tests/flows/deploy.py only: removed when the flow ends.\nexport const VERSION = {version};\n")


def versions(f):
    return f.js("Promise.all([import('/js/deploy-probe.js'), import('/js/admin/deploy-probe.js')]).then(([a, b]) => [a.VERSION, b.VERSION].join())")


def journey(f):
    try:
        write(1)
        BUILD.write_text(A)
        f.go("/?api=mock&scenario=", "document.querySelector('header')")
        f.wait(f"{WORKER}.includes('build={A}')", what="build A's worker in control")
        f.go("/?api=mock&scenario=", "document.querySelector('header')")  # a page build A's worker served
        assert versions(f) == "1,1", versions(f)
        f.run("await fetch('/js/deploy-probe-late.js')")  # build A's worker keeps its copy, as it keeps every file it serves
        f.wait("caches.match('/js/deploy-probe-late.js').then((hit) => !!hit)", what="build A's copy kept")
        write(2)  # the deploy
        BUILD.write_text(B)
        # The open page: what it imports now is its own build's, never the new one's beside its old modules.
        late = f.js("import('/js/deploy-probe-late.js').then((m) => m.VERSION)")
        assert late == 1, f"the open page got the new build's module: {late}"
        # A name the old build never had: the server's, not a failure.
        NEW.write_text("// A file for tests/flows/deploy.py only: removed when the flow ends.\nexport const VERSION = 2;\n")
        new = f.js("import('/js/deploy-probe-new.js').then((m) => m.VERSION, (error) => String(error))")
        assert new == 2, f"a file only the new build has: {new}"
        # The open page learns of the new build and its worker installs and waits (as it would in the background).
        f.run(f"await {VERSION}.checkVersion({{ now: true }})")
        f.wait(f"navigator.serviceWorker.getRegistration().then((r) => (r?.waiting?.scriptURL ?? '').includes('build={B}'))", timeout=60, what="build B's worker installed and waiting")
        # Opened again, nothing done: the waiting build takes over within SILENT_MS and the page reloads on it, no prompt.
        f.go("/?api=mock&scenario=", "document.querySelector('header')")
        f.wait(f"{STARTED} && {WORKER}.includes('build={B}') && {VERSION}.version.loaded === {B!r}", timeout=40, what="the app reopened on the new build")
        assert versions(f) == "2,2", f"an old module after the deploy: {versions(f)}"
        assert not f.js(f"!!{PROMPT}"), "a prompt on a page already on the new build"
        # Old words beside new code (as an old worker once served): the screen ends with real words, never keys.
        title = t(f, "auth.signInTitle")
        f.run("const { locale } = await import('/js/i18n.js'); delete locale.english.auth; delete locale.messages.auth;")
        f.run("(await import('/js/router.js')).navigate('/signin')")
        f.wait(f"document.querySelector('h1')?.textContent.trim() === {json.dumps(title)}", what="real words after fetching them again")
        assert not f.js("/\\bauth\\.[a-z]/.test(document.body.innerText)"), "a raw key on screen"
        new_version(f)
        missing_file(f)
        boot_counts(f)
        mixed_builds(f)
        kill_switch(f)
    finally:
        for probe in PROBES + [LATE, NEW]:
            probe.unlink(missing_ok=True)
        BUILD.unlink(missing_ok=True)
        KILL.unlink(missing_ok=True)


def t(f, key):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)})")


def new_version(f):
    f.go("/?api=mock&scenario=", "document.querySelector('header')")
    f.run("document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))")  # someone's using it: the prompt asks
    f.wait(f"{VERSION}.version.loaded", what="the build this page started with")
    assert not f.js(f"!!{PROMPT}"), "no prompt before a deploy"
    # The lesson and its map opened once before the deploy: a view first opened after it reloads into the new build at
    # once (js/lazy.js, one whole version), so the lesson below tests the prompt held, not that reload.
    for path in ("/learn/1-match", "/learn", "/"):
        f.run(f"(await import('/js/router.js')).navigate({path!r})")
        f.wait(f"location.pathname === {path!r} && document.querySelector('main h1, main h2')", what=f"{path} opened before the deploy")
    BUILD.write_text("mock1111111111111111111111111111111111111")  # the deploy
    # Recording: it waits.
    f.run("(await import('/js/stores/session.js')).session.recording = true;")
    f.run(f"await {VERSION}.checkVersion({{ now: true }})")
    assert f.js(f"{VERSION}.version.ready"), "the new build was found"
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    assert not f.js(f"!!{PROMPT}"), "held while recording"
    f.run("(await import('/js/stores/session.js')).session.recording = false;")
    f.wait(PROMPT, what="the prompt once the take ends")
    assert t(f, "version.ready") in f.js(f"{PROMPT}.innerText"), "says a new version is ready"
    f.shot("new-version")
    # Part way through a lesson: it waits, and shows again back on the map.
    f.run("(await import('/js/router.js')).navigate('/learn/1-match')")
    f.wait("location.pathname === '/learn/1-match' && document.querySelector('main h1')", what="a lesson open")
    f.wait(f"!{PROMPT}", what="held during the lesson")
    f.run("(await import('/js/router.js')).navigate('/learn')")
    f.wait(PROMPT, what="the prompt back on the map")
    f.click(t(f, "version.notNow"), "[data-new-version] button")
    f.wait(f"!{PROMPT}", what="Not now")
    # Settled on the server's build, its own worker in charge (a view opened above may have reloaded into it already).
    on_build(f, "mock1111111111111111111111111111111111111")
    # Found again (another deploy), its worker installed and waiting: Refresh, at once, lands on it.
    C = "mock2222222222222222222222222222222222222"
    BUILD.write_text(C)
    f.run(f"await {VERSION}.checkVersion({{ now: true }})")
    f.wait(PROMPT, what="the prompt for the next build")
    f.wait(f"navigator.serviceWorker.getRegistration().then((r) => (r?.waiting?.scriptURL ?? '').includes('build={C}'))", timeout=120, what="its worker waiting")
    f.wait(PROMPT, what="the prompt, its worker ready")
    refresh(f, C, "a waiting new build")
    # Hillel had to click Refresh twice: the new build's own worker taking over the reloaded page
    # isn't a newer version. Once it's in charge, no prompt.
    f.wait(f"navigator.serviceWorker.controller?.scriptURL.includes('build={C}')", timeout=30, what="the new build's worker in charge")
    f.run("await new Promise((r) => setTimeout(r, 1000))")
    assert not f.js(f"!!{PROMPT}"), "the prompt came back after one Refresh"
    # Another deploy, Refresh pressed while its worker is still installing: never waited on; the new build from the server.
    D = "mock3333333333333333333333333333333333333"
    BUILD.write_text(D)
    f.run(f"await {VERSION}.checkVersion({{ now: true }})")
    f.wait(PROMPT, what="the prompt for the build after")
    refresh(f, D, "a build still installing")
    assert not f.js(f"!!{PROMPT}"), "the prompt came back after one Refresh"
    # From the network, the page registers its build's worker afresh: it installs and takes charge (the steps below use it).
    f.wait(f"navigator.serviceWorker.controller?.scriptURL.includes('build={D}')", timeout=90, what="the new build's worker in charge again")


def on_build(f, build):
    """This page on `build`, its worker in charge: reopened (it updates by itself if untouched), else by its Refresh."""
    import time
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('header')")  # a guest: nothing to save first, Refresh alone is timed
    end = time.time() + 120
    here = f"{STARTED} && {VERSION}.version.loaded === {build!r} && (navigator.serviceWorker.controller?.scriptURL ?? '').includes('build={build}')"
    def ask(expression):  # the page may reload itself under a question (its silent update, a Refresh): asked again
        try:
            return f.js(expression)
        except Exception as error:
            if "navigated or closed" not in str(error):
                raise
            return None

    while time.time() < end and not ask(f"(async () => {{ try {{ return !!({here}); }} catch {{ return false; }} }})()"):
        ask(f"!!window.stackapellaStarted && !!{PROMPT} && (document.querySelector('[data-new-version] .btn-primary')?.click(), true)")
        time.sleep(1)
    f.wait(here, timeout=5, what=f"on {build}, its worker in charge")


def refresh(f, build, case):
    """Refresh, timed from the press to the reload beginning (beforeunload; Hillel: it "used to be instant"), then on `build`, whole."""
    f.run("window.beforeRefresh = true; window.__pressed = performance.now(); addEventListener('beforeunload', () => sessionStorage.setItem('refreshMs', String(Math.round(performance.now() - window.__pressed))), { once: true });")
    f.run("document.querySelector('[data-new-version] .btn-primary').click()")  # Refresh, the prompt's one primary
    f.wait(f"!window.beforeRefresh && {STARTED} && document.querySelector('header')", what="the page reloaded")
    took = int(f.js("sessionStorage.getItem('refreshMs') ?? '99999'"))
    print(f"Refresh with {case}: {took} ms")
    assert took < 300, f"Refresh with {case}: the reload began {took} ms after the press"
    f.wait(f"{STARTED} && {VERSION}.version.loaded === {build!r}", what=f"running the new build ({case})")


def missing_file(f):
    """A file the build's cache should hold and doesn't (an eviction, a failed write): from the network, never a blank page."""
    f.run("for (const key of await caches.keys()) if (key.startsWith('stackapella-')) await (await caches.open(key)).delete('/js/router.js');")
    f.go("/?api=mock&scenario=", "document.querySelector('header')")
    assert f.js("!!window.stackapellaStarted"), "the app didn't start with a file missing from its cache"


def counted(f):
    """The anonymous counts the page has sent to /api/counts, by kind (the beacons, from Chrome's own network events)."""
    return list(f.chrome.counts)


def watch_counts(f):
    f.chrome.counts = []
    original = f.chrome.on_event

    def on_event(message):
        if message.get("method") == "Network.requestWillBeSent" and message["params"]["request"]["url"].endswith("/api/counts"):
            body = message["params"]["request"].get("postData")
            if body is None:
                body = f.chrome.send("Network.getRequestPostData", {"requestId": message["params"]["requestId"]}).get("postData", "{}")
            f.chrome.counts += [e["kind"] for e in json.loads(body).get("events", [])]
        original(message)

    f.chrome.on_event = on_event
    f.chrome.send("Network.enable")


def settle(f, done, seconds=5):
    """Chrome's messages read for up to `seconds` (each f.js reads them) until `done()`, then a moment more for any repeat."""
    import time
    end = time.time() + seconds
    while time.time() < end and not done():
        f.js("1")
        time.sleep(0.1)
    for _ in range(10):
        f.js("1")
        time.sleep(0.1)


def press(f, selector):
    """A real press and release on `selector`, from Chrome's own input (trusted, as a person's)."""
    box = f.js(f"(() => {{ const r = document.querySelector({json.dumps(selector)})?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; }})()")
    if not box:
        return
    for kind in ("mousePressed", "mouseReleased"):
        f.chrome.send("Input.dispatchMouseEvent", {"type": kind, "x": box[0], "y": box[1], "button": "left", "clickCount": 1})


def boot_counts(f):
    """A page whose kept build is broken: boot-watch says so and counts boot_failed once; its Reload counts boot_reset once
    and brings the page back from the network (the PWA update pass's watch)."""
    f.expected_errors += ["Unexpected token ';'", "/api/counts"]  # the broken main.js planted below; the mock server has no counts
    watch_counts(f)
    f.run("""for (const key of await caches.keys()) if (key.startsWith('stackapella-'))
        await (await caches.open(key)).put('/js/main.js', new Response('export const broken = ;', { headers: { 'Content-Type': 'text/javascript' } }));""")
    # A robot (navigator.webdriver, js/automated.js) counts nothing, even here.
    f.as_robot()
    f.go("/?api=mock&scenario=", "document.body")
    f.wait("!!document.querySelector('[data-boot-failed]')", timeout=20, what="boot-watch's screen, for a robot")
    settle(f, lambda: False, seconds=1)
    assert counted(f) == [], f"a robot's visit counted {counted(f)}"
    # A person who hasn't touched the page: boot_failed goes at once while the screen is seen (the one it failed for is
    # the likeliest to leave untouched), once; a press after it sends nothing more.
    untouched = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true });"})["identifier"]
    f.go("/?api=mock&scenario=", "document.body")
    f.wait("!!document.querySelector('[data-boot-failed]')", timeout=20, what="boot-watch's screen")
    settle(f, lambda: "boot_failed" in counted(f))
    assert counted(f) == ["boot_failed"], f"an untouched page, the screen seen: {counted(f)}"
    press(f, "h1")  # a real press, as Chrome's own input
    settle(f, lambda: False, seconds=1)
    assert counted(f) == ["boot_failed"], f"after a press: {counted(f)}"
    press(f, "[data-boot-failed] button")
    press(f, "[data-boot-failed] button")
    f.wait("!!window.stackapellaStarted && !!document.querySelector('header')", timeout=40, what="the page back from the network")
    settle(f, lambda: "boot_reset" in counted(f))
    assert counted(f).count("boot_reset") == 1 and counted(f).count("boot_failed") == 1, f"counted {counted(f)}"
    f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": untouched})
    f.as_person()
    f.wait("!!navigator.serviceWorker.controller", timeout=60, what="a worker in charge again")


KEPT = "(async () => { for (const key of await caches.keys()) if (key.startsWith('stackapella-') && await (await caches.open(key)).match('/js/router.js')) return true; return false; })()"


def poison(f, path, source):
    """Every kept build holds `source` as `path`: a file of another build beside this one's (as an old worker kept one)."""
    f.run(f"""for (const key of await caches.keys()) if (key.startsWith('stackapella-'))
        await (await caches.open(key)).put({json.dumps(path)}, new Response({json.dumps(source)}, {{ headers: {{ 'Content-Type': 'text/javascript' }} }}));""")


def mixed_builds(f):
    """Two builds' modules meeting (Sentry JAVASCRIPT-G, 2026-11-29: an iPhone ran a new dialogs.js beside an old
    stores/plan.js, "Importing binding name 'tracksSold' is not found", and stayed broken across its own reload): the page
    takes itself whole from the network, once, by itself, whether it happens as the app starts or in a view opened later."""
    f.expected_errors += ["NOT_IN_THIS_BUILD", "/api/counts"]  # the planted imports, as they fail; the mock server has no counts
    f.wait(KEPT, timeout=60, what="a kept build holding the app's files")
    # As the app starts: its router names an export its storage module (another build's) doesn't have.
    router = f.js("fetch('/js/router.js').then((r) => r.text())")
    poison(f, "/js/router.js", "import { NOT_IN_THIS_BUILD } from '/js/storage.js';\n" + router)
    f.run("sessionStorage.removeItem('stackapella.mixedRecovered')")
    f.go("/?api=mock&scenario=", "document.body")
    f.wait("!!window.stackapellaStarted && !!document.querySelector('header') && !!sessionStorage.getItem('stackapella.mixedRecovered')", timeout=40, what="the app started whole after its modules mixed")
    assert not f.js("!!document.querySelector('[data-boot-failed]')"), "the boot screen instead of the recovery"
    clean = "(async () => { for (const key of await caches.keys()) { const hit = await (await caches.open(key)).match(PATH); if (hit && (await hit.text()).includes('NOT_IN_THIS_BUILD')) return false; } return true; })()"
    f.wait(clean.replace("PATH", "'/js/router.js'"), what="the mixed copy gone")
    # In a view opened later: the page holds deploy-probe.js; the build's copy of a view's module names an export it lacks.
    f.wait("!!navigator.serviceWorker.controller", timeout=60, what="a worker in charge again")
    f.wait(KEPT, timeout=60, what="the new worker's kept build")
    assert versions(f) == "2,2", versions(f)
    poison(f, "/js/deploy-probe-late.js", "import { NOT_IN_THIS_BUILD } from '/js/deploy-probe.js';\nexport const VERSION = 3;\n")
    f.run("sessionStorage.removeItem('stackapella.mixedRecovered'); window.stackapellaStarted = false;")
    f.run("(await import('/js/lazy.js')).lazyView(() => import('/js/deploy-probe-late.js'))()")
    f.wait("!!window.stackapellaStarted && !!sessionStorage.getItem('stackapella.mixedRecovered')", timeout=40, what="the page whole again after a view's modules mixed")
    f.wait(clean.replace("PATH", "'/js/deploy-probe-late.js'"), what="the view's mixed copy gone")
    assert f.js("import('/js/deploy-probe-late.js').then((m) => m.VERSION)") == 2, "the view's module isn't the server's"
    f.wait("!!navigator.serviceWorker.controller", timeout=60, what="a worker in charge again")


def kill_switch(f):
    """A page stuck on a broken kept build (its main.js broken in the cache): the kill switch brings it back whole."""
    f.expected_errors.append("Unexpected token ';'")  # the broken main.js planted below, as it fails
    f.run("""for (const key of await caches.keys()) if (key.startsWith('stackapella-'))
        await (await caches.open(key)).put('/js/main.js', new Response('export const broken = ;', { headers: { 'Content-Type': 'text/javascript' } }));""")
    f.go("/?api=mock&scenario=", "document.body")
    f.wait("!window.stackapellaStarted && !!document.querySelector('[data-boot-failed]')", timeout=20, what="the broken build stuck")
    KILL.write_text("on")  # the deploy that sets KILL
    f.go("/?api=mock&scenario=", "document.body")  # the next open: the browser checks sw.js, and the kill worker takes over
    f.wait("!!window.stackapellaStarted && !!document.querySelector('header') && !navigator.serviceWorker.controller", timeout=40, what="the page back, whole, with no worker")
    assert f.js("caches.keys().then((keys) => keys.filter((k) => k.startsWith('stackapella-')).length)") == 0, "a cache of ours kept"
    KILL.unlink()


if __name__ == "__main__":
    run("deploy", journey, sizes=("desktop",))
