"""A real singer's harmony behind a flight that's watched (docs/fly-replay-plan.md, "Her harmony"; js/flight-harmony.js), against the mock, her voice made up here.
Watch and listen has one plain choice, just them or with her. Turned on as it plays, nothing starts again, and the alto's notes are in the sound in the singer's own time; off, they're gone.
What was last heard is what a link sends, with her credited. A flight too far off for her isn't offered her at all.
Then the alto over themselves: she goes under it while it's watched here, the card says so, "Just me" is theirs to choose, and a link has only their own two voices.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, TONE, lift_off  # noqa: E402
from kite_saved import END  # noqa: E402
from kite_layers import OVER, settled, sung  # noqa: E402
from kite_watch import FIND, TAP, WATCH  # noqa: E402

BEHIND = "document.querySelector('[data-flight-behind]')"
# A low man's hum, D3: Amazing Grace starts on it, an octave under where it's written, so in the very key she sang the alto in.
LOW = TONE.replace("293.66", "146.83")
PICKED = f"({BEHIND}?.querySelector('[aria-checked=true]')?.dataset.flightBehindPick ?? null)"
# The alto, sung on the song's beats: four plain overtones, and a faint one at 13 and a half times each note, which no instrument has and no other note of the song: the piano plays her
# very notes (it's on the parts' own chords), and that one says she's there, and on which. The mock's own is three seconds of chirps.
HER = r"""const { loadCatalogue, versionsFor } = await import('/js/stores/catalogue.js'); const { loadTemplate } = await import('/js/templates.js'); const { encodeWav } = await import('/js/wav.js');
    await loadCatalogue(); const template = await loadTemplate('amazing-grace'); const spb = 60 / template.tempo; const rate = 48000; const sound = new Float32Array(rate * 37); let turn = 0;
    window.altoNotes = template.parts.find((p) => p.key === 'alto').guide.notes.filter((n) => Number.isFinite(n.pitch)).map((n) => [n.beat, n.length, n.pitch]);
    for (const [beat, length, pitch] of altoNotes) { const [from, to] = [beat * spb, (beat + length) * spb - 0.04]; const step = 440 * 2 ** ((pitch - 69) / 12) / rate;
        for (let i = Math.round(from * rate); i < to * rate; i++) { turn += step; const s = i / rate; const loud = Math.max(0, Math.min(1, (s - from) / 0.03, (to - s) / 0.05)); for (let k = 1; k <= 4; k++) sound[i] += 0.12 * loud * Math.sin(2 * Math.PI * turn * k) / k; sound[i] += 0.03 * loud * Math.sin(2 * Math.PI * turn * 13.5); } }
    const her = versionsFor('amazing-grace', 'alto').versions.find((v) => v.source === 'recorded'); Object.assign(her, { url: 'https://singer.example.com/alto.wav', sampleRate: rate, frames: sound.length, offsetFrames: 0 }); window.herId = her.id;
    const real = window.fetch; window.fetch = (url, ...rest) => (String(url).startsWith('https://singer.example.com/') ? Promise.resolve(new Response(encodeWav([sound], rate))) : real(url, ...rest));
    const { account } = await import('/js/stores/account.js'); account.config = { ...account.config, flightShares: true, flySong: true };"""
# How much of the alto's own note is in the last third of a second, by that overtone, well into a long one.
ALTO = r"""await (async () => { const spb = Number(document.querySelector('[data-kite]').dataset.kiteSpb);
    for (;;) { const at = game.measure().position / spb; if (at > altoNotes.at(-1)[0]) throw new Error('none of her notes left to hear'); const note = altoNotes.find(([beat, length]) => length * spb > 0.65 && at > beat + 0.55 / spb && at < beat + length - 0.05);
        if (note) {
            const { rate, samples } = heardNow(); const cut = samples.slice(-Math.round(rate / 3)); const hz = 13.5 * 440 * 2 ** ((note[2] - 69) / 12);
            const power = (f) => { let [re, im] = [0, 0]; for (let i = 0; i < cut.length; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / cut.length); re += w * cut[i] * Math.cos((2 * Math.PI * f * i) / rate); im += w * cut[i] * Math.sin((2 * Math.PI * f * i) / rate); } return Math.hypot(re, im) / cut.length; };
            return { level: Math.round(1e5 * Math.max(...[-6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6].map((x) => power(hz * (1 + x / 1000))))) / 100, position: game.measure().position }; }
        await new Promise((r) => setTimeout(r, 40)); } })()"""


# The end card at every size, in both languages: how far it scrolls, and any words of it cut off or past its edge.
SIZES = (("320", 320, 568), ("390", 390, 844), ("side", 844, 390), ("1440", 1440, 900))
CARD = r"""(() => { const card = document.querySelector('[data-kite-end]'); const box = card.getBoundingClientRect(); const row = card.querySelector('[data-kite-lead], [data-kite-under]')?.closest('.fly-next, p');
    const cut = [...card.querySelectorAll('p, span, button, a')].filter((e) => e.textContent.trim() && e.getClientRects().length && e.checkVisibility() && getComputedStyle(e).clipPath === 'none' && e.clientWidth > 1).filter((e) => { const r = e.getBoundingClientRect(); const hides = getComputedStyle(e).overflowX !== 'visible';
        return r.left < box.left - 1 || r.right > box.right + 1 || (hides && e.scrollWidth > e.clientWidth + 1); }).map((e) => e.textContent.trim().slice(0, 50));
    return { over: card.scrollHeight - card.clientHeight, cut, said: row?.innerText.replace(/\s+/g, ' ') ?? null }; })()"""


def sizes(f, name):
    """`{(language, size): over}`: the card as it is, pictured at each."""
    over = {}
    for lang in ("es", "en"):
        f.run(f"await (await import('/js/i18n.js')).loadLanguage(['{lang}'])")
        for label, width, height in SIZES:
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2, "mobile": width < 1000})
            f.run("await new Promise((r) => setTimeout(r, 900))")
            f.no_sideways(f"{name}, {lang}, {label}")
            card = f.js(CARD)
            print(f"  {name}, {lang}, {label}: {card}")
            assert not card["cut"], f"{name}, {lang}, {label}: cut off: {card['cut']}"
            if name:
                f.shot(f"{name}-{lang}-{label}")
            over[lang, label] = card["over"]
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 2, "mobile": True})
    f.run("await new Promise((r) => setTimeout(r, 700))")
    return over


def no_taller(new, old, what):
    more = {at: (new[at], old[at]) for at in new if new[at] > max(1, old[at])}
    assert not more, f"{what}: the card scrolls where it didn't, or further: {more}"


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
    # Someone sang the tune too, in the song's own key.
    tune = {"id": "flight-aaa111", "partKey": "soprano", "transpose": 0, "url": f"{f.base}/tests/fixtures/guide-44100.m4a?flight", "sampleRate": 44100, "frames": 132300, "offsetFrames": 0, "credit": "Annabella E.", "creditHandle": None}
    f.run(f"sessionStorage.setItem('stackapella.mockFlightVoices', {json.dumps(json.dumps({'amazing-grace': [tune]}))})")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run(HEADPHONES)
    f.run(HER)
    f.js(FIND)

    # Two of three notes three semitones off: no harmony would sit with it, so none is offered.
    lift_off(f, tone=LOW)
    assert f.js("game.course().shift") % 12 == 0, f.js("game.course().shift")
    assert f.js(SING.replace("hz(midi)", "hz(midi + (i % 3 ? 3 : 0))")) == 35
    landed(f, "a flight most of it wrong")
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    assert not f.js(f"!!{BEHIND}"), "offered to a flight she'd make worse"
    f.run("game.flown().voice = null")  # as if their rings had closed, and no singer had been under them all the way
    closed(f)

    # Under half in tune, whatever its stars: the tune once more with a real singer comes first, and no harmony over themselves.
    f.wait("document.querySelector('[data-kite-lead]')", timeout=10, what="a real singer is offered first")
    row = f.js("document.querySelector('[data-kite-lead]').closest('[data-kite-end]').innerText")
    assert t(f, "kite.next.with", {"name": "Annabella"}) in row and not f.js("!!document.querySelector('[data-kite-fly-part]')"), row
    settled(f, "sing-it-with-her", "the end card with a real singer next")
    if f.size == "phone":
        lead = sizes(f, "lead")
        f.run("(await import('/js/audio.js')).chooseRoute('speakers')")
        assert t(f, "kite.next.phones") in f.js("document.querySelector('[data-kite-lead]').closest('[data-kite-end]').innerText"), "from a speaker, headphones are asked about"
        phones = sizes(f, "lead-phones")
        f.run(HEADPHONES)
        f.run("game.flown().led = true")  # and as the card is without her: its line
        without = sizes(f, "as-before")
        f.run("game.flown().led = false")
        f.run("await (await import('/js/i18n.js')).loadLanguage(['en']); await new Promise((r) => setTimeout(r, 400))")
        no_taller(lead, without, "with a real singer next")
        no_taller(phones, without, "with headphones next")
        f.wait("document.querySelector('[data-kite-lead]')", what="the offer again")

    # In tune, a fifth of a second behind: hers to be had.
    f.run(f"window.startWas = {ROOT}.dataset.kiteStart")
    f.run("document.querySelector('[data-kite-lead]').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="another flight")
    f.run(LOW)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0 && {ROOT}.dataset.kiteStart !== window.startWas", timeout=20, what="flying")
    late = SING.replace("dataset.kiteStart)", "dataset.kiteStart) + 0.2")
    assert late != SING, "the singer isn't late"
    assert f.js(late) == 35
    f.wait("Number(document.querySelector('[data-kite]').dataset.kiteThrough) >= 8", timeout=60, what="well into it")
    lead = f.js("(async () => { const { session } = await import('/js/stores/session.js'); const { LED } = await import('/js/flight-guide.js'); return [session.hearing.guideLevel, LED, game.flown().led, game.flown().voice?.name]; })()")
    assert lead[0] == lead[1] and lead[2:] == [True, "Annabella E."], f"her voice under them, all of it: {lead}"
    landed(f, "in tune")
    f.wait(BEHIND, timeout=30, what="the choice")
    names = f.js(f"[...{BEHIND}.querySelectorAll('[role=radio]')].map((b) => b.textContent.trim())")
    assert names == [t(f, "kite.hers.me"), t(f, "kite.hers.with", {"name": "Sarah"})] and f.js(PICKED) == "band", names
    f.no_sideways("the choice")
    alone = f.js(ALTO)
    f.shot("just-me")
    choose(f, "hers")
    f.no_sideways("with her")
    f.shot("with-her")
    with_her = f.js(ALTO)
    choose(f, "band")
    again = f.js(ALTO)
    print(f"  {f.size}: the alto's note in the sound: alone {alone}, with her {with_her}, alone again {again}")
    assert alone["position"] < with_her["position"] < again["position"], "it started again"
    assert with_her["level"] > 5 * max(alone["level"], again["level"]), (alone, with_her, again)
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

    # The alto over themselves, and she's softly under it, for them alone.
    f.wait("document.querySelector('[data-share-done]')", timeout=60, what="the link")
    f.press("Escape")
    f.wait(f"!document.querySelector('[data-share-done]') && {END}", timeout=20, what="the sheet closed")
    f.run("document.querySelector('[data-kite-again]').click()")
    f.wait(f"{PHASE} === 'ready' && {OVER}", timeout=30, what="over their last flight")
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    sung(f, "rings", 2, shots=False)
    said = t(f, "kite.layers.under", {"name": "Sarah"})
    f.wait(f"document.querySelector('[data-kite-under]')?.textContent.trim() === {said!r}", timeout=10, what="the card says she's under them")
    settled(f, "under-own", "the end card with her under their own")
    # Her voice as the app made it: every sample a number, and heard all through the song.
    under_them = f.js("await (async () => { const v = await game.flown().hers.voice; const n = Math.floor(v.samples.length / 8); return { finite: v.samples.every(Number.isFinite), eighths: Array.from({ length: 8 }, (_, i) => v.samples.subarray(i * n, (i + 1) * n).reduce((m, x) => Math.max(m, Math.abs(x)), 0)), own: game.flown().take.samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0) }; })()")
    assert under_them["finite"] and sum(one > 0.05 * under_them["own"] for one in under_them["eighths"]) >= 7, f"she isn't under them: {under_them}"
    if f.size == "phone":
        under = sizes(f, "under")
    kept = "(async () => (await (await import('/js/db.js')).all('parts')).filter((p) => p.flight?.over?.length).map((p) => !!p.flight.hers))()"
    assert f.js(f"await {kept}") == [False], "kept with the flight, which would send her with a link"
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing' && {PICKED} === 'hers'", timeout=60, what="with her again")
    f.shot("under-own-watched")
    choose(f, "band")
    closed(f)
    assert not f.js("!!document.querySelector('[data-kite-under]')"), "said, though they asked for only their own"
    assert f.js(f"await {kept}") == [False], "what they chose is for watching alone"
    if f.size == "phone":
        no_taller(under, sizes(f, "under-off"), "with her under their own")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing' && {PICKED} === 'band'", timeout=60, what="as they left it")
    choose(f, "hers")
    closed(f)
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = false; const p = await db.get('projects', session.project.id); await db.put('projects', { ...p, version: session.project.version, notSaved: false });")
    f.run("globalThis.mockShareBody = null; document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('[data-share-create]:not(:disabled)')", what="Share again")
    f.run("document.querySelector('[data-share-create]').click()")
    f.wait("globalThis.mockShareBody", timeout=60, what="the second share sent")
    assert not f.js("mockShareBody").get("guides"), "a link has only their own voices"


if __name__ == "__main__":
    run("kite_hers", journey)
