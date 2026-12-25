"""Evening Kite in watercolor (js/kite-watercolor.js), the game's look in both skins: Amazing Grace flown by kite.py's fake
mic, every ring caught, from a bright afternoon through golden hour and sunset to the first stars, shot at each and at the
end's trail painted as light across the night. With RECORD=<dir> it also saves the flight's frames there, for a clip.
"""
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, TONE, fly_again, lift_off  # noqa: E402

BEAT = f"((window.fakeSinger.c.currentTime - Number({ROOT}.dataset.kiteStart)) / Number({ROOT}.dataset.kiteSpb))"
MOMENTS = [(4, "afternoon"), (17, "golden-hour"), (20.6, "turbo-into-the-vista"), (30.5, "sunset"), (42, "night")]


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=amazing-grace", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run(HEADPHONES)
    assert f.js(PHASE) == "ready", f"watercolor couldn't be drawn: {f.js(ROOT + '.dataset.kiteError')}"
    assert f.js(f"{ROOT}.dataset.kiteLook") == "watercolor", "watercolor is the look without ?look"
    font = f.js("getComputedStyle(document.querySelector('[data-kite-intro] h1')).fontFamily")
    assert "Figtree" in font, f"the kite page is in Figtree in both skins: {font}"
    f.shot("start")
    lift_off(f, "sing-any-note")
    assert f.js(SING) == 35
    record = os.environ.get("RECORD")
    if record:
        Path(record).mkdir(parents=True, exist_ok=True)
        frame = 0
        while f.js(PHASE) == "flying" or frame < 5:
            f.chrome.screenshot(str(Path(record) / f"{frame:04d}-{f.js(BEAT):.2f}.png"))
            frame += 1
        time.sleep(3.2)
        for k in range(12):
            f.chrome.screenshot(str(Path(record) / f"{frame + k:04d}-end.png"))
    else:
        for beat, label in MOMENTS:
            f.wait(f"{BEAT} >= {beat}", timeout=40, what=label)
            if label.startswith("turbo"):
                # "me.", the song's high note held steady: the full boost (found from the song, never placed by hand).
                assert f.js(f"{ROOT}.dataset.kiteBoost") == "full", f"held steady on the high note, the full boost: {f.js(ROOT + '.dataset.kiteBoost')}"
            f.shot(label)
    f.wait(f"{PHASE} === 'done'", timeout=60, what="the end of the song")
    through = f.js(f"{ROOT}.dataset.kiteThrough")
    assert through == "28", f"{through} of 28, {f.js(ROOT + '.dataset.kiteRingStates')}"
    f.run("await new Promise((r) => setTimeout(r, 3800))")
    f.wait("document.querySelector('[data-kite-end]')", timeout=10, what="the end card: on a phone the sky is seen whole first")
    f.no_sideways("the end")
    f.shot("end-stars")
    # The card (Hillel's own design, 2026-12-24) leaves the stars and the sunrise the top of the picture.
    card = "document.querySelector('[data-kite-end]').getBoundingClientRect().height"
    if f.js("innerWidth >= 1000 && innerWidth > innerHeight"):  # on a computer it stands at the left, and all the rest is the picture's
        assert f.js("document.querySelector('[data-kite-end]').getBoundingClientRect().right") < f.js("innerWidth") * 0.5, "the end card leaves the picture its right half"
    else:
        badge = 38 if f.js("!!document.querySelector('[data-kite-badge]')") else 0  # its own line, on the one flight that earned it
        assert f.js(card) - badge < f.js("innerHeight") * 0.72, f"the end card is {f.js(card)} px tall over the stars"
    assert f.js("[...document.querySelectorAll('[data-kite-end] button, [data-kite-end] a')].filter((b) => !b.offsetHeight).length") == 0, "nothing is hidden behind More"
    f.run("await new Promise((r) => setTimeout(r, 7000))")
    f.shot("end-sunrise")
    # Watch and Share are the two main buttons, in one row, Watch the wide one; under them one next step, and two quiet ways on (docs/design-rules.md, "The end card").
    pair = f.js("['watch', 'share'].map((k) => { const r = document.querySelector(`[data-kite-${k}]`).getBoundingClientRect(); return [r.top, r.width, r.height].map(Math.round); })")
    assert pair[0][0] == pair[1][0] and pair[0][2] == pair[1][2] >= 44 and pair[0][1] > pair[1][1], f"the two main buttons: {pair}"
    assert f.js("document.querySelectorAll('[data-kite-end] a, [data-kite-end] button').length") == 6, "two buttons, the next step, two ways on and Delete"
    # Flown again: still one line of rings, never the harmony's beside it (Hillel, 2026-12-22: "turn the green rings off by default").
    fly_again(f)
    f.wait(f"{PHASE} === 'tone'", what="the second flight's first moment")
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=10, what="the second flight")
    assert f.js(f"{ROOT}.dataset.kiteForks") == "0", "green rings nobody asked for"
    # Asked for by the link, the harmony's paths (the alto's rings, teal, to the side).
    f.go("/fly-the-song?song=amazing-grace&paths", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    assert int(f.js(f"{ROOT}.dataset.kiteForks")) > 0, "the harmony's paths, asked for"
    assert f.js(SING) == 35
    f.wait(f"{BEAT} >= 1.2", timeout=20, what="the first fork")
    f.shot("harmony-forks")


if __name__ == "__main__":
    run("kite_watercolor", journey)
