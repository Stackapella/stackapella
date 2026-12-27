"""After one star in Fly the Song (docs/design-rules.md, "The end card"): what helps comes before the account. A guest on a speaker is offered headphones, and the same song begins
with them; then their hardest line; then an easier song, on its start card. The way to keep the recording is one quiet link in the saved line all the while. Coming back to
a song with a flight kept, "Beat your flight" is as clear a choice as singing with it, with their best and which recording stays, whole at 320 px in both languages.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HUSH, PHASE, ROOT, TONE, listen_on, touched  # noqa: E402
from kite_first import KEPT, NEXT, TAKE, sing  # noqa: E402
from kite_saved import END, SAVED  # noqa: E402

START = "document.querySelector('[data-kite-start-button]').click()"
WATCH = "document.querySelector('[data-kite-watch]:not(:disabled)')"
WAYS = "[...document.querySelectorAll('[data-kite-say] [data-kite-start-button]')].map((b) => [b.dataset.kiteStartButton, b.innerText.split('\\n').filter(Boolean).join(' | '), b.offsetHeight, b.getBoundingClientRect().bottom <= innerHeight])"


def few(f, rings):
    """From the held note to the end card, with only the first `rings` notes sung."""
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="hum any note")
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what="the count-in")
    f.run(HUSH)
    last = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)[{rings}][0]")
    sing(f, f"(beat) => (beat < {last} ? 0 : null)")
    f.wait(f"{PHASE} === 'done'", timeout=150, what="the end")  # with its one pause: nobody is heard after the first line
    f.wait(f"{END} && {WATCH}", timeout=40, what="the end card, its take kept")
    assert f.js("document.querySelector('[data-flight-stars]').dataset.flightStars") == "1", "one star"


def offered(f, what):
    """The one next step, and the quiet way to keep the recording: never the account asked for in its place."""
    f.run("await new Promise((r) => setTimeout(r, 1200))")
    rows = f.js(NEXT)
    assert len(rows) == 1 and not f.js("document.querySelector('[data-kite-invite]')"), f"{what}: {rows}"
    assert f.js(SAVED) == t(f, "kite.saved.guestLink").replace("**", "") and f.js("!!document.querySelector('[data-kite-invite-link]')"), f"{what}: {f.js(SAVED)}"
    over = f.js(f"{END}.scrollHeight - {END}.clientHeight")
    assert over <= 1, f"{what}: the card scrolls by {over}"
    f.no_sideways(what)
    touched(f, what)
    return rows[0]


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run("await (await import('/js/db.js')).keys('projects')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1'); sessionStorage.setItem('stackapella.mockFlightShares', '1')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run(START)
    listen_on(f, "speakers")
    few(f, 6)
    row = offered(f, "one star on a speaker")
    assert row[0] == t(f, "kite.next.phones"), row
    f.shot("phones")
    first = f.js(TAKE).split(",")

    # The question, then the same song at once; the first recording goes to the song's takes, as the card said.
    f.run("document.querySelector('[data-kite-try-phones]').click()")
    listen_on(f, "wired")
    assert f.js(f"{ROOT}.dataset.kiteSongId") == "amazing-grace"
    few(f, 6)
    second = f.js(TAKE).split(",")
    assert second[0] != first[0] and second[2] == "1", f"the new one stays and the last one is among the takes: {first}, {second}"
    row = offered(f, "one star on headphones")
    assert row[0] == t(f, "kite.next.line"), row
    f.shot("line")

    # Nothing sung of the line, so it's over after one go; then an easier song.
    f.run("document.querySelector('[data-kite-fly-line]').click()")
    f.wait("document.querySelector('[data-kite-line]')", timeout=90, what="the line's goes over")
    f.run("document.querySelector('[data-kite-line-done]').click()")
    f.wait("document.querySelector('[data-kite-easier]')", timeout=20, what="an easier song")
    row = offered(f, "after the line")
    assert "Twinkle" in row[0], row
    f.shot("easier")

    # Coming back: their flight there to sing with, or to beat.
    best = f.js(f"{KEPT}.best['amazing-grace'].stars")
    f.run("document.querySelector('[data-kite-easier]').click()")
    f.wait(f"{PHASE} === 'ready' && {ROOT}.dataset.kiteSongId === 'twinkle-twinkle-little-star' && {ROOT}.dataset.kiteDrawn === ''", timeout=60, what="the easier song's start")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready' && document.querySelector('[data-kite-over]')")
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    ways = f.js(WAYS)
    assert [way[0] for way in ways] == ["alone", "free", "rings"] and len({way[2] for way in ways}) == 1, f"three equal ways, and after one star theirs to beat first and harmony last: {ways}"
    assert t(f, "kite.layers.beat") in ways[0][1] and f"{best} of " in ways[0][1] and t(f, "kite.layers.takesPlace") in ways[0][1], ways[0]
    f.no_sideways("coming back")
    f.shot("beat")
    sizes = [("side", 844, 390)] if f.size != "phone" else [("se", 320, 568), ("side", 844, 390)]
    for name, width, height in sizes:
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2, "mobile": True})
        for lang in ("es", "en"):
            f.run(f"await (await import('/js/i18n.js')).loadLanguage(['{lang}']); await new Promise((r) => setTimeout(r, 900));")
            f.shot(f"beat-{name}-{lang}")
            card = f.js("(() => { const c = document.querySelector('[data-kite-say]'); const i = document.querySelector('[data-kite-intro]'); return [c.scrollHeight - c.clientHeight, i.scrollHeight - i.clientHeight, c.getBoundingClientRect().bottom - document.querySelector('[data-kite-foot]').getBoundingClientRect().top]; })()")
            ways = f.js(WAYS)
            print(f"  {f.name}: {name} {lang}: {card} {[way[2] for way in ways]}")
            assert card[0] <= 1 and card[1] <= 1 and card[2] <= 0 and all(way[3] for way in ways), f"{name}, {lang}: it doesn't fit: {card} {ways}"
    f.run("document.querySelector('[data-kite-alone]').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="on their own, at once")


if __name__ == "__main__":
    run("kite_one_star", journey)
