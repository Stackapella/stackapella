"""A flight of Row, Row, Row Your Boat heard as a round (docs/fly-replay-plan.md, "As a round"; js/flight-round.js), against the mock: sung on a speaker, where nothing may sound while they
sing, so that the take is their voice and no more. Watch and listen has one plain choice, just them or as a round. Chosen, it plays from the start again: their own voice comes in two
bars behind itself, with a second plane. It's kept with the flight, and a link says so. Off until it's chosen. And over their last flight, the harmony to sing is the round's next part.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, TONE, lift_off  # noqa: E402
from kite_birds import SPEAKER  # noqa: E402
from kite_hers import BEHIND, PICKED, closed, landed  # noqa: E402
from kite_saved import END  # noqa: E402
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
    assert f.js(SING) > 40
    spb = f.js(f"Number({ROOT}.dataset.kiteSpb)")

    # On a speaker the mic would hear whatever plays: from the first note to the last, nothing does.
    loudest = 0
    for beat in (1.5, 5, 12, 25, 40):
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

    # Sung over their own: Row's harmony is the part that comes in next, whatever suits their range, and it says so. With headphones, their first voice starts alone.
    f.go("/fly-the-song?song=row-row-row&land=77", f"{PHASE} === 'ready' && document.querySelector('[data-kite-over]')")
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


if __name__ == "__main__":
    run("kite_round", journey)
