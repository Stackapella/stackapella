"""A first visit opened on Fly the Song, against the mock (docs/performance.md, "A busy day"): the service worker's save of the whole app
waits for the flight's end card to settle, and never lands in the flight or in Watch; the game left for elsewhere in the app, it's saved
there. Saved, the game opens with no network. And the server's version is asked for a few times a visit, not once for every view.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, SING, lift_off  # noqa: E402

OPEN = "sessionStorage.setItem('stackapella.mockFlySong', '1');"
ASKED = "window.upAsked = 0; { const real = window.fetch; window.fetch = (url, init) => { if (String(url) === '/up') window.upAsked++; return real(url, init); }; }"
WORKERS = "navigator.serviceWorker.getRegistrations().then((all) => all.length)"
GAME = "/fly-the-song?song=amazing-grace&land=77&api=mock&scenario=&as=signedOut"
CARD = "document.querySelector('[data-kite-end]')"


def none_yet(f, when):
    assert f.js(WORKERS) == 0, f"the whole app was being saved {when}"


def saved(f, what):
    f.wait("navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === 'activated')", timeout=90, what=what)


def journey(f):
    for script in (FAKE_MIC, OPEN, ASKED):
        f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": script})
    f.go(GAME, f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    none_yet(f, "on the start card")
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    none_yet(f, "in the flight")
    f.wait(f"{CARD} && document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=20, what="the end card")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{PHASE} === 'watching'", what="the flight watched")
    f.run("await new Promise((done) => setTimeout(done, 8000))")  # longer than the end card's own wait (CARD_SETTLED_MS)
    assert f.js(PHASE) == "watching", f.js(PHASE)
    none_yet(f, "in Watch")
    asked = f.js("window.upAsked")
    print(f"  /up asked {asked} times by the end of a flight")
    assert asked <= 3, f"/up asked {asked} times in one flight"
    f.press("Escape")
    f.wait(f"{PHASE} === 'done' && {CARD}", timeout=20, what="the end card again")
    saved(f, "the whole app saved, the end card settled")

    # Saved, it opens with the page's network gone: every file is the worker's.
    f.chrome.send("Network.enable")
    f.expected_errors.append("ERR_INTERNET_DISCONNECTED")
    f.chrome.send("Network.emulateNetworkConditions", {"offline": True, "latency": 0, "downloadThroughput": 0, "uploadThroughput": 0})
    f.go(GAME, f"!!navigator.serviceWorker.controller && {PHASE} === 'ready'")
    f.chrome.send("Network.emulateNetworkConditions", {"offline": False, "latency": 0, "downloadThroughput": -1, "uploadThroughput": -1})

    # A first visit again: the game left without a flight.
    f.run("for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const key of await caches.keys()) await caches.delete(key);")
    f.go(GAME, f"{PHASE} === 'ready'")
    f.run("await new Promise((done) => setTimeout(done, 3000))")
    none_yet(f, "on the start card")
    f.run("(await import('/js/router.js')).navigate('/songs')")
    saved(f, "the whole app saved, the game left")


if __name__ == "__main__":
    run("kite_worker", journey, sizes=("phone",))
