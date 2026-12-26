"""A flight left the moment its last note is over is kept whole (js/flight-take.js, leaveFlight; js/stores/session.js, keepLeft). The recorder's end comes a round trip
after the song's, and here it's held back half a second, as on a slow phone. Left for Home at once, and left by opening another song's Studio at once: what's on the
device is held against every piece the recorder sent. One sung freely with a friend's flight and cut short by a hidden page is on the device too. And one paused and
left at once for a song that opens the mic leaves that song its mic.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_with import GIVEN, HARMONIZE, set_out  # noqa: E402

TAP = """const { engine } = await import('/js/audio.js'); window.heard = {}; const real = engine.onRecorderMessage;
    engine.onRecorderMessage = function (m) { const one = (window.heard[m.id] ??= { pieces: [], ended: false }); if (m.type === 'chunk') one.pieces.push(m.data.slice());
        if (m.type === 'ended') return void setTimeout(() => { one.ended = true; real.call(this, m); }, 500); return real.call(this, m); };"""
# Away in the very moment the song is over, before anything else is done with it.
AWAY = """const root = document.querySelector('[data-kite]'); const { navigate } = await import('/js/router.js'); const to = %s;
    new MutationObserver((_, seen) => { if (root.dataset.kite !== 'done') return; seen.disconnect(); window.leftBefore = !Object.values(window.heard).at(-1).ended; navigate(to); }).observe(root, { attributes: true, attributeFilter: ['data-kite'] });"""
KEPT = """(async () => { const db = await import('/js/db.js'); const { pieces, ended } = window.heard[Math.max(...Object.keys(window.heard).map(Number))]; const all = new Float32Array(pieces.reduce((n, p) => n + p.length, 0)); let at = 0;
    for (const p of pieces) { all.set(p, at); at += p.length; }
    const sung = []; for (const p of (await import('/js/stores/projects.js')).projects.all) for (const part of await db.allBy('parts', 'projectId', p.id)) if (part.frames > 0) sung.push(part);
    const audio = sung[0] && await db.getAudio(sung[0].id); const off = audio && audio.length === all.length ? all.findIndex((x, i) => Math.abs(x - audio[i]) > 1 / 32767) : 'length';
    return { sung: sung.length, seconds: all.length / (sung[0]?.sampleRate ?? 1), device: audio?.length ?? 0, sent: all.length, off, ended, before: window.leftBefore }; })()"""


def leave(f, to, there):
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.run(TAP)
    lift_off(f)
    f.js(SING)
    f.run(AWAY % to)
    f.wait(there, timeout=90, what="away")
    f.wait("Object.values(window.heard).at(-1).ended", timeout=10, what="the recorder's end")
    f.wait(f"{KEPT}.then((k) => k.sung === 1 && k.device > 0)", timeout=10, what="the flight on the device")
    said = f.js(KEPT)
    print(f"  {f.name}: {said}")
    assert said["before"], "the recorder had ended before they left: nothing tried"
    assert said["off"] == -1 and said["seconds"] > 30, f"not the take that was sung: {said}"
    f.wait("(async () => !(await import('/js/audio.js')).engine.mic)()", timeout=6, what="the mic let go")


def clear(f):
    f.run("const p = await import('/js/stores/projects.js'); await p.loadProjects(); for (const one of [...p.projects.all]) await p.deleteProject(one.id);")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    clear(f)
    leave(f, "'/'", f"!{ROOT} && document.querySelector('#app header')")
    clear(f)
    other = f.js("(async () => (await (await import('/js/stores/projects.js')).createProject({ title: 'Other', bpm: 120 })).id)()")
    leave(f, f"'/p/{other}'", f"!{ROOT} && document.querySelector('footer button[data-record]')")

    # Paused, and away in the same moment: the mic the next song opens stays open, though the pause's own work isn't over yet.
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.run(TAP)
    lift_off(f)
    f.js(SING)
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 2", timeout=40, what="into the song")
    f.run(f"document.dispatchEvent(new KeyboardEvent('keydown', {{ code: 'Space', bubbles: true }})); (await import('/js/router.js')).navigate('/p/{other}');")
    f.wait(f"!{ROOT} && document.querySelector('footer button[data-record]')", what="paused, and in the other song")
    f.run("const { engine, openMic } = await import('/js/audio.js'); await openMic(); window.theirMic = engine.mic; await new Promise((r) => setTimeout(r, 1500));")
    assert f.js("(async () => { const { engine } = await import('/js/audio.js'); return !!window.theirMic && engine.mic === window.theirMic && engine.mic.stream.getTracks()[0].readyState === 'live'; })()"), "the pause closed the next song's mic"
    f.run("(await import('/js/audio.js')).closeMic()")

    # Sung freely beside a friend's, and the page hidden in the middle of it: what was sung so far is on the device before anything else can happen to it.
    clear(f)
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run(GIVEN)
    f.run(HEADPHONES)
    set_out(f)
    f.js(HARMONIZE)
    f.wait("game.measure().song > 6", timeout=30, what="six seconds in")
    f.run("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))")
    PART = "(async () => { const db = await import('/js/db.js'); for (const p of (await import('/js/stores/projects.js')).projects.all) for (const part of await db.allBy('parts', 'projectId', p.id)) if (part.frames > 0) return { name: part.name, color: part.color, slot: part.templatePartKey ?? null, seconds: part.frames / part.sampleRate, there: (await db.getAudio(part.id))?.length === part.frames }; return null; })()"
    f.wait(PART, timeout=10, what="a free flight, hidden: what was sung is on the device")
    f.wait(f"{PART}.then((p) => p.name === 'Harmony')", timeout=5, what="and called what it is")
    part = f.js(PART)
    print(f"  {f.name}: free, cut short: {part}")
    assert part["there"] and part["seconds"] > 5 and part["color"] and not part["slot"], part


if __name__ == "__main__":
    run("kite_left", journey)
