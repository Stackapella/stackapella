"""Fly the Song when the mic can't be used (js/components/flight-mic.js; docs/kite-game-plan.md, "The mic, when it can't be used"),
as a guest with the game open to everyone. A mic that's blocked, missing or busy: the start card says which, the app's own help is
a tap away (in Firefox on a Mac, with the Mac's own switch), and there's a flight to watch without one. Inside an app's own browser (Instagram, Facebook) that's said before the
first press, with the one way out the phone allows, and the sign-up page leaves out Google, which refuses there. A flight that was
sung in another browser says so.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import HEADPHONES, PHASE  # noqa: E402
from kite_today import TOUCHES  # noqa: E402

IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0.0.0"
ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 9 Build/BP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/500.0.0.0;]"
MAC_FIREFOX = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0"
NO_MIC = """if (/Macintosh/.test(navigator.userAgent)) Object.defineProperty(navigator, 'maxTouchPoints', { value: 0 }); // a Mac, also on the flow's phone size: with a touch screen it's an iPad
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException(sessionStorage.getItem('micWords') || 'no', sessionStorage.getItem('micError') || 'NotAllowedError'); };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } });"""
# How far the song's name is from Back, side by side: a name in the middle of a small phone's side can reach it.
CLEAR = "(() => { const b = document.querySelector('[data-kite-back]').getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(document.querySelector('[data-kite-song-name]')); return Math.min(...[...r.getClientRects()].filter((o) => o.top < b.bottom && o.bottom > b.top).map((o) => o.left - b.right), 99); })()"
WHY = "document.querySelector('[data-kite-refused]')?.innerText"


def start(f, search="?song=michael-row"):
    f.go(f"/fly-the-song{search}", f"{PHASE} === 'ready'")
    f.wait("document.querySelector('[data-kite-start-button]')", what="the start")


def pressed(f, error, says):
    f.run(f"sessionStorage.setItem('micError', '{error}')")
    start(f)
    f.run(HEADPHONES)
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'refused'", what=f"the start again after {error}")
    assert says in f.js(WHY), f"{error}: {f.js(WHY)}"
    f.no_sideways(f"the start after {error}")


def stuck(f):
    """Blocked: how to allow it is the main button, the reason whole and nothing else asked, also on a phone's side. A question only closed keeps the start's own button."""
    look = """(() => { const box = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && [r.top, r.bottom].map(Math.round); }; const say = document.querySelector('[data-kite-say]');
        return { how: document.querySelector('[data-flight-mic-how]').className.includes('is-line') ? 'line' : 'ink', retry: document.querySelector('[data-kite-start-button]').className, extra: document.querySelectorAll('[data-kite-best], [data-kite-recorded], [data-kite-listen-change], [data-kite-how]').length,
            whole: say.scrollHeight <= say.clientHeight + 1, say: box('[data-kite-say]'), foot: box('[data-kite-foot]'), name: box('[data-kite-name]'), high: innerHeight }; })()"""
    for w, h in ((390, 844), (844, 390), (320, 568)):
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": w, "height": h, "deviceScaleFactor": 2, "mobile": True})
        f.wait(f"innerWidth === {w} && innerHeight === {h}", what=f"{w} x {h}")
        f.run("await new Promise((done) => setTimeout(done, 300))")
        at = f.js(look)
        f.shot(f"refused-{w}")
        assert at["how"] == "ink" and "is-line" in at["retry"] and not at["extra"], f"{w} x {h}: how to allow it first, and nothing in its way: {at}"
        assert at["whole"] and at["name"][1] <= at["say"][0] + 1 and at["say"][1] <= at["foot"][0] + 1 and at["foot"][1] <= at["high"], f"{w} x {h}: the reason cut or covered: {at}"
    f.chrome.send("Emulation.clearDeviceMetricsOverride")
    f.wait("document.activeElement?.hasAttribute('data-flight-mic-how')", what="focus on how to allow it")


def in_app(f, agent):
    f.chrome.send("Emulation.setUserAgentOverride", {"userAgent": agent})
    start(f)
    f.wait("document.querySelector('[data-flight-in-app]')", what="said before the first press")
    f.no_sideways("the start in an app's browser")
    under = """(() => { const n = document.querySelector('[data-flight-in-app]').getBoundingClientRect(); return [...document.querySelectorAll('[data-kite-name] button, [data-kite-foot] button, [data-kite-back]')].filter((e) => { const r = e.getBoundingClientRect(); return e.offsetWidth > 2 && (e.closest('.fly-facts')?.offsetWidth ?? 9) > 2 && !e.closest('[data-flight-in-app]') && Math.min(r.right, n.right) - Math.max(r.left, n.left) > 0.5 && Math.min(r.bottom, n.bottom) - Math.max(r.top, n.top) > 0.5; }).map((e) => e.textContent.trim()); })()"""
    for w, h, one in ((0, 0, "en"), *((*size, one) for one in ("es", "en") for size in ((390, 844), (844, 390), (667, 375), (568, 320), (320, 568)))):
        if w:
            f.run(f"await (await import('/js/i18n.js')).loadLanguage(['{one}'])")
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": w, "height": h, "deviceScaleFactor": 2, "mobile": True})
            f.run("await new Promise((done) => setTimeout(done, 900))")
            f.shot(f"in-app-{w}-{one}")
        at = f.js("(() => { const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom].map(Math.round); }; return [box('[data-kite-name]'), box('[data-kite-foot]'), innerHeight]; })()")
        assert at[0][1] <= at[1][0] and at[1][1] <= at[2], f"the song's card and the foot overlap: {w} x {h} {one}: {at}"
        assert not f.js(under) and not f.js(TOUCHES) and f.js(CLEAR) >= 0, f"{w} x {h} {one}: under the notice, or over one another: {f.js(under)} {f.js(TOUCHES)}"
    f.chrome.send("Emulation.clearDeviceMetricsOverride")
    assert f.js("!!document.querySelector('[data-kite-start-button]')"), "they may still try it"


def journey(f):
    f.expected_errors += ["/api/counts"]  # the mock's server keeps no counts
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": NO_MIC})
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1')")

    pressed(f, "NotFoundError", "find a mic")
    pressed(f, "NotReadableError", "start")
    pressed(f, "NotAllowedError", "blocked")
    f.shot("refused")
    stuck(f)
    assert f.js("document.querySelector('[data-flight-mic-watch]').getAttribute('href')").endswith("/games/fly-the-song#watch"), "a flight to watch"
    f.run("document.querySelector('[data-flight-mic-how]').click()")
    f.wait("document.querySelector('[data-mic-help][data-cause=blocked]')", what="the app's own help, with this browser's steps")
    f.no_sideways("the help")
    f.wait("document.activeElement?.matches('[data-mic-help] ol')", what="the first step first, not the foot of the sheet")
    f.shot("help")

    f.run("sessionStorage.setItem('micWords', 'Permission dismissed')")
    pressed(f, "NotAllowedError", "needs your mic")
    assert "is-line" not in f.js("document.querySelector('[data-kite-start-button]').className") and not f.js("document.querySelector('[data-flight-mic-how]').className.includes('fly-btn')"), "only closed: the browser will ask again, so the button is the same"
    f.run("sessionStorage.removeItem('micWords')")

    # Firefox on a Mac says there's no mic when the Mac keeps it from Firefox (Hillel, 2026-12-23): said so, and the way to the Mac's own switch.
    agent = f.js("navigator.userAgent")
    f.chrome.send("Emulation.setUserAgentOverride", {"userAgent": MAC_FIREFOX})
    pressed(f, "NotFoundError", "Your Mac may be blocking the mic")
    f.shot("mac-firefox")
    f.run("document.querySelector('[data-flight-mic-how]').click()")
    f.wait("document.querySelector('[data-mic-help][data-cause=macFirefox]')", what="the help for a Mac that keeps the mic from Firefox")
    assert f.js("document.querySelectorAll('[data-mic-help] ol li').length") == 3, "its three steps"
    assert "Firefox" in f.js("document.querySelector('[data-mic-help] ol').innerText"), "they name Firefox"
    f.no_sideways("the help for Firefox on a Mac")
    f.shot("mac-firefox-help")
    f.chrome.send("Emulation.setUserAgentOverride", {"userAgent": agent})

    start(f, "?flown=0b8f4c2e-1111-4a5b-9c3d-2e7f8a9b0c1d")
    f.wait("document.querySelector('[data-kite-elsewhere]')", what="a flight sung in another browser, said")
    f.shot("elsewhere")

    in_app(f, IPHONE)
    f.shot("in-app-iphone")
    f.run("document.querySelector('[data-flight-in-app-copy]').click()")
    f.wait("window.copied === location.href", what="the link copied")
    f.go("/signin?mode=signup&for=share&next=%2Ffly-the-song%3Fflown%3D0b8f4c2e", "document.querySelector('form')")
    f.wait("document.querySelector('[data-auth-no-google]')", what="why Google isn't offered")
    assert not f.js("[...document.querySelectorAll('button')].some((b) => b.innerText.includes('Google'))"), "Google's button, where Google refuses"
    f.no_sideways("signing up in an app's browser")
    f.shot("sign-up-in-app")
    in_app(f, ANDROID)
    assert f.js("document.querySelector('[data-flight-in-app-open]').getAttribute('href')").startswith("intent://"), "one tap into Chrome"
    f.shot("in-app-android")


if __name__ == "__main__":
    run("fly_mic", journey, sizes=("phone", "small"))
