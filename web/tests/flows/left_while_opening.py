"""A page left while the browser is still making the app's storage (js/db.js, `freeTheOpening`): Chrome keeps such a page for Back half way through it, and
the next page's storage waited for it, 2 seconds at the least, with no error. Now the next page's asking has it dropped, and its storage opens at once.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

SPY = """window.asked = []; { const open = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) { const r = open.apply(this, a);
    if (a[0] === 'stackapella') { const one = { at: performance.now(), took: null }; window.asked.push(one); r.addEventListener('success', () => (one.took = performance.now() - one.at)); } return r; }; }
    addEventListener('pagehide', (event) => sessionStorage.setItem('left', JSON.stringify({ open: window.asked.some((one) => one.took !== null) })));"""


def leave(f, ready):
    """The app opened, left as soon as `ready`, and what the page left and the next one's storage say."""
    f.chrome.send("Page.navigate", {"url": f.base + "/?api=mock&scenario="})
    deadline = time.time() + 20
    while not f.chrome.evaluate(f"location.pathname === '/' && !!({ready})"):
        assert time.time() < deadline, f"the app never got to {ready}"
        time.sleep(0.005)
    f.go("/courses", "window.asked?.[0]?.took != null")
    return f.js("({ ...JSON.parse(sessionStorage.getItem('left')), took: Math.round(window.asked[0].took) })")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": SPY})
    early = leave(f, "window.asked?.length")
    assert early["took"] < 1500, f"the next page waited for the one left: {early}"
    later = leave(f, "window.asked?.[0]?.took != null")
    assert later["open"] and later["took"] < 1500, f"left once it's open: {later}"


if __name__ == "__main__":
    run("left_while_opening", journey)
