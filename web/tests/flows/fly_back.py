"""Fly the Song: Back stays in the game until its start, and the sound is chosen there (Hillel, 2026-12-23: "when I click the back button at the top left, I end
up on the app screen, which is a bit confusing"; "I selected speakers ... and don't see where to change it"). From the first note, the count, the
song, the end card, watching, the mics and the listening choice, Back and the browser's own Back both lead to the start with the same song; from there out of the game, to where they
came from. What was sung is kept, the mic is closed, and the history has one step for all of it.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, HUSH, PHASE, ROOT, SING, TONE  # noqa: E402
from kite_mic import MICS  # noqa: E402

BACK = "document.querySelector('[data-kite-back]').click()"
PRESS = "document.querySelector('[data-kite-start-button]').click()"
LISTEN = "document.querySelector('[data-kite-listen-change]')"
HEARD = f"({LISTEN}.querySelector('.truncate') ?? {LISTEN}).textContent.trim()"  # what's seen; a screen reader has "Listening on:" before it
SONG = f"{ROOT}.dataset.kiteSongId"
MIC = "(await import('/js/audio.js')).engine.mic"
REST = "new Promise((r) => setTimeout(r, 550))"  # a second tap of the same press never leaves the game


def at_start(f, how, song="amazing-grace"):
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-start-button]')", what=f"the game's start, {how}")
    assert f.js(SONG) == song and f"song={song}" in f.js("location.search"), f"{how}: {f.js(SONG)}, {f.js('location.search')}"
    f.wait(f"!{MIC}", timeout=6, what=f"the mic closed, {how}")
    assert not f.js("(await import('/js/audio.js')).engine.playing"), f"something still plays, {how}"
    f.js(REST)


def to_note(f):
    f.run(PRESS)
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the first note")


def alone(f, what):
    """Once there's a flight, the start offers it to sing over: here it's another on their own."""
    f.wait("document.querySelector('[data-kite-over]')", timeout=20, what=f"{what}: their last flight, to sing over")
    f.run("document.querySelector('[data-kite-alone]').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what=what)


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC + ";" + MICS})  # two mics, so there's a list to come back from
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("sessionStorage.removeItem('stackapella.headphones'); localStorage.removeItem('stackapella.route'); (await import('/js/router.js')).navigate('/fly-the-song?song=amazing-grace')")
    f.wait(f"{PHASE} === 'ready'", timeout=60, what="the game, from Home")
    assert f.js(SONG) == "amazing-grace", "left Home before its songs had come, and Home took the game's ?song= for its own"
    assert f.js("document.querySelector('[data-kite-back]').innerText").strip() == "Stackapella", "the way out says where it leads"

    # Before they've said, nothing is claimed; asked on the first start; then it's in sight.
    assert f.js(HEARD) in ("Headphones or a speaker?", "Best with headphones: hear the music as you sing"), f.js(HEARD)  # on a phone the line itself asks
    f.shot("start-unasked")
    f.run(PRESS)
    f.wait("document.querySelector('[data-kite-route-choice=speakers]')", what="asked on the first start")
    f.run(BACK)
    at_start(f, "from the question")
    f.run(PRESS)
    f.wait("document.querySelector('[data-kite-route-choice=speakers]')", what="asked again: not answered yet")
    f.run("document.querySelector('[data-kite-route-choice=speakers]').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="answered, the first note")
    steps = f.js("history.length")

    # From the first note.
    f.run(BACK)
    at_start(f, "from the first note")
    assert f.js(HEARD) == "Speakers", f.js(HEARD)
    f.no_sideways("the start, the sound in sight")
    f.shot("start-speaker")

    # Changed at the start, with the present one marked: it counts from the next flight, and nothing starts by it.
    f.run(f"{LISTEN}.click()")
    f.wait("document.querySelector('[data-kite-route-choice=speakers]')?.ariaChecked === 'true'", what="the choice, speakers marked")
    f.shot("listening")
    f.run("document.querySelector('[data-kite-route-choice=wired]').click()")
    f.wait(f"{PHASE} === 'ready' && {HEARD} === 'Headphones'", what="headphones, at the start")
    f.wait("document.activeElement?.hasAttribute('data-kite-listen-change')", what="focus back on it")
    f.js(REST)
    assert f.js(PHASE) == "ready", "changing it started a flight"
    f.run("localStorage.setItem('stackapella.headphones.never', '1'); sessionStorage.removeItem('stackapella.headphones')")
    f.run(f"{LISTEN}.click()")
    f.run("document.querySelector('[data-kite-route-choice=bluetooth]').click()")
    f.wait(f"{PHASE} === 'ready'", what="the start")
    assert f.js("[(await import('/js/audio.js')).audio.route, localStorage.getItem('stackapella.headphones.never')].join()") == "bluetooth,1", "changed for one who is never asked, and still never asked"
    f.run(HEADPHONES)

    # The mics and Back.
    f.run("document.querySelector('[data-kite-mic-change]').click()")
    f.wait(f"{PHASE} === 'mic'", what="the mics")
    f.run(BACK)
    at_start(f, "from the mics")

    # From the count, then mid-song: what was sung is kept.
    to_note(f)
    f.run(TONE)
    f.wait("document.querySelector('[data-kite-count]')", timeout=15, what="the count")
    f.run(BACK)
    at_start(f, "from the count")
    f.run(HUSH)
    to_note(f)
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what="the count again")
    f.run(HUSH)
    f.run(SING)
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 4", timeout=40, what="a few rings")
    f.run("history.back()")  # the browser's own, or a phone's swipe
    f.wait("document.querySelector('[data-kite-kept]')", what="told that what was sung is kept")
    at_start(f, "from the middle of the song, by the browser's Back")
    f.run(HUSH)
    f.shot("start-kept")

    # To the end, watched, and back; then out, to Home.
    to_note(f)
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what="the whole song")
    f.run(HUSH)
    f.run(SING)
    f.wait(f"{PHASE} === 'done'", timeout=120, what="the end")
    f.run("document.querySelector('[data-kite]').click()")
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=40, what="Watch and listen")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{ROOT}.dataset.kiteWatching === 'playing'", timeout=60, what="watched")
    f.run("history.back()")
    at_start(f, "from watching, by the browser's Back")
    assert not f.js("document.querySelector('[data-kite-end]')"), "the end card went with it"
    assert f.js("history.length") <= steps, f"the history grew: {steps}, now {f.js('history.length')}"
    alone(f, "flown again from there, on their own")
    f.run(BACK)
    at_start(f, "once more")
    f.run(BACK)
    f.wait("!document.querySelector('[data-kite]') && location.pathname === '/'", what="and out, where they came from")

    # The browser's own Back alone: one step to the start, one more out, though the start was come to by the game itself.
    f.run("(await import('/js/router.js')).navigate('/fly-the-song?song=amazing-grace')")
    f.wait(f"{PHASE} === 'ready'", timeout=60, what="the game again")
    alone(f, "the first note, come to from Home")
    f.run("(await import('/js/audio.js')).engine.onInterrupt('audio')")
    f.wait(f"{PHASE} === 'ready'", what="the start, by a call")
    f.run("history.back()")
    f.wait("!document.querySelector('[data-kite]') && location.pathname === '/'", what="one step out")


if __name__ == "__main__":
    run("fly_back", journey)
