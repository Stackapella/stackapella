"""Home's Fly the Song card once someone has flown (js/flight-offer.js; docs/kite-game-plan.md, "The way in"), a guest against the mock: it offers the harmony over
their own last flight, by the part the game then opens on; with that sung too, a third voice is Plus's, so the card says what it always has. Gone back to the first
flight, it's offered again; with no take left, never.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_guest import OPEN  # noqa: E402
from kite_layers import CARD, OVER, sung  # noqa: E402

FLY = "document.querySelector('[data-fly-card]')"
SAID = "[document.querySelector('#fly-card-line').textContent.trim(), document.querySelector('[data-fly-go]').textContent.trim()]"


def home(f):
    f.go("/", "document.querySelector('#app header')")
    f.wait(f"{FLY} && !document.querySelector('#fly-card-line').classList.contains('invisible')", timeout=20, what="the card, its words settled")
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    f.run(f"{FLY}.scrollIntoView({{ block: 'center' }})")
    f.no_sideways("Home")


def journey(f):
    f.expected_errors += ["/api/counts"]
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run(OPEN)
    usual = [t(f, "home.fly.line"), t(f, "home.fly.go")]
    home(f)
    assert f.js(SAID) == usual and f.js(f"{FLY}.getAttribute('href')") == "/fly-the-song", f.js(SAID)

    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=120, what="the end of the song")
    f.wait(CARD, timeout=30, what="it kept")

    # Offered by the part, and the song by the name everyone has for it.
    home(f)
    line, go = f.js(SAID)
    assert go == t(f, "home.fly.harmonyGo") and "Twinkle" in line and line != usual[0], [line, go]
    assert f.js(f"{FLY}.getAttribute('href')") == "/fly-the-song?song=twinkle-twinkle-little-star"
    f.shot("offer")
    f.run(f"{FLY}.click()")
    f.wait(f"{PHASE} === 'ready' && {OVER}", timeout=60, what="the game's start, asking to sing with it")
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    offered = f.js("document.querySelector('[data-kite-start-button=rings]').textContent")
    part = next((p for p in ("alto", "tenor", "bass") if t(f, "kite.layers.harmonyHow", {"part": p}) in offered), None)
    assert part and line == t(f, "home.fly.harmony", {"part": part, "song": "Twinkle"}), f"the card says {line!r}, the game {offered!r}"
    f.shot("start")

    # Sung too: the third voice takes Plus, so nothing's promised.
    f.run(HEADPHONES)
    sung(f, "rings", 2, shots=False)
    home(f)
    assert f.js(SAID) == usual, f"a third voice offered to a guest: {f.js(SAID)}"

    # Without the takes, nothing to sing with.
    f.run("""const db = await import('/js/db.js'); for (const p of await db.all('parts')) if (p.flight) await db.put('parts', { ...p, takeId: null, frames: 0 });""")
    home(f)
    assert f.js(SAID) == usual, f"offered with no take: {f.js(SAID)}"


if __name__ == "__main__":
    run("fly_harmony", journey)
