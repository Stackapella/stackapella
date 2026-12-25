"""Help for the flows: light and dark, and every_theme, a screen at AA in each of the eight colour themes."""
import time

from app_audit import APP_CONTRAST


def light(f):
    f.run("window.stackapellaTheme.choose({ mode: 'light' })")
    f.wait("document.documentElement.dataset.theme.endsWith('-light')", what="light")


def dark(f):
    f.run("window.stackapellaTheme.choose({ mode: 'dark' })")
    f.wait("document.documentElement.dataset.theme.endsWith('-dark')", what="dark")


THEMES = [(c, m) for m in ("dark", "light") for c in ("stage", "warm", "midnight", "graphite")]


def every_theme(f, what, settle="for (const a of document.getAnimations()) { try { a.finish(); } catch {} }"):
    """On a desktop: the screen at AA in each of the eight colour themes (the 8-theme check, 2026-11-02), then back to
    the look the flow had (its stored choice and theme cookie as they were, so a later check that sets its own look
    isn't outvoted by a newer cookie). `settle` puts the screen's animations where a person reads it (to their end,
    by default)."""
    if f.size != "desktop":
        return
    f.run("window.__lookBefore = [localStorage.getItem('stackapella.appearance'), document.cookie.split('; ').find((c) => c.startsWith('sa_theme=')) ?? null]")
    for colour, mode in THEMES:
        f.run(f"window.stackapellaTheme.choose({{ colour: '{colour}', mode: '{mode}' }})")
        time.sleep(0.4)
        f.run(settle)
        low = f.chrome.evaluate(APP_CONTRAST)
        assert not low, f"{what} in {colour} {mode}: under AA: {low[:3]}"
    f.run("""const [own, cookie] = window.__lookBefore;
        if (own === null) localStorage.removeItem('stackapella.appearance'); else localStorage.setItem('stackapella.appearance', own);
        document.cookie = (cookie ?? 'sa_theme=') + '; path=/; max-age=' + (cookie ? 31536000 : 0) + '; samesite=lax';
        window.stackapellaTheme.apply();""")
    time.sleep(0.3)
