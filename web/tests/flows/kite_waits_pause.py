"""A flight whose song waits for its singer (js/flight-waits.js), stopped by a tap and gone on with (js/flight-pause.js): it goes back to the word after the
last ring caught, no ring lost, and waits there again, whether it was stopped in a line sung late or while it was waiting. What's kept is one take as long as the song, every line in its place, what was
kept at a call too, and watched it catches the same rings.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, PHASE, ROOT, lift_off  # noqa: E402
from kite_birds import SPEAKER  # noqa: E402
from kite_layers import CARD  # noqa: E402
from kite_pause import CAUGHT as RINGS, HELD, PLACE, SIGN, holds, settle  # noqa: E402
from kite_waits import CAUGHT, LINES, SINGS, TAKES, near  # noqa: E402
from kite_watch import FIND, TAP, WATCH, tap, tap_on  # noqa: E402


def goes_on(f, what, line, late):
    """Gone on with by a tap, in `line`: from its next word to sing, every ring caught still caught, and sung from there `late` each time."""
    place, had = f.js(PLACE % f"game.course().phrases[{line}][0]"), f.js(RINGS)
    tap_on(f, SIGN)
    f.wait(f"{HELD} === null && {PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=20, what=f"{what}: gone on with")
    assert f.js("game.waiting().cuts.length") == 0, f"{what}: what was waited before is this recording's too"
    assert f.js(RINGS) == had, f"{what}: rings {had} were caught, and now {f.js(RINGS)}"
    f.js((SINGS % f"{late}, {line}").replace("const at = zero", f"if (beat < {place} - 0.01) continue; const at = zero"))
    f.wait("game.waiting().now", timeout=20, what=f"{what}: the line waited for again")
    words = f.js("[...document.querySelectorAll('[data-kite-words] [data-word]')].map((el) => el.dataset.word)")
    assert "now" in words or "ahead" in words, f"{what}: no words to come: {words}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": TAP})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=amazing-grace&land=77&waits", f"{PHASE} === 'ready'")
    f.run(SPEAKER)
    f.js(FIND)
    lift_off(f)
    f.js(SINGS % "[1.2]")

    # In the middle of the second line, two waits behind it.
    f.wait(f"game.waiting().cuts.length === 2 && Number({ROOT}.dataset.kiteThrough) >= 9", timeout=60, what="into the second line")
    holds(f, "in a line", lambda: tap(f, 0.3, 0.62))
    goes_on(f, "in a line", 1, "[1.5, 3]")

    # While the third is waited for: nothing moves, and it's that line it goes back to. The page away meanwhile: kept so far, with its lines in their places.
    f.wait(f"game.waiting().cuts.length === 1 && game.waiting().now && Number({ROOT}.dataset.kiteThrough) >= 14", timeout=40, what="the third line waited for")  # not the moment it listens after a long note inside the second
    settle(f, 600)
    holds(f, "in a wait", lambda: tap(f, 0.3, 0.62))
    f.shot("paused-in-a-wait")
    f.run("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))")
    f.wait("(await import('/js/stores/session.js')).session.parts.some((p) => p.takeId)", timeout=10, what="what was sung so far, kept")
    f.run("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")
    settle(f, 600)
    so_far = f.js(TAKES)[-1]
    near(so_far["from"], LINES[:2], 0.2, "kept so far, each line where the song has it")
    goes_on(f, "in a wait", 2, "[0.8, 1.4]")

    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    assert f.js(CAUGHT) >= 26, f"{f.js(CAUGHT)} of 28 rings"
    sung = f.js(f"{ROOT}.dataset.kiteRingStates")
    f.wait(CARD, timeout=30, what="kept")
    took = f.js(TAKES)[-1]
    print("  one take:", took, sung)
    near(took["from"], LINES, 0.2, "every line where the song has it")
    assert 35 < took["seconds"] < 38, f"as long as the song: {took}"
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing'", timeout=60, what="watched")
    f.wait(CARD, timeout=90, what="watched to its end")
    assert f.js(f"{ROOT}.dataset.kiteRingStates") == sung, "watched, the same rings"


if __name__ == "__main__":
    run("kite_waits_pause", journey)
