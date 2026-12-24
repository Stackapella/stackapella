"""A real singer's harmony behind a flight that's watched (docs/fly-replay-plan.md, "Her harmony"; js/flight-harmony.js), against the mock, her voice made up here.
Watch and listen has one plain choice, just them or with her. Turned on as it plays, nothing starts again, and the alto's notes are in the sound in the singer's own time; off, they're gone.
What was last heard is what a link sends, with her credited. A flight too far off for her isn't offered her at all.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, TONE, fly_again, lift_off  # noqa: E402
from kite_saved import END  # noqa: E402
from kite_watch import FIND, TAP, WATCH  # noqa: E402

BEHIND = "document.querySelector('[data-flight-behind]')"
# A low man's hum, D3: Amazing Grace starts on it, an octave under where it's written, so in the very key she sang the alto in.
LOW = TONE.replace("293.66", "146.83")
PICKED = f"({BEHIND}?.querySelector('[aria-checked=true]')?.dataset.flightBehindPick ?? null)"
# The alto, sung on the song's beats: four plain overtones. The mock's own is three seconds of chirps.
HER = r"""const { loadCatalogue, versionsFor } = await import('/js/stores/catalogue.js'); const { loadTemplate } = await import('/js/templates.js'); const { encodeWav } = await import('/js/wav.js');
    await loadCatalogue(); const template = await loadTemplate('amazing-grace'); const spb = 60 / template.tempo; const rate = 48000; const sound = new Float32Array(rate * 37); let turn = 0;
    window.altoNotes = template.parts.find((p) => p.key === 'alto').guide.notes.filter((n) => Number.isFinite(n.pitch)).map((n) => [n.beat, n.length, n.pitch]);
    for (const [beat, length, pitch] of altoNotes) { const [from, to] = [beat * spb, (beat + length) * spb - 0.04]; const step = 440 * 2 ** ((pitch - 69) / 12) / rate;
        for (let i = Math.round(from * rate); i < to * rate; i++) { turn += step; const s = i / rate; const loud = Math.max(0, Math.min(1, (s - from) / 0.03, (to - s) / 0.05)); for (let k = 1; k <= 4; k++) sound[i] += 0.12 * loud * Math.sin(2 * Math.PI * turn * k) / k; } }
    const { arrange } = await import('/js/flight-music-score.js'); window.bandNotes = Object.fromEntries([['band', true], ['hers', false]].map(([key, alone]) => [key, arrange(template, { octave: -12, alone }).notes]));
    const her = versionsFor('amazing-grace', 'alto').versions.find((v) => v.source === 'recorded'); Object.assign(her, { url: 'https://singer.example.com/alto.wav', sampleRate: rate, frames: sound.length, offsetFrames: 0 }); window.herId = her.id;
    const real = window.fetch; window.fetch = (url, ...rest) => (String(url).startsWith('https://singer.example.com/') ? Promise.resolve(new Response(encodeWav([sound], rate))) : real(url, ...rest));
    const { account } = await import('/js/stores/account.js'); account.config = { ...account.config, flightShares: true, flySong: true };"""
# How much of the alto's own note is in the last third of a second: only on a note the tune's overtones don't share, and nothing in the band plays (or has an overtone on), well into it.
ALTO = r"""await (async () => { const spb = Number(document.querySelector('[data-kite]').dataset.kiteSpb);
    const tune = JSON.parse(document.querySelector('[data-kite]').dataset.kiteNotes);
    for (;;) { const at = game.measure().position / spb; if (at > altoNotes.at(-1)[0]) throw new Error('none of her notes left to hear alone'); const note = altoNotes.find(([beat, length]) => length * spb > 0.65 && at > beat + 0.55 / spb && at < beat + length - 0.05); const over = note && tune.find(([beat, length]) => at >= beat && at < beat + length)?.[2];
        const played = note && bandNotes.WHICH.some(({ beat, length, pitch }) => beat < note[0] + note[1] && beat + length + 0.3 > note[0] && [0, 12, 19, 24].includes(note[2] - pitch));
        if (note && !played && over !== undefined && ![0, 2, 4, 7, 10].includes((((note[2] - over) % 12) + 12) % 12)) {
            const { rate, samples } = heardNow(); const cut = samples.slice(-Math.round(rate / 3)); const hz = 440 * 2 ** ((note[2] - 69) / 12);
            const power = (f) => { let [re, im] = [0, 0]; for (let i = 0; i < cut.length; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / cut.length); re += w * cut[i] * Math.cos((2 * Math.PI * f * i) / rate); im += w * cut[i] * Math.sin((2 * Math.PI * f * i) / rate); } return Math.hypot(re, im) / cut.length; };
            return { level: Math.round(1e5 * Math.max(...[0.994, 0.997, 1, 1.003, 1.006].map((x) => power(hz * x)))) / 100, position: game.measure().position }; }
        await new Promise((r) => setTimeout(r, 40)); } })()"""


def landed(f, what):
    f.wait(f"{PHASE} === 'done' && {END}", timeout=90, what=what)
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=40, what=f"{what}: scored")
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=30, what=f"{what}: Watch and listen")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing'", timeout=60, what=f"{what}: watched")


def closed(f):
    f.run("document.querySelector('[data-flight-watch-close]').click()")
    f.wait(f"{PHASE} === 'done' && {END}", timeout=20, what="closed")


def choose(f, key):
    f.run(f"{BEHIND}.querySelector('[data-flight-behind-pick={key}]').click()")
    f.wait(f"{PICKED} === '{key}' && {BEHIND}.querySelector('[role=radiogroup]').getAttribute('aria-busy') === 'false'", timeout=30, what=key)
    at = f.js("game.measure().position")
    f.wait(f"game.measure().position > {at} + 1", timeout=10, what="it going on")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run(HEADPHONES)
    f.run(HER)
    f.js(FIND)

    # Half its notes three semitones off: no harmony would sit with it, so none is offered.
    lift_off(f, tone=LOW)
    assert f.js("game.course().shift") % 12 == 0, f.js("game.course().shift")
    assert f.js(SING.replace("hz(midi)", "hz(midi + (i % 2 ? 3 : 0))")) == 35
    landed(f, "a flight half of it wrong")
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    assert not f.js(f"!!{BEHIND}"), "offered to a flight she'd make worse"
    closed(f)

    # In tune, a fifth of a second behind: hers to be had.
    f.run(f"window.startWas = {ROOT}.dataset.kiteStart")
    fly_again(f)
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="another flight")
    f.run(LOW)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0 && {ROOT}.dataset.kiteStart !== window.startWas", timeout=20, what="flying")
    late = SING.replace("dataset.kiteStart)", "dataset.kiteStart) + 0.2")
    assert late != SING, "the singer isn't late"
    assert f.js(late) == 35
    landed(f, "in tune")
    f.wait(BEHIND, timeout=30, what="the choice")
    names = f.js(f"[...{BEHIND}.querySelectorAll('[role=radio]')].map((b) => b.textContent.trim())")
    assert names == [t(f, "kite.hers.me"), t(f, "kite.hers.with", {"name": "Sarah"})] and f.js(PICKED) == "band", names
    f.no_sideways("the choice")
    alone = f.js(ALTO.replace("WHICH", "band"))
    f.shot("just-me")
    choose(f, "hers")
    f.no_sideways("with her")
    f.shot("with-her")
    with_her = f.js(ALTO.replace("WHICH", "hers"))
    choose(f, "band")
    again = f.js(ALTO.replace("WHICH", "band"))
    print(f"  {f.size}: the alto's note in the sound: alone {alone}, with her {with_her}, alone again {again}")
    assert alone["position"] < with_her["position"] < again["position"], "it started again"
    assert with_her["level"] > 3 * max(alone["level"], again["level"]), (alone, with_her, again)
    choose(f, "hers")
    closed(f)

    # A link has what was last heard, and says whose voice it is.
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = false; const p = await db.get('projects', session.project.id); await db.put('projects', { ...p, version: session.project.version, notSaved: false });")
    f.run("globalThis.mockShareBody = null; document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('form[data-share]')", what="the share sheet")
    f.wait("document.querySelector('[data-share-create]:not(:disabled)')", what="whether there's an earlier link")
    f.run("document.querySelector('[data-share-create]').click()")
    f.wait("globalThis.mockShareBody", timeout=60, what="the share sent")
    sent = f.js("mockShareBody")
    assert sent["guides"] == [f.js("herId")] and not sent.get("choirParts"), {k: sent.get(k) for k in ("guides", "choirParts")}


if __name__ == "__main__":
    run("kite_hers", journey)
