"""Fly the Song (docs/kite-game-plan.md; js/views/kite.js; first called Evening Kite), a singing game's prototype at
/fly-the-song, staff only. It starts from the singer's own held note, which sets the song's key. A fake mic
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
        const { engine } = await import('/js/audio.js'); // the flight records through the app's own engine
        const c = engine.ctx;
        const osc = c.createOscillator();
        const gain = c.createGain();
        gain.gain.value = 0;
        const out = c.createMediaStreamDestination();
        osc.connect(gain).connect(out);
        osc.start();
        window.fakeSinger = { c, osc, gain, out };
        return out.stream;
    };
})()"""
# The singer's own note before the count-in (G4, as the song's own key): held until the flight's count-in starts.
TONE = r"""(() => { const { c, osc, gain } = window.fakeSinger; osc.frequency.cancelScheduledValues(0); gain.gain.cancelScheduledValues(0);
    osc.frequency.setValueAtTime(392, c.currentTime); gain.gain.setValueAtTime(0.3, c.currentTime); })()"""
# Silence from now on.
HUSH = "(() => { const { c, gain } = window.fakeSinger; gain.gain.cancelScheduledValues(0); gain.gain.setValueAtTime(0, c.currentTime); })()"
# The melody sung on its beats from the page's own start: each note's pitch at its beat, a short breath only where the
# tune rests.
SING = r"""(() => {
    const root = document.querySelector('[data-kite]');
    const start = Number(root.dataset.kiteStart);
    const spb = Number(root.dataset.kiteSpb);
    const notes = JSON.parse(root.dataset.kiteNotes);
    const { c, osc, gain } = window.fakeSinger;
    gain.gain.cancelScheduledValues(0);
    gain.gain.setValueAtTime(0, c.currentTime);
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


def lift_off(f, label=None):
    """Start, then the first moment: the plane on the grass until the singer's note (G4) is held; it lifts, a ring draws
    round it, and the song is placed in that note's key (Amazing Grace's own). The note stops as the count-in begins."""
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'tone'", what="the first moment: sing any note")
    assert f.js("document.querySelector('[data-kite-tone]').textContent").strip().startswith("Sing any comfortable note")
    if label:
        f.shot(label)
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=10, what="the held note set the key and the count-in began")
    f.run(HUSH)


def open_kite(f):
    f.go("/fly-the-song", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run("(await import('/js/audio.js')).chooseRoute('wired')")  # headphones, as Sing's question would be answered
    assert f.js(PHASE) == "ready", f"the game couldn't be drawn: {f.js(ROOT + '.dataset.kiteError')}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    # Not staff: Home, never the game.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("(await import('/js/router.js')).navigate('/fly-the-song')")
    f.wait("location.pathname === '/' && !document.querySelector('[data-kite]')", what="a singer who isn't staff sent Home")

    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    open_kite(f)
    assert f.js("document.querySelector('meta[name=robots]')?.content") == "noindex", "the game's page isn't noindex"
    assert f.js("JSON.parse(document.querySelector('[data-kite]').dataset.kiteNotes).length") == 32, "Amazing Grace's 32 melody notes aren't its rings"
    f.no_sideways("the start")
    f.shot("start")

    # Silence after the first note: the plane drifts down, nothing is flown through.
    lift_off(f, "sing-any-note")
    f.wait("document.querySelector('[data-kite-count]')", what="the count-in")
    f.shot("count-in")
    f.wait(f"Number({ROOT}.dataset.kiteStart) > 0 && window.fakeSinger.c.currentTime > Number({ROOT}.dataset.kiteStart) - 0.4", timeout=10, what="the count-in's last beat")
    high = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)[0][2]") == 62, "the held G set the song's own key: its first note D4"
    f.run("await new Promise((r) => setTimeout(r, 2000))")
    low = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert low < high - 2.5, f"in silence the plane should drift down: {high} then {low}"
    assert f.js(f"{ROOT}.dataset.kiteThrough") == "0", "a ring was flown through in silence"
    f.shot("silent-drifts-down")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait("!document.querySelector('[data-kite]')", what="Back leaves the game")

    # Sung: every ring flown through.
    open_kite(f)
    lift_off(f)
    assert f.js(SING) == 32
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 8", timeout=20, what="the first phrase's rings")
    f.wait("document.querySelector('[data-kite-words]')", what="the words under the plane")
    f.shot("flying")
    f.wait(f"{PHASE} === 'done'", timeout=60, what="the end of the song")
    through = f.js(f"{ROOT}.dataset.kiteThrough")
    assert through == "32", f"sung on its beats, every ring should be flown through: {through} of 32, {f.js(ROOT + '.dataset.kiteRingStates')} ({f.js('document.querySelector(\"[data-kite-result]\")?.textContent')})"
    result = f.js("document.querySelector('[data-kite-result]').textContent")
    assert result.startswith("32 of 32 stars"), result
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
    # The flight is a take of the song's tune, kept as Sing keeps one: heard in the studio.
    f.wait("document.querySelector('[data-kite-hear-take]')", timeout=15, what="Hear your take")
    # Scored as Sing scores a take, and sent to the tune's board on Sing's terms (the ring score never goes there).
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=30, what="the take's own score")
    words = f.js("document.querySelector('[data-kite-take-score]').textContent")
    assert "% on pitch" in words, words
    f.shot("the-takes-score")
    f.run("document.querySelector('[data-kite-hear-take]').click()")
    f.wait("location.pathname.startsWith('/p/')", timeout=20, what="the studio")
    f.wait("(await import('/js/stores/session.js')).session.parts.some((p) => p.templatePartKey === 'soprano' && p.frames > 0 && p.recordedAt)", timeout=20, what="the tune's take, kept")
    f.shot("the-take-in-the-studio")

    speaker_bleed(f)


def speaker_bleed(f):
    """On a speaker (Sing's rule): only the count-in and the starting note sound, then nothing while they sing, so the mic
    never takes the game's own sound for the singer. Here the fake mic hears everything the engine plays, and the singer
    is silent after the first note: no ring is caught, no boost comes, the plane drifts down."""
    open_kite(f)
    f.run("(await import('/js/audio.js')).chooseRoute('speakers')")
    lift_off(f)
    f.run("const { engine } = await import('/js/audio.js'); engine.playBus.connect(window.fakeSinger.out)")  # the speaker heard by the mic
    f.wait(f"Number({ROOT}.dataset.kiteStart) > 0 && window.fakeSinger.c.currentTime > Number({ROOT}.dataset.kiteStart) + 0.3", timeout=10, what="the song under way")
    high = f.js(f"Number({ROOT}.dataset.kiteY)")
    boosted = False
    for _ in range(10):
        f.run("await new Promise((r) => setTimeout(r, 500))")
        boosted = boosted or f.js(f"{ROOT}.dataset.kiteBoost") in ("small", "full")
    low = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert f.js(f"{ROOT}.dataset.kiteThrough") == "0", "on a speaker, the game's own sound caught a ring"
    assert not boosted, "on a speaker, the game's own sound gave a boost"
    assert low < high - 2.5, f"silent on a speaker, the plane drifts down: {high} then {low}"
    f.shot("speaker-silent-drifts")
    f.run("document.querySelector('[data-kite-back]').click()")


if __name__ == "__main__":
    run("kite", journey)
