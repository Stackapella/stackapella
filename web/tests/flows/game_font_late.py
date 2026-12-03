"""Game mode when its pixel face arrives late (ai-voice, 2026-12-03: a button's label sometimes drawn smaller than the same
button elsewhere, "Open Thursday Singers", "Sing Amazing Grace"): the face's file is held while Home lays out, then let
through; every visible button in the pixel face then draws its label at the size it has when laid out afresh, never the
size measured against the fallback face. Home past the first week, a director (Your choir's Open, the plan's buttons),
on a phone and a desktop.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from home_today import SEED  # noqa: E402
from safari_risk import away  # noqa: E402

FONT = "/fonts/stackapella-pixel.woff2"
# Each visible pixel-face button: its label's width as drawn, then as laid out afresh (font-size-adjust nudged by a
# hair, which makes the browser size the face again), and the difference.
STALE = """JSON.stringify([...document.querySelectorAll('SCOPE button, SCOPE a[class*="btn"]')].filter((b) => b.offsetParent && /Stackapella Pixel/.test(getComputedStyle(b).fontFamily) && b.textContent.trim())
  .map((b) => { const r = document.createRange(); r.selectNodeContents(b); const drawn = r.getBoundingClientRect().width;
    const was = b.style.fontSizeAdjust; b.style.fontSizeAdjust = String(parseFloat(getComputedStyle(b).fontSizeAdjust.replace(/[^0-9.]/g, '')) + 0.0001);
    const fresh = r.getBoundingClientRect().width; b.style.fontSizeAdjust = was;
    return { label: b.textContent.trim().slice(0, 30), drawn: Math.round(drawn), fresh: Math.round(fresh) }; })
  .filter((x) => x.fresh > 0 && Math.abs(x.drawn - x.fresh) / x.fresh > 0.05))"""


def late_face(f, path, ready, scope="#app"):
    """Opens `path` with the pixel face held until it's laid out, lets the face through, and checks every pixel-face
    button in `scope` is drawn at its fresh size."""
    chrome = f.chrome
    serve = chrome.answer_cdn
    held = []
    holding = [True]

    def answer(params):
        if holding[0] and params["request"]["url"].split("?")[0].endswith(FONT):
            held.append(params["requestId"])
            return
        serve(params)

    chrome.answer_cdn = answer
    chrome.send("Network.enable")
    chrome.send("Network.setCacheDisabled", {"cacheDisabled": True})
    patterns = [{"urlPattern": "*" + FONT + "*", "requestStage": "Request"}]
    if chrome.cdn:
        patterns.append({"urlPattern": "https://cdn.jsdelivr.net/*", "requestStage": "Request"})
    chrome.send("Fetch.enable", {"patterns": patterns})
    try:
        f.go(path, ready)
        deadline = time.time() + 15
        while not held and time.time() < deadline:
            f.js("1")
            time.sleep(0.1)
        assert held, "the pixel face was never asked for"
        time.sleep(1.5)  # Home laid out on the fallback face
        assert not f.js("document.fonts.check('16px \"Stackapella Pixel\"')"), "the face came in while held"
        holding[0] = False
        for request in held:
            chrome.send("Fetch.continueRequest", {"requestId": request})
        f.wait("document.fonts.check('16px \"Stackapella Pixel\"')", timeout=15, what="the pixel face, let through")
        time.sleep(1.0)
        stale = json.loads(f.js(STALE.replace("SCOPE", scope)))
        f.shot("face-late")
        assert stale == [], f"buttons still sized for the fallback face after the pixel face came in: {stale}"
    finally:
        holding[0] = False
        chrome.answer_cdn = serve
        chrome.send("Fetch.disable") if not chrome.cdn else chrome.send("Fetch.enable", {"patterns": [{"urlPattern": "https://cdn.jsdelivr.net/*", "requestStage": "Request"}]})


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run(SEED % 12)
    away(f, 1)
    late_face(f, "/?api=mock&scenario=&as=member", "document.querySelector('[data-plan], [data-lead]')")


if __name__ == "__main__":
    run("game_font_late", journey)
