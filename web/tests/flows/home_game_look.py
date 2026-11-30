"""Game mode is a look on the page you're on, never a page of its own (Hillel, 2026-11-30: "i notice enabling game mode taekes
me to an /arcade URL, i expect to stay on the same page"; before it, "i see the new version flash for a secod then it switches
to an older version", the home handing over to the arcade home of 2026-11-24). On a phone and a desktop:
- the look holds: at the home, a fresh visitor in the device's dark and light, game mode chosen light and dark, and serious
  mode chosen: the home is the only page that ever shows, and 3 s on it looks as it first painted (its skin, theme and
  sheets: game mode's own dress, css/landing-game.css, from the first paint);
- the Game mode switch turns the look and nothing else: on and off, the home stays at its address, as /pricing does;
- in Spanish, game mode chosen stays at /es;
- the arcade home's old address goes to the home for good, its ?ref kept, and /es/arcade to /es.
Needs the real server (site pages):

    python3 -I tests/flows/home_game_look.py http://127.0.0.1:8552
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import flow  # noqa: E402

SITE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8081"
HERE = "location.pathname + location.search"
# What a page looks like, as the visitor sees it: where it is, shown or not, its skin and theme, and its sheets.
LOOK = "(() => { const r = document.documentElement; return { path: location.pathname + location.search, shown: getComputedStyle(r).visibility !== 'hidden', skin: r.dataset.skin || '', theme: r.dataset.theme || '', sheets: [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => new URL(l.href, location.href).pathname) }; })()"
# Each page's first frame (the frame before its first paint), kept for the tab.
FIRST_FRAMES = "requestAnimationFrame(() => { try { const all = JSON.parse(sessionStorage.getItem('firstFrames') || '[]'); all.push(" + LOOK + "); sessionStorage.setItem('firstFrames', JSON.stringify(all)); } catch (e) {} });"
SWITCH = "([...document.querySelectorAll('[data-game-toggle]')].find((t) => t.getClientRects().length) ?? document.querySelector('[data-game-toggle]'))"
FORGET = "localStorage.removeItem('stackapella.appearance'); document.cookie = 'sa_theme=; path=/; max-age=0';"


def store(f, look):
    f.run(FORGET + (f"localStorage.setItem('stackapella.appearance', JSON.stringify({{ ...{json.dumps(look)}, at: Date.now() }}));" if look else ""))


def landed(f, path, what):
    f.wait(f"{HERE} === {path!r} && document.readyState === 'complete'", timeout=15, what=what)


def holds(f, look, path, what, shot=None):
    """At `path` with `look` stored (None: none, a fresh visitor): only that page shows, and 3 s on it looks as it first painted."""
    store(f, look)
    f.run("sessionStorage.setItem('firstFrames', '[]')")
    f.go(path, "document.readyState === 'complete'")
    landed(f, path, what)
    time.sleep(3)
    frames = json.loads(f.js("sessionStorage.getItem('firstFrames')") or "[]")
    now = f.js(LOOK)
    shown = [frame for frame in frames if frame["shown"]]
    assert shown, f"{what}: no page painted: {frames}"
    assert all(frame["path"] == path for frame in shown), f"{what}: another page showed: {shown}"
    assert shown[0] == now, f"{what}: the look changed after the first paint: {shown[0]} then {now}"
    if look and look.get("skin") == "game":
        assert now["skin"] == "game" and "/css/landing-game.css" in now["sheets"], f"{what}: not the home's game dress: {now}"
    if shot:
        f.shot(shot)


def switch_stays(f, path, what):
    """The Game mode switch, on then off: the look turns, the address never does."""
    store(f, {"skin": "serious", "mode": "dark"})
    f.go(path, "document.readyState === 'complete'")
    landed(f, path, what)
    f.run(f"{SWITCH}.click()")
    f.wait(f"document.documentElement.dataset.skin === 'game' && {SWITCH}.getAttribute('aria-checked') === 'true'", what=f"{what}: game mode on")
    time.sleep(2)
    assert f.js("location.pathname") == path, f"{what}: game mode on moved the page to {f.js(HERE)}"
    assert f.js("!!document.querySelector('link[data-game-css]')?.sheet"), f"{what}: game mode on without its dress"
    f.run(f"{SWITCH}.click()")
    f.wait("document.documentElement.dataset.skin === 'serious'", what=f"{what}: game mode off")
    time.sleep(1)
    assert f.js("location.pathname") == path, f"{what}: game mode off moved the page to {f.js(HERE)}"


def journey(f):
    # Each look stored here is the visitor's own (a serious run's pinned skin would overwrite it on every page).
    if f.skin_pin:
        f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": f.skin_pin["identifier"]})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FIRST_FRAMES})
    f.go("/", "document.readyState === 'complete'")

    holds(f, None, "/", "a fresh visitor, the device dark")
    f.scheme("light")
    holds(f, None, "/", "a fresh visitor, the device light")
    holds(f, {"skin": "game", "gameMode": "light"}, "/", "game mode chosen, light", shot="game-light")
    f.scheme("dark")
    holds(f, {"skin": "game", "gameMode": "dark"}, "/", "game mode chosen, dark", shot="game-dark")
    holds(f, {"skin": "serious", "mode": "light"}, "/", "serious mode chosen, light")
    holds(f, {"skin": "game", "gameMode": "dark"}, "/es", "game mode chosen, in Spanish")

    switch_stays(f, "/", "the home")
    switch_stays(f, "/pricing", "pricing")

    # The arcade home's old address: the home for good, the ref kept; in Spanish, /es.
    store(f, {"skin": "game", "gameMode": "dark"})
    f.go("/arcade?ref=reddit", "document.readyState === 'complete'")
    landed(f, "/?ref=reddit", "/arcade goes to the home, its ref kept")
    f.go("/es/arcade", "document.readyState === 'complete'")
    landed(f, "/es", "/es/arcade goes to /es")
    f.run(FORGET)
    f.no_sideways("the home")


if __name__ == "__main__":
    flow.run("home_game_look", journey)
