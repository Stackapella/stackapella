"""A shared flight's page whose picture the phone takes away (js/public/flight-page.js), against the mock: the page is the server's own section (kite_along.py,
page_of), its sound a plain tone, its flight the one kept from version 1. Before Play, as it's sung, held, as the rings are counted and at the end card: the painting
is there from the first frame, never an empty or a black box, the voice goes on, and the picture comes back by itself where the song is by then, the fireworks
not flown twice; its last land is the one it was. Taken just after Play, while the washes still dry, and back within a second, it's painted again too. And turned, or the browser's bar gone, while it plays: a canvas made another size is never seen empty.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import SIZES, run  # noqa: E402
from kite_along import page_of  # noqa: E402
from kite_lost import UNLIKE, black, land  # noqa: E402

WEB = Path(__file__).resolve().parents[2]
SONG = "amazing-grace"
PHASE = "document.querySelector('[data-flight]')?.dataset.flight"
AT = "document.querySelector('[data-audio]').currentTime"
SKY = "document.querySelector('[data-sky]')"
LOSE = f"window.lose = {SKY}.getContext('webgl2').getExtension('WEBGL_lose_context'); window.lose.loseContext()"
# A tone as long as the song, written as a WAV: nothing's heard of it, Chrome is muted.
TONE = """(() => { const rate = 8000, n = rate * 39; const b = new DataView(new ArrayBuffer(44 + n * 2)); const say = (at, s) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
    say(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); say(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
    say(36, 'data'); b.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.sin(i * 0.17) * 6000, true); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); })()"""
# The canvas looked at just before each frame is shown (a task right behind the frame's own work): how many of them had nothing on it while it was seen.
EMPTY = f"""window.empty = 0; window.looked = 0; const small = Object.assign(document.createElement('canvas'), {{ width: 8, height: 8 }}).getContext('2d', {{ willReadFrequently: true }});
    new ResizeObserver(() => {{ window.looked += 1; small.clearRect(0, 0, 8, 8); small.drawImage({SKY}, 0, 0, 8, 8); const px = small.getImageData(0, 0, 8, 8).data; let most = 0; for (let i = 0; i < px.length; i += 4) most = Math.max(most, px[i], px[i + 1], px[i + 2]); if (most < 14) window.empty += 1; }}).observe({SKY})"""


def taken(f, what, gone_on=None):
    f.run(LOSE)
    f.run("await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
    assert f.js(f"[getComputedStyle({SKY}).opacity, getComputedStyle(document.querySelector('[data-flight] picture')).opacity]") == ["0", "1"], f"{what}: the painting isn't there at once"
    dark = black(f)
    assert dark < 0.02, f"{what}: {dark:.0%} of the screen is black"
    f.shot(f"{what.replace(' ', '-')}-taken")
    f.run("await new Promise((r) => setTimeout(r, 400)); window.lose.restoreContext()")
    f.wait(f"getComputedStyle({SKY}).opacity === '1'", timeout=40, what=f"{what}: the picture again")
    dark = black(f)
    assert dark < 0.02, f"{what}: {dark:.0%} of the screen is black once it's back"
    f.shot(f"{what.replace(' ', '-')}-back")


def alone(f):
    """The land, with nothing over the picture."""
    f.run("window.alone = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '[data-flight] > :not([data-sky]) { visibility: hidden !important; opacity: 0 !important; transition: none !important; }' }))")
    seen, _ = land(f)
    f.run("window.alone.remove()")
    return seen


def same_land(f):
    """Its last picture, the sun up and nothing moving, before one is taken from it and after: made again, it stands over the song's last land too, never its first."""
    opened(f, f"{PHASE} === 'ready' && document.querySelector('[data-flight]').hasAttribute('data-drawn')")
    f.run("document.querySelector('[data-play]').click()")
    f.wait(f"{PHASE} === 'playing' && {AT} > 3", timeout=30, what="the voice")
    f.run("document.querySelector('[data-audio]').currentTime = 30")
    f.wait(f"{PHASE} === 'done'", timeout=60, what="its end")
    f.run("await new Promise((r) => setTimeout(r, 21000))")  # its last frame is 18 s on, and later with northern lights, which this land has none of
    before = alone(f)
    taken(f, "in its last picture")
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    after = alone(f)
    apart = sum(abs(a - b) for a, b in zip(before, after)) / len(after) / 255
    print(f"  {f.size}: its last land, made again: {apart:.3f} from the one before")
    assert apart < UNLIKE, f"not the land that was there: {apart:.3f}"


def opened(f, wait):
    """The page, new; `wait`: what of it."""
    song = json.loads((WEB / f"templates/{SONG}.json").read_text())
    flight = json.loads((WEB / "tests/fixtures/flight-v1.json").read_text())
    data = {**flight, "template": {"id": SONG, "version": song.get("version", 1)}, "song": song, "beatZeroSeconds": 1.66}
    f.go("/tests/chord-demo.html?blank=1", "document.readyState === 'complete'")
    f.run(f"const sound = {TONE}; const page = {json.dumps(page_of(data, 'Amazing Grace').replace('/icons/icon-512.png', '/icons/fly/lands/valley.webp'))}; document.open(); document.write(page.replaceAll('SOUND', sound)); document.close();")
    f.wait(wait, timeout=60, what="the page")


def journey(f):
    f.expected_errors.append("/api/counts")  # the page is not the app: it asks the server itself, and there is none here
    opened(f, f"{PHASE} === 'ready' && !document.querySelector('[data-audio]').controls")  # the script has taken over from the browser's own player
    f.run("document.querySelector('[data-play]').click()")
    f.wait("document.querySelector('[data-flight]').hasAttribute('data-drawn')", timeout=60, what="its picture coming in, after Play")
    f.run(LOSE)
    f.run("await new Promise((r) => setTimeout(r, 300)); window.lose.restoreContext()")
    f.wait(f"{PHASE} === 'playing' && {AT} > 1", timeout=30, what="the voice, begun without it")
    f.wait(f"getComputedStyle({SKY}).opacity === '1'", timeout=30, what="the picture, taken just after Play and given back")

    opened(f, f"{PHASE} === 'ready' && document.querySelector('[data-flight]').hasAttribute('data-drawn')")
    f.run("await new Promise((r) => setTimeout(r, 2500))")
    taken(f, "before Play")
    f.run("document.querySelector('[data-play]').click()")
    f.wait(f"{PHASE} === 'playing' && {AT} > 3", timeout=30, what="the voice")

    f.run(EMPTY)
    width, height, mobile = SIZES[f.size]
    for less in (56, 0, 40, 0):  # a phone's browser bar in and out
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height - less, "deviceScaleFactor": 1, "mobile": mobile})
        f.run("await new Promise((r) => setTimeout(r, 250))")
    looked, empty = f.js("[window.looked, window.empty]")
    assert looked >= 4 and empty == 0, f"made another size while it plays: empty {empty} times of {looked}"

    before = f.js(AT)
    taken(f, "as it sings")
    assert f.js(PHASE) == "playing" and f.js(AT) > before + 0.4, "the voice stopped with the picture"
    f.run("document.querySelector('[data-toggle]').click()")
    f.wait(f"{PHASE} === 'paused'", what="held")
    held = f.js(AT)
    taken(f, "held")
    assert f.js(PHASE) == "paused" and f.js(AT) == held, "held, and it went on"
    f.run(f"document.querySelector('[data-toggle]').click(); document.querySelector('[data-audio]').currentTime = 30")
    f.wait(f"{PHASE} === 'done'", timeout=60, what="its end")
    f.run("await new Promise((r) => setTimeout(r, 1200))")
    f.run("window.tally = []; const look = () => { const n = document.querySelector('[data-end] [data-tally]')?.textContent; if (n && n !== tally.at(-1)) tally.push(n); requestAnimationFrame(look); }; look();")
    taken(f, "as they are counted")
    f.wait("document.activeElement.hasAttribute('data-again')", timeout=15, what="the end card")
    tally = [int(n) for n in f.js("window.tally")]
    assert tally == sorted(tally), f"the count went back: {tally}"
    f.run("await new Promise((r) => setTimeout(r, 2000))")
    taken(f, "at the end card")
    f.run("document.querySelector('[data-end] [data-again]').click()")
    f.wait(f"{PHASE} === 'playing' && {AT} > 1", timeout=60, what="watched again")
    same_land(f)


if __name__ == "__main__":
    run("flight_page_lost", journey)
