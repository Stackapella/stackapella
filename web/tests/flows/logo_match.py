"""The app's logo is the site's (Hillel, 2026-11-08: "make the logo in the top left corner the same size in the marketing
and app pages ... make the app match the marketing size and position"; docs/design-rules.md, "One logo"). On the server's
own site and app, at 320 to 1920 px (each step of the wordmark): the mark's box (36 px, 32 below 900 px, by Hillel's drawings of
2026-12-24) and the wordmark's box, face, weight and size are the same on the site's home page, the AI choir's page and a page inside it as on the
app's Home and its sign-in page, so nothing moves on the way from one to the other; the paper under the app's logo hangs outside the row for it.
Runs against the server's own site:

    python3 -I tests/flows/logo_match.py http://127.0.0.1:8422
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

WIDTHS = (320, 360, 375, 390, 414, 768, 1024, 1440, 1520, 1720, 1920)
SITE = "/features"
LANDINGS = ("/",)  # its own header: the home page, for who has never opened the app
CHOIR = "/ai-harmony-singing"  # its own header too, where the server has it open (own_choir on)
APP = ("/?app", "/signin")  # ?app: the app's Home, not the landing a first visit gets
LOGO = """(() => {
  const word = document.querySelector('header .s-brand > span, #app header [data-ui=wordmark]');
  if (!word) return null;
  const mark = word.previousElementSibling;
  const box = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left * 2) / 2, Math.round(b.top * 2) / 2, Math.round(b.width * 2) / 2, Math.round(b.height * 2) / 2]; };
  const cs = getComputedStyle(word);
  const shown = word.getBoundingClientRect().width > 2;
  return { mark: box(mark), word: shown ? box(word) : null, face: cs.fontFamily.split(',')[0], weight: cs.fontWeight, size: cs.fontSize, adjust: cs.fontSizeAdjust };
})()"""


# The app's Home sits evenly inside its bar: the bar is the site's row and Home's sheets are narrower, as they're drawn (1,120 px),
# as far in from the mark on one side as from the last control on the other, and never outside it.
EDGES = """(() => {
  const mark = document.querySelector('#app header [data-ui=wordmark]').previousElementSibling.getBoundingClientRect();
  const card = [...document.querySelectorAll('#app header ~ div > *')].find((e) => e.offsetParent).getBoundingClientRect(); // Home's first block: the lesson card's row
  const right = Math.max(...[...document.querySelectorAll('#app header a, #app header button')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().right));
  return { mark: Math.round(mark.left), card: Math.round(card.left), cardRight: Math.round(card.right), controls: Math.round(right) };
})()"""


def edges(f):
    """Home's edges, once its controls are there (they come with the account's answer)."""
    f.wait("[...document.querySelectorAll('#app header a, #app header button')].filter((e) => e.offsetParent).length >= 2", what="the bar's controls")
    return f.js(EDGES)


def logo_at(f, path, width, text=16):
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 1, "mobile": width < 768})
    f.chrome.send("Page.setFontSizes", {"fontSizes": {"standard": text}})
    if path in (*LANDINGS, CHOIR):
        f.chrome.send("Network.clearBrowserCookies")
        f.run("localStorage.clear()")
    f.go(path, "document.querySelector('header .s-brand > span, #app header [data-ui=wordmark]')")
    # A layout first, so the face it names is asked for (fonts.status is 'loaded' before anything has asked).
    f.wait("document.body.offsetWidth > 0 && document.fonts.status === 'loaded'", what=f"{path}: fonts")
    time.sleep(0.3)
    return f.js(LOGO)


def journey(f):
    # The app signed out on the real server: its account answers 401, as it should.
    f.expected_errors.append("401 (Unauthorized) " + f.base + "/api/account")
    f.go(SITE, "document.querySelector('header')")
    choir = f.js(f"(await fetch('{CHOIR}', {{ redirect: 'manual' }})).ok")
    if not choir:
        f.expected_errors.append(f.base + CHOIR)
        print(f"     {CHOIR} isn't open on this server (own_choir): its logo isn't checked")
    landings = (*LANDINGS, *([CHOIR] if choir else []))
    for width in WIDTHS:
        site = logo_at(f, SITE, width)
        side = 36 if width >= 900 else 32
        assert site and site["mark"][2] == side and site["mark"][3] == side, f"the site's mark at {width}: {site}"
        for path in landings:
            other = logo_at(f, path, width)
            assert other["mark"] == site["mark"] and (other["word"] is None or other["size"] == site["size"]), f"{path} at {width} px: its logo {other}, the site's {site}"
        # Below 420 the site's bar gives the name's room to Language and appearance (Hillel, 2026-11-16: "combine the two
        # buttons"; 460 with a language's code), and the mark stands for it, as the app's does below 360.
        assert (site["word"] is None) == (width < 420), f"the site's wordmark at {width}: {site}"
        for path in APP:
            app = logo_at(f, path, width)
            if site["word"] is None and width >= 360:
                assert app["mark"] == site["mark"] and app["word"] is not None, f"{path} at {width} px: the app's mark {app}, the site's {site}"
            else:
                assert app == site, f"{path} at {width} px: the app's logo {app}, the site's {site}"
        f.shot(f"logo-{width}")
    # Chrome's text size set larger (Hillel's: the app's 72rem column grew past its 1200 px bar, so "the whole header is
    # narrower"): the logo stays the site's, and Home's content stays on the bar's row.
    for width in (1440, 1720, 1920):
        site = logo_at(f, SITE, width, text=20)
        app = logo_at(f, "/?app", width, text=20)
        assert app == site, f"with larger text at {width} px: the app's logo {app}, the site's {site}"
        e = edges(f)
        assert e["card"] >= e["mark"] - 1 and abs((e["card"] - e["mark"]) - (e["controls"] - e["cardRight"])) <= 1, f"with larger text at {width} px, Home's edges: {e}"
        f.shot(f"logo-{width}-larger-text")
    for width in (1024, 1440, 1720, 1920):
        logo_at(f, "/?app", width)
        e = edges(f)
        assert e["card"] >= e["mark"] - 1 and abs((e["card"] - e["mark"]) - (e["controls"] - e["cardRight"])) <= 1, f"at {width} px, Home's edges: {e}"


if __name__ == "__main__":
    run("logo_match", journey, sizes=("desktop",))
