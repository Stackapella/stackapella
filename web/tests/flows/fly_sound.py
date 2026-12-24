"""Fly the Song remembers what they listen on (js/flight-take.js): a speaker is simply used again on the next visit; headphones only while the sound still
comes out of the same thing, by its name, which stays on the device. With another output, or in a browser that doesn't name them (Safari, Firefox), they're
asked once for the visit, their last answer marked: never switched to a speaker without a word. The start shows which it is, a tap to change.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, PHASE  # noqa: E402

# The outputs as Chrome names them once a mic is allowed; `stackapella.testOutput` is the one in use, none for a browser that doesn't say.
OUTPUTS = """(() => {
    const md = navigator.mediaDevices;
    const open = md.getUserMedia;
    let allowed = false;
    md.getUserMedia = async (asked) => { const stream = await open(asked); allowed = true; return stream; };
    md.enumerateDevices = async () => {
        const name = localStorage.getItem('stackapella.testOutput');
        const mic = { kind: 'audioinput', deviceId: 'mic-1', groupId: 'g1', label: allowed ? 'Laptop Mic' : '' };
        return name ? [mic, { kind: 'audiooutput', deviceId: 'default', groupId: 'g2', label: allowed ? 'Default - ' + name : '' }] : [mic];
    };
})()"""
LISTEN = "document.querySelector('[data-kite-listen-change]')"
HEARD = f"{LISTEN}.lastElementChild.textContent.trim()"  # what's seen; a screen reader has "Listening on:" before it
KEPT = "JSON.parse(localStorage.getItem('stackapella.flight.sound'))"
ROUTE = "document.querySelector('[data-kite-route-choice]')"
SPEAKER = "(await import('/js/flight-take.js')).onSpeaker()"


def visit(f, output):
    """A new visit, with the sound coming out of `output`: nothing answered in this tab yet."""
    f.run(f"sessionStorage.removeItem('stackapella.headphones'); {json.dumps(output)} ? localStorage.setItem('stackapella.testOutput', {json.dumps(output)}) : localStorage.removeItem('stackapella.testOutput')")
    f.go("/fly-the-song?song=amazing-grace", f"{PHASE} === 'ready'")


def fly(f, answer=None, marked=None):
    f.run("document.querySelector('[data-kite-start-button]').click()")
    if answer:
        f.wait(ROUTE, timeout=60, what="asked")
        assert f.js("document.querySelector('[data-kite-route-choice][aria-pressed=true]')?.dataset.kiteRouteChoice ?? null") == marked, f"the last answer marked: {marked}"
        f.run(f"document.querySelector('[data-kite-route-choice={answer}]').click()")
    f.wait(f"{PHASE} === 'tone' || {ROUTE}", timeout=60, what="the first note")
    assert f.js(PHASE) == "tone", "asked again, with an answer kept"


def heard(f, words, what):
    f.wait(f"{LISTEN} && {HEARD} === {json.dumps(words)}", what=f"{what}: {words}")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC + ";" + OUTPUTS})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("localStorage.removeItem('stackapella.route'); localStorage.removeItem('stackapella.flight.sound'); localStorage.removeItem('stackapella.headphones.never')")

    visit(f, "Studio Headphones")
    heard(f, "Headphones or a speaker?", "nothing said yet")
    fly(f, "wired")
    assert f.js(KEPT) == {"route": "wired", "output": "Default - Studio Headphones"}, f"kept with the output it was for: {f.js(KEPT)}"

    visit(f, "Studio Headphones")
    heard(f, "Headphones", "the next visit")
    fly(f)
    assert f.js(SPEAKER) is False, "the same headphones: flown with them"

    for output, what in (("Laptop Speakers", "another output"), (None, "a browser that doesn't name them")):
        visit(f, output)
        heard(f, "Headphones", f"{what}, what they last said")
        fly(f, "wired", marked="wired")
        assert f.js(SPEAKER) is False, f"{what}: flown with headphones, as they said"
        assert f.js(KEPT) == {"route": "wired", "output": output and f"Default - {output}"}, f"{what}: kept for that one now: {f.js(KEPT)}"
        f.run("document.querySelector('[data-kite-back]').click()")
        f.wait(f"{PHASE} === 'ready'", what="the start")
        fly(f)  # once a visit

    # Not named the last time: asked before the mic is opened. Left unanswered it's the start, with no mic open.
    visit(f, None)
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(ROUTE, what="asked again on the next visit")
    f.shot("asked-again")
    f.run("document.querySelector('[data-kite-route]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
    f.wait(f"{PHASE} === 'ready' && !(await import('/js/audio.js')).engine.mic", what="the start, the mic closed")

    # Changed there: used at once, and the next time whatever the output.
    f.run(f"{LISTEN}.click()")
    f.wait(ROUTE, what="the choice")
    f.run("document.querySelector('[data-kite-route-choice=speakers]').click()")
    f.wait(f"{PHASE} === 'ready'", what="the start")
    visit(f, "Studio Headphones")
    heard(f, "Speaker", "a speaker, the next visit")
    fly(f)
    assert f.js(SPEAKER) is True, "a speaker is always used again"


if __name__ == "__main__":
    run("fly_sound", journey)
