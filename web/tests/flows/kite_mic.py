"""Fly the Song's mic (js/flight-mics.js; Hillel, 2026-12-21: "if there's more than one mic i need to be able to choose"; 2026-12-23: "There's only one microphone ... just one
device to drop doesn't make sense ... just show which microphone we're using"). Before the browser was ever allowed one, the start says nothing of it. With two, it names
the one used with Change beside it, there and by the first note: a list with the live level under it, the one picked opened and kept for the app. With one, only its name.
A mic plugged in or taken away is followed without a tap.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HUSH, PHASE, TONE, open_kite  # noqa: E402

# kite.py's fake singer under the names of two mics (and Chrome's "default" copy of the first), each stream saying which
# mic it is, as a browser's does. `window.oneMic` leaves only the laptop's.
MICS = r"""(() => {
    const md = navigator.mediaDevices;
    const open = md.getUserMedia;
    const all = [
        { kind: 'audioinput', deviceId: 'default', groupId: 'g1', label: 'Default - Laptop Mic' },
        { kind: 'audioinput', deviceId: 'mic-1', groupId: 'g1', label: 'Laptop Mic' },
        { kind: 'audioinput', deviceId: 'mic-2', groupId: 'g2', label: 'USB Studio Microphone' },
    ];
    md.enumerateDevices = async () => all.slice(0, window.oneMic ? 2 : 3).map((mic) => (window.micAllowed ? mic : { ...mic, label: '' }));
    md.getUserMedia = async (asked) => {
        const stream = await open(asked);
        window.micAllowed = true;
        const mic = JSON.stringify(asked).includes('mic-2') ? all[2] : all[1];
        const track = stream.getAudioTracks()[0];
        const settings = track.getSettings.bind(track);
        track.getSettings = () => ({ ...settings(), deviceId: mic.deviceId, groupId: mic.groupId });
        Object.defineProperty(track, 'label', { value: mic.label });
        return stream;
    };
})()"""
CHANGE = "document.querySelector('[data-kite-mic-change]')"
CHOSEN = "document.querySelector('[data-kite-mic-pick][aria-checked=true]')?.dataset.kiteMicPick"


NAME = "document.querySelector('[data-kite-mic-name]')"


def plugged(f, one):
    f.run(f"window.oneMic = {'true' if one else 'false'}; navigator.mediaDevices.dispatchEvent(new Event('devicechange'))")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC + ";" + MICS})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("localStorage.setItem('stackapella.flight', JSON.stringify({ finished: 1 }))")  # they've flown: the only mic is named on the start
    open_kite(f)
    assert not f.js(f"!!({CHANGE} || {NAME})"), "nothing is said of a mic before one was allowed"
    f.shot("before-allowed")
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'tone' && {CHANGE}?.textContent.includes('Laptop Mic')", timeout=60, what="two mics: the one in use named by the first note, with Change")
    f.run(f"{CHANGE}.click()")
    f.wait("document.querySelectorAll('[data-kite-mic-pick]').length === 2", what="both mics to choose from, each once")
    assert f.js(CHOSEN) == "mic-1", f"the mic in use is marked: {f.js(CHOSEN)}"
    f.run("document.querySelector('[data-kite-mic-pick=mic-2]').click()")
    f.wait(f"{CHOSEN} === 'mic-2'", what="the mic picked is the one open")
    assert f.js("(await import('/js/audio.js')).audio.mic.label") == "USB Studio Microphone"
    f.run(TONE)
    f.wait("Number(document.querySelector('[data-kite-mic-level]').getAttribute('aria-valuenow')) > 20", what="its level moves with the voice")
    f.no_sideways("choosing the mic")
    f.shot("choose-mic")
    f.run(HUSH)
    f.run("document.querySelector('[data-kite-mic-done]').click()")
    f.wait(f"{PHASE} === 'tone' && {CHANGE}?.textContent.includes('USB Studio Microphone')", what="back at the first note, listening with the mic picked")
    f.wait("document.activeElement?.hasAttribute('data-kite-mic-change')", what="focus on Change")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} === 'ready' && {CHANGE}?.textContent.includes('USB Studio Microphone')", what="the start, the mic named")
    f.no_sideways("the start, the mic named")
    f.shot("start")
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'tone' && {CHANGE}?.textContent.includes('USB Studio Microphone')", what="flown with the mic picked, Change beside the first note")
    f.shot("first-note")

    # Taken away while they choose: nothing is left to choose, so it closes by itself, on the one there is.
    f.run(f"{CHANGE}.click()")
    f.wait(f"{PHASE} === 'mic'", what="the mics, from the first note")
    f.run("document.querySelector('[data-kite-mic-pick=mic-1]').click()")
    f.wait(f"{CHOSEN} === 'mic-1'", what="the laptop's again")
    plugged(f, one=True)
    f.wait(f"{PHASE} === 'tone' && !{CHANGE}", what="back at the first note, with nothing to choose")
    f.wait(f"{NAME}?.textContent.includes('Laptop Mic')", timeout=15, what="nothing heard for a while: which mic is listening")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} === 'ready' && {NAME}?.textContent.includes('Laptop Mic') && !{CHANGE}", what="one mic: its name, and nothing to tap")
    assert not f.js(f"!!{NAME}.closest('button') || !!{NAME}.querySelector('button')") and "Change" not in f.js(f"{NAME}.innerText"), "words, not a button"
    f.shot("one-mic")

    # With no mic open (Back closed it) the line still follows.
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the first note, with one mic")
    assert not f.js(f"!!{CHANGE}"), "and nothing to choose there"
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} === 'ready' && !(await import('/js/audio.js')).engine.mic", what="the start, the mic closed")
    plugged(f, one=False)
    f.wait(f"{CHANGE}?.textContent.includes('Laptop Mic')", what="a second one plugged in: a choice")
    plugged(f, one=True)
    f.wait(f"{NAME}?.textContent.includes('Laptop Mic') && !{CHANGE}", what="and taken away again")

    # A first visit's start is a glance: the only mic isn't named, until a voice isn't heard.
    f.run("localStorage.removeItem('stackapella.flight')")
    f.go("/fly-the-song", f"{PHASE} === 'ready'")
    plugged(f, one=True)
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the first note of a first visit")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} === 'ready' && !{CHANGE}", what="the start")
    assert not f.js(f"!!{NAME}"), "the only mic named on a first visit's start"


if __name__ == "__main__":
    run("kite_mic", journey)
