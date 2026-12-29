"""The start's whole picture is its one button (docs/design-rules.md, "What plays is stopped and started by touching it"; Hillel, 2026-12-23: "the entire thing should be
clickable to start and stop"), against the mock, by real presses: a tap in the sky turns the mic on. A drag doesn't, nor a tap the moment after a sheet closes, nor one on the song's
own chip, which opens the songs; and with a friend's flight, where there are two ways to sing, a tap on the picture chooses none.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT  # noqa: E402
from kite_with import GIVEN, here  # noqa: E402

TOUCH = "document.querySelector('[data-flight-start-touch]')"
# A place on the picture itself, clear of every chip: where the page would give the press to it.
SKY = f"""(() => {{ for (let y = innerHeight * 0.3; y < innerHeight * 0.75; y += 12) for (const x of [0.25, 0.75, 0.12]) {{ const at = [innerWidth * x, y];
    if (document.elementFromPoint(...at) === {TOUCH}) return at; }} return null; }})()"""


def press(f, at, to=None, held=0.05):
    """Down at one place, up at the same or another."""
    (x, y), (to_x, to_y) = at, to or at
    send = lambda kind, x, y: f.chrome.send("Input.dispatchMouseEvent", {"type": kind, "x": x, "y": y, "button": "left", "buttons": 1, "clickCount": 1})  # noqa: E731
    send("mousePressed", x, y)
    if to:
        send("mouseMoved", (x + to_x) / 2, (y + to_y) / 2)
        send("mouseMoved", to_x, to_y)
    time.sleep(held)
    send("mouseReleased", to_x, to_y)


def ready(f):
    f.wait(f"{PHASE} === 'ready' && {ROOT}.dataset.kiteDrawn === '' && {SKY}", timeout=60, what="the start, painted")
    time.sleep(1)


def stays(f, why):
    time.sleep(0.5)
    assert f.js(PHASE) == "ready", f"{why}: it's {f.js(PHASE)}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1'); sessionStorage.setItem('stackapella.mockFlightShares', '1')")
    f.go("/fly-the-song", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    ready(f)
    x, y = f.js(SKY)
    assert f.js(f"{TOUCH}.getAttribute('aria-hidden')") == "true", "a screen reader and the keyboard have the button, once"
    press(f, (x, y), (x + 40, y - 30))
    stays(f, "a drag started it")
    press(f, (x, y), held=0.9)
    stays(f, "a finger resting there started it")

    chip = f.js("(() => { const r = document.querySelector('[data-flight-choose]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()")
    press(f, chip)
    f.wait("document.querySelector('[data-flight-four]')", what="the songs, by their own button")
    assert not f.js(TOUCH), "under the songs the picture starts nothing"
    # The tap is made in the page the moment the start is back: sent from here, a busy computer could bring it after the wait it's meant to fall in.
    f.run("""(() => { const seen = new MutationObserver(() => { const start = %s; if (!start) return; seen.disconnect();
        requestAnimationFrame(() => { const at = { bubbles: true, isPrimary: true, clientX: %s, clientY: %s }; start.dispatchEvent(new PointerEvent('pointerdown', at)); start.dispatchEvent(new MouseEvent('click', at)); window.tappedAtOnce = true; }); });
        seen.observe(document.body, { childList: true, subtree: true }); })()""" % (TOUCH, x, y))
    f.press("Escape")
    f.wait("window.tappedAtOnce", what="the start again, tapped at once")
    stays(f, "the tap right after a sheet closed started it")

    time.sleep(0.5)
    press(f, (x, y))
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="a tap on the picture turned the mic on")

    # Two ways to sing: which one is theirs to say.
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run(GIVEN)
    here(f, "/fly-the-song?with=abc123abc123")
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-ways]')", timeout=60, what="a friend's flight")
    time.sleep(1)
    assert not f.js(TOUCH), "with two ways, the picture chooses none"
    under = f"(([x, y]) => document.elementFromPoint(x, y)?.closest('button, a, input, label')?.innerText ?? null)"
    print("  under the finger, where the start's own picture was:", f.js(f"{under}([{x}, {y}])"))
    place = f.js(f"(() => {{ for (let y = innerHeight * 0.3; y < innerHeight * 0.75; y += 12) for (const x of [0.25, 0.75, 0.12, 0.5]) {{ const at = [innerWidth * x, y]; if (document.elementFromPoint(...at)?.closest('[data-kite]') && {under}(at) === null) return at; }} return null; }})()")
    assert place, "some of the picture is in sight beside the ways"
    press(f, place)
    stays(f, "a tap on the picture chose a way")


if __name__ == "__main__":
    run("kite_tap", journey, sizes=("phone", "desktop"))
