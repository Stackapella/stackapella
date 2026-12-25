"""A recording is the one thing a singer can't get back: the take kept is, sample for sample, what the recorder heard. In the studio, over loopback
with a noise that never repeats, every piece is copied as it arrives, and the take the app keeps (and its audio on the device) is held against them:
1. a long take (45 s: long enough to be put together in several turns of the page), stopped in the middle, with the page busy as it ends;
2. a take with another tab in front for some seconds while it's recorded, and as it's stopped.
On the device it's 16-bit, so there each sample may be off by one step of that. LONG=100 for a longer first take. What else may come while a take is put
together (a call, a cancel, another recording) is in tests/engine.test.js.
"""
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, SESSION, clear_projects, home_page  # noqa: E402

PARTS = f"{SESSION}.session.parts"
RECORDING = f"{SESSION}.session.recording"
# Every piece the recorder sends, copied before the engine has it: by the recording's own number.
TAP = f"""const {{ engine }} = {AUDIO}; window.heard = {{}}; const was = engine.onRecorderMessage.bind(engine);
    engine.onRecorderMessage = (m) => {{ const one = (window.heard[m.id] ??= {{ pieces: [], ended: false }}); if (m.type === 'chunk') one.pieces.push(m.data.slice()); if (m.type === 'ended') {{ one.ended = true; one.empty = m.emptyQuanta;
        if (window.busy) {{ const until = performance.now() + window.busy; while (performance.now() < until); }} }} return was(m); }};
    const c = engine.ctx; const noise = c.createBuffer(1, c.sampleRate * 127, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 0.4 - 0.2;
    window.noise = Object.assign(c.createBufferSource(), {{ buffer: noise, loop: true }}); window.noise.connect(engine.recorder); window.noise.start();"""
SAME = """(async () => { const { session, takeOf } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); const part = session.parts.at(-1), kept = takeOf(part);
    const { pieces, ended } = window.heard[Math.max(...Object.keys(window.heard).map(Number))]; const all = new Float32Array(pieces.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of pieces) { all.set(p, at); at += p.length; }
    const off = (a, by = 0) => { if (!a) return 'none'; if (a.length !== all.length) return `${a.length} samples, not ${all.length}`; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - all[i]) > by) return `another sample at ${i}`; return 'same'; };
    const loud = all.reduce((n, x) => n + (x !== 0), 0) / (all.length || 1);
    return { kept: off(kept), device: off(await db.getAudio(part.id), 1 / 32767), seconds: all.length / part.sampleRate, ended, loud, parts: session.parts.length }; })()"""


def record(f):
    """Starts a recording, and waits for its own first pieces (after the count-in): the seconds slept from here are all sung."""
    before = f.js("Object.keys(window.heard).length")
    f.press("r")
    f.wait(f"{RECORDING} && Object.keys(window.heard).length > {before}", timeout=30, what="recording")
    f.wait("window.heard[Math.max(...Object.keys(window.heard).map(Number))].pieces.length > 4", timeout=20, what="the first pieces")


def whole(f, what, many, least):
    f.wait(f"!{RECORDING} && {PARTS}.length === {many}", timeout=40, what=f"{what}: kept")
    f.wait(f"(await import('/js/db.js')).getAudio({PARTS}.at(-1).id).then((a) => !!a)", timeout=20, what=f"{what}: on the device")
    said = f.js(SAME)
    print(f"  {f.size}: {what}: {said}")
    assert said["kept"] == "same" and said["ended"] and said["seconds"] > least and said["loud"] > 0.95, f"{what}: {said}"
    assert said["device"] == "same", f"{what}, on the device: {said}"


def project(f, title):
    song = f.js(f"(async () => (await (await import('/js/stores/projects.js')).createProject({{ title: '{title}', bpm: 120 }})).id)()")
    f.run(f"(await import('/js/router.js')).navigate('/p/{song}')")
    f.wait(f"{SESSION}.session.project?.id === '{song}' && document.querySelector('footer button[data-record]')", what=f"the studio, {title}")


def journey(f):
    home_page(f, "member")
    clear_projects(f)
    f.mic_checked()
    f.run(f"""const a = {AUDIO}; await a.unlock(); await a.openMic(); a.engine.setLoopback(true); sessionStorage.setItem('stackapella.headphones', '1');
        for (const route of ['speakers', 'wired', 'bluetooth']) localStorage.setItem(`stackapella.latency.${{a.audio.mic?.label ?? 'default'}}.${{route}}.${{a.engine.sampleRate}}`, '0');
        a.chooseRoute('wired');""")
    f.run(TAP)

    long = float(os.environ.get("LONG", "45"))
    project(f, "Long")
    record(f)
    time.sleep(long)
    f.run("window.busy = 400")
    f.press("r")
    whole(f, f"{long:.0f} s, stopped in the middle", 1, long - 1)
    f.run("window.busy = 0")

    project(f, "Hidden")
    record(f)
    time.sleep(8)
    other = f.chrome.send("Target.createTarget", {"url": "about:blank"})["targetId"]
    f.chrome.send("Target.activateTarget", {"targetId": other})
    time.sleep(12)
    away = f.js("document.visibilityState")
    f.run(f"window.stopping = {SESSION}.finishRecording()")  # the page is behind another, so no key reaches it: what Stop calls
    time.sleep(3)
    f.chrome.send("Target.closeTarget", {"targetId": other})
    f.chrome.send("Page.bringToFront")
    print(f"  {f.size}: the page was {away}")
    whole(f, "with another tab in front", 1, 19.5)
    assert away == "hidden", f"the page was {away}: the other tab wasn't in front"


if __name__ == "__main__":
    run("record_whole", journey)
