"""The end of a flight as one sheet of paper (docs/design-rules.md, "One sheet for one result"; js/flight-one-paper.js): Twinkle by the fake singer, every frame
from the song's end looked at. The end card is there small, its own number counting and its stars filling as the rings open, and never moves while it counts; then the same
card opens, with no jump where it's whole. Nothing else says the number. It's nobody's to press or read until it's whole, when the focus comes to it. A tap brings it at once;
with less motion it's simply there; with nothing sung it comes at once. Watched again it does the same, and a shared flight's page has its own (flight_page_integration.py).
A slowed phone keeps its pace.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_praise import again  # noqa: E402

CARD = "document.querySelector('[data-kite-end]')"
# Every other note off by a fourth: about half the rings.
HALF = SING.replace("hz(midi)", "hz(midi + (i % 2 ? 5 : 0))")
# Looked at once each frame is painted: what comes on the card (a badge) is laid out and the sheet put back to its place between a frame's own calls and its paint.
SEEN = """(() => { window.seen = []; window.whole = null; window.ended = null; const painted = new MessageChannel(); const look = () => { const root = document.querySelector('[data-kite]'); if (!root) return;
    if (root.dataset.kite === 'done') { window.ended ??= performance.now(); const card = root.querySelector('.fly-end'), wrap = card?.parentElement, end = !!root.querySelector('[data-kite-end]');
        if (card) { const r = card.getBoundingClientRect(), clip = card.style.clipPath.match(/[-\\d.]+px/g)?.map(parseFloat) ?? null;
            seen.push({ at: (performance.now() - window.ended) / 1000, n: Number(card.querySelector('[data-tally]')?.textContent), cards: root.querySelectorAll('[data-tally]').length, end, inert: wrap.inert, hidden: wrap.getAttribute('aria-hidden'), alpha: Number(getComputedStyle(wrap).opacity),
                box: [r.left, r.top, r.width, r.height].map((x) => Math.round(x * 10) / 10), clip: clip?.[2] ?? null, scale: r.width / card.offsetWidth, full: [...root.querySelectorAll('[data-paint]')].filter((p) => !p.style.clipPath || p.style.clipPath === 'none').length, told: document.activeElement?.hasAttribute('data-kite-told') }); }
        if (end) { window.whole ??= performance.now(); if (performance.now() - window.whole > 700) return; } }
    next(); }; const next = () => requestAnimationFrame(() => painted.port2.postMessage(0)); painted.port1.onmessage = look; look(); })()"""


def flown(f, sing, first=False):
    if first:
        lift_off(f)
    else:
        f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=30, what="the last flight kept")  # brought by a tap, the card is there before it is
        again(f)
    f.js(sing)
    f.run(SEEN)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")


def counted(f, what, focus="data-kite-end"):
    """The frames of an ending nobody hurried."""
    f.wait(f"window.whole && performance.now() - window.whole > 750", timeout=14, what=f"{what}: the card, whole")
    seen = f.js("window.seen")
    small, whole = [one for one in seen if not one["end"]], [one for one in seen if one["end"]]
    # Made a frame before its paper is laid out (views/kite.js, foldSheet): nothing of it is seen until then.
    bare = [one for one in small if one["clip"] is None]
    small = [one for one in small if one["clip"] is not None]
    assert len(bare) <= 6 and all(one["alpha"] == 0 for one in bare), f"{what}: the card is seen before it's the small sheet: {bare[:3]}"
    assert small and all(one["cards"] == 1 for one in seen), f"{what}: more than one card, or none while it counts"
    assert all(one["inert"] and one["hidden"] == "true" for one in small), f"{what}: read or pressed before it's whole"
    assert not whole[-1]["inert"] and whole[-1]["hidden"] is None and f.js(f"document.activeElement?.hasAttribute('{focus}')"), f"{what}: whole, and not the reader's"
    numbers = [one["n"] for one in small if one["alpha"] > 0]
    rings = whole[-1]["n"]
    assert numbers == sorted(numbers) and numbers[0] <= 2 and numbers[-1] == rings and len(set(numbers)) >= min(6, rings), f"{what}: the count: {sorted(set(numbers))} of {rings}"
    # While it counts it stands still: from when it has come to when it begins to be drawn down.
    # The card itself may grow under its paper (a badge comes on it as it opens): it's the paper's place and height that are seen.
    there = [(one["box"][0], one["box"][1], one["box"][2], one["box"][3] - one["clip"] * one["scale"]) for one in small if one["alpha"] == 1]
    counting = [place for place in there if abs(place[3] - there[0][3]) <= 0.3]
    moved = max(max(side) - min(side) for side in zip(*counting))
    assert moved <= 0.6 and len(counting) > 10, f"{what}: the small sheet moved {moved:.1f} px: {sorted(set(counting))[:4]}"
    # Drawn down without a step back, and nothing jumps where it's whole.
    tall = [one["box"][3] for one in small if one["alpha"] == 1]
    assert all(b >= a - 0.2 for a, b in zip(tall, tall[1:])), f"{what}: it shrank as it opened"
    jump = max(abs(a - b) for a, b in zip(small[-1]["box"], whole[0]["box"]))
    assert jump <= 1.5 and len({tuple(one["box"]) for one in whole}) == 1, f"{what}: {jump} px where it's whole: {small[-1]['box']}, {whole[0]['box']}, {whole[-1]['box']}"
    assert small[-1]["full"] == f.js("Number(document.querySelector('[data-flight-stars]').dataset.flightStars)"), f"{what}: a star not full as it opens"
    assert f.js("document.querySelectorAll('[data-kite] [style*=radial-gradient]').length") == 0 and f.js(f"{CARD}.parentElement.childElementCount") == 2, f"{what}: something of the count is left"
    print(f"  {f.name}: {what}: {rings} rings, whole after {whole[0]['at']:.2f} s, {len(small)} frames")
    return whole[0]["at"]


# The darkest line across the whole card's paper near its corners, where the torn edge's pieces meet, against the paper 2 px either side of it (0 to 255), with black behind it all.
SEAMS = """(async () => { const im = new Image(); im.src = 'data:image/png;base64,' + window.shot; await im.decode(); const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const k = im.width / innerWidth, { left: L, top: T, width: W, height: H } = document.querySelector('[data-kite-end]').getBoundingClientRect();
    const mean = (x, y, w, h) => { const d = g.getImageData(Math.round(x * k), Math.round(y * k), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]; return sum / d.length * 4 / 3; };
    const worst = (at) => { let most = 0; for (let p = 12 * k; p <= 26 * k; p++) most = Math.max(most, Math.min(at((p - 2) / k), at((p + 2) / k)) - at(p / k)); return Math.round(most); };
    return { left: worst((d) => mean(L + 1, T + d, 5, 1 / k)), right: worst((d) => mean(L + W - 6, T + d, 5, 1 / k)), lowLeft: worst((d) => mean(L + 1, T + H - d, 5, 1 / k)), lowRight: worst((d) => mean(L + W - 6, T + H - d, 5, 1 / k)), top: worst((d) => mean(L + d, T + 1, 1 / k, 5)), foot: worst((d) => mean(L + d, T + H - 6, 1 / k, 5)) }; })()"""


def no_seams(f, what):
    f.run("const s = Object.assign(document.createElement('style'), { id: 'dark', textContent: '[data-kite] { background: #000 !important; } [data-kite] canvas:not([data-flight-stars] *) { visibility: hidden !important; }' }); document.head.append(s); await new Promise((r) => setTimeout(r, 300))")
    f.js(f"(window.shot = '{f.chrome.send('Page.captureScreenshot', {'format': 'png'})['data']}', 1)")
    seams = f.js(SEAMS)
    f.run("document.getElementById('dark').remove()")
    assert max(seams.values()) < 8, f"{what}: the sky shows between the pieces of the paper's edge: {seams}"
    print(f"  {f.name}: {what}: no seam: {seams}")


def quickly(f, what, most):
    f.wait(CARD, timeout=6, what=f"{what}: the card")
    at = f.js("(window.whole ?? performance.now()) - window.ended")
    assert at <= most, f"{what}: the card after {at:.0f} ms"
    assert f.js("document.activeElement?.hasAttribute('data-kite-end')") and f.js(f"{CARD}.parentElement.childElementCount") <= 2 and not f.js(f"{CARD}.style.clipPath"), f"{what}: whole, with the focus"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    upright = f.size in ("phone", "se", "small", "narrow")

    flown(f, HALF, first=True)
    f.wait("window.seen.at(-1)?.alpha === 1 && window.seen.at(-1).n >= 4", timeout=5, what="counting")
    f.shot("counting")
    f.no_sideways("counting")
    at = counted(f, "half of them")
    print(f"  {f.name}: the card is {f.js(CARD + '.offsetHeight')} px high")
    assert (5.2 if upright else 3) <= at <= 9, f"the card whole after {at} s"
    f.shot("half")
    no_seams(f, "open")

    # Watched again: the same sheet once more, and Watch has the focus.
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=20, what="Watch and listen")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{ROOT}?.dataset.kiteWatching === 'playing'", timeout=40, what="the flight again")
    f.run(SEEN)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="watched to its end")
    counted(f, "watched again", focus="data-kite-watch")

    # On a phone four times slower the sheet still goes by the picture's clock, and none of its own frames is a long one.
    flown(f, SING)
    f.chrome.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    counted(f, "all of them, on a slowed phone")
    f.chrome.send("Emulation.setCPUThrottlingRate", {"rate": 1})
    f.shot("all")

    # A tap while it counts, and one while it opens.
    for when, what in (("window.seen.at(-1)?.n >= 5", "a tap while it counts"), ("document.querySelector('[inert] > .fly-end')?.style.clipPath && window.seen.length > 3 && window.seen.at(-1).clip < window.seen.find((one) => one.clip !== null)?.clip - 20", "a tap while it opens")):
        flown(f, SING)
        f.wait(when, timeout=10, what=what)
        tapped = f.js("(() => { const t = performance.now(); document.querySelector('[data-kite] canvas').click(); return t; })()")
        f.wait(CARD, timeout=2, what=f"{what}: the card")
        assert f.js("window.whole ?? performance.now()") - tapped < 400, f"{what}: not at once"
        quickly(f, what, 9000)
        assert f.js("document.querySelector('[data-tally]').textContent") == f.js("document.querySelector('[data-tally]').parentElement.dataset.most"), f"{what}: all of them told"

    # With less motion the card is simply there, all of it, and so it is with nothing sung.
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    flown(f, HALF)
    quickly(f, "with less motion", 500)
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})
    flown(f, "(() => { const { c, gain } = window.fakeSinger; gain.gain.cancelScheduledValues(0); gain.gain.setValueAtTime(0, c.currentTime); return true; })()")
    quickly(f, "nothing sung", 700)
    f.shot("nothing-sung")


if __name__ == "__main__":
    run("kite_paper", journey)
