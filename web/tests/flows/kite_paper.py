"""The end of a flight as one sheet of paper (docs/design-rules.md, "One sheet for one result"; js/flight-one-paper.js): Twinkle by the fake singer, every frame
from the song's end looked at. The end card is there small, its own number counting and its stars filling as the rings open, and never moves while it counts; then the same
card opens, with no jump where it's whole. Nothing else says the number. It's nobody's to press or read until it's whole, when the focus comes to it. A tap brings it at once;
with less motion it's simply there, on a phone after two or three seconds of the painted sky; with nothing sung it comes at once. Watched again it does the same, and a shared flight's page has its own (flight_page_integration.py).
A slowed phone keeps its pace.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_praise import again  # noqa: E402

CARD = "document.querySelector('[data-kite-end]')"
# What on the card the three numbers lie over: nothing.
OVER = """(() => { const card = document.querySelector('[data-kite-end]'), sums = card.querySelector('[data-kite-told-of]'), a = sums.getBoundingClientRect();
    return [...card.querySelectorAll('button, a, p, h1, h2, span, svg')].filter((one) => !sums.contains(one) && one.checkVisibility() && (one.textContent.trim() || one.tagName === 'svg')).filter((one) => { const b = one.getBoundingClientRect(); return b.width && b.top < a.bottom - 1 && b.bottom > a.top + 1 && b.left < a.right && b.right > a.left; }).map((one) => one.textContent.trim().slice(0, 40)); })()"""
# Every other note off by a fourth: about half the rings.
HALF = SING.replace("hz(midi)", "hz(midi + (i % 2 ? 5 : 0))")
# Looked at once each frame is painted: what comes on the card (a badge) is laid out and the sheet put back to its place between a frame's own calls and its paint.
# `middle`: how far what's seen of the counting words is from the sheet's own middle, px (on a phone's side their word stands beside them).
# The card of a flight nobody was heard in has no numbers: null there, and `cards` 0, which `counted` never lets by.
SEEN = """(() => { const middle = (card, r) => { const n = card.querySelector('[data-tally]'), dd = n.closest('dd'), range = document.createRange(); range.setStart(dd, 0); range.setEndAfter(dd.lastChild); const a = range.getBoundingClientRect(), b = dd.parentElement.querySelector('dt').getBoundingClientRect(), beside = b.top < a.bottom - 4 && b.bottom > a.top + 4;
    return (n.getBoundingClientRect().left + (beside ? b.right : a.right)) / 2 - r.left - r.width / 2; };
    window.seen = []; window.whole = null; window.ended = null; const painted = new MessageChannel(); const look = () => { const root = document.querySelector('[data-kite]'); if (!root) return;
    if (root.dataset.kite === 'done') { window.ended ??= performance.now(); const card = root.querySelector('.fly-end'), wrap = card?.parentElement, end = !!root.querySelector('[data-kite-end]');
        if (card) { const r = card.getBoundingClientRect(), tally = card.querySelector('[data-tally]'), clip = card.style.clipPath.match(/[-\\d.]+px/g)?.map(parseFloat) ?? null;
            seen.push({ at: (performance.now() - window.ended) / 1000, n: tally && Number(tally.textContent), cards: root.querySelectorAll('[data-tally]').length, end, inert: wrap.inert, hidden: wrap.getAttribute('aria-hidden'), alpha: Number(getComputedStyle(wrap).opacity),
                box: [r.left, r.top, r.width, r.height].map((x) => Math.round(x * 10) / 10), clip: clip?.[2] ?? null, tall: card.offsetHeight, bar: card.offsetWidth - card.clientWidth, scale: r.width / card.offsetWidth, sums: tally && (({ top, bottom, left, right }) => [top, bottom, left, right])(tally.getBoundingClientRect()), mid: tally && middle(card, r), full: [...root.querySelectorAll('[data-paint]')].filter((p) => !p.style.clipPath || p.style.clipPath === 'none').length, told: document.activeElement?.hasAttribute('data-kite-told') }); }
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
    # Its rows are laid out from the first as when it's whole: a scrollbar that only the small sheet had made them narrower, and the card jumped as it opened.
    bars, heights = {one["bar"] for one in small + whole}, [one["tall"] for one in small + whole]
    assert len(bars) == 1, f"{what}: a scrollbar comes or goes: {sorted(bars)}"
    assert all(b >= a for a, b in zip(heights, heights[1:])), f"{what}: the card gets shorter: {sorted(set(heights))}"
    # The number that counts is on the small sheet, and the three numbers lie on nothing once the card is whole.
    waits = [one for one in small if one["alpha"] == 1 and abs(one["box"][3] - one["clip"] * one["scale"] - there[0][3]) <= 0.3]
    off = [one for one in waits if one["sums"][0] < one["box"][1] or one["sums"][1] > one["box"][1] + there[0][3] or one["sums"][2] < one["box"][0] or one["sums"][3] > one["box"][0] + one["box"][2]]
    assert waits and not off, f"{what}: the number isn't on the small sheet in {len(off)} of {len(waits)} frames: {off[0]['sums']}, the sheet {off[0]['box']}, {there[0][3]:.1f} px of it seen"
    # What's seen of it is in the middle, one digit or two, but for the moment it slides over; and nothing jumps as a digit comes.
    aside = [one for one in waits if abs(one["mid"]) > 2.5]
    assert len(aside) <= 14, f"{what}: the count isn't in the middle in {len(aside)} of {len(waits)} frames: {[(one['n'], round(one['mid'], 1)) for one in aside][:6]}"
    print(f"  {f.name}: {what}: from the middle: {sorted({(one['n'], round(one['mid'], 1)) for one in waits})[:14]}")
    laid = f.js(OVER)
    assert not laid, f"{what}: the numbers lie over {laid}"
    # Drawn down without a step back, and nothing jumps where it's whole.
    tall = [one["box"][3] for one in small if one["alpha"] == 1]
    assert all(b >= a - 0.2 for a, b in zip(tall, tall[1:])), f"{what}: it shrank as it opened"
    jump = max(abs(a - b) for a, b in zip(small[-1]["box"], whole[0]["box"]))
    assert jump <= 1.5 and len({tuple(one["box"]) for one in whole}) == 1, f"{what}: {jump} px where it's whole: {small[-1]['box']}, {whole[0]['box']}, {whole[-1]['box']}; the last frames, s: {[round(one['at'], 2) for one in small[-5:] + whole[:1]]}"
    assert small[-1]["full"] == f.js("Number(document.querySelector('[data-flight-stars]').dataset.flightStars)"), f"{what}: a star not full as it opens"
    assert f.js("document.querySelectorAll('[data-kite] [style*=radial-gradient]').length") == 0 and f.js(f"{CARD}.parentElement.childElementCount") == 2, f"{what}: something of the count is left"
    print(f"  {f.name}: {what}: {rings} rings, whole after {whole[0]['at']:.2f} s, {len(small)} frames")
    return whole[0]["at"]


# The paper's own picture swapped for a plain white one, all else hidden and black behind: whatever is dark is where the pieces of its edge don't meet, never the tear.
# (The torn picture itself can't be measured so: its tear reads as a line.) A sheet between two pixels, or tilted, shows them at every zoom unless it has a layer of its own.
SEAMS = """(async () => { const im = new Image(); im.src = 'data:image/png;base64,' + window.shot; await im.decode(); const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const k = im.width / innerWidth, { left, top, right, bottom } = document.querySelector('%s').getBoundingClientRect(), [x, y, to, foot] = [left - 8, top - 8, right + 8, bottom + 8].map((at, i) => Math.round(Math.min(Math.max(at, 0), i %% 2 ? innerHeight : innerWidth) * k));
    const d = g.getImageData(x, y, to - x, foot - y).data; let most = 255; for (let i = 0; i < d.length; i += 4) most = Math.min(most, d[i]); return 255 - most; })()"""


PLANTED = "* { will-change: auto !important; } %s { overflow: visible !important; translate: .37px .61px !important; }"


def seam(f, sheet, more=""):
    f.run(f"""const c = Object.assign(document.createElement('canvas'), {{ width: 1104, height: 1104 }}), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1104, 1104); window.plain = new CSSStyleSheet();
        plain.replaceSync(`*, *::before, *::after {{ visibility: hidden !important; }} html, body {{ background: #000 !important; }} {sheet} {{ visibility: visible !important; background: none !important; box-shadow: none !important; border-image-source: url(${{c.toDataURL()}}) !important; }} {more}`);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, plain]; await new Promise((r) => setTimeout(r, 400))""")
    f.js(f"(window.shot = '{f.chrome.send('Page.captureScreenshot', {'format': 'png'})['data']}', 1)")
    dark = f.js(SEAMS % sheet)
    f.run("document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== plain)")
    return dark


def no_seams(f, what, sheet="[data-kite-end]"):
    dark = seam(f, sheet)
    assert dark < 8, f"{what}: what's behind shows between the pieces of the paper's edge: {dark} of 255"
    # The same sheet put between two pixels with no layer to hold it together has them: were they not seen here, the check would always pass.
    planted = seam(f, sheet, PLANTED % sheet)
    assert planted > 20, f"{what}: a seam put there on purpose isn't seen: {planted} of 255"
    print(f"  {f.name}: {what}: no seam: {dark}, and {planted} where one is put")


def halfway(f, what):
    """On a phone held upright only its first half is there, whose buttons work, till the plane is down; then all of it is, in one move."""
    place = f"(() => {{ const card = {CARD}, box = (el) => el.getBoundingClientRect(); return {{ foot: box(card).bottom, main: box(card.querySelector('.is-main')).bottom, under: box(card.querySelector('[data-kite-ways]')).bottom, next: box([...card.children].slice([...card.children].indexOf(card.querySelector('.is-main')) + 1).find((el) => el.offsetHeight)).top, high: innerHeight }}; }})()"
    half = f.js(place)
    assert half["main"] < half["next"] <= half["high"] - 20 and half["high"] < half["under"], f"{what}: halfway, the buttons, and what comes next begun: {half}"
    assert f.js("(() => { const b = document.querySelector('[data-kite-watch]').getBoundingClientRect(); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('[data-kite-watch]') !== null; })()"), f"{what}: Watch can't be pressed"
    no_seams(f, f"{what}, halfway")
    f.wait(f"{CARD}.getBoundingClientRect().bottom <= innerHeight", timeout=40, what=f"{what}: the rest of the card")
    f.wait(f"!{CARD}.parentElement.style.transform", timeout=3, what=f"{what}: at rest")
    print(f"  {f.name}: {what}: halfway, then whole")


def quickly(f, what, most, least=0):
    f.wait(CARD, timeout=6, what=f"{what}: the card")
    at = f.js("(window.whole ?? performance.now()) - window.ended")
    assert least <= at <= most, f"{what}: the card after {at:.0f} ms"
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
    if upright:
        halfway(f, "half of them")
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

    # With less motion the card is simply there, all of it: at once beside the sky, and where it covers it after two or three seconds of a painted one. With nothing sung it's there at once.
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    flown(f, HALF)
    quickly(f, "with less motion", *((3200, 2300) if upright else (500,)))
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})
    flown(f, "(() => { const { c, gain } = window.fakeSinger; gain.gain.cancelScheduledValues(0); gain.gain.setValueAtTime(0, c.currentTime); return true; })()")
    quickly(f, "nothing sung", 700)
    f.wait("window.whole && performance.now() - window.whole > 750", timeout=4, what="nothing sung: looked at to its end")
    assert f.js(f"!!{CARD}.querySelector('[data-kite-unheard]')") and f.js("window.seen.every((one) => one.cards === 0)"), "nothing sung: said so, and no number counted at any time"
    f.shot("nothing-sung")


if __name__ == "__main__":
    run("kite_paper", journey)
