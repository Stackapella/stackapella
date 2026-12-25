"""One look (docs/one-look-plan.md): whatever a device or an account chose before, the app opens calm, in its own light or dark,
colour and accent, from the first paint, with nothing of the arcade's fetched and no switch between two looks. Someone who had
game mode on is told once, on Home. Then the one switch that stays, Settings' Stars and badges: on for everyone, but where game
mode was turned off by hand; off, the plain measures alone, kept through a reload and on the account, the last press winning
even when the page is left at once.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402

LOOK = "[document.documentElement.dataset.skin, document.documentElement.dataset.theme]"
FIRST = "new MutationObserver((_, o) => { if (document.body) { window.__first = [document.documentElement.dataset.skin, document.documentElement.dataset.theme]; o.disconnect(); } }).observe(document, { childList: true, subtree: true });"
# What the arcade look was made of: its sheets, its faces, its pieces.
ARCADE = re.compile(r"app-game|site-game|landing-game|game-toggle|game-css|face-refit|vt323|bungee|stackapella-pixel|santa-hat-pixel|/js/game/(?!effects|modules|combo|ghost|daily|badge-news)", re.I)
SWITCH = "document.querySelector('[data-settings-rewards] [role=switch]')"
ON = f"{SWITCH}?.getAttribute('aria-checked') === 'true'"
RETIRED = "document.querySelector('[data-arcade-retired]')"
KEPT = "(await import('/js/stores/account.js')).account.me?.appearance?.rewards"


def fresh(f, choice=None, cookie=False, account=None):
    """A device that kept `choice` (its own storage, or only the cookie the site shares), and an account's look."""
    f.chrome.send("Network.clearBrowserCookies", {})
    f.run("""localStorage.clear(); sessionStorage.removeItem('stackapella.mockAppearance');""")
    if choice is not None:
        kept = json.dumps(json.dumps({**choice, "at": 1}))
        f.run(f"document.cookie = 'sa_theme=' + encodeURIComponent({kept}) + '; path=/';" if cookie else f"localStorage.setItem('stackapella.appearance', {kept});")
    if account is not None:
        f.run(f"sessionStorage.setItem('stackapella.mockAppearance', {json.dumps(json.dumps(account))});")


def calm(f, path, theme, what):
    f.go(path, "document.querySelector('#app header, #app main')")
    f.run("await new Promise((r) => setTimeout(r, 900))")
    assert f.js("window.__first") == ["serious", theme], f"{what}, the first paint: {f.js('window.__first')}"
    assert f.js(LOOK) == ["serious", theme], f"{what}: {f.js(LOOK)}"
    loaded = [u for u in f.js("performance.getEntriesByType('resource').map((r) => r.name)") if ARCADE.search(u)]
    assert not loaded, f"{what}: the arcade's files fetched: {loaded}"
    faces = f.js("[...document.fonts].filter((x) => x.status === 'loaded').map((x) => x.family)")
    assert not [x for x in faces if re.search("pixel|vt323|bungee", x, re.I)], f"{what}: {faces}"
    assert f.js("!document.querySelector('[data-game-toggle], [data-game-mode]')"), f"{what}: a switch of the old look"
    links = [u for u in f.js("[...document.querySelectorAll('link[href]')].map((l) => l.href)") if ARCADE.search(u)]
    assert not links, f"{what}: the old look's files asked for by the page: {links}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FIRST})
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    home = "/?api=mock&scenario=&as=signedOut"
    # A device in game mode, light in it and dark in calm: calm's own answer. Then none of calm's own: the device's.
    fresh(f, {"skin": "game", "gameMode": "light", "mode": "dark", "colour": "midnight", "accent": "coral"})
    calm(f, home, "midnight-dark", "game mode kept on the device")
    assert f.js("document.documentElement.dataset.accent") == "coral", "their accent"
    f.wait(RETIRED, what="Home says the arcade look has gone")
    f.no_sideways("Home with the line")
    f.shot("retired")
    f.run(f"{RETIRED}.querySelector('button').click()")
    f.wait(f"!{RETIRED}", what="OK takes it away")
    calm(f, home, "midnight-dark", "game mode, a second time")
    assert f.js(f"!{RETIRED}"), "said once"
    f.scheme("light")
    fresh(f, {"skin": "game", "gameMode": "dark"}, cookie=True)
    calm(f, home, "warm-light", "game mode chosen on the site (the cookie), a light device")
    f.scheme("dark")
    fresh(f, {"skin": "game"})
    calm(f, home, "graphite-dark", "game mode, nothing else chosen, a dark device")
    # The account's game mode, on a new device.
    fresh(f, None, account={"skin": "game", "gameMode": "dark", "mode": "light", "colour": "warm"})
    member = "/?api=mock&scenario=&as=member"
    f.go(member, "document.querySelector('#app header')")
    f.wait(f"JSON.stringify({LOOK}) === JSON.stringify(['serious', 'warm-light'])", what="the account's light, calm")
    calm(f, member, "warm-light", "the account's game mode")
    for path in ("/learn", "/voice", "/settings", "/t/amazing-grace"):
        calm(f, f"{path}?api=mock&scenario=&as=member", "warm-light", path)

    # The one switch: on for everyone, flat, in Learning, with its own words.
    fresh(f)
    settings = "/settings?api=mock&scenario=&as=member"
    f.go(settings, SWITCH)
    f.wait(ON, what="Stars and badges, on until turned off")
    words = f.js("document.querySelector('[data-settings-rewards]').innerText")
    assert t(f, "settings.rewards.title") in words and "game" not in words.lower(), words
    f.run("document.querySelector('[data-settings-rewards]').scrollIntoView({ block: 'center' })")
    f.no_sideways("Settings")
    f.shot("switch")
    f.run(f"{SWITCH}.click()")
    f.wait(f"!({ON}) && {KEPT} === false", what="off, on the account too")
    f.go("/voice?api=mock&scenario=&as=member", "document.querySelector('#app main')")
    f.run("await new Promise((r) => setTimeout(r, 900))")
    assert f.js("!document.querySelector('[data-badges], [data-level-bar]')"), "off: no badges, no level on Your voice"
    f.go(settings, SWITCH)
    assert not f.js(ON), "off through a reload"
    # On, off and on again, and away at once, before a save can reach the account: the last press wins, here and there.
    f.run(f"{SWITCH}.click(); await new Promise((r) => setTimeout(r, 60)); {SWITCH}.click(); await new Promise((r) => setTimeout(r, 60)); {SWITCH}.click();")
    f.go(settings, SWITCH)
    f.wait(f"{ON} && {KEPT} === true", what="on, after leaving at once")

    # Game mode turned off by hand was a no to all of it: off there, and the account is told; a yes on the account wins.
    fresh(f, {"skin": "serious", "mode": "dark"})
    f.go(settings, SWITCH)
    f.wait(f"!({ON}) && {KEPT} === false", what="off where game mode was turned off by hand")
    assert f.js(f"!{RETIRED}"), "nothing said to them"
    fresh(f, {"skin": "serious", "mode": "dark"}, account={"rewards": True})
    f.go(settings, SWITCH)
    f.wait(ON, what="the account's own yes")
    fresh(f)


if __name__ == "__main__":
    run("one_look", journey)
