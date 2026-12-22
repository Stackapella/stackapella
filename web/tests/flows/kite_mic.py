"""Fly the Song with more than one mic (Hillel, 2026-12-21: "if there's more than one mic i need to be able to choose";
js/views/kite.js): the start names the mic beside Sing to fly and offers Change, the mics are a list with the live level under it, the
one picked is the one opened and is kept for the app, and Change is beside the first note too. With one mic, once it's
open, nothing is offered.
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
    md.enumerateDevices = async () => all.slice(0, window.oneMic ? 2 : 3);
    md.getUserMedia = async (asked) => {
        const stream = await open(asked);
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


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC + ";" + MICS})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    open_kite(f)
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
    f.wait(f"{PHASE} === 'ready' && {CHANGE}?.textContent.includes('USB Studio Microphone')", what="the start again, the mic named")
    f.wait("document.activeElement?.hasAttribute('data-kite-mic-change')", what="focus back on Change")
    f.no_sideways("the start, the mic named")
    f.shot("start")
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'tone' && {CHANGE}?.textContent.includes('USB Studio Microphone')", what="flown with the mic picked, Change beside the first note")
    f.shot("first-note")
    f.run(f"{CHANGE}.click()")
    f.wait(f"{PHASE} === 'mic'", what="the mics, from the first note")
    f.run("document.querySelector('[data-kite-mic-done]').click()")
    f.wait(f"{PHASE} === 'ready'", what="the start again")
    assert f.js(f"{CHANGE}?.textContent.includes('USB Studio Microphone')")

    # One mic: nothing to choose once it's open.
    f.run("window.oneMic = true; await (await import('/js/audio.js')).refreshMics()")
    f.wait(f"!{CHANGE}", what="no Change with one mic")


if __name__ == "__main__":
    run("kite_mic", journey)
