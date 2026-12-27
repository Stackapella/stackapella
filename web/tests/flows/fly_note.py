"""The first moment of Fly the Song (js/flight-found.js; Hillel, 2026-12-23, of their child: "he began singing the song right away and then threw off his timing"): one
note is hummed, it's said to be found, and the count waits until they've stopped. Here someone sings the song's whole first line at the hum: the count comes only after
it, never over the wait, and the song's rings are caught in time. Talking doesn't start the song. And the Spanish card on a narrow phone.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, HUSH, PHASE, ROOT, SING, TONE  # noqa: E402

PRESS = "document.querySelector('[data-kite-start-button]').click()"
SAID = "(document.querySelector('[data-kite-note-said]')?.textContent ?? '')"
BREATHS = "[...document.querySelectorAll('[data-kite-hum-shown] span')].flatMap((s) => s.getAnimations()).filter((a) => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length"
COUNT = "document.querySelector('[data-kite-count]')"
# The song's first line sung at once, a note every 0.6 s with the gap a word makes: when it ends, on the audio clock.
LINE = """(() => { const { c, osc, gain } = window.fakeSinger; const t = c.currentTime; osc.frequency.cancelScheduledValues(0); gain.gain.cancelScheduledValues(0);
    [60, 60, 67, 67, 69, 69, 67].forEach((m, i) => { const at = t + i * 0.6; osc.frequency.setValueAtTime(440 * 2 ** ((m - 69) / 12), at); gain.gain.setValueAtTime(0.3, at);
        gain.gain.setValueAtTime(0, at + (i === 6 ? 1.1 : 0.52)); });
    return window.__ends = t + 6 * 0.6 + 1.1; })()"""
# Talking: a voice that's never still, for 11 seconds.
TALK = """(() => { const { c, osc, gain } = window.fakeSinger; const t = c.currentTime; osc.frequency.cancelScheduledValues(0); gain.gain.cancelScheduledValues(0);
    for (let i = 0; i < 1100; i++) osc.frequency.setValueAtTime(200 * 2 ** (Math.sin(i * 0.09) * 0.4), t + i * 0.01);
    gain.gain.setValueAtTime(0.3, t); gain.gain.setValueAtTime(0, t + 11); })()"""
# What the game's own ears made of that line, all on the audio clock: when each sound reached a reading, when the first note was read as itself, when it was called found, and
# the longest the page went without listening. One run then says whether the machine was late or the first notes were lost: a singer whose first hum is missed gets another key.
EARS = r"""const { hearing } = await import('/js/flight-take.js'); const { engine } = await import('/js/audio.js'); const now = () => engine.ctx.currentTime;
    const log = window.__ears = { listens: [], reads: [], found: null, key: null }; const { listen, reading } = hearing;
    const seen = new MutationObserver(() => { if (log.found === null && document.querySelector('[data-kite-found]')) log.found = now(); });
    seen.observe(document.querySelector('[data-kite]'), { childList: true, subtree: true });
    hearing.listen = () => { log.listens.push(now()); return listen(); };
    hearing.reading = (age = 0) => { const got = reading(age); const at = now(); log.reads.push([at - age, at, got === null ? 'lost' : got.midi, got?.loudness ?? null]); return got; };
    window.__earsOff = () => { seen.disconnect(); Object.assign(hearing, { listen, reading }); };"""
HEARD = r"""(() => { const { listens, reads, found } = window.__ears; const from = window.__ends - 6 * 0.6 - 1.1; const since = (t) => (t === null || t === undefined ? null : Number((t - from).toFixed(3)));
    const line = reads.filter(([at]) => at >= from); const first = line.filter(([at]) => at < from + 1.12); const sound = line.find(([, , , loud]) => loud > -48);
    const note = line.find(([, , midi]) => typeof midi === 'number' && Math.abs(midi - 60) < 0.5); const gaps = listens.slice(1).map((t, i) => [t - listens[i], listens[i]]).filter(([, t]) => t > from - 0.5).sort((a, b) => b[0] - a[0]);
    return JSON.stringify({ 'first sound sung at, read at': sound && [since(sound[0]), since(sound[1])], 'first pitch sung at, read at': note && [since(note[0]), since(note[1])], 'called found': since(found),
        'first two notes, readings of 67': first.length, 'of them right': first.filter(([, , midi]) => typeof midi === 'number' && Math.abs(midi - 60) < 0.5).length, 'lost': line.filter(([, , midi]) => midi === 'lost').length,
        'longest without listening, from': gaps[0] && [Number(gaps[0][0].toFixed(3)), since(gaps[0][1])] }); })()"""
# Every frame: whether the wait and the count's number were ever both to be seen.
BOTH = """(() => { window.__both = 0; const every = () => { const seen = (el) => el && Number(getComputedStyle(el).opacity) > 0.05;
    if (seen(document.querySelector('[data-kite-tone]')) && seen(document.querySelector('[data-kite-count]'))) window.__both += 1; requestAnimationFrame(every); }; every(); })()"""


def card(f, where):
    """The card lies whole on the screen, its words inside it."""
    box = f.js("""(() => { const el = document.querySelector('[data-kite-tone] [aria-hidden]'); const r = el.getBoundingClientRect();
        return { left: r.left, right: innerWidth - r.right, over: el.scrollWidth - el.clientWidth, letters: new Set([...el.querySelectorAll('[data-kite-hum-shown] span')].map((s) => Math.round(s.getBoundingClientRect().top))).size }; })()""")
    assert box["left"] >= 8 and box["right"] >= 8 and box["over"] <= 1 and box["letters"] <= 1, f"{where}: the card doesn't fit: {box}"
    f.no_sideways(where)


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.run(BOTH)

    # Talking at the hum: told what helps, and the song doesn't start by itself.
    f.run(PRESS)
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the hum asked for")
    assert f.js(SAID) == "Hum your starting note Low and easy", f.js(SAID)
    # Before any voice the letters hum to them, for a child who can't read.
    f.wait(f"{BREATHS} === 6", timeout=3, what="the letters breathing")
    f.js("new Promise((r) => setTimeout(r, 2300))")
    f.shot("breathes")
    f.run(TALK)
    f.wait("document.querySelector('[data-kite-tip=long]')", timeout=5, what="told: one long note")
    until = time.time() + 7.5
    while time.time() < until:
        assert f.js(PHASE) == "tone", "talking started the song"
        f.js("new Promise((r) => setTimeout(r, 200))")

    # The song's first line sung at the hum. The count waits for its end.
    f.run(EARS)
    f.run(LINE)
    f.wait(f"document.querySelector('[data-kite-hum-shown]') && !document.querySelector('[data-kite-breathes]') && {BREATHS} === 0", timeout=2, what="the letters filling, no longer breathing")
    try:
        f.wait("document.querySelector('[data-kite-found]')", timeout=4, what="the note said to be found")
    finally:
        f.js("new Promise((r) => setTimeout(r, 1500))" if not f.js("window.__ears.found") else "0")  # found late: when, too
        print("fly_note, seconds after the first note was sung:", f.js(HEARD), flush=True)
        f.js("window.__earsOff()")
    assert f.js(SAID) == "Got your note! Sing after 4.", f.js(SAID)
    f.shot("found")
    f.wait(f"!document.querySelector('[data-kite-found]') && {SAID} === 'Got your note! Sing after 4.'", timeout=4, what="singing on: only the wait in sight, and nothing said twice")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=12, what="the count, once they've stopped")
    late = f.js(f"Number({ROOT}.dataset.kiteStart) - 4 * Number({ROOT}.dataset.kiteSpb) - window.__ends")
    assert late > 0.3, f"the count began {late:.2f} s after they stopped"
    f.run(SING)
    f.wait(f"{COUNT}?.dataset.kiteCount === '2'", timeout=6, what="the count")
    f.shot("count")
    f.wait(f"[...({ROOT}.dataset.kiteRingStates ?? '')].filter((s) => s === 't').length >= 5", timeout=15, what="the song's rings caught, in time")
    assert f.js("window.__both") == 0, "the wait and the count's number were there together"
    f.run(HUSH)

    # Spanish, on a narrow phone.
    if f.size != "phone":
        return
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 320, "height": 568, "deviceScaleFactor": 2, "mobile": True})
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&api=mock&scenario=&as=admin&lang=es", f"{PHASE} === 'ready'")
    f.run("localStorage.removeItem('stackapella.flight')")
    f.run(HEADPHONES)
    f.run(PRESS)
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the hum asked for, in Spanish")
    assert f.js(BREATHS) == 0, "less motion asked for, and the letters still breathe"
    assert f.js(SAID).startswith("Tararea tu primera nota Que sea grave y cómoda"), f.js(SAID)
    card(f, "the hum, in Spanish at 320")
    f.shot("hum-es-320")
    # A nervous high note, C5: the song can't start there, and says so.
    f.run(TONE.replace("293.66", "523.25"))
    f.wait("document.querySelector('[data-kite-found]') && document.querySelector('[data-kite-starts]')", timeout=4, what="the note found, in Spanish, and where the song starts")
    assert f.js(SAID) == "¡Ya tengo tu nota! La canción empieza más grave. Canta después de 4.", f.js(SAID)
    assert f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)[0][2]") == 60, "the same note, an octave down"
    card(f, "the note found, in Spanish at 320")
    f.shot("found-es-320")


if __name__ == "__main__":
    run("fly_note", journey)
