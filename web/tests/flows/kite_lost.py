"""The picture of a flight taken away by the phone, as one short of memory does (js/views/kite.js, pictureLost; js/flight-stand-in.js): in the first line, as the
rings are counted at the end, with the end card up, watched again and closed before its end, under Share, and with the page away. Each time the song's own
painting (by day, for a song painted by night, the light one of its land; after the song their own night) is there from the first frame, never an empty or a black box; what's told
of it stands under every word of the song; the picture comes back by itself, on the canvas
it had or a new one, where the flight is by then: the fireworks aren't flown twice, and the count never goes back. What was sung is all there.
Taken with the page away as the mic opens, the start waits for it, and for a mic and a sound that ended meanwhile; taken a fifth time then, the card says so and the
mic is off, and for a line flown again it's the end card, as it was. And another song has its own painting.
"""
import base64
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from kite_watch import FIND, WATCH  # noqa: E402

LOSE = "window.lose = document.querySelector('[data-kite] > canvas').getContext('webgl2').getExtension('WEBGL_lose_context'); window.old = document.querySelector('[data-kite] > canvas'); window.lose.loseContext()"
BACK = f"(game.ui.drawn && !game.ui.lost && {ROOT}.dataset.kiteDrawn === '')"
STANDS = "document.querySelector('[data-flight-stand-in]')"
# On every frame from here on: whether there's neither the picture nor anything in its place, and the number on the end card.
SEEN = f"""(() => {{ window.bare = 0; window.tally = []; const look = () => {{ const there = [...document.querySelectorAll('[data-flight-stand-in] > *')].some((el) => el.tagName === 'CANVAS' || el.naturalWidth > 0);
    if (!game.ui.drawn && !there && !document.querySelector('[data-fly-paper]')) window.bare += 1;
    const n = document.querySelector('[data-kite-end] [data-tally]')?.textContent; if (n && n !== tally.at(-1)) tally.push(n); requestAnimationFrame(look); }}; look(); }})()"""

# From here on: the lowest the words of the song are ever painted, px from the top.
WORDS = """(() => { window.lowest = 0; const small = document.createElement('canvas'); small.width = 40; setInterval(() => { for (const words of document.querySelectorAll('[data-kite-words] canvas')) {
    const { top, height, width } = words.getBoundingClientRect(); if (!width || !words.width) continue; small.height = Math.ceil(height);
    const g = small.getContext('2d', { willReadFrequently: true }); g.drawImage(words, 0, 0, 40, small.height); const paint = g.getImageData(0, 0, 40, small.height).data;
    for (let i = 3; i < paint.length; i += 4) if (paint[i] > 40) lowest = Math.max(lowest, top + Math.floor(i / 160)); } }, 250); })()"""


def black(f):
    """How much of the screen is black, 0 to 1."""
    png = base64.b64decode(f.chrome.send("Page.captureScreenshot", {"format": "png"})["data"])
    small = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", "-", "-vf", "scale=60:90", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], input=png, capture_output=True, check=True).stdout
    assert len(small) == 60 * 90 * 3, "the screen could not be read"
    return sum(max(small[i:i + 3]) < 14 for i in range(0, len(small), 3)) / (60 * 90)


def taken(f, what, stands, back=True, shot=False):
    """Taken away now, and given back a moment later, or not at all (`back`)."""
    f.run("window.bare = 0; window.lostAt = performance.now(); " + LOSE)
    f.run("await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
    assert f.js(f"{STANDS}?.dataset.flightStandIn") == stands, f"{what}: in its place, {f.js(STANDS + '?.dataset.flightStandIn')}"
    dark = black(f)
    assert dark < 0.02, f"{what}: {dark:.0%} of the screen is black"
    if f.js(PHASE) == "flying":
        f.told = f.js("document.querySelector('[data-kite-lost] p')?.getBoundingClientRect().toJSON()")
        assert f.told and f.told["bottom"] <= f.js("innerHeight") and f.told["left"] >= 0, f"{what}: what's told of it, {f.told}"
        assert not f.js("!!document.querySelector('[data-flight-way] canvas')"), f"{what}: a chart over the painting"
    if shot:
        f.shot(f"{what.replace(' ', '-')}-taken")
    if back:
        # Given back within a second and a half it's the same canvas; the pictures above can take longer than that on a big window, and then it's a new one, rightly.
        soon = f.js("(async () => { await new Promise((r) => setTimeout(r, 300)); window.lose.restoreContext(); return performance.now() - window.lostAt < 1400; })()")
    f.wait(BACK, timeout=30, what=f"{what}: the picture again")
    f.wait(f"!{STANDS}", timeout=3, what=f"{what}: and nothing under it")
    assert (back and not soon) or f.js("document.querySelector('[data-kite] > canvas') === window.old") == back, f"{what}: the canvas"
    assert f.js("window.bare") == 0, f"{what}: {f.js('window.bare')} frames with nothing there"
    if not back:  # the canvas it had, given back after all: a phone has no room for a picture nobody sees
        f.run("window.lose.restoreContext(); await new Promise((r) => setTimeout(r, 400))")
        assert f.js("window.old.getContext('webgl2').isContextLost()"), f"{what}: the canvas done with has its picture again"
    dark = black(f)
    assert dark < 0.02, f"{what}: {dark:.0%} of the screen is black once it's back"
    if shot:
        f.shot(f"{what.replace(' ', '-')}-back")


# The mic takes `micTakes` to open, and what it opened is remembered.
SLOW_MIC = "window.mics = []; window.micTakes = 1000; { const open = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async (...asked) => { await new Promise((r) => setTimeout(r, window.micTakes)); const got = await open(...asked); window.mics.push(got); return got; }; }"
HIDE = "Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))"
SHOW = "delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))"
START = "document.querySelector('[data-kite-start-button]').click()"
MICS_OFF = "window.mics.length > 0 && window.mics.every((mic) => mic.getTracks().every((track) => track.readyState === 'ended'))"


ENGINE = "(await import('/js/audio.js')).engine"
BEGUN = f"['tone', 'settling', 'flying'].includes({PHASE})"


def a_line(f):
    """A line to fly again, its picture taken five times before it begins: the end card it was asked from, its mic off."""
    f.run(f"{SLOW_MIC}; window.micTakes = 6000; (await import('/js/audio.js')).closeMic(); game.ui.result.line = {{ from: 0, to: 6, words: 'Twinkle', octave: 0 }}; game.flyLine()")
    f.run("await new Promise((r) => setTimeout(r, 900))")
    for time in range(5):
        assert f.js(PHASE) == "starting", f"after {time} of them: {f.js(PHASE)}"
        f.run(f"{LOSE}; await new Promise((r) => setTimeout(r, 150)); lose.restoreContext(); await new Promise((r) => setTimeout(r, 250))")
    f.wait(f"{PHASE} === 'done' && document.querySelector('[data-kite-end]')?.offsetHeight > 0", timeout=5, what="the end card it was asked from")
    f.wait(MICS_OFF, timeout=15, what="and the mic is off")
    assert f.js(f"{STANDS}?.dataset.flightStandIn") == "night" and not f.js("!!document.querySelector('[data-kite-no-drawing]')"), "their night behind it"
    f.shot("a-line-taken-too-often")


TOLD = "document.querySelector('[data-kite-lost] p')?.textContent.trim()"


def too_often(f):
    """Taken a fifth time in the air: it isn't tried again, and what's told is that, in the same place; the song and the take go on."""
    asked = "performance.getEntriesByType('resource').some(({ name }) => name.includes('twinkle-day'))"
    assert not f.js(asked), "the sharp painting is sent for before a picture is lost"
    lift_off(f)
    f.js(SING)
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 1", timeout=40, what="into the song")
    for time in range(5):
        f.run(f"{LOSE}; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
        said = f.js(f"[{TOLD}, (await import('/js/i18n.js')).t('kite.{'lost' if time < 4 else 'notBack'}')]")
        assert said[0] == said[1], f"loss {time + 1}: {said}"
        if time == 0:
            f.wait("Number(getComputedStyle(document.querySelector('[data-flight-stand-in] [data-sharp]') ?? document.body.appendChild(document.createElement('i'))).opacity) === 1 && document.querySelector('[data-sharp]')?.naturalWidth > 1000", timeout=10, what="the sharp painting over the light one")
            f.shot("sharp-by-day")
        f.run("await new Promise((r) => setTimeout(r, 150)); lose.restoreContext(); await new Promise((r) => setTimeout(r, 250))")
    beat = f.js("game.measure().song")
    f.run("await new Promise((r) => setTimeout(r, 2500))")
    assert f.js(PHASE) == "flying" and f.js("game.measure().song") > beat + 1, "the song stopped"
    assert f.js("!game.ui.drawn && !game.ui.painting") and f.js(TOLD) == f.js("(await import('/js/i18n.js')).t('kite.notBack')"), "it's tried again"
    told = f.js("document.querySelector('[data-kite-lost] p').getBoundingClientRect().toJSON()")
    assert abs(told["bottom"] - f.told["bottom"]) < 2 and told["left"] >= 0, f"not where the other is: {told}"
    f.shot("not-back")
    f.wait(f"{PHASE} === 'done'", timeout=60, what="its end")
    took = f.js("(async () => { const { session, takeOf } = await import('/js/stores/session.js'); const p = session.parts.find((p) => takeOf(p)); return takeOf(p).length / p.sampleRate; })()")
    assert took > 35, f"{took} s of the song were kept"


def at_the_start(f):
    """Before the song: with the page away, a song chosen meanwhile, and too often."""
    f.run(SLOW_MIC)
    f.run(f"{START}; await new Promise((r) => setTimeout(r, 200)); {HIDE}; {LOSE}")
    f.run("await new Promise((r) => setTimeout(r, 2500))")
    assert f.js(PHASE) == "starting", f"the page away as the mic opened: {f.js(PHASE)}"
    # Locked, a phone ends the mic and stops the sound.
    f.run(f"mics.at(-1).getTracks().forEach((track) => track.stop()); await {ENGINE}.ctx.suspend(); {SHOW}")
    f.wait(f"{BEGUN} && {BACK}", timeout=40, what="back at the page: the start goes on once it's painted")
    assert f.js(f"[mics.length, mics.at(-1).getAudioTracks()[0].readyState, {ENGINE}.ctx.state]") == [2, "live", "running"], "begun with a mic or a sound that had ended"
    f.run("game.back()")
    f.wait(f"{PHASE} === 'ready' && {MICS_OFF}", timeout=20, what="the start card, and the mic off")
    f.wait(BACK, timeout=30, what="its picture")

    # Taken while it's being painted, and back at the page before that painting has heard of it.
    f.run(f"{LOSE}; await new Promise((r) => setTimeout(r, 200)); lose.restoreContext(); const by = performance.now() + 9000; while (!(game.ui.painting && !old.getContext('webgl2').isContextLost()) && performance.now() < by) await new Promise((r) => setTimeout(r, 5)); await new Promise((r) => setTimeout(r, 60)); window.midway = game.ui.painting; {START}; {HIDE}; old.addEventListener('webglcontextlost', () => {{ {SHOW}; }}, {{ once: true }}); lose.loseContext()")
    assert f.js("window.midway"), "it was painted already, so there's nothing to see here"
    f.wait(f"{BEGUN} && {BACK}", timeout=40, what="taken as it was painted: the start goes on")
    f.run("game.back()")
    f.wait(f"{PHASE} === 'ready' && {MICS_OFF} && {BACK}", timeout=30, what="the start card again")

    f.run("window.bare = 0; " + LOSE)
    f.wait(STANDS, what="the painting")
    was = f.js(f"{STANDS}.querySelector('img').src")
    f.run("game.pickSong('amazing-grace')")
    f.wait(f"{BACK} || (document.querySelectorAll('[data-flight-stand-in]').length === 1 && {STANDS}.querySelector('img')?.src !== {json.dumps(was)})", what="another song chosen: its own painting, in place of the last one's")
    f.wait(f"{BACK} && !{STANDS}", timeout=40, what="the other song's picture")
    assert f.js("window.bare") == 0, f"{f.js('window.bare')} frames with nothing there as another song was chosen"

    f.run("window.mics.length = 0")
    for time in range(4):
        taken(f, f"at the start, {time + 1}", "painting")  # Amazing Grace, painted by day
    f.run(f"{START}; await new Promise((r) => setTimeout(r, 300)); {LOSE}")
    f.wait(f"{PHASE} === 'noDrawing' && document.querySelector('[data-kite-no-drawing]')", timeout=5, what="taken a fifth time: the card says so")
    f.wait(MICS_OFF, timeout=10, what="and the mic is off")
    f.shot("taken-too-often")
    assert black(f) < 0.02, "black behind the card"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    f.js(FIND)
    f.js(SEEN)
    f.js(WORDS)
    lift_off(f)
    f.js(SING)
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 2", timeout=40, what="into the song")
    taken(f, "in the first line", "light", shot=True)  # Twinkle, painted by night and flown from the morning on
    f.wait(f"{PHASE} === 'done'", timeout=60, what="its end")
    lowest = f.js("window.lowest")
    assert 0 < lowest < f.told["top"], f"what's told of it, at {f.told['top']:.0f}, is in the way of words down to {lowest:.0f}"
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    taken(f, "under the fireworks", "painting")
    f.wait("game.ui.carded", timeout=30, what="the end card")
    f.wait("Number(window.tally.at(-1)) === 24", timeout=15, what="its rings, counted")
    tally = [int(n) for n in f.js("window.tally")]
    assert tally == sorted(tally) and tally[-1] == 24, f"the count went back: {tally}"
    took = f.js("(async () => { const { session, takeOf } = await import('/js/stores/session.js'); const p = session.parts.find((p) => takeOf(p)); return takeOf(p).length / p.sampleRate; })()")
    assert took > 35, f"{took} s of the song were kept"
    f.run("await new Promise((r) => setTimeout(r, 2500))")
    since = f.js("game.measure().since")
    taken(f, "at the end card", "night", back=False, shot=True)
    assert f.js("game.measure().since") > since + 1, f"the fireworks again: {f.js('game.measure().since')} s in, after {since}"

    # With the page away nothing is painted; back at it, it is.
    f.run(f"Object.defineProperty(document, 'hidden', {{ configurable: true, get: () => true }}); document.dispatchEvent(new Event('visibilitychange')); {LOSE}")
    f.run("await new Promise((r) => setTimeout(r, 2200))")
    away = f.js(f"({{ painting: game.ui.painting, drawn: game.ui.drawn, lost: game.ui.lost, stands: {STANDS}?.dataset.flightStandIn }})")
    assert away == {"painting": False, "drawn": False, "lost": True, "stands": "night"}, f"with the page away: {away}"
    f.run("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")
    f.wait(BACK, timeout=30, what="the picture, back at the page")

    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", what="the take kept")
    a_line(f)

    # Watched, and closed before its end: it stands where it was closed, not at its fireworks.
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", what="watching")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing' && game.measure().position > 3", timeout=40, what="watched")
    taken(f, "watched", "light", back=False)
    assert f.js(WATCH) == "playing", "watching stopped"
    f.press("Escape")
    f.wait(f"{PHASE} === 'done' && game.ui.carded", what="closed")
    taken(f, "watching closed", "light")
    assert f.js("game.measure().since") is None, "closed before its end, and at its fireworks"
    assert f.js("document.querySelector('[data-kite-end]')?.offsetHeight > 0"), "the card is gone"

    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    f.js(FIND)
    f.js(SEEN)
    too_often(f)

    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    f.js(FIND)
    f.js(SEEN)
    at_the_start(f)


if __name__ == "__main__":
    run("kite_lost", journey)
