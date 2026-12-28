"""A flight of Row, Row, Row Your Boat heard as a round (docs/fly-replay-plan.md, "As a round"; js/flight-round.js), against the mock: sung on a speaker, where nothing may sound while they
sing, so that the take is their voice and no more. Watch and listen has one plain choice, just them or as a round. Chosen, it plays from the start again: their own voice comes in two
bars behind itself, with a second plane. It's kept with the flight, and a link says so. Off until it's chosen. And over their last flight, the harmony to sing is the round's next part,
with a real singer's recording of the tune softly under it when both are heard, two bars later as their second voice is.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, TONE, lift_off  # noqa: E402
from kite_birds import SPEAKER  # noqa: E402
from kite_hers import BEHIND, PICKED, closed, landed  # noqa: E402
from kite_layers import CARD  # noqa: E402
from kite_saved import END  # noqa: E402
from kite_today import SIZES  # noqa: E402
from kite_watch import FIND, TAP, WATCH  # noqa: E402

MIDDLE_C = TONE.replace("293.66", "261.63")
# A slow phone: every piece of the worker's work begins this many ms late, on the pages opened while the tab says so.
SLOW_WORK = """(() => { const ms = Number(sessionStorage.getItem('test.slowWork') || 0); if (!ms) return; const was = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (data, ...more) { if (data?.job) setTimeout(() => was.call(this, data, ...more), ms); else was.call(this, data, ...more); }; })()"""
# The loudest it has been in the last two thirds of a second, at whatever comes out.
LOUDEST = "heardNow().samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0)"
# "stream" held by the first (G), while the second is on "boat" (E): how much of that E there is, well into it.
SECOND = r"""await (async () => { const { kiteSpb, kiteNotes } = document.querySelector('[data-kite]').dataset; const spb = Number(kiteSpb);
    const [, , midi] = JSON.parse(kiteNotes).find(([beat]) => Math.abs(beat - 3) < 0.01);
    while (game.measure().position < 7.72 * spb) await new Promise((r) => setTimeout(r, 20));
    const { rate, samples } = heardNow(); const cut = samples.slice(-Math.round(rate / 3)); const hz = 440 * 2 ** ((midi - 69) / 12);
    const power = (f) => { let [re, im] = [0, 0]; for (let i = 0; i < cut.length; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / cut.length); re += w * cut[i] * Math.cos((2 * Math.PI * f * i) / rate); im += w * cut[i] * Math.sin((2 * Math.PI * f * i) / rate); } return Math.hypot(re, im) / cut.length; };
    return Math.round(1e5 * Math.max(...[0.994, 0.997, 1, 1.003, 1.006].map((x) => power(hz * x)))) / 100; })()"""

# A real singer's recording of Row's tune, all of the song, in the key they flew: four plain overtones.
ROW = r"""const { loadTemplate } = await import('/js/templates.js'); const { encodeWav } = await import('/js/wav.js'); const template = await loadTemplate('row-row-row'); const spb = 60 / template.tempo; const rate = 48000;
    const tune = template.parts[0].guide.notes.filter((n) => Number.isFinite(n.pitch)); const last = tune.at(-1); const sound = new Float32Array(Math.ceil(rate * ((last.beat + last.length) * spb + 1))); let turn = 0;
    for (const { beat, length, pitch } of tune) { const [from, to] = [beat * spb, (beat + length) * spb - 0.04]; const step = 440 * 2 ** ((pitch + SHIFT - 69) / 12) / rate;
        for (let i = Math.round(from * rate); i < to * rate; i++) { turn += step; const s = i / rate; const loud = Math.max(0, Math.min(1, (s - from) / 0.03, (to - s) / 0.05)); for (let k = 1; k <= 4; k++) sound[i] += 0.12 * loud * Math.sin(2 * Math.PI * turn * k) / k; } }
    const real = window.fetch; window.fetch = (url, ...rest) => (String(url).startsWith('https://singer.example.com/') ? Promise.resolve(new Response(encodeWav([sound], rate))) : real(url, ...rest));"""
LONG = "(async () => { const { tempo, parts: [tune] } = await (await import('/js/templates.js')).loadTemplate('row-row-row'); const last = tune.guide.notes.findLast((n) => Number.isFinite(n.pitch)); return Math.ceil(48000 * (((last.beat + last.length) * 60) / tempo + 1)); })()"  # its frames
# Her voice as the app made it, under their second one: every sample a number, silent before that voice comes in, and on its notes, one by one, louder than on the tune's own two bars earlier.
UNDER = r"""await (async () => { const v = await game.flown().hers.voice; const { kiteSpb, kiteNotes } = document.querySelector('[data-kite]').dataset; const spb = Number(kiteSpb); const { samples, sampleRate: rate, at } = v;
    const alto = game.flown().hers; const notes = v.sounds[0].notes; const piece = (from, to) => samples.subarray(Math.max(0, Math.round((from - at) * rate)), Math.max(0, Math.round((to - at) * rate)));
    const power = (cut, midi) => { const hz = 440 * 2 ** ((midi - 69) / 12); let best = 0; for (const x of [0.994, 1, 1.006]) { let [re, im] = [0, 0]; for (let i = 0; i < cut.length; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / cut.length); re += w * cut[i] * Math.cos((2 * Math.PI * hz * x * i) / rate); im += w * cut[i] * Math.sin((2 * Math.PI * hz * x * i) / rate); } best = Math.max(best, Math.hypot(re, im) / cut.length); } return best; };
    const long = notes.filter(({ from, to }) => to - from > 0.6); const others = [...new Set(notes.map(({ pitch }) => pitch))];
    const right = long.filter(({ from, to, pitch }) => { const cut = piece(from + 0.1, to - 0.1); const own = power(cut, pitch); return own > 0.002 && others.every((other) => other === pitch || power(cut, other) < own); }).length;
    return { finite: samples.every(Number.isFinite), before: piece(0, notes[0].from - 0.3).reduce((m, x) => Math.max(m, Math.abs(x)), 0), right, long: long.length, of: alto.of, part: alto.partKey, after: alto.after }; })()"""


TASTE = "document.querySelector('[data-kite-taste]')"
NOW = f"({TASTE}?.dataset.kiteTaste ?? null)"
# The end card as tall with that button as without it, and the button on one line.
ROOM = f"""(() => {{ const b = {TASTE}, card = {END}; const [tall, lines] = [card.scrollHeight, b.getClientRects().length]; const high = b.getBoundingClientRect().height; b.style.display = 'none'; const without = card.scrollHeight;
    b.style.display = ''; return {{ more: tall - without, scrolls: card.scrollHeight - card.clientHeight, lines, high, words: b.textContent.trim() }}; }})()"""


def hear_both(f):
    """Before they sing it: a few seconds of their voice as a round, by a tap and never by itself; it ends by itself, or with a second tap; the card has nothing more to scroll for it (at 320 px the button may take a row of its own)."""
    f.wait(f"{NOW} === ''", timeout=30, what="both voices to hear")
    f.run("await new Promise((r) => setTimeout(r, 1200))")
    assert f.js(LOUDEST) < 1e-3, "something plays by itself"
    for language in ("es", "en"):
        f.run(f"await (await import('/js/i18n.js')).loadLanguage(['{language}'])")
        for size, (width, height, mobile) in SIZES.items():
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2 if mobile else 1, "mobile": mobile})
            f.run("await new Promise((r) => setTimeout(r, 900))")
            room = f.js(ROOM)
            for _ in range(8):  # a busy computer is still laying the card out: what counts is where it comes to rest, the same three times running
                seen = [f.js(f"(async () => {{ await new Promise((r) => setTimeout(r, 300)); return {ROOM}; }})()") for _ in range(2)]
                if seen == [room, room]:
                    break
                print(f"  {f.size}: {language} at {size}, not at rest yet: {room}")
                room = seen[-1]
            print(f"  {f.size}: hear both, {language} at {size}: {room}")
            f.shot(f"hear-both-{language}-{size}")
            assert (room["more"] <= 0 or size == "320") and (room["scrolls"] <= 1 or size == "small-side") and room["high"] <= 52, f"{language} at {size}: {room}"
    width, height, mobile = SIZES["390" if f.size == "phone" else "1440"]
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2 if mobile else 1, "mobile": mobile})
    took = f.js(f"(async () => {{ const asked = performance.now(); {TASTE}.click(); const until = async (now) => {{ while ({NOW} !== now) await new Promise((r) => setTimeout(r, 20)); return performance.now(); }}; const from = await until('playing'); await new Promise((r) => setTimeout(r, 1500)); const loud = {LOUDEST}; return {{ wait: from - asked, loud, long: (await until('')) - from }}; }})()")
    print(f"  {f.size}: hear both: {took}")
    assert took["loud"] > 0.01 and 2500 < took["long"] < 6500 and f.js(PHASE) == "done", took
    f.run(f"{TASTE}.click()")
    f.wait(f"{NOW} === 'playing'", timeout=20, what="again")
    f.run(f"await new Promise((r) => setTimeout(r, 600)); {TASTE}.click(); await new Promise((r) => setTimeout(r, 900))")
    assert f.js(NOW) == "" and f.js(LOUDEST) < 1e-3, "a second tap ends it"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": SLOW_WORK})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=row-row-row&land=77", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run(SPEAKER)
    f.run("const { account } = await import('/js/stores/account.js'); account.config = { ...account.config, flightShares: true, flySong: true };")
    f.js(FIND)
    lift_off(f, tone=MIDDLE_C)
    rings = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes).length")
    assert rings == 18, f"a first flight goes once through it: {rings} rings"
    assert f.js(SING) > 12
    spb = f.js(f"Number({ROOT}.dataset.kiteSpb)")

    # On a speaker the mic would hear whatever plays: from the first note to the last, nothing does.
    loudest = 0
    for beat in (1.5, 5, 9, 13.5):
        f.wait(f"game.measure().song > {beat * spb}", timeout=60, what=f"beat {beat}")
        loudest = max(loudest, f.js(LOUDEST))
    print(f"  {f.size}: the loudest of the speaker while they sing: {loudest:.6f}")
    assert loudest < 1e-4, f"the mic would have heard it: {loudest}"

    landed(f, "Row")
    f.wait(BEHIND, timeout=30, what="the choice")
    names = f.js(f"[...{BEHIND}.querySelectorAll('[role=radio]')].map((b) => b.textContent.trim())")
    assert names == [t(f, "kite.hers.me"), t(f, "kite.round.name")] and f.js(PICKED) == "band", (names, "never on by itself")
    f.no_sideways("the choice")
    alone = f.js(SECOND)
    f.shot("just-me")

    f.run(f"{BEHIND}.querySelector('[data-flight-behind-pick=round]').click()")
    f.wait(f"{PICKED} === 'round' && {WATCH} === 'playing' && game.measure().position < 4", timeout=60, what="from the start again, as a round")
    together = f.js(SECOND)
    f.shot("as-a-round")
    print(f"  {f.size}: the second voice's note: alone {alone}, as a round {together}")
    assert together > 1.6 * alone, (alone, together)
    f.wait(f"game.measure().position > {13 * spb}", timeout=30, what="further on")
    f.no_sideways("as a round")
    f.shot("as-a-round-later")
    closed(f)

    # A link says so, and holds one flight.
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = false; const p = await db.get('projects', session.project.id); if (p) await db.put('projects', { ...p, version: Math.max(1, p.version || 0), notSaved: false }); const part = session.parts.find((one) => one.flight); window.flownId = part.id;")
    f.run("globalThis.mockShareBody = null; document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('form[data-share]')", what="the share sheet")
    f.wait("document.querySelector('[data-share-create]:not(:disabled)')", what="whether there's an earlier link")
    f.run("document.querySelector('[data-share-create]').click()")
    f.wait("globalThis.mockShareBody", timeout=60, what="the share sent")
    sent = f.js("mockShareBody")
    assert sent["flight"].get("round") == "alto" and not sent["flight"].get("with") and not sent.get("guides"), {k: v for k, v in sent["flight"].items() if k != "line"}

    # Opened again, it's as it was left, on a slow phone too: its second voice is made some seconds after Watch and Share can be pressed (it was heard, and shared, without it).
    mine = f.js("flownId")
    opened = lambda: f.go(f"/fly-the-song?flown={mine}", f"{PHASE} === 'done' && document.querySelector('[data-kite-watch]:not(:disabled)')")
    f.run("sessionStorage.setItem('test.slowWork', '3000')")
    opened()
    f.run("const { account } = await import('/js/stores/account.js'); account.config = { ...account.config, flightShares: true, flySong: true };")
    f.run("globalThis.mockShareBody = null; document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('[data-share-create]:not(:disabled)')", what="Share, on a flight opened just now")
    f.run("document.querySelector('[data-share-create]').click()")
    f.wait("globalThis.mockShareBody", timeout=60, what="its link sent")
    assert f.js("mockShareBody.flight.round") == "alto", f"shared as soon as it was opened, its link lost the round: {f.js('mockShareBody.flight.round ?? null')}"
    opened()
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing'", timeout=60, what="watched again")
    assert f.js(PICKED) == "round", f"watched as soon as it was opened, it's not the round it was left as: {f.js(PICKED)}"
    f.js(FIND)
    f.run("sessionStorage.removeItem('test.slowWork')")

    closed(f)
    assert t(f, "kite.next.round") in f.js(f"{END}.innerText"), "the end card offers it"
    hear_both(f)

    # Sung over their own: Row's harmony is the part that comes in next, whatever suits their range, and it says so. With headphones, their first voice starts alone.
    shift = f.js("game.flown().course.shift")
    her = {"id": "flight-aaa333", "partKey": "soprano", "transpose": shift, "url": "https://singer.example.com/row.wav", "sampleRate": 48000, "frames": f.js(LONG), "offsetFrames": 0, "credit": "Annabella E.", "creditHandle": None}
    f.run(f"sessionStorage.setItem('stackapella.mockFlightVoices', {json.dumps(json.dumps({'row-row-row': [her]}))})")
    f.go("/fly-the-song?song=row-row-row&land=77", f"{PHASE} === 'ready' && document.querySelector('[data-kite-over]')")
    f.run(ROW.replace("SHIFT", str(shift)))
    f.run(HEADPHONES)
    words = f.js("document.querySelector('[data-kite-start-button=rings]').innerText").split("\n")
    assert words == [t(f, "kite.round.sing"), t(f, "kite.round.singHow")], words
    f.no_sideways("the start, over their last flight")
    f.shot("sing-it-as-a-round")
    f.js(FIND)
    f.run("document.querySelector('[data-kite-start-button=rings]').click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=90, what="flying over their own")
    first = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)[0]")
    assert first[0] == 4, f"their second voice comes in two bars after the first: {first}"
    f.js(SING)
    f.wait(f"game.measure().song > {3 * spb}", timeout=30, what="the first voice alone")
    assert f.js(LOUDEST) > 0.01, "their first voice, on headphones"
    f.wait(f"game.measure().song > {7 * spb}", timeout=30, what="both")
    f.shot("singing-it")

    # Both heard: her recording of the tune is softly under their second voice, and the card names her.
    f.wait(f"{WATCH} === 'playing'", timeout=90, what="both voices, by themselves")
    f.press("Escape")
    f.wait(CARD, timeout=60, what="the card with both voices")
    said = t(f, "kite.layers.under", {"name": "Annabella"})
    f.wait(f"document.querySelector('[data-kite-under]')?.textContent.trim() === {said!r}", timeout=20, what="the card says she's under them")
    under = f.js(UNDER)
    print(f"  {f.size}: her tune under their second voice: {under}")
    assert under["finite"] and under["before"] < 1e-3 and [under["of"], under["part"], under["after"]] == ["soprano", "alto", 4], under
    assert under["long"] and under["right"] >= 0.8 * under["long"], f"she isn't on their second voice's notes: {under}"
    f.shot("with-her-under")


if __name__ == "__main__":
    run("kite_round", journey)
