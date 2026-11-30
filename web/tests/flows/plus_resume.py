"""Plus finishes what you tapped (docs/next-batch-2026-11-30.md item 2), against the mock: a member past the free 3 mixes
taps Export on a fourth song, meets the Plus sheet (mix_download) and taps Get Plus. Back from Checkout on Plus, the
Plus page goes straight back to the song, and the mix it stopped downloads by itself with "You're on Plus. Your mix of
… is downloading.", no second tap. Done once: the song opened again later makes nothing more.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects  # noqa: E402
from mix_download import CATCH, EXPORT, SONG, mixes, open_export, t  # noqa: E402


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    clear_projects(f)
    project_id = f.js(SONG)
    mixes(f, {"used": 3, "limit": 3, "projects": ["a", "b", "c"]})
    open_export(f, project_id)
    f.wait("document.querySelector('[data-export-plus]')", what="a fourth song, Plus")
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait("document.querySelector('[data-plus-moment][data-moment=mix_download]')", what="the Plus sheet for the mix")
    f.run("document.querySelector('[data-plus-moment] [data-plus-go]').click()")
    f.wait("location.pathname === '/plus'", what="the Plus page")
    kept = json.loads(f.js("sessionStorage.getItem('stackapella.plus.next')"))
    assert kept["action"]["projectId"] == project_id and kept["action"]["request"]["format"], kept

    # Back from Checkout, on Plus (the mock's account now Plus): the page goes back to the song, and the mix downloads.
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": CATCH})
    f.go("/plus?api=mock&as=plus", "document.querySelector('#app')")
    f.wait(f"location.pathname === '/p/{project_id}'", timeout=30, what="back at the song by itself")
    f.wait("(window.downloads ?? []).length === 1", timeout=90, what="the mix, made with no second tap")
    said = t(f, "plus.resumed.mixDownload", {"song": "Mix test"})
    f.wait(f"document.body.innerText.includes({json.dumps(said)})", what="You're on Plus. Your mix … is downloading.")
    f.shot("resumed")
    assert f.js("sessionStorage.getItem('stackapella.plus.resume')") is None, "what Plus finished is still waiting"
    assert f.js("sessionStorage.getItem('stackapella.plus.next')") is None, "the way back is still kept"

    # Once: the song opened again makes nothing more.
    f.go(f"/p/{project_id}?api=mock&as=plus", "document.querySelector('header')")
    f.wait("(await import('/js/stores/session.js')).session.parts.length === 1", what="the studio again")
    import time
    time.sleep(2)
    assert f.js("(window.downloads ?? []).length") == 0, "the mix made again"

    # When it can't be made: said in a toast whose own button tries again ("Download it"), never behind a menu.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    second = f.js(SONG)
    mixes(f, {"used": 3, "limit": 3, "projects": ["a", "b", "c"]})
    open_export(f, second)
    f.wait("document.querySelector('[data-export-plus]')", what="a fourth song, Plus")
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait("document.querySelector('[data-plus-moment] [data-plus-go]')", what="the Plus sheet")
    f.run("document.querySelector('[data-plus-moment] [data-plus-go]').click()")
    f.wait("location.pathname === '/plus'", what="the Plus page")
    fail_once = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "(() => { const make = URL.createObjectURL; let first = true; URL.createObjectURL = function (...args) { if (first) { first = false; throw new Error('a file that could not be made'); } return make.apply(this, args); }; })();"})["identifier"]
    f.expected_errors.append("a file that could not be made")
    f.go("/plus?api=mock&as=plus", "document.querySelector('#app')")
    f.wait(f"location.pathname === '/p/{second}'", timeout=30, what="back at the song")
    failed = t(f, "plus.resumed.failed", {"what": t(f, "plus.resumed.what.mixDownload")})
    f.wait(f"document.body.innerText.includes({json.dumps(failed)})", timeout=90, what="it didn't start, said")
    again = t(f, "plus.resumed.again.mixDownload")
    f.shot("failed")
    f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": fail_once})
    f.click(again)
    f.wait("(window.downloads ?? []).length === 1", timeout=90, what="the mix, from the toast's own button")


if __name__ == "__main__":
    run("plus_resume", journey)
