"""A flight watched again (docs/fly-replay-plan.md; js/flight-replay.js, js/views/kite.js watchFlight): sung with a phrase off the
notes, then watched from the end card with no mic and no page left. The same country, the same rings caught and missed, the singer's own
recording and the chords. Paused it holds, it starts over, it closes, and it comes to its own stars. Measured, and kept inside 50 ms: the
sound coming out of the browser against the moment the picture is drawn for, and the plane's height against the pitch in the recording.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, fly_again, lift_off  # noqa: E402

WATCH = f"{ROOT}?.dataset.kiteWatching"
# Whatever goes to the speakers goes to an analyser too, so the flow hears what a person would.
TAP = r"""(() => { const connect = AudioNode.prototype.connect; const taps = new Map();
    window.heardNow = () => { const [ctx, tap] = [...taps].at(-1); const samples = new Float32Array(tap.fftSize); tap.getFloatTimeDomainData(samples); return { at: ctx.currentTime, rate: ctx.sampleRate, samples }; };
    AudioNode.prototype.connect = function (to, ...rest) {
        if (to instanceof AudioDestinationNode) { if (!taps.has(this.context)) { const tap = this.context.createAnalyser(); tap.fftSize = 32768; taps.set(this.context, tap); } connect.call(this, taps.get(this.context)); }
        return connect.call(this, to, ...rest); }; })()"""
# The game's own setup, for what it says of itself (`measure`).
FIND = r"""(() => { const find = (node) => { if (!node) return null; const c = node.component; if (c?.setupState && 'measure' in c.setupState) return c.setupState;
    for (const kid of [c?.subTree, ...(Array.isArray(node.children) ? node.children : [])]) { const got = kid && typeof kid === 'object' ? find(kid) : null; if (got) return got; } return null; };
    window.game = find(document.querySelector('#app')._vnode); return !!window.game; })()"""
# On every frame: when it is, where in the song the picture is, and how high the plane is drawn.
FRAMES = r"""window.frames_ = []; const see = () => { const { position, picture } = game.measure(); if (document.querySelector('[data-kite]').dataset.kite !== 'watching') return; frames_.push([position, picture?.midi ?? null]); requestAnimationFrame(see); }; requestAnimationFrame(see);"""
# The recording found in the sound just out, by its shape: where in the song it was, against where the picture says it is.
SOUND = r"""await (async () => {
    const { session, takeOf } = await import('/js/stores/session.js'); const { engine } = await import('/js/audio.js'); const { outputDelay } = await import('/engine/clock.js');
    const position = game.measure().position; const { at, rate, samples } = heardNow(); const delay = outputDelay(engine.ctx);
    const part = session.parts.find((p) => takeOf(p)); const take = takeOf(part);
    const guess = Math.round((position + delay) * rate) - samples.length; let best = [-Infinity, 0];
    const score = (from, step) => { let xy = 0, yy = 0; for (let i = 0; i < samples.length; i += step) { const y = take[from + i] ?? 0; xy += samples[i] * y; yy += y * y; } return yy ? xy / Math.sqrt(yy) : 0; };
    const reach = Math.round(0.2 * rate);
    for (let d = -reach; d <= reach; d += 1) { const s = score(guess + d, 16); if (s > best[0]) best = [s, d]; }
    return { off: best[1] / rate * 1000, delay: delay * 1000, position }; })()"""
# When there's a new pitch in the middle of what was just heard: a note held, or sung again, is alike all along and lines up anywhere.
CHANGE = """(() => { const at = game.measure().position; const spb = Number(document.querySelector('[data-kite]').dataset.kiteSpb);
    return at > AFTER && JSON.parse(document.querySelector('[data-kite]').dataset.kiteNotes).some(([beat, , midi], i, all) => i && all[i - 1][2] !== midi && at - beat * spb > 0.24 && at - beat * spb < 0.44); })()"""
# How far behind the recording's own pitch the plane is drawn: the shift at which the two lines agree best.
LAG = r"""await (async () => {
    const { session, takeOf } = await import('/js/stores/session.js'); const { trackInWorker } = await import('/js/pitchtrack.js');
    const part = session.parts.find((p) => takeOf(p)); const track = await trackInWorker(takeOf(part), part.sampleRate);
    const sung = (s) => { const hz = track.hz[Math.round(s * track.rate)]; return hz > 0 ? 69 + 12 * Math.log2(hz / 440) : null; };
    const seen = frames_.filter(([p, m]) => p > 0.5 && m !== null); let best = [Infinity, 0];
    for (let lag = -0.15; lag <= 0.3; lag += 0.005) { const off = []; for (const [p, m] of seen) { const v = sung(p - lag); if (v !== null) off.push(Math.abs(m - v)); }
        const mean = off.reduce((a, b) => a + b, 0) / off.length; if (mean < best[0]) best = [mean, lag]; }
    return { lag: Math.round(best[1] * 1000), off: Math.round(best[0] * 100) / 100, frames: seen.length }; })()"""


def tap(f, x, y):
    """A real press, that far across and down the screen: whatever is on top there gets it."""
    at = {"x": round(f.js("innerWidth") * x), "y": round(f.js("innerHeight") * y), "button": "left", "clickCount": 1}
    for kind in ("mousePressed", "mouseReleased"):
        f.chrome.send("Input.dispatchMouseEvent", {"type": kind, **at})


def tap_on(f, what, times=1):
    """The same on the middle of `what` (JS): and again there, as a second tap at once."""
    x, y = f.js(f"(() => {{ const r = {what}.getBoundingClientRect(); return [(r.left + r.width / 2) / innerWidth, (r.top + r.height / 2) / innerHeight]; }})()")
    for _ in range(times):
        tap(f, x, y)


# The words' own canvas against its place on the page: how much wider or taller its picture is drawn than it was made, and whether there's a word in it.
DRAWN = """(() => { const c = document.querySelector('[data-kite-words] canvas, [data-words] canvas'), r = c.getBoundingClientRect(); const k = [r.width / c.width, r.height / c.height];
    return { size: [Math.round(r.width), Math.round(r.height)], stretched: Math.abs(k[0] / k[1] - 1), painted: c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((x, i) => i % 4 === 3 && x > 110) }; })()"""


def turned(f, what, bar=0):
    """The phone turned and turned back while it stands still: the words are drawn again for each, never the old picture pulled to the new shape. `bar`: the site's own bar over a flight's page."""
    if f.size != "phone":
        return
    was = f.js("[innerWidth, innerHeight, devicePixelRatio]")
    for width, height in [(844, 390), (was[0], was[1])]:
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": was[2], "mobile": True})
        f.wait(f"innerWidth === {width}", what=f"{what}: turned")
        f.run("await new Promise((r) => setTimeout(r, 500))")
        drawn = f.js(DRAWN)
        assert drawn["size"] == [width, height - bar] and drawn["stretched"] < 0.01 and drawn["painted"], f"{what}, turned to {width} by {height}: {drawn}"


def hear(f, after):
    f.wait(CHANGE.replace("AFTER", str(after)), timeout=60, what=f"a new note after {after} s")
    return f.js(SOUND)


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run(HEADPHONES)
    assert f.js(PHASE) == "ready", f.js(ROOT + ".dataset.kiteError")
    lift_off(f)
    assert f.js("document.querySelector('[data-kite-watch]')") is None
    # The second phrase four semitones off: its rings are missed.
    assert f.js(SING.replace("hz(midi)", "hz(i >= 9 && i < 16 ? midi + 4 : midi)")) == 35
    f.wait(f"{PHASE} === 'done'", timeout=80, what="the end of the song")
    f.wait("document.querySelector('[data-kite-end]')", timeout=10, what="the end card, after the win")
    sung = f.js(f"({{ rings: {ROOT}.dataset.kiteRingStates, stars: document.querySelector('[data-kite-result]').textContent, land: {ROOT}.dataset.kiteLand }})")
    assert "m" in sung["rings"] and "t" in sung["rings"], sung
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=15, what="Watch and listen")
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=40, what="the take scored, out of the way")
    f.shot("end-card")

    f.js(FIND)
    f.chrome.send("Network.enable")
    f.expected_errors.append(f"ERR_INTERNET_DISCONNECTED {f.base}/up")  # after a flight the app asks for its version; offline it asks again later (js/version.js)
    f.expected_errors.append(f"ERR_INTERNET_DISCONNECTED {f.base}/icons/icon-512.png")  # the manifest's icon, which Chrome itself fetches for its install offer whenever it likes; nothing here shows it
    f.chrome.send("Network.emulateNetworkConditions", {"offline": True, "latency": 0, "downloadThroughput": 0, "uploadThroughput": 0})  # none of it needs the network
    f.run("window.asked = performance.now(); window.tracks = (window.fakeSinger.out.stream.getTracks()); document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'opening' && document.activeElement?.hasAttribute('data-flight-watch')", what="it opens at once, focus with it")
    f.wait(f"{WATCH} === 'playing'", timeout=40, what="the flight again")
    took = f.js("Math.round(performance.now() - window.asked)")
    f.run(FRAMES)
    assert f.js("window.tracks.every((track) => track.readyState === 'ended')"), "the mic is closed"
    assert f.js(f"{ROOT}.dataset.kiteLand") == sung["land"], "the same country"
    assert f.js("location.pathname") == "/fly-the-song"
    f.no_sideways("watching")
    small = f.js("[...document.querySelectorAll('[data-flight-watch] button')].filter((b) => { const r = b.getBoundingClientRect(); return r.height < 44 || r.width < 44 || !(b.getAttribute('aria-label') || b.textContent.trim()); }).length")
    assert small == 0, f"{small} buttons too small, or with no name"
    sound = [hear(f, 4)]
    f.shot("watching")

    # Held, and on from where it was.
    f.run("document.querySelector('[data-flight-watch-toggle]').click()")
    f.wait(f"{WATCH} === 'paused'", what="paused")
    held = f.js("game.measure().position")
    f.run("await new Promise((r) => setTimeout(r, 1100))")  # the wind of a boost dies away
    assert f.js("game.measure().position") == held and f.js("Math.max(...heardNow().samples.slice(-2000).map(Math.abs))") < 1e-4, "held, and silent"
    f.shot("paused")
    turned(f, "watched and held")
    assert f.js("game.measure().position") == held, "turning it moves nothing on"
    f.run("document.querySelector('[data-flight-watch-toggle]').click()")
    f.wait(f"{WATCH} === 'playing'", what="on it goes")
    # As in any video, the whole picture is the button (Hillel's son, 2026-12-23): a real tap, low in the sky and off the buttons, holds it, a sheet
    # says so, and its button goes on; the space bar the same.
    tap(f, 0.3, 0.62)
    f.wait(f"{WATCH} === 'paused' && document.querySelector('[data-flight-watch-held]')?.offsetWidth >= 80", what="held by a tap on the picture")
    tap_on(f, "document.querySelector('[data-flight-watch-held]')")
    f.wait(f"{WATCH} === 'playing' && !document.querySelector('[data-flight-watch-held]')", what="on again by the sheet's button")
    f.run("document.querySelector('[data-flight-watch]').focus()")
    f.press(" ")
    f.wait(f"{WATCH} === 'paused'", what="held by the space bar")
    f.press(" ")
    f.wait(f"{WATCH} === 'playing'", what="on again by the space bar")
    held = f.js("game.measure().position")
    sound.append(hear(f, held + 1.5))
    # To its own end: the same rings, the same stars, back at the same card.
    sound.append(hear(f, 25))
    f.wait(f"{PHASE} === 'done'", timeout=60, what="its end")
    f.wait("document.activeElement?.hasAttribute('data-kite-watch')", timeout=10, what="the same card, after the win again")
    assert f.js(f"{ROOT}.dataset.kiteRingStates") == sung["rings"], f"other rings: {f.js(ROOT + '.dataset.kiteRingStates')} for {sung['rings']}"
    assert f.js("document.querySelector('[data-kite-result]').textContent") == sung["stars"]
    lag = f.js(LAG)
    print(f"  {f.size}: open in {took} ms; the sound against the picture {[round(s['off'], 1) for s in sound]} ms (output {sound[0]['delay']:.0f} ms); the plane against the voice {lag}")
    assert all(abs(s["off"]) + abs(lag["lag"]) <= 50 for s in sound), f"the plane and the voice are apart: {sound} {lag}"
    f.run("await new Promise((r) => setTimeout(r, 2600))")
    f.shot("its-stars")
    count = f.js("(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)).filter((k) => k === 'kite_end').length; })()")
    assert count == 1, f"watching isn't flying: {count} kite_end"

    f.chrome.send("Network.emulateNetworkConditions", {"offline": False, "latency": 0, "downloadThroughput": -1, "uploadThroughput": -1})

    # Away from the page it holds; its picture taken by the phone, it's still heard, with the side view. Started over, then closed: the end card, and flying again still works.
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing' && game.measure().position > 1", timeout=40, what="watched again")
    f.run("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))")
    f.wait(f"{WATCH} === 'paused'", what="held while the page is away")
    f.run("delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); document.querySelector('[data-flight-watch-toggle]').click()")
    f.wait(f"{WATCH} === 'playing'", what="on again")
    f.run("const c = document.querySelector('[data-kite] canvas'); (c.getContext('webgl2') ?? c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext(); window.lostAt = game.measure().position")
    f.wait("document.querySelector('[data-flight-height]') && game.measure().position > window.lostAt + 0.3", what="heard on, with the side view")
    f.run("document.querySelector('[data-flight-watch-toggle]').click()")
    f.wait("document.querySelector('[data-flight-watch-over]')", what="held, with the way to start over")
    f.run("document.querySelector('[data-flight-watch-over]').click()")
    f.wait(f"{WATCH} === 'playing' && game.measure().position < 0.5", timeout=40, what="started over")
    f.press("Escape")
    f.wait(f"{PHASE} === 'done' && document.activeElement?.hasAttribute('data-kite-watch')", what="closed, focus back on its button")
    fly_again(f)
    f.wait(f"{PHASE} === 'tone'", timeout=40, what="another flight, the mic open again")
    assert f.js(f"{ROOT}.dataset.kiteThrough") is not None


if __name__ == "__main__":
    run("kite_watch", journey)
