"""From the ukulele tuner to a song on it, as a guest (docs/play-along-plan.md, Hillel 2026-12-29), on the tuner's demo page as page.js
mounts it, with the strings played into its mic:
- while a string is still out nothing is offered; a C string tuned to B is in tune with itself but isn't ticked;
- the fourth string in tune brings one line and one button, "In tune. Want to play a song on it?" and Play along, where the hint
  was: nothing on the page moves, it's said politely, the button is 44 px tall and the next stop after the strings;
- offered once: not again in the same visit after a reload;
- the button opens the app straight on Amazing Grace, the whole song in Words view with the ukulele's chords, no sheet between;
- a play link to a song a guest can't start yet still opens its sheet.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

LIBRARY_SONG = "silent-night"  # not among the app's own songs: a guest has its first line (tests/flows/taste.py)
PAGE = "/tests/tuner-play-demo.html"
OFFER = "document.querySelector('[data-ui=tool-offer]')"
SESSION = "(await import('/js/stores/session.js')).session"
TICKED = "[...document.querySelectorAll('[data-string]')].filter((b) => b.textContent.includes('✓')).map((b) => b.textContent.slice(0, 2)).join(' ')"
# Where everything under and around the offer stands on the page.
PLACES = """JSON.stringify(['[data-ui=tuner-strings]', '[data-ui=tool-primary]', '[data-ui=tool-panel]', '[data-ui=tool-status]', '#below'].map((s) => {
    const r = document.querySelector(s).getBoundingClientRect(); return [s, Math.round(r.top + scrollY), Math.round(r.height)]; }))"""


def pluck(f, hz, seconds=1.6):
    f.js(f"(async () => {{ window.__pluck({hz}); await new Promise((r) => setTimeout(r, {int(seconds * 1000)})); window.__pluck(0); await new Promise((r) => setTimeout(r, 500)); return 1; }})()")


def tune(f, *notes):
    """Each string plucked until it's ticked (a busy machine can miss the first pluck)."""
    for name, hz in notes:
        for _ in range(5):
            pluck(f, hz)
            if name in f.js(TICKED):
                break
        assert name in f.js(TICKED), f"{name} was played in tune and isn't ticked: {f.js(TICKED)}"


def listen(f):
    f.go(PAGE, "document.querySelector('[data-start]') && document.querySelectorAll('[data-string]').length === 4")
    f.run("document.querySelector('[data-start]').click()")
    f.wait("window.__pluck", what="the mic")


def journey(f):
    f.go(PAGE, "document.querySelector('[data-start]')")
    f.run("sessionStorage.clear(); localStorage.clear()")
    listen(f)
    # G4, then a C string down at B3 (nearest C, in tune as a B): not done.
    tune(f, ("G4", 392.0))
    pluck(f, 246.94)
    pluck(f, 246.94)
    tune(f, ("E4", 329.63), ("A4", 440.0))
    assert "C4" not in f.js(TICKED), "a C string down at B is ticked"
    before = f.js(PLACES)
    assert not f.js(f"{OFFER}.childElementCount"), "offered with the C string at B"
    f.shot("three")
    tune(f, ("C4", 261.63))
    f.wait(f"{OFFER}.childElementCount > 0", what="the fourth string in tune: the offer")
    f.js("new Promise((r) => setTimeout(r, 600))")
    assert f.js(f"{OFFER}.innerText.replace(/\\s+/g, ' ').trim()") == "In tune. Want to play a song on it? Play along"
    assert f.js(f"{OFFER}.getAttribute('aria-live')") == "polite"
    after = f.js(PLACES)
    assert after == before, f"the page moved: {before} then {after}"
    button = json.loads(f.js(f"(() => {{ const r = {OFFER}.querySelector('a').getBoundingClientRect(); return JSON.stringify([r.height, r.width, r.left, r.right, innerWidth]); }})()"))
    assert button[0] >= 44 and button[2] >= 0 and button[3] <= button[4], button
    f.no_sideways("the tuner with its offer")
    f.shot("offer")
    f.run("[...document.querySelectorAll('[data-string]')].at(-1).focus()")
    f.press("Tab")
    assert f.js(f"document.activeElement === {OFFER}.querySelector('a')"), f"the next stop after the strings: {f.js('document.activeElement.outerHTML.slice(0, 160)')}"
    to = f.js(f"{OFFER}.querySelector('a').getAttribute('href')")

    # Once a visit.
    listen(f)
    tune(f, ("G4", 392.0), ("C4", 261.63), ("E4", 329.63), ("A4", 440.0))
    assert not f.js(f"{OFFER}.childElementCount"), "offered again in the same visit"

    # Into the app: the song itself, its chords over the words.
    f.run("sessionStorage.setItem('stackapella.mockPlayAlong', '1')")
    f.go(to, "document.querySelector('#app header')")
    f.wait("location.pathname.endsWith('/sing')", timeout=30, what="Sing, straight from the link")
    f.wait(f"{SESSION}.practice?.sing?.way === 'whole' && {SESSION}.practice?.sing?.view === 'words'", what="the whole song in Words view")
    f.wait("document.querySelector('[data-chord-strip]')?.innerText.trim()", what="the chords")
    f.js("new Promise((r) => setTimeout(r, 1200))")
    assert f.js("(await import('/js/play-along.js')).playing()") == "ukulele"
    assert f.js("(await import('/js/stores/account.js')).account.me === null"), "not a guest"
    assert not f.js("!!document.querySelector('[role=dialog]')"), f.js("document.querySelector('[role=dialog]').innerText.slice(0, 200)")
    f.no_sideways("the song with its chords")
    f.shot("song")

    # A song whose rest needs a free account: its sheet, which says so, with Start on the first line.
    f.go(f"/?api=mock&scenario=&as=signedOut&song={LIBRARY_SONG}&play=guitar&ref=song-play", "document.querySelector('#app header')")
    f.wait("document.querySelector('[role=dialog] [data-song-start]:not([disabled])')", timeout=30, what="the library song's sheet")
    assert f.js("location.pathname") == "/", f.js("location.pathname")
    f.shot("sheet")
    f.run("sessionStorage.removeItem('stackapella.mockPlayAlong')")


if __name__ == "__main__":
    run("tuner_play", journey)
