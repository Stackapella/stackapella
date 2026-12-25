"""The landing's player (pages/landing.blade.php, js/public/mixer.js), on the real server's home page: Play sings the
song on the audio clock and the words light up in turn; a lane pressed mid-song is heard alone without stopping the
song, and pressed again brings all four back; Stop ends it and puts it back at its start. Language and appearance flips light
and dark and is kept, the visitor still on the home (a look
change never moves you: Hillel, 2026-11-30). The recorded voices are stubbed as landing_page.py stubs them (this machine's database has none);
the whole page is landing_page.py's. Needs the server's page:
`python3 -I tests/flows/landing_integration.py http://127.0.0.1:8000`.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from landing_page import FLIP, READY, STATE, VOICES  # noqa: E402

PAGE = "document.getElementById('lnf')"
THEME = "document.documentElement.dataset.theme"
HERE = "location.pathname + location.search"

def landed(f, path, what):
    f.wait(f"{HERE} === {path!r} && document.readyState === 'complete'", timeout=15, what=what)


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": VOICES})
    f.go("/", READY)
    assert f.js("[...document.querySelectorAll('[data-lnf-lanes] [data-voice]')].map((v) => v.dataset.voice)") == ["soprano", "alto", "tenor", "bass"], "the four lanes"
    assert f.js("document.querySelectorAll('[data-voice][data-solo], [data-voice][data-off]').length") == 0, "every voice on, none alone, at first"
    assert f.js("document.documentElement.scrollWidth <= innerWidth"), "no sideways scrolling"
    f.shot("ready")

    f.run("document.querySelector('[data-lnf-play]').click()")
    f.wait(f"{PAGE}.hasAttribute('data-playing')", timeout=40, what="playing")
    f.wait("document.querySelectorAll('.lnf-line [data-done]').length >= 2", timeout=20, what="the words lit in turn")
    assert f.js("document.querySelectorAll('.lnf-line [data-now]').length") == 1, "one word lit at a time"
    before = f.js(STATE)

    # A lane mid-song: that voice alone, the song carrying on; again, and all four are back.
    f.run("document.querySelector('[data-voice=alto] [data-hear-alone]').click()")
    f.wait("document.querySelector('[data-voice=alto]').hasAttribute('data-solo')", timeout=20, what="the alto alone")
    assert f.js("[...document.querySelectorAll('[data-voice][data-off]')].map((v) => v.dataset.voice)") == ["soprano", "tenor", "bass"], "the others step back"
    time.sleep(1)
    alone = f.js(STATE)
    assert alone["playing"] and alone["p"] > before["p"], f"the song carries on: {before['p']} then {alone['p']}"
    f.shot("alone")
    f.run("document.querySelector('[data-voice=alto] [data-hear-alone]').click()")
    f.wait("!document.querySelector('[data-voice][data-solo], [data-voice][data-off]')", timeout=20, what="all four again")

    # Stop: back at its start.
    f.run("document.querySelector('[data-play]').click()")
    f.wait(f"!{PAGE}.hasAttribute('data-playing')", timeout=10, what="stopped")
    time.sleep(0.5)
    assert f.js(STATE)["time"].startswith("0:00"), "Stop puts the song back at its start"

    # Light and dark by the top line's Language and appearance, kept for the next page. The visitor
    # stays on the home.
    was = f.js(THEME)
    f.run(FLIP)
    f.wait(f"{THEME} !== {was!r}", timeout=5, what="the other look")
    time.sleep(0.8)
    assert f.js(HERE) == "/", f"a light or dark picked keeps the visitor on the home: {f.js(HERE)}"
    now = f.js(THEME)
    assert was.endswith("-light") != now.endswith("-light"), f"the switch flips light and dark: {was} then {now}"
    f.go("/pricing", "document.querySelector('main')")
    assert f.js(THEME) == now, "the choice is kept on the next page"
    f.go("/", READY)
    f.run(FLIP)
    f.wait(f"{THEME} === {was!r}", timeout=5, what="the first look again")


if __name__ == "__main__":
    run("landing_integration", journey)
