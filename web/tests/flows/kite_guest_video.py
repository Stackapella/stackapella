"""A guest saves their flight's video with no account (Hillel, 2026-12-27): from Share, beside the account a link takes. It's made on this device and nothing is sent for it. On a
phone it goes through the phone's own sheet, the way into Photos, or is downloaded; at a computer it's downloaded. The first is free, as an account's is, and once it's saved another flight's asks for Plus. Made to the end on one size (FLOW_FILM, the
phone's unless asked: it takes as long as the song).
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, SING, WHOLE_ONLY, lift_off  # noqa: E402
from kite_guest import GUEST, OPEN  # noqa: E402
from kite_saved import END  # noqa: E402
from share_looks import paper_sheet, words_fit  # noqa: E402

VIDEO = "document.querySelector('[data-share-just-video]')"
SAVE = "document.querySelector('[data-save-video]')"
FILMING = "document.querySelector('[data-flight-filming]')"
PLUS = "document.querySelector('[data-plus-moment]')"
HERE = "JSON.parse(localStorage.getItem('stackapella.flightVideoHere'))"


# A device with a share sheet of its own, that takes a file: what it's given is kept, and nothing opens.
SHEET = "window.handed = []; navigator.canShare = () => true; navigator.share = async ({ files }) => void window.handed.push([files[0].type, files[0].size, files[0].name]);"


def share(f, what):
    f.run("document.querySelector('[data-kite-share]').click()")
    f.wait(f"{GUEST} && {VIDEO}", timeout=30, what=f"{what}: a guest's Share, with the video")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": WHOLE_ONLY})
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run(OPEN + "localStorage.removeItem('stackapella.flightVideoHere')")
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": SHEET})
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    f.wait(f"{END} && document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=30, what="the take kept")

    share(f, "after a flight")
    assert f.js(f"{GUEST}.querySelectorAll('a, button').length") == 2 and f.js("!!document.querySelector('[data-share-signup]')"), "a link takes an account, the video doesn't"
    f.no_sideways("a guest's Share")
    paper_sheet(f, "a guest's Share")
    words_fit(f, "a guest's Share")
    f.shot("share")
    f.run(f"{VIDEO}.click()")
    f.wait(f"{SAVE} && document.querySelector('[data-film-free]')", what="the first one is free")
    assert t(f, "plus.sheet.videoFlight") in f.js("document.querySelector('[role=dialog]').innerText") and t(f, "home.plus") not in f.js(f"{SAVE}.textContent"), "what it is, with no Plus mark"
    f.no_sideways("the video")
    paper_sheet(f, "the video")
    words_fit(f, "the video")
    f.shot("video")
    f.run("document.querySelector('[data-share-back]').click()")
    f.wait(GUEST, what="back to the link")
    f.run(f"{VIDEO}.click()")
    f.wait(SAVE, what="the video again")

    # Made here, and nothing asked of the server for it.
    f.run(f"globalThis.mockBodies = []; {SAVE}.click()")
    f.wait(f"Number({FILMING}?.querySelector('[role=progressbar]').getAttribute('aria-valuenow')) >= 8", timeout=90, what="the film under way")
    f.shot("making")
    if os.environ.get("FLOW_FILM", "phone") != f.size:
        f.run("document.querySelector('[data-flight-film-stop]').click()")
        f.wait(SAVE, what="stopped")
        assert f.js(HERE) is None, "one that was stopped isn't the free one"
        return
    f.wait("document.querySelector('a[download$=\".mp4\"]')", timeout=150, what="the film")
    if f.size == "phone":  # the smallest too: what sends it stands under it, nothing to scroll to
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 320, "height": 568, "deviceScaleFactor": 2, "mobile": True})
        f.run("await new Promise((r) => setTimeout(r, 700))")
        f.shot("made-320")
        low = f.js("(() => { let box = document.querySelector('[data-flight-filmed]'); while (box.parentElement && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement; const sheet = box.getBoundingClientRect(); return [...document.querySelectorAll('[data-flight-filmed] .fly-btn')].map((b) => Math.round(Math.min(sheet.bottom, innerHeight) - b.getBoundingClientRect().bottom)); })()")
        assert low and min(low) >= 8, f"the finished video's buttons are cut at 320 px: {low}"
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 2, "mobile": True})
    film = f.js("(async () => { const blob = await (await fetch(document.querySelector('a[download$=\".mp4\"]').href)).blob(); return [blob.type, blob.size]; })()")
    assert film[0] == "video/mp4" and film[1] > 1_000_000, film
    sent = f.js("globalThis.mockBodies.map((one) => one.operation)")
    # The day's anonymous counts and the live view's beat (an area and a page, nobody's) go on as on any screen.
    assert not [name for name in sent if not name.startswith("usage") and name != "live.beat"], f"sent for a guest's video: {sent}"
    label = json.dumps(t(f, "share.video.share"))
    assert f.js(f"[...document.querySelectorAll('[data-share-film] button')].some((b) => b.textContent.trim() === {label})") is (f.size == "phone"), "the phone's own sheet on a phone, Download alone at a computer"
    assert f.js(HERE) is None, "made isn't saved"
    f.no_sideways("the video, ready")
    f.shot("ready")
    if f.size == "phone":
        f.run(f"[...document.querySelectorAll('[data-share-film] button')].find((b) => b.textContent.trim() === {label}).click()")
        f.wait("window.handed.length === 1", what="the phone's own sheet")
        assert f.js("window.handed[0]")[:2] == film, f"the file itself: {f.js('window.handed')}"
    else:
        f.run("const a = document.querySelector('a[download$=\".mp4\"]'); a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click()")
    f.wait(f"{HERE}?.take", what="the free one, saved")

    # That flight's again is theirs; another flight's is Plus's.
    assert not f.js("!!document.querySelector('[data-another-video]')"), "nothing about it can be chosen: no other to make"
    f.press("Escape")
    f.wait(f"{END} && !document.querySelector('[data-share-film]')", timeout=20, what="the end card, the video saved")
    share(f, "for the same flight again")
    f.run(f"{VIDEO}.click()")
    f.wait(f"{SAVE} && !document.querySelector('[data-film-free]')", what="the same flight's, theirs")
    assert t(f, "home.plus") not in f.js(f"{SAVE}.textContent"), "the same flight's again"
    f.run("localStorage.setItem('stackapella.flightVideoHere', JSON.stringify({ take: '00000000-0000-4000-8000-000000000001', said: false }))")
    f.press("Escape")
    f.wait(f"{END} && !document.querySelector('[data-share-film]')", timeout=20, what="the end card")
    share(f, "once the free one was another's")
    f.run(f"{VIDEO}.click()")
    f.wait(f"{SAVE}?.textContent.includes({json.dumps(t(f, 'home.plus'))})", what="the button says it's Plus")
    f.run(f"{SAVE}.click()")
    f.wait(PLUS, what="Plus's sheet")
    f.wait_text(t(f, "kite.video.plus"))
    f.no_sideways("Plus's sheet")
    f.shot("plus")


if __name__ == "__main__":
    run("kite_guest_video", journey)
