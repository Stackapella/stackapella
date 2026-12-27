"""A song tapped on Home before the sheet's own file is in (js/components/song-sheet.js, served late): the sheet is there at
once with the song's name and that it's loading, and is whole in its place once the file comes, with no second tap. When it doesn't
come, the sheet says so and Try again brings it. Closed while it loads, it stays closed.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

HELD = "/js/components/song-sheet.js"
HOME = "/?api=mock&scenario=&as=member"
SHEET = "document.querySelector('[role=dialog]')"
COMING = f"{SHEET}?.querySelector('[data-loading-block]')"
WHOLE = f"{SHEET}?.querySelector('[data-song-start]:not([disabled])')"
CARD = "[...document.querySelectorAll('#home-songs [data-song-card]')].find((c) => c.textContent.includes('Amazing Grace'))"
CDN = {"urlPattern": "https://cdn.jsdelivr.net/*", "requestStage": "Request"}


def journey(f):
    chrome = f.chrome
    held, holding = [], [True]
    serve = chrome.answer_cdn

    def answer(params):
        if holding[0] and params["request"]["url"].split("?")[0].endswith(HELD):
            held.append(params["requestId"])  # left paused: the sheet's code is still on its way
            return
        serve(params)

    def tap(what):
        f.wait(CARD, what="the song's card")
        f.run(f"{CARD}.querySelector('button').click()")
        f.wait(COMING, timeout=3, what=what)

    chrome.answer_cdn = answer
    chrome.send("Network.enable")
    chrome.send("Network.setCacheDisabled", {"cacheDisabled": True})
    chrome.send("Network.setBypassServiceWorker", {"bypass": True})
    chrome.send("Fetch.enable", {"patterns": [{"urlPattern": "*" + HELD + "*", "requestStage": "Request"}, *([CDN] if chrome.cdn else [])]})
    try:
        f.go(HOME, "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
        f.run("document.querySelector('[data-browse-all]')?.click()")
        tap("the sheet at once, loading")
        assert "Amazing Grace" in f.js(f"{SHEET}.querySelector('h1, h2').textContent"), "the sheet doesn't say which song is coming"
        f.no_sideways("the sheet on its way")
        f.shot("coming")
        # Closed while it loads: it stays closed, and a tap opens it again.
        f.press("Escape")
        f.wait(f"!{SHEET}", what="closed while loading")
        tap("the sheet again, loading")
        # It comes: whole in its place, nothing tapped twice.
        assert held, "Home never asked for the sheet's file"
        holding[0] = False
        for request in held:
            chrome.send("Fetch.continueRequest", {"requestId": request})
        f.wait(WHOLE, what="the sheet whole, once its file is in")
        assert not f.js(COMING + " && 1"), "loading beside the whole sheet"
        assert f.js("document.querySelectorAll('[role=dialog]').length") == 1, "two sheets"
        f.press("Escape")
        f.wait(f"!{SHEET}", what="the sheet closed")
        # Opened again, it's in: never the loading again.
        f.run(f"{CARD}.querySelector('button').click()")
        f.wait(WHOLE, what="the sheet at once")

        # It doesn't come, and the one reload a file that fails gets has been had (js/lazy.js): said, with Try again.
        f.expected_errors += ["song-sheet.js", "ERR_FAILED", "Failed to fetch", "Failed to load resource"]
        held.clear()
        holding[0] = True
        f.go(HOME, "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
        f.run("sessionStorage.setItem('stackapella.reloadedFor', location.pathname); document.querySelector('[data-browse-all]')?.click()")
        tap("the sheet, loading")
        deadline = time.time() + 20
        while not held and time.time() < deadline:
            f.js("1")  # lets the paused request's event in
            time.sleep(0.1)
        holding[0] = False
        for request in held:
            chrome.send("Fetch.failRequest", {"requestId": request, "errorReason": "Failed"})
        f.wait(f"{SHEET}?.querySelector('[data-loading-block] [role=alert]')", what="that it didn't load")
        f.shot("failed")
        f.run(f"sessionStorage.setItem('stackapella.reloadedFor', location.pathname); {SHEET}.querySelector('[data-loading-block] button').click()")
        f.wait(WHOLE, what="the sheet after Try again")
    finally:
        holding[0] = False
        chrome.answer_cdn = serve
        chrome.send("Network.setBypassServiceWorker", {"bypass": False})
        chrome.send("Fetch.enable", {"patterns": [CDN]}) if chrome.cdn else chrome.send("Fetch.disable")


if __name__ == "__main__":
    run("sheet_coming", journey)
