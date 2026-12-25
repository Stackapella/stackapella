"""A song page's card (public/_song-score.blade.php, js/public/score.js, js/public/lanes.js; Hillel's design, 2026-11-16, in lanes
since his drawings of 2026-12-24): the hero's card holds the song a page of bars at a time, a part a lane, each note a block
with its word, from the notes in the page (nothing is read from the API to show it; the first bars are the server's own); it
turns with the music, by its buttons or by a swipe; Play lights each sounding note; a lane's name hears that part alone and
quiets the other lanes; the part picker at left chooses the part, marks its lane and Learn follows it; "Full score" opens the
printed score (js/engrave.js) under the hero; and the downloads open the app's sheet music screen. Nothing shifts as the rest
of the lanes arrive. A round has a lane a voice. Needs the real server."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

ROOT = "document.querySelector('#song-mixer')"
VIEW = "document.querySelector('[data-score-view]')"
BARS = "document.querySelector('[data-score-bars]').textContent.trim()"
SHOWN = "[...new Set([...document.querySelectorAll('[data-score-view] [data-system]:not([hidden])')].map((p) => p.dataset.system))].join()"
LIT = "[...document.querySelectorAll('[data-score-view] [data-lit]')]"


def journey(f):
    f.expected_errors.append("/media/song-audio/")  # the recording's host isn't run locally: the voices are synthesized
    wide = f.size == "desktop"
    # Every shift of the layout, the page's fonts arriving included: nothing moves as the rest of the lanes arrive, their
    # script once the fonts are in (js/public/score-soon.js).
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "window.shifts = 0; new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.shifts += e.value; }).observe({ type: 'layout-shift', buffered: true });"})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "window.reads = []; const was = window.fetch; window.fetch = (...a) => { window.reads.push(String(a[0]?.url ?? a[0])); return was(...a); };"})
    f.go("/songs/amazing-grace", f"{ROOT}?.hasAttribute('data-ready')")
    f.wait(f"{VIEW}.hasAttribute('data-drawn')", what="every page of the lanes")
    f.wait("document.fonts.status === 'loaded'", what="fonts")
    assert not [u for u in json.loads(f.js("JSON.stringify(window.reads)")) if "/api/templates" in u], "showing the song reads nothing from the API"
    assert f.js("window.shifts") < 0.02, f"the lanes arriving shift the layout: {f.js('window.shifts')}"

    lanes = json.loads(f.js("JSON.stringify([...document.querySelectorAll('[data-score-view] [data-voice]')].map((v) => { const r = v.getBoundingClientRect(), b = v.querySelector('[data-hear-alone]').getBoundingClientRect(); return { voice: v.dataset.voice, tall: r.height, tap: Math.min(b.width, b.height), notes: v.querySelectorAll('[data-system=\"0\"] [data-beat]').length }; }))"))
    assert [lane["voice"] for lane in lanes] == ["soprano", "alto", "tenor", "bass"], f"a lane a part, high to low: {lanes}"
    assert all(lane["tap"] >= 44 and lane["notes"] for lane in lanes), f"each name big enough to tap, each lane with its notes: {lanes}"
    assert f.js(SHOWN) == "0" and f.js(BARS).startswith("Bars 1 to 2 of "), f"the first two bars: {f.js(BARS)}"
    assert f.js(f"[...{VIEW}.querySelectorAll('[data-voice=soprano] [data-system=\"0\"] i')].some((w) => w.textContent.startsWith('grace'))"), "the words on the notes"
    inside = f.js(f"[...{VIEW}.querySelectorAll('[data-system=\"0\"] i')].every((n) => {{ const a = n.getBoundingClientRect(), l = n.closest('[data-voice]').getBoundingClientRect(); return a.top >= l.top && a.bottom <= l.bottom && a.right <= l.right + 1; }})")
    assert inside, "a note outside its lane"
    f.no_sideways("the song page")
    f.shot("lanes")

    # By its buttons, and by a swipe on a phone.
    f.run("document.querySelector('[data-score-next]').click()")
    assert f.js(SHOWN) == "1" and f.js(BARS).startswith("Bars 3 to 4 of "), "on shows the next bars, in every lane"
    f.run("document.querySelector('[data-score-prev]').click()")
    assert f.js(SHOWN) == "0" and f.js("document.querySelector('[data-score-prev]').disabled") is True, "and back"
    if not wide:
        swipe = "((dx) => { const v = document.querySelector('[data-score-view]'); const r = v.getBoundingClientRect(); const y = r.top + r.height / 2; v.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.right - 40, clientY: y, isPrimary: true, bubbles: true })); v.dispatchEvent(new PointerEvent('pointerup', { clientX: r.right - 40 + dx, clientY: y + 6, isPrimary: true, bubbles: true })); })"
        f.run(f"{swipe}(-160)")
        assert f.js(SHOWN) == "1", "a swipe left turns the lanes"
        f.run(f"{swipe}(160)")
        assert f.js(SHOWN) == "0", "a swipe right turns back"

    # Play: the notes light as they sound, and the card turns with the music.
    f.run(f"{ROOT}.querySelector('[data-play]').click()")
    f.wait(f"{ROOT}.hasAttribute('data-playing')", timeout=40, what="playing")
    f.wait(f"{LIT}.length > 0", timeout=20, what="a lit note")
    f.wait(f"{SHOWN} !== '0'", timeout=30, what="the card turning to the next bars")
    f.wait(f"{LIT}.some((n) => !n.closest('[data-system]').hidden)", timeout=10, what="a note lit on the bars shown")

    # A lane's name: that part alone, said in the card, the other lanes quiet; again, all of them.
    f.run(f"{VIEW}.querySelector('[data-voice=alto] [data-hear-alone]').click()")
    assert "alto" in f.js("document.querySelector('[data-score-hearing]').textContent").lower(), "the card says which part is heard"
    quiet = f.js(f"[...{VIEW}.querySelectorAll('[data-voice][data-quiet]')].map((v) => v.dataset.voice).join()")
    assert quiet == "soprano,tenor,bass", f"the other lanes go quiet: {quiet}"
    assert f.js(f"{ROOT}.hasAttribute('data-playing')"), "hearing a part alone keeps the song playing"
    f.shot("alto-alone")
    f.run(f"{VIEW}.querySelector('[data-voice=alto] [data-hear-alone]').click()")
    assert f.js(f"{VIEW}.querySelectorAll('[data-quiet]').length") == 0, "every part again"

    # Stop: back to the start, nothing lit.
    f.run(f"{ROOT}.querySelector('[data-play]').click()")
    f.wait(f"!{ROOT}.hasAttribute('data-playing')", timeout=5, what="stopped")
    assert f.js(f"{LIT}.length") == 0, "nothing lit once stopped"
    assert f.js(SHOWN) == "0", "a stop returns the card to the start"

    # The part you sing: chosen at left, its lane marked, Learn and the part's download follow.
    f.run("document.querySelector('[data-pick=tenor]').click()")
    assert f.js("document.querySelector('[data-pick=tenor]').getAttribute('aria-checked')") == "true", "the tenor is chosen"
    assert f.js(f"[...{VIEW}.querySelectorAll('.s-is-you')].map((v) => v.dataset.voice).join()") == "tenor", "its lane is the marked one"
    assert all("tenor" in label.lower() for label in json.loads(f.js("JSON.stringify([...document.querySelectorAll('[data-learn-label]')].map((l) => l.textContent))"))), "Learn names the tenor"
    files = json.loads(f.js("JSON.stringify(Object.fromEntries([...document.querySelectorAll('[data-score-file]')].map((a) => [a.dataset.scoreFile, a.getAttribute('href')])))"))
    assert list(files) == ["pdf", "parts", "musicxml", "midi"], f"the four downloads: {files}"
    assert all("/t/amazing-grace/sheet?" in href and f"get={name}" in href for name, href in files.items()), f"each opens the app's sheet music: {files}"
    assert "part=tenor" in files["parts"], f"Parts is the chosen part's: {files['parts']}"
    assert "free with an account" in f.js("document.querySelector('.ln-dl').textContent"), "the downloads say what they need"

    # The printed score, one tap away under the hero, at every width.
    f.run("document.querySelector('[data-score-full]').click()")
    f.wait("document.querySelectorAll('[data-score-full-systems] svg').length > 0", what="the full score")
    full = json.loads(f.js("JSON.stringify({ hidden: document.querySelector('[data-score-full-view]').hidden, systems: document.querySelectorAll('[data-score-full-systems] svg').length, names: document.querySelector('[data-score-full-systems] svg').textContent.includes('Soprano'), rights: document.querySelector('.s-score-rights').textContent, expanded: document.querySelector('[data-score-full]').getAttribute('aria-expanded') })"))
    assert not full["hidden"] and full["systems"] >= 2 and full["names"] and full["expanded"] == "true", f"the whole score, its parts named: {full}"
    assert "CC BY-SA 4.0" in full["rights"] and "Stackapella" in full["rights"], f"its rights line: {full['rights']}"
    f.no_sideways("the full score")
    f.shot("full-score")
    f.run("document.querySelector('[data-score-full-close]').click()")
    assert f.js("document.querySelector('[data-score-full-view]').hidden") and f.js("document.activeElement === document.querySelector('[data-score-full]')"), "Close puts the reader back on the button"

    # A round: a lane a voice; playing, each lights where it has got to.
    f.go("/songs/londons-burning", f"{ROOT}?.hasAttribute('data-ready')")
    f.wait(f"{VIEW}.hasAttribute('data-drawn')", what="the round's lanes")
    assert f.js(f"{VIEW}.querySelectorAll('[data-voice]').length") == 4, "a lane a voice"
    f.no_sideways("a round's page")
    f.run(f"{VIEW}.scrollIntoView({{block: 'center'}})")
    f.shot("round")
    f.run(f"{ROOT}.querySelector('[data-play]').click()")
    f.wait(f"{ROOT}.hasAttribute('data-playing')", timeout=40, what="the round playing")
    f.wait(f"new Set({LIT}.map((n) => n.closest('[data-voice]').dataset.voice)).size >= 2", timeout=30, what="two voices lit at once, each where it has got to")
    f.shot("round-playing")
    f.run(f"{ROOT}.querySelector('[data-play]').click()")
    f.wait(f"!{ROOT}.hasAttribute('data-playing')", timeout=5, what="the round stopped")
    assert f.js(f"{LIT}.length") == 0, "nothing lit once the round stops"


run("song_score", journey, sizes=("phone", "desktop"))
