"""Fly the Song for who can't see it (docs/design-rules.md, "Told in words, for who can't see it"), against the mock, by the keyboard alone: the focus is never lost, from how they listen to
the end; the picture has a name; they're told when to sing before the count, and again as a held flight goes on; and nothing is spoken while there's a note to sing but the way to it, and on a
speaker, where the mic would hear it, not that either: it's said once the line is over.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HUSH, PHASE, ROOT, SING, TONE, listen_on  # noqa: E402

FOCUS = "(() => { const at = document.activeElement; return at === document.body ? 'lost' : Object.keys(at.dataset).join() || at.tagName; })()"
SPOKEN = "document.querySelector('[data-kite-said]').textContent"
# Everything the live region says, with the beat it was said at.
LISTEN = f"""(() => {{ window.spoken = []; new MutationObserver(() => {{ const said = {SPOKEN}; if (said) spoken.push([said, window.game?.measure?.().song ?? null]); }}).observe(document.querySelector('[data-kite-said]'), {{ childList: true, characterData: true, subtree: true }}); }})()"""


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("sessionStorage.removeItem('stackapella.headphones')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    assert f.js("(() => { const c = document.querySelector('[data-kite] canvas'); return c.getAttribute('role') + ' ' + c.getAttribute('aria-label'); })()") == "img " + t(f, "kite.air.picture"), "the picture has no name"
    f.wait("getComputedStyle(document.querySelector('[data-kite-intro]')).opacity === '1'", what="the start")
    f.js(LISTEN)
    f.run("window.noted = []; new MutationObserver(() => { const said = document.querySelector('[data-kite-note-said]')?.textContent; if (said && said !== noted.at(-1)) noted.push(said); }).observe(document.querySelector('[data-kite]'), { childList: true, characterData: true, subtree: true })")
    f.run("document.querySelector('[data-kite-start-button]').focus()")
    f.press("Enter")
    f.wait(f"{PHASE} === 'route' && {FOCUS} === 'focus,kiteRouteChoice'", what="how are you listening, headphones first")
    f.press("Enter")
    f.wait("document.activeElement?.dataset.kiteRouteChoice === 'wired'", timeout=60, what="which kind, once the mic is open and its name didn't say")
    f.press("Enter")
    f.wait(f"{PHASE} === 'tone' && {FOCUS} === 'kiteTone'", timeout=60, what="by the note that's asked for")
    f.run(TONE)
    after_count = t(f, "kite.tone.after", {"count": f.js("(await import('/js/kite-game.js')).countInBeats('3/4')")})  # a bar of the song's own: three in a waltz
    f.wait(f"document.querySelector('[data-kite-note-said]')?.textContent.includes({json.dumps(after_count)})", timeout=15, what="told when to sing")
    f.run(HUSH)
    f.wait(f"{PHASE} === 'flying' && {FOCUS} === 'flightPause'", timeout=15, what="on pause as the count begins")
    after = [said for said in f.js("window.noted") if after_count in said]
    assert len(after) == 1 and after[0].startswith(t(f, "kite.tone.found")), f"when to sing is said once, with the note found: {after}"
    f.run("window.told = []; new MutationObserver(() => { for (const said of [document.querySelector('[data-kite-told]')?.textContent, document.querySelector('[data-kite-end]')?.getAttribute('aria-label')]) if (said && said !== told.at(-1)) told.push(said); }).observe(document.querySelector('[data-kite]'), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-label'] })")
    f.js(SING)
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 3", timeout=40, what="a few rings")
    assert f.js(FOCUS) == "flightPause", "the focus stays there"
    f.press("Enter")
    f.wait("document.querySelector('[data-flight-paused]')", what="held, by the button")
    far = f.js(f"(() => {{ const rings = [...{ROOT}.dataset.kiteRingStates].filter((r) => r !== 'a'); return [document.querySelector('#flight-paused-at [data-flight-so-far]')?.textContent, rings.filter((r) => r !== 'm').length, rings.length]; }})()")
    assert far[0] == ". " + t(f, "kite.air.soFar", {"caught": far[1], "of": far[2]}) and far[1] >= 3, f"how the rings go so far, as they pause: {far}"
    f.wait(f"!['lost', 'flightPause'].includes({FOCUS})", what="on the sheet")
    f.run("await new Promise((r) => setTimeout(r, 700))")  # as a person does: a second press at once is taken for the same one
    f.press("Enter") if "Keep" in f.js("document.activeElement.innerText ?? ''") else f.run("document.querySelector('[data-flight-paused] .is-main').click()")
    f.wait(f"!document.querySelector('[data-flight-paused]') && {FOCUS} === 'flightPause'", timeout=20, what="on pause again as it goes on")
    f.wait(f"{SPOKEN} === {json.dumps(after_count)}", timeout=10, what="told when to sing again")
    f.wait(f"({ROOT}.dataset.kiteHeld ?? null) === null", timeout=20, what="flying again")
    f.js(SING)  # by the flight's new start, to the end
    f.wait(f"{PHASE} === 'done'", timeout=120, what="the end")
    f.wait(f"{FOCUS} !== 'lost'", timeout=15, what="the end card's words")
    f.wait("!!document.querySelector('[data-kite-end]')", timeout=30, what="the end card itself")
    told = f.js("window.told")
    assert len(told) == 1 and "rings" in told[0], f"how it went is told once, by one result: {told}"
    spoken = f.js("window.spoken")
    assert [said for said, _ in spoken] == [after_count], f"in a song with only a breath between its lines nothing else is said: {spoken}"
    on_a_speaker(f)


def on_a_speaker(f):
    """A new singer three half steps low: the way up is known over the notes and said in none of them, only in the rest after the line, by a word that's over before the next."""
    f.run("sessionStorage.removeItem('stackapella.headphones'); localStorage.removeItem('stackapella.flight.sound')")  # never asked yet
    f.go("/fly-the-song?song=los-pollitos-dicen&land=77&waits=0", f"{PHASE} === 'ready'")
    f.wait("getComputedStyle(document.querySelector('[data-kite-intro]')).opacity === '1'", what="the start, once more")
    f.run("document.querySelector('[data-kite-start-button]').click()")
    listen_on(f, "speakers")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the note to hum")
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what="the count, on a speaker")
    f.run(HUSH)
    f.run(f"""window.heard = {{ over: [], rests: [], ways: 0 }}; const looks = () => {{ const root = {ROOT}; if (root?.dataset.kite !== 'flying') return;
        const beat = (window.fakeSinger.c.currentTime - Number(root.dataset.kiteStart)) / Number(root.dataset.kiteSpb); const over = document.querySelector('[data-kite-hint]')?.textContent; const said = {SPOKEN};
        if (over && !heard.over.includes(over)) heard.over.push(over); if (document.querySelector('[data-flight-way=higher]')) heard.ways += 1;
        if (said !== heard.was) {{ heard.was = said; if (said && beat > 0) heard.rests.push([said, beat]); }} requestAnimationFrame(looks); }}; looks();""")
    f.js(SING.replace("hz(midi)", "hz(midi - 3)"))
    f.wait("window.heard.rests.length", timeout=60, what="the way, in a rest")
    heard = f.js("window.heard")
    assert heard["ways"] and not heard["over"], f"known over the notes, said over none: {heard}"
    word, beat = heard["rests"][0]
    notes, spb = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)"), f.js(f"Number({ROOT}.dataset.kiteSpb)")
    left = min(note[0] for note in notes if note[0] > beat) - beat
    assert word == t(f, "kite.height.higher") and not any(at <= beat < at + length - 0.1 for at, length, *_ in notes) and left * spb > 0.4, f"in a rest, with time to be over: {heard}, {left * spb} s left"


if __name__ == "__main__":
    run("kite_blind", journey)
