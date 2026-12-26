"""Fly again pressed at once, against the mock: a tap brings the end card in the moment the song ends, and the button is pressed (twice) before the take is kept. That flight
is then there to sing over, as it is a moment later, kept whole on the device, and nothing has begun by itself. With nothing kept of it after all, it's the start
card just the same: a phone lets the mic and the sound begin only in a tap, so after the wait neither is asked for until the card's own button is pressed.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_layers import KEPT, OVER  # noqa: E402
from kite_watch import FIND  # noqa: E402

# Every time the mic or the app's sound is asked for, from here on.
ASKED = """(() => { window.asked = []; const devices = navigator.mediaDevices; const open = devices.getUserMedia.bind(devices); devices.getUserMedia = (...a) => { window.asked.push('mic'); return open(...a); };
    const wake = AudioContext.prototype.resume; AudioContext.prototype.resume = function () { window.asked.push('sound'); return wake.call(this); }; return true; })()"""
# From the song's end, a tap a frame until the card is there; then the button, twice.
AT_ONCE = f"""(() => {{ window.pressed = null; requestAnimationFrame(function look() {{ if (window.pressed) return; requestAnimationFrame(look); if ({PHASE} !== 'done') return;
    const button = document.querySelector('[data-kite-end] [data-kite-again]'); if (!button || button.closest('[inert]')) return void {ROOT}.click();
    window.pressed = {{ kept: !document.querySelector('[data-kite-watch]').disabled }}; button.click(); button.click(); window.then?.(); }}); }})()"""


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    f.js(SING)
    f.js(AT_ONCE)
    f.js(ASKED)
    f.wait("window.pressed", timeout=90, what="Fly again pressed as soon as the card is there")
    assert f.js("window.pressed.kept") is False, "the take was kept already: nothing was waited for"
    f.wait(f"{PHASE} === 'ready' && {OVER}", timeout=10, what="that flight to sing over")
    # In the device's own store: the sound first, and what flew it a moment behind it, as anything said of a part is.
    f.wait(f"{KEPT}.then((kept) => kept.length === 1 && kept[0][3] > 0)", timeout=10, what="that flight kept whole on the device")
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    assert f.js(f"{PHASE} === 'ready' && !!{OVER}"), "something began by itself"
    assert f.js("window.asked") == [], f"asked for with no tap: {f.js('window.asked')}"
    f.no_sideways("over the flight just sung")
    f.shot("over-at-once")

    # Once more, on their own, and this time nothing of it is kept, as is known a moment after the button (the take itself is kept within a fifth of a second here).
    lift_off(f)
    f.js(SING)
    f.js(FIND)
    f.run("window.then = () => { window.asked.length = 0; setTimeout(() => { window.unkept = game.ui.take === null; game.ui.take = false; }); }")
    f.js(AT_ONCE)
    f.wait("window.pressed", timeout=90, what="Fly again pressed as soon as the card is there")
    assert f.js("window.pressed.kept") is False, "the take was kept already: nothing was waited for"
    f.wait("window.unkept !== undefined", what="nothing kept")
    assert f.js("window.unkept"), "the take was kept before it could be said that it wasn't"
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-start-button]')", timeout=10, what="the start card, for a tap of its own")
    f.run("await new Promise((r) => setTimeout(r, 2500))")
    assert f.js(PHASE) == "ready" and f.js("window.asked") == [], f"asked for with no tap: {f.js('window.asked')}, {f.js(PHASE)}"
    f.shot("nothing-kept")
    lift_off(f)
    assert {"mic", "sound"} <= set(f.js("window.asked")), "its button opens both"


run("kite_again", journey)
