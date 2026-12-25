"""Calm dark's default is Graphite (Hillel, 2026-12-06: "check that for dark mode, the default is graphite"): (a) a fresh
device in calm dark gets graphite-dark; (b) a device that had game mode on, with no colour chosen, is Graphite too and stores no
colour; (c) signing in brings the account's colour over an
older one on the device, and it stays after signing out and in again; (d) the first paint and the browser bar are
Graphite's own night paper, not black.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

NIGHT = "rgb(20, 26, 64)"  # Graphite's ground since the painted app (css/painted.css, 2026-12-24)
THEME = "document.documentElement.dataset.theme"
STORED = "JSON.parse(localStorage.getItem('stackapella.appearance') || '{}')"
INK = "getComputedStyle(document.body).backgroundColor"


def fresh(f):
    """A device that has chosen nothing: no look kept, no shared cookie."""
    f.chrome.send("Network.clearBrowserCookies", {})
    f.run("localStorage.removeItem('stackapella.appearance'); sessionStorage.removeItem('stackapella.mockAppearance');")


def journey(f):
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    fresh(f)
    # (a) and (d): a fresh device, calm dark, from its first paint.
    f.go("/?api=mock&scenario=&as=signedOut", "document.documentElement.dataset.theme")
    assert f.js(THEME) == "graphite-dark", f"a fresh calm dark device: {f.js(THEME)}"
    assert f.js(INK) == NIGHT, f"the first paint's ground: {f.js(INK)}"
    bar = f.js("document.querySelector('meta[name=theme-color]')?.content")
    assert bar and bar.lower() == "#141a40", f"the browser bar isn't the page's night: {bar}"
    print("BAR", bar)
    # (b) a device that had game mode on, no colour chosen: Graphite, and nothing keeps a colour as a choice.
    f.run("localStorage.setItem('stackapella.appearance', JSON.stringify({ skin: 'game', at: Date.now() }))")
    f.go("/?api=mock&scenario=&as=signedOut", "document.documentElement.dataset.theme")
    assert f.js(THEME) == "graphite-dark" and f.js(INK) == NIGHT, f"a device that had game mode on: {f.js(THEME)}"
    assert f.js(f"{STORED}.colour ?? null") is None, f"a colour kept though none was chosen: {f.js(STORED)}"
    # (c) the account's colour over an older one on this device, and still after signing out and in again.
    now = f.js("Date.now()")
    f.run(f"""localStorage.setItem('stackapella.appearance', JSON.stringify({{ mode: 'dark', colour: 'midnight', skin: 'serious', at: {now} - 86400000 }}));
        localStorage.removeItem('stackapella.appearanceSynced');
        sessionStorage.setItem('stackapella.mockAppearance', {json.dumps(json.dumps({"mode": "dark", "skin": "serious", "colour": "graphite", "accent": "sky"}))});""")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.wait(f"{THEME} === 'graphite-dark' && document.documentElement.dataset.accent === 'sky'", what="the account's Graphite and sky")
    f.go("/?api=mock&scenario=&as=signedOut", "document.documentElement.dataset.theme")
    assert f.js(THEME) == "graphite-dark", f"signed out again: {f.js(THEME)}"
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.wait(f"{THEME} === 'graphite-dark'", what="signed in again")
    fresh(f)


if __name__ == "__main__":
    run("theme_default", journey)
