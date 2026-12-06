"""Calm dark's default is Graphite (Hillel, 2026-12-06: "check that for dark mode, the default is graphite"): (a) a fresh
device in calm dark gets graphite-dark; (b) game mode on then off, with no colour chosen, is Graphite again and stores no
colour (Stage is only game mode's default, never kept as a choice); (c) signing in brings the account's colour over an
older one on the device, and it stays after signing out and in again; (d) the first paint and the browser bar are
Graphite's, not black. Calm (serious) runs only: game mode's own dark is Stage by design.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

GRAPHITE = "#151617"
THEME = "document.documentElement.dataset.theme"
STORED = "JSON.parse(localStorage.getItem('stackapella.appearance') || '{}')"
INK = "getComputedStyle(document.body).backgroundColor"


def fresh(f):
    """A device that has chosen nothing: no look kept, no shared cookie."""
    f.chrome.send("Network.clearBrowserCookies", {})
    f.run("localStorage.removeItem('stackapella.appearance'); sessionStorage.removeItem('stackapella.mockAppearance');")


def journey(f):
    if f.skin != "serious":
        return
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    fresh(f)
    # (a) and (d): a fresh device, calm dark, from its first paint.
    f.go("/?api=mock&scenario=&as=signedOut", "document.documentElement.dataset.theme")
    assert f.js(THEME) == "graphite-dark", f"a fresh calm dark device: {f.js(THEME)}"
    assert f.js(INK) == "rgb(21, 22, 23)", f"the first paint's ground: {f.js(INK)}"
    bar = f.js("document.querySelector('meta[name=theme-color]')?.content")
    assert bar and bar.lower() != "#000000", f"the browser bar is black: {bar}"
    print("BAR", bar)
    # (b) game mode on, then off, no colour chosen: Graphite again, and nothing keeps Stage as a choice.
    f.run("window.stackapellaTheme.choose({ skin: 'game' })")
    f.wait(f"{THEME} === 'stage-dark'", what="game mode's own dark")
    f.run("window.stackapellaTheme.choose({ skin: 'serious' })")
    f.wait(f"{THEME} === 'graphite-dark'", what="Graphite after game mode")
    assert f.js(f"{STORED}.colour ?? null") is None, f"a colour kept though none was chosen: {f.js(STORED)}"
    f.go("/?api=mock&scenario=&as=signedOut", "document.documentElement.dataset.theme")
    assert f.js(THEME) == "graphite-dark" and f.js(INK) == "rgb(21, 22, 23)", f"after game mode and a reload: {f.js(THEME)}"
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
