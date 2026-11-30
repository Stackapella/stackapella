"""The theme picker (docs/decisions.md, "themes", and "the theme picker, refined"): until a choice, serious mode is the
device's light or dark from the first paint (Hillel, 2026-11-17: "Auto everywhere, calm") and game mode dark; the
home's Theme button opens one panel with Light, Dark and Auto, the five named colours and the accents; choosing shows at once and keeps the panel open (to compare); arrow keys move through a group; Escape and a
click outside close it; Settings has the same panel inline; the choice survives a reload (set before
the page paints). Signed out.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"


def t(f, key):
    return f.js(f"{I18N}.t({json.dumps(key)})")


def theme(f):
    return f.js("document.documentElement.dataset.theme")


# What the page shows as <body> first arrives (before any of it can paint): the theme and the browser bar's colour.
FIRST_PAINT = "new MutationObserver((_, o) => { if (document.body) { window.__firstPaint = [document.documentElement.dataset.theme, document.querySelector('meta[name=theme-color]')?.content]; o.disconnect(); } }).observe(document, { childList: true, subtree: true });"
BAR = {"stage-dark": "#000000", "graphite-dark": "#151617", "warm-light": "#faf5ee"}  # theme-boot.js COLOURS


def unchosen(f, device):
    """The theme with no light or dark chosen, on a device set to `device`: calm's dark is Graphite since 2026-11-23 (Hillel),
    game mode's stays Stage."""
    if f.skin == "game":
        return "stage-dark"
    return "graphite-dark" if device == "dark" else "warm-light"


PANEL = "document.querySelector('#app header [role=dialog], [role=dialog]')"


def radio(f, label, scope="[role=dialog]"):
    f.click(label, f"{scope} [role=radio]")


def theme_card(f, family, scope="[role=dialog]"):
    """A theme card by its family (its words now carry a description too, and Sky is also an accent)."""
    card = f"document.querySelector('{scope} [role=radio][data-value={family}]')"
    f.wait(card, what=f"the {family} theme card")  # the panel loads when first opened (components/theme-switch.js)
    f.run(f"{card}.click()")


def journey(f):
    f.go("/?api=mock&as=signedOut", "document.querySelector('#app header')")
    # A fresh start, dark and Stage, in this run's own skin, then the page loaded again so the page and the app's
    # appearance store agree. Removing the whole record (as this did) also dropped the harness's "serious", so a serious
    # run's first choice could save under game mode's defaults and the theme never turned warm-light, depending on
    # whether the store had caught up: the flake in other agents' gates (2026-11-10).
    f.run(f"localStorage.setItem('stackapella.appearance', JSON.stringify({{ skin: '{f.skin}', at: Date.now() }}));")
    f.go("/?api=mock&as=signedOut", "document.querySelector('#app header')")
    assert f.js("document.documentElement.dataset.skin") == f.skin, f"the run's skin kept: {f.js('document.documentElement.dataset.skin')}"
    device = os.environ.get("FLOW_SCHEME", "dark")
    assert theme(f) == unchosen(f, device), f"until a choice, {unchosen(f, device)} on a {device} device: {theme(f)}"
    # The device's light and dark, each from the first paint with no flash, the browser bar's colour (Safari's too) with it.
    first = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FIRST_PAINT})["identifier"]
    for other in ("light", "dark"):
        f.scheme(other)
        f.go("/?api=mock&as=signedOut", "document.querySelector('#app header')")
        want = unchosen(f, other)
        assert f.js("window.__firstPaint") == [want, BAR[want]], f"a {other} device, nothing chosen: {f.js('window.__firstPaint')}, not {want}"
        f.shot(f"unchosen-{other}")
    f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": first})
    f.scheme(device)
    f.go("/?api=mock&as=signedOut", "document.querySelector('#app header')")
    assert theme(f) == unchosen(f, device), theme(f)
    f.wait("document.querySelector('#app header button[aria-haspopup=dialog]')", what="the Theme button")
    f.wait("document.querySelector('#app header button[aria-haspopup=dialog]')", what="the Theme button"); f.run("document.querySelector('#app header button[aria-haspopup=dialog]').click()")
    f.wait(PANEL, what="the panel")
    radio(f, t(f, "appearance.mode.light"))
    f.wait("document.documentElement.dataset.theme === 'warm-light'", what="Warm light, light's own colour")
    assert f.js(f"!!{PANEL}"), "a choice keeps the panel open"
    # Named for the mode: Midnight in light is "Sky".
    theme_card(f, "midnight")
    f.wait("document.documentElement.dataset.theme === 'midnight-light'", what="Sky (Midnight light)")
    assert f.js(f"!!{PANEL}"), "still open, to compare"
    assert t(f, "appearance.colour.midnight.dark") not in f.js(PANEL + ".innerText"), "a dark name shown in light"
    f.shot("panel-sky-light")
    # Arrow keys: the colour group moves on to the next and chooses it.
    f.run("const g = document.querySelectorAll('[role=dialog] [role=radiogroup]')[1]; g.querySelector('[aria-checked=true]').focus(); g.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));")
    f.wait("document.documentElement.dataset.theme === 'graphite-light'", what="the next colour by arrow key")
    # Someone who had chosen Plum (gone) sees the mode's own colour.
    f.run("window.stackapellaTheme.choose({ mode: 'light', colour: 'plum' });")
    assert theme(f) == "warm-light", f"plum light shows as Warm: {theme(f)}"
    f.run("window.stackapellaTheme.choose({ mode: 'dark', colour: 'plum' });")
    mine = "stage-dark" if f.skin == "game" else "graphite-dark"
    assert theme(f) == mine, f"plum dark shows as the mode's own ({mine}): {theme(f)}"
    f.run("window.stackapellaTheme.choose({ mode: 'light', colour: 'graphite' });")
    theme_card(f, "stage")  # back to the panel's own choosing: Stage, in light
    f.wait("document.documentElement.dataset.theme === 'stage-light'", what="Spotlight (Stage light)")
    # Auto: the headless browser's scheme.
    scheme = f.js("matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'")
    radio(f, t(f, "appearance.mode.auto"))
    # (Kept as the light or dark of the skin showing: game mode has its own.)
    f.wait(f"(c => (c.skin === 'serious' ? c.mode : c.gameMode))(JSON.parse(localStorage.getItem('stackapella.appearance'))) === 'system' && document.documentElement.dataset.theme === 'stage-{scheme}'", what="matching the device: " + str(f.js("localStorage.getItem('stackapella.appearance') + ' ' + document.documentElement.dataset.theme")))
    radio(f, t(f, "appearance.mode.dark"))
    f.wait("document.documentElement.dataset.theme === 'stage-dark'", what="Stage dark")
    f.shot("panel-stage-dark")
    # An accent: links and highlights take it, and the panel stays open.
    radio(f, t(f, "appearance.accent.coral"))
    f.wait("document.documentElement.dataset.accent === 'coral'", what="the coral accent")
    accent = f.js("getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim()")
    assert accent == f.js("(await import('/js/accent-colours.js')).ACCENT_COLOURS['stage-dark'].coral"), accent
    assert f.js(f"!!{PANEL}"), "still open"
    f.shot("panel-coral")
    # Your own colour: a dark navy that can't read on Stage dark is fitted (lighter), with a note
    # and a preview in both modes; it's set before the page paints, on any page.
    f.run("const c = document.querySelector('[role=dialog] input[type=color], #app input[type=color]'); c.value = '#1a2a6c'; c.dispatchEvent(new Event('input')); c.dispatchEvent(new Event('change'));")
    f.wait("document.documentElement.dataset.accent === 'custom'", what="the custom accent")
    fitted = f.js("getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim()")
    assert fitted and fitted != "#1a2a6c", f"not fitted: {fitted}"
    ratio = f.js("""(() => { const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); const long = (h) => (h.length === 4 ? '#' + [...h.slice(1)].map((c) => c + c).join('') : h); const lum = (x) => { const h = long(x); return [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); }; const a = lum(getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim()); const b = lum(getComputedStyle(document.documentElement).getPropertyValue('--color-ink').trim()); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); })()""")
    assert ratio >= 4.5, f"the custom accent reads at {ratio:.2f}:1"
    f.wait_text(t(f, "appearance.accent.madeLighter"))
    f.wait("document.querySelector('[data-custom-preview]')", what="the preview in both modes")
    f.shot("panel-custom")
    f.go("/settings", "document.querySelector('main, #app h1')")
    assert f.js("document.documentElement.dataset.accent") == "custom", "the custom accent didn't come back on another page"
    f.go("/", "document.querySelector('#app header')")
    f.wait("document.querySelector('#app header button[aria-haspopup=dialog]')", what="the Theme button"); f.run("document.querySelector('#app header button[aria-haspopup=dialog]').click()")
    f.wait(PANEL, what="the panel again")
    radio(f, t(f, "appearance.accent.own"))
    f.wait("!document.documentElement.dataset.accent", what="the theme's own accent again")
    assert not f.js("document.documentElement.style.getPropertyValue('--color-accent')"), "the custom colour stayed on the page"
    # Escape closes it (on a phone it's a sheet, which Escape closes too).
    f.run("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
    f.wait(f"!{PANEL}", what="Escape closes it")
    if f.size == "desktop":
        f.wait("document.querySelector('#app header button[aria-haspopup=dialog]')", what="the Theme button"); f.run("document.querySelector('#app header button[aria-haspopup=dialog]').click()")
        f.wait(PANEL, what="open again")
        f.run("document.querySelector('main, #app').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))")
        f.wait(f"!{PANEL}", what="a click outside closes it")
    # Settings has no look section of its own: the same Theme button sits in its header.
    f.go("/settings", "document.querySelector('main, #app h1')")
    assert f.js("!document.querySelector('#look')"), "a look section in Settings"
    f.wait("document.querySelector('#app button[aria-haspopup=dialog]')", what="the Theme button on Settings")
    f.run("document.querySelector('#app button[aria-haspopup=dialog]').click()")
    f.wait(PANEL, what="the panel from Settings")
    theme_card(f, "midnight")
    f.wait("document.documentElement.dataset.theme === 'midnight-dark'", what="Midnight dark from Settings")
    f.shot("settings")
    # Kept: the page opens in it before it paints.
    f.go("/", "document.querySelector('#app header')")
    assert theme(f) == "midnight-dark", theme(f)
    f.run("localStorage.removeItem('stackapella.appearance'); window.stackapellaTheme.apply();")

    # Signed in, Game mode flipped off and on again within a second (journey_qa's settings stage):
    # the account keeps the last choice, so the next load is still game mode. Game runs only: a
    # serious run's harness writes serious as a fresh choice on every load, and the newest choice wins.
    if f.skin != "game":
        return
    f.go("/settings?api=mock&as=member&scenario=", "document.querySelector('[data-game-mode]')")
    f.run("const a = await import('/js/stores/appearance.js'); await a.setSkin('game');")
    f.run("document.querySelector('[data-game-toggle]').click()")
    f.wait("document.documentElement.dataset.skin === 'serious'", what="serious, at the first tap")
    f.js("new Promise((r) => setTimeout(r, 1000))")
    f.run("document.querySelector('[data-game-toggle]').click()")
    f.wait("document.documentElement.dataset.skin === 'game'", what="game again, at the second")
    # Away at once, before the second save can reach the account (the arranger's run): the next
    # load sends it then, rather than take the account's older serious.
    f.go("/?api=mock&as=member&scenario=", "document.querySelector('#app header')")
    f.js("new Promise((r) => setTimeout(r, 2500))")
    assert f.js("document.documentElement.dataset.skin") == "game", "game mode after leaving at once"
    assert f.js("JSON.parse(sessionStorage.getItem('stackapella.mockAppearance') || '{}').skin") == "game", "and the account has it now"
    f.go("/settings?api=mock&as=member&scenario=", "document.querySelector('[data-game-mode]')")
    assert f.js("document.documentElement.dataset.skin") == "game", "game mode, once both saves are in"
    f.go("/?api=mock&as=member&scenario=", "document.querySelector('#app header')")
    f.js("new Promise((r) => setTimeout(r, 1500))")
    assert f.js("document.documentElement.dataset.skin") == "game", "still game mode on the next load"
    f.run("localStorage.removeItem('stackapella.appearance'); sessionStorage.removeItem('stackapella.mockAppearance'); window.stackapellaTheme.apply();")


if __name__ == "__main__":
    run("appearance", journey)
