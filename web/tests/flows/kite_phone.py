"""Fly the Song on a phone that isn't quick (docs/kite-game-plan.md, "On a phone"; js/views/kite.js, js/kite-watercolor.js,
js/flight-ears.js): on a slowed CPU the start card is there before its world is painted; nothing is compiled, and nothing drawn
for the first time, once the singer has sung their note; the page stopping dead for a quarter of a second every two costs no
ring. Then the phone takes the picture away in the middle of a song: the take, the side view and the words go on and say so,
the picture comes back (from the browser, or on a new canvas when it won't), and every ring still counts. Whoever hasn't
said how they listen this visit is asked. A call stops the flight where it is and keeps what was sung. With no WebGL at all, the card says so and offers to try again.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402

DRAWN = "document.querySelector('[data-kite-drawn]')"
BEAT = f"((window.fakeSinger.c.currentTime - Number({ROOT}.dataset.kiteStart)) / Number({ROOT}.dataset.kiteSpb))"
# Every program linked, and every first use of one, with the phase it came in.
WATCH = r"""(() => { const P = WebGL2RenderingContext.prototype; const phase = () => document.querySelector('[data-kite]')?.dataset.kite; window.linked = []; window.firsts = []; let now = null; const seen = new Set();
    const link = P.linkProgram; P.linkProgram = function (p) { window.linked.push(phase()); return link.call(this, p); };
    const use = P.useProgram; P.useProgram = function (p) { now = p; return use.call(this, p); };
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const draw = P[name]; P[name] = function (...a) { if (now && !seen.has(now)) { seen.add(now); window.firsts.push(phase()); } return draw.apply(this, a); }; } })()"""
SUNG = "['tone', 'settling', 'flying', 'done']"


def opened(f, address="/fly-the-song?song=amazing-grace"):
    f.go(address, f"['ready', 'noDrawing'].includes({PHASE})")
    f.run(HEADPHONES)


def ended(f, what):
    f.wait(f"{PHASE} === 'done'", timeout=90, what=f"{what}: the end")
    through = f.js(f"{ROOT}.dataset.kiteThrough")
    assert through == "28", f"{what}: {through} of 28, {f.js(ROOT + '.dataset.kiteRingStates')}"
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=30, what=f"{what}: the take, kept and scored")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC + ";" + WATCH})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")

    # Slowed four times: the card first, its world behind it; everything ready before the first note.
    f.chrome.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    # With the Red Canyon in it, the most a flight has to draw.
    f.go("/fly-the-song?song=amazing-grace&canyon", f"{PHASE} === 'ready' && !{DRAWN}")
    f.no_sideways("the card before its world")
    f.wait(DRAWN, what="the world behind the card")
    f.run(HEADPHONES)
    f.shot("drawn")
    lift_off(f)
    f.chrome.send("Emulation.setCPUThrottlingRate", {"rate": 1})
    assert f.js(SING) == 35
    # The page stops for a quarter of a second, again and again, as a busy phone's does.
    f.run("window.busy = setInterval(() => { const until = performance.now() + 250; while (performance.now() < until); }, 2300)")
    ended(f, "through the pauses")
    f.run("clearInterval(window.busy)")
    for what in ("linked", "firsts"):
        late = f.js(f"window.{what}.filter((p) => {SUNG}.includes(p)).length")
        assert late == 0, f"{late} programs {what} after the first note: they stall a phone in the middle of a song"

    # The picture taken away twice in one song: given back by the browser, then not.
    lose = "window.lose = document.querySelector('[data-kite] canvas').getContext('webgl2').getExtension('WEBGL_lose_context'); window.lose.loseContext()"
    opened(f)
    lift_off(f)
    assert f.js(SING) == 35
    f.wait(f"{BEAT} >= 6", what="the first phrase")
    f.run(lose)
    f.wait("document.querySelector('[data-kite-lost]')", what="the picture is lost, and it says so")
    f.shot("picture-lost")
    f.run("window.lose.restoreContext()")
    f.wait(f"{DRAWN} && !document.querySelector('[data-kite-lost]')", what="the picture back")
    f.shot("picture-back")
    f.wait(f"{BEAT} >= 22", timeout=40, what="further on")
    f.run(f"window.old = document.querySelector('[data-kite] canvas'); {lose}")
    f.wait(f"{DRAWN} && !document.querySelector('[data-kite-lost]') && document.querySelector('[data-kite] canvas') !== window.old", what="the picture on a new canvas")
    f.shot("picture-new")
    ended(f, "with the picture lost twice")

    # Nobody has said how they listen this visit: asked, as Sing asks, before a phone's speaker plays the pad into its mic.
    f.go("/fly-the-song?song=amazing-grace", f"{PHASE} === 'ready'")
    f.run("sessionStorage.removeItem('stackapella.headphones'); document.querySelector('[data-kite-start-button]').click()")
    f.wait("document.querySelector('[data-kite-route-choice=speakers]')", what="headphones or a speaker?")
    f.shot("headphones-or-speaker")
    f.run("document.querySelector('[data-kite-route-choice=wired]').click()")
    f.wait(f"['settling', 'flying'].includes({PHASE})", timeout=40, what="answered, and off with their own voice, whose key is known: no note to hold")

    # A call: the flight stands still, what was sung kept at once (kite_pause.py goes on from there); with no mic to go on with, the start card says it's kept.
    opened(f)
    lift_off(f)
    assert f.js(SING) == 35
    f.wait(f"{BEAT} >= 8", what="the first phrase")
    f.run("const { engine } = await import('/js/audio.js'); engine.onInterrupt('audio')")
    f.wait("document.querySelector('[data-flight-held]')", what="stopped where it was")
    f.wait("(await import('/js/stores/session.js')).session.parts.some((p) => p.takeId)", what="and what was sung is kept")
    f.expected_errors.append("NotAllowedError")
    f.run("await new Promise((r) => setTimeout(r, 500)); navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); }; document.querySelector('[data-flight-touch]').click()")
    f.wait(f"{PHASE} === 'refused'", timeout=15, what="no mic: the start card, and why")
    f.wait("document.querySelector('[data-kite-kept]')", what="and that it's kept")
    f.wait(DRAWN, what="a fresh world")
    f.no_sideways("cut short")
    f.shot("cut-short")

    # No WebGL: said on the card, with a way to try again, and nothing to press that can't work.
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return String(kind).startsWith('webgl') ? null : get.call(this, kind, ...rest); }; })()"})
    f.expected_errors.append("WebGL")
    f.go("/fly-the-song?song=amazing-grace", f"{PHASE} === 'noDrawing'")
    assert f.js("document.querySelector('[data-kite-no-drawing]').textContent").strip() == "This browser can't draw the game."
    assert f.js("!document.querySelector('[data-kite-start-button]') && !!document.querySelector('[data-kite-reload]')")
    f.no_sideways("no drawing")
    f.shot("no-drawing")
    # The song's name still opens the list, and the start card come back to is there to be seen.
    f.run("document.querySelector('[data-flight-choose]').click()")
    f.wait("document.querySelector('[data-flight-close]')", what="the list")
    f.run("document.querySelector('[data-flight-close]').click()")
    f.wait(f"{PHASE} === 'ready' && getComputedStyle(document.querySelector('[data-kite-intro]')).opacity === '1'", timeout=10, what="the start card, there to be seen")


if __name__ == "__main__":
    run("kite_phone", journey, sizes=("phone",))
