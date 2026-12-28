"""A voice over their own waits until two of theirs would sound well together (js/flight-praise.js, mayHarmonize; docs/fly-replay-plan.md): nearly every ring caught, and some two thirds of the song in tune.
The end card's next step is the alto by itself with the band, though a real singer sang that alto in their key and would go softly under it; the harmony over their own is still under Fly again and on Home, as it
always was. Chosen there and sung the same way, a third voice isn't offered on top. The card at every size, in both languages, scrolls nowhere.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from fly_harmony import SAID, home  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT  # noqa: E402
from kite_first import NEXT, lift_off, sing  # noqa: E402
from kite_hers import sizes  # noqa: E402
from kite_layers import CARD, KEPT, OVER, settled  # noqa: E402
from kite_watch import FIND, TAP, WATCH  # noqa: E402

SONG = "twinkle-twinkle-little-star"
ALONE = "document.querySelector('[data-kite-fly-alone]')"
WAYS = "[...document.querySelectorAll('[data-kite-start-button]')].map((b) => b.dataset.kiteStartButton).filter(Boolean)"

OFF = "(beat) => (beat % 4 < 2 ? -1.1 : 0)"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("await (await import('/js/db.js')).keys('projects')")
    f.run("localStorage.removeItem('stackapella.flight'); sessionStorage.setItem('stackapella.mockFlySong', '1'); sessionStorage.removeItem('stackapella.mockFlightVoices')")
    f.go(f"/fly-the-song?song={SONG}&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    # Every other ring more than a half step low: wide for a new singer, nearly all are caught.
    sing(f, OFF)
    f.wait(f"{CARD} && document.querySelector('[data-kite-end] [data-fly-next]')", timeout=120, what="the end card and what's next")
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=40, what="scored")
    f.js(FIND)
    tune, stars, apart = f.js("[game.ui.result.tune, game.ui.result.praise.won, game.ui.result.apart]")
    print(f"  {f.size}: {round(100 * tune)}% in tune, {stars} stars, next {f.js(NEXT)}")
    assert 0.5 <= tune < 0.75 and stars >= 2 and apart, "not the singer this is about"
    part = {"part": "alto"}
    assert f.js(NEXT) == [[t(f, "kite.next.partAlone", part), t(f, "kite.next.partAloneHow"), t(f, "kite.end.flyPart", part)]], f"the alto by itself is next: {f.js(NEXT)}"
    f.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })), 1")  # a phone's card stands half open
    f.wait("(() => { const card = document.querySelector('[data-kite-end]').parentElement; return !card.style.transform && !card.getAnimations().length; })()", timeout=6, what="all of the card")
    settled(f, "alone", "the end card with the alto by itself next")
    if f.size == "phone":
        over = sizes(f, "alone")
        assert max(over.values()) <= 1, f"the card scrolls: {over}"
    [[first, *_]] = f.js(KEPT)

    # The harmony is where it always was: the first way under Fly again, and on Home.
    f.run("document.querySelector('[data-kite-again]').click()")
    f.wait(f"{PHASE} === 'ready' && {OVER}", timeout=30, what="over their last flight")
    assert f.js(WAYS) == ["rings", "free", "alone"], f"the three ways, as ever: {f.js(WAYS)}"
    f.shot("over")
    home(f)
    assert f.js(SAID)[1] == t(f, "home.fly.harmonyGo"), f"no harmony on Home: {f.js(SAID)}"

    # Somebody real sang that alto in their key: softly under it she'd mend little, so the next step is the same.
    shift = f.js(f"(async () => (await (await import('/js/db.js')).all('parts')).find((p) => p.flight).flight.shift)()")
    alto = {"id": "flight-aaa222", "partKey": "alto", "transpose": shift, "url": f"{f.base}/tests/fixtures/guide-44100.m4a?flight", "sampleRate": 44100, "frames": 132300, "offsetFrames": 0, "credit": "Annabella E.", "creditHandle": None}
    f.run(f"sessionStorage.setItem('stackapella.mockFlightVoices', {json.dumps(json.dumps({SONG: [alto]}))})")
    f.go(f"/fly-the-song?flown={first}", ROOT)
    f.wait(f"{CARD} && {ALONE} && !{ALONE}.disabled", timeout=60, what="the alto by itself, with a real one known")
    f.js(FIND)
    f.wait("game.ui.known", timeout=20, what="who sang what")
    f.run("await new Promise((r) => setTimeout(r, 600))")
    assert f.js(NEXT)[0][0] == t(f, "kite.next.partAlone", part) and not f.js("!!document.querySelector('[data-kite-fly-part]')"), f"a harmony over their own leads: {f.js(NEXT)}"

    # By itself: one tap, their first plane not beside them, the alto's rings the ones to sing, and the flight before it kept.
    f.run("sessionStorage.removeItem('stackapella.mockFlightVoices')")
    f.go(f"/fly-the-song?flown={first}", ROOT)
    f.wait(f"{CARD} && {ALONE} && !{ALONE}.disabled", timeout=60, what="the alto by itself again")
    f.js(FIND)
    f.run(f"{ALONE}.click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=60, what="flying the alto")
    assert f.js("[game.flown().part, !!game.flown().friend, game.measure().beside?.length ?? 0]") == ["alto", False, 0], f.js("[game.flown().part, !!game.flown().friend, game.measure().beside?.length ?? 0]")
    sing(f, "() => 0")
    f.wait("game.measure().song > 3", timeout=20, what="into the song")
    f.shot("alto-alone")
    f.wait(f"{CARD}", timeout=120, what="the alto's card")
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=40, what="scored")
    kept = f.js(KEPT)
    assert len(kept) == 2 and first in [one[0] for one in kept], f"both are kept: {kept}"

    # Chosen by themselves under Fly again, and sung as the first was: no third voice on top of two that don't sit together.
    f.go(f"/fly-the-song?flown={first}", ROOT)
    f.wait(f"{CARD} && document.querySelector('[data-kite-again]')", timeout=60, what="the first flight's card")
    f.run("document.querySelector('[data-kite-again]').click()")
    f.wait(f"{PHASE} === 'ready' && {OVER}", timeout=30, what="over their first flight")
    f.run("document.querySelector('[data-kite-start-button=rings]').click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=60, what="the harmony, over their own")
    sing(f, OFF)
    f.wait(f"{WATCH} === 'playing'", timeout=120, what="both voices, by themselves")
    f.press("Escape")
    f.wait(f"{CARD} && document.querySelector('[data-kite-layers=\"2\"]')", timeout=60, what="the card with both")
    f.js(FIND)
    tune = f.js("game.ui.result.tune")
    print(f"  {f.size}: the harmony {round(100 * tune)}% in tune, next {f.js(NEXT)}")
    assert 0.5 <= tune < 0.75, "not the second voice this is about"
    assert not f.js("!!document.querySelector('[data-kite-add-voice]')"), "a third voice offered"
    settled(f, "no-third", "the card with both and no third voice")


if __name__ == "__main__":
    run("kite_apart", journey)
