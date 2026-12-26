"""A second voice over your own last flight, stopped by a tap and gone on with (js/views/kite.js, js/flight-pause.js, js/flight-layers.js): the first one's plane
and voice stand still and go back with it, and both are one length at the end. Then the start screen from the end card, by Back: what was chosen there holds
(gone back to one, only the newest is off), and the last flight is offered to sing over again. A best is said only of the part it was sung on: each part's
is kept by itself, and the start over their own says neither rings nor a best, also with the harmony left in the middle (the tune's was said of the alto's rings).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_layers import CARD, KEPT, OVER, over, settled  # noqa: E402
from kite_pause import BEAT, SIGN, SPB, goes_on, holds  # noqa: E402
from kite_watch import FIND, TAP, WATCH, tap, tap_on  # noqa: E402

# What the start says of the song (its rings, their best), and the bests kept, by part.
SAID = "[...document.querySelectorAll('[data-kite-fact]')].map((e) => e.textContent.trim())"
BESTS = "Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('stackapella.flight')).best).map(([key, best]) => [key, best.stars]))"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1'); sessionStorage.setItem('stackapella.mockFlightShares', '1')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.js(FIND)
    settled(f, "start", "the start")
    assert len(f.js(SAID)) == 1, f"on their own: its rings, and no best yet: {f.js(SAID)}"
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    f.wait(CARD, timeout=30, what="the first one kept")
    first = f.js(KEPT)
    assert len(first) == 1, first

    over(f, "[data-kite-again]", "again")
    settled(f, "over", "the two ways, on the start")
    tune = f.js(BESTS)
    assert list(tune) == ["amazing-grace"] and tune["amazing-grace"] > 0, f"the tune's best, by itself: {tune}"
    assert f.js(SAID) == [], f"over their own, of which way: {f.js(SAID)}"
    f.run("document.querySelector('[data-kite-start-button=rings]').click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=60, what="the count-in")
    f.js(SING)
    lines = f.js(f"(() => {{ const notes = JSON.parse({ROOT}.dataset.kiteNotes); return game.course().phrases.map(([a]) => notes.find(([beat]) => beat >= a - 0.01)[0]); }})()")
    f.wait(f"{BEAT} > {lines[1]} + 4", timeout=40, what="well into the second line")
    holds(f, "over their own", lambda: tap(f, 0.3, 0.62))
    f.shot("paused")
    assert len(f.js("game.measure().beside")) == 1, "the first one's plane, standing still beside it"
    goes_on(f, "over their own", lambda: tap_on(f, SIGN), lines[1])
    f.run("window.counted = true")
    f.wait(f"{WATCH} === 'playing'", timeout=80, what="both together, by themselves")
    f.press("Escape")
    f.wait(f"{CARD} && document.querySelector('[data-kite-layers=\"2\"]')", timeout=60, what="the card with both")
    two = f.js(KEPT)
    seconds = f.js(f"game.course().beats * {SPB}")
    print(f"  {f.size}: {[one[3] for one in two]} samples each, for a song of {seconds:.1f} s")
    assert len(two) == 2 and two[0] == first[0] and abs(two[1][3] - two[0][3]) < 48000 * 3, f"two whole takes, the first untouched: {two}"
    assert set(f.js(f"{ROOT}.dataset.kiteRingStates")) == {"t"}, f.js(f"{ROOT}.dataset.kiteRingStates")

    # Gone back to one, then Back: the start, the newest off and only it, the last flight offered again.
    f.run("document.querySelector('[data-kite-keep-all=false]').click()")
    f.wait("document.querySelector('[data-kite-keep-all=false]').ariaPressed === 'true'", what="back to one")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} === 'ready' && {OVER}", timeout=30, what="Back: the start, over the one that stayed")
    assert f.js(KEPT) == first, f"only the newest is off: {f.js(KEPT)}"
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    settled(f, "back-at-start", "the start again")
    both = f.js(BESTS)
    alto = [key for key in both if key != "amazing-grace"]
    assert len(alto) == 1 and alto[0].startswith("amazing-grace/") and both["amazing-grace"] == tune["amazing-grace"], f"each part's best is its own: {both}, before {tune}"
    assert f.js(SAID) == [], f"after both, of which way: {f.js(SAID)}"

    # The harmony again, left in the middle: the start says nothing of the tune's best, nor of the harmony's rings, as before it was sung.
    f.run("document.querySelector('[data-kite-start-button=rings]').click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=60, what="the count-in")
    f.js(SING)
    f.wait(f"{BEAT} > {lines[0]} + 4", timeout=40, what="into the first line")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} === 'ready' && {OVER}", timeout=30, what="left: the start")
    settled(f, "left-in-the-middle", "the start, the harmony left")
    assert f.js(SAID) == [], f"left in the middle: {f.js(SAID)}"
    assert f.js(BESTS) == both, f"a flight left is no best: {f.js(BESTS)}"


if __name__ == "__main__":
    run("kite_pause_own", journey)
