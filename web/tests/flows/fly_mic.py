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

IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0.0.0"
ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 9 Build/BP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/500.0.0.0;]"
MAC_FIREFOX = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0"
NO_MIC = """if (/Macintosh/.test(navigator.userAgent)) Object.defineProperty(navigator, 'maxTouchPoints', { value: 0 }); // a Mac, also on the flow's phone size: with a touch screen it's an iPad
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', sessionStorage.getItem('micError') || 'NotAllowedError'); };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } });"""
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


def in_app(f, agent):
    f.chrome.send("Emulation.setUserAgentOverride", {"userAgent": agent})
    start(f)
    f.wait("document.querySelector('[data-flight-in-app]')", what="said before the first press")
    f.no_sideways("the start in an app's browser")
    apart = f.js("document.querySelector('[data-kite-name]').getBoundingClientRect().bottom <= document.querySelector('[data-kite-foot]').getBoundingClientRect().top")
    assert apart, "the song's card and the foot overlap"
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
    assert f.js("document.querySelector('[data-flight-mic-watch]').getAttribute('href')").endswith("/games/fly-the-song#watch"), "a flight to watch"
    f.run("document.querySelector('[data-flight-mic-how]').click()")
    f.wait("document.querySelector('[data-mic-help][data-cause=blocked]')", what="the app's own help, with this browser's steps")
    f.no_sideways("the help")
    f.shot("help")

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
