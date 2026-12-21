"""Evening Kite (docs/kite-game-plan.md; js/views/kite.js), a singing game's prototype at /play/kite, staff only. A fake mic
(an oscillator on the page's own AudioContext, standing in for getUserMedia) sings: silent, the kite drifts down and no ring
is flown through; singing Amazing Grace's melody on its beats, every ring is, and the end says so, links to the song's page
(counted) and offers Fly again. Anyone not staff goes Home. Counted: kite_start, kite_end, kite_song. Shots at every step.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

ROOT = "document.querySelector('[data-kite]')"
PHASE = f"{ROOT}?.dataset.kite"
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
# The mic, faked before the page asks for it: an oscillator on voices.js's AudioContext (the one live-mic.js reads with),
# silent until the flow schedules notes on it.
FAKE_MIC = r"""(() => {
    navigator.mediaDevices.getUserMedia = async () => {
        const { audio } = await import('/js/public/voices.js');
        const c = audio();
        const osc = c.createOscillator();
        const gain = c.createGain();
        gain.gain.value = 0;
        const out = c.createMediaStreamDestination();
        osc.connect(gain).connect(out);
        osc.start();
        window.fakeSinger = { c, osc, gain };
        return out.stream;
    };
})()"""
# The melody sung on its beats from the page's own start: each note's pitch at its beat, a short breath only where the
# tune rests.
SING = r"""(() => {
    const root = document.querySelector('[data-kite]');
    const start = Number(root.dataset.kiteStart);
    const spb = Number(root.dataset.kiteSpb);
    const notes = JSON.parse(root.dataset.kiteNotes);
    const { c, osc, gain } = window.fakeSinger;
    const hz = (m) => 440 * 2 ** ((m - 69) / 12);
    notes.forEach(([beat, length, midi], i) => {
        const at = start + beat * spb;
        osc.frequency.setValueAtTime(hz(midi), at);
        gain.gain.setValueAtTime(0.3, at);
        const next = notes[i + 1];
        if (!next || next[0] > beat + length + 0.01) gain.gain.setValueAtTime(0, start + (beat + length) * spb);
    });
    return notes.length;
})()"""


def open_kite(f):
    f.go("/play/kite", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    assert f.js(PHASE) == "ready", f"the game couldn't be drawn: {f.js(ROOT + '.dataset.kiteError')}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    # Not staff: Home, never the game.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("(await import('/js/router.js')).navigate('/play/kite')")
    f.wait("location.pathname === '/' && !document.querySelector('[data-kite]')", what="a singer who isn't staff sent Home")

    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    open_kite(f)
    assert f.js("document.querySelector('meta[name=robots]')?.content") == "noindex", "the game's page isn't noindex"
    assert f.js("JSON.parse(document.querySelector('[data-kite]').dataset.kiteNotes).length") == 32, "Amazing Grace's 32 melody notes aren't its rings"
    f.no_sideways("the start")
    f.shot("start")

    # Silence: the kite drifts down, nothing is flown through.
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'flying'", what="the flight started")
    f.wait("document.querySelector('[data-kite-count]')", what="the count-in")
    f.shot("count-in")
    f.wait(f"Number({ROOT}.dataset.kiteStart) > 0 && window.fakeSinger.c.currentTime > Number({ROOT}.dataset.kiteStart) - 0.4", timeout=10, what="the count-in's last beat")
    high = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert high == 62, f"through the count-in the kite waits at the first note (62): {high}"
    f.run("await new Promise((r) => setTimeout(r, 2000))")
    low = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert low < high - 2.5, f"in silence the kite should drift down: {high} then {low}"
    assert f.js(f"{ROOT}.dataset.kiteThrough") == "0", "a ring was flown through in silence"
    f.shot("silent-drifts-down")
    f.run("document.querySelector('[data-kite] .icon-btn').click()")
    f.wait("!document.querySelector('[data-kite]')", what="Back leaves the game")

    # Sung: every ring flown through.
    open_kite(f)
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", what="the flight started")
    assert f.js(SING) == 32
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 8", timeout=20, what="the first phrase's rings")
    f.wait("document.querySelector('[data-kite-words]')", what="the words under the kite")
    f.shot("flying")
    f.wait(f"{PHASE} === 'done'", timeout=60, what="the end of the song")
    through = f.js(f"{ROOT}.dataset.kiteThrough")
    assert through == "32", f"sung on its beats, every ring should be flown through: {through} of 32, {f.js(ROOT + '.dataset.kiteRingStates')} ({f.js('document.querySelector(\"[data-kite-result]\")?.textContent')})"
    result = f.js("document.querySelector('[data-kite-result]').textContent")
    assert result.startswith("32 of 32 rings"), result
    assert "Amazing Grace" in f.js("document.querySelector('[data-kite-end]').textContent")
    assert f.js("document.querySelector('[data-kite-song]').getAttribute('href')").endswith("/songs/amazing-grace")
    f.run("await new Promise((r) => setTimeout(r, 3200))")
    f.no_sideways("the end")
    f.shot("end-trail")
    f.run("const a = document.querySelector('[data-kite-song]'); a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click()")
    sent = f.js(SENT)
    for kind in ("kite_start", "kite_end", "kite_song"):
        assert kind in sent, f"{kind} wasn't counted: {sent}"
    assert sent.count("kite_end") == 1, sent
    assert f.js("document.querySelector('[data-kite-again]')") is not None, "Fly again"


if __name__ == "__main__":
    run("kite", journey)
