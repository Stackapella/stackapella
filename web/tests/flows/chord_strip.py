"""Play along's chord strip and chords over the words (docs/play-along-plan.md, items 2 and 3; components/sing/chord-strip.js,
components/sing/stage.js), on the mock with its switch on and a guitar chosen, Amazing Grace in Words view:
- the strip over the words on a phone, the right-hand panel on a desktop with the song's chords listed; NOW the first
  chord (G) named big beside its diagram, at least 48 px tall; NEXT its next chord, with a dot per beat to the change;
  the chip "No capo · G shapes";
- chords over the words, none sitting on a word, the one sounding lit while it plays; NOW and the dots move with the
  audio clock;
- capo 2: the shapes are F's, the chip and every name follow;
- left-handed: the diagrams mirror; ukulele: its own shapes;
- no sideways scroll at 320 px, and first_week_a11y's checks (names, contrast in every theme, focus, targets);
- game mode: the same pieces in pixel caps, square.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from song_sheet import SHEET, past_first_week, sheet  # noqa: E402
from first_week_a11y import check  # noqa: E402

SESSION = "(await import('/js/stores/session.js'))"
PREFS = "(await import('/js/stores/prefs.js')).prefs"
STRIP = "document.querySelector('[data-chord-strip]')"
DISC = "[...document.querySelectorAll('[data-disc=play]')].find((b) => b.offsetParent)"
NOW = f"{STRIP}?.querySelector('.cs-name')?.textContent.trim()"
CHIP = f"{STRIP}?.querySelector('[data-capo-chip]')?.textContent.trim()"
# A chord over the words that sits on a word of the line: overlapping any syllable's box by more than a pixel.
ON_WORDS = """(() => { const line = document.querySelector('[data-chords-over]'); if (!line) return ['no line'];
    const words = [...line.querySelectorAll('span.rounded-lg')].flatMap((s) => [...s.getClientRects()]);
    return [...line.querySelectorAll('.kl-chord')].filter((c) => { const r = c.getBoundingClientRect();
        return words.some((w) => r.left < w.right - 1 && r.right > w.left + 1 && r.top < w.bottom - 1 && r.bottom > w.top + 1); }).map((c) => c.textContent); })()"""


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def open_song(f, play):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run(f"sessionStorage.setItem('stackapella.mockPlayAlong', '1'); {PREFS}.play = {json.dumps(play)};")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    past_first_week(f)
    sheet(f, "Amazing Grace")
    f.run(f"{SHEET}.querySelector('[data-song-play]').click()")
    f.wait("location.pathname.endsWith('/sing')", timeout=20, what="Sing")
    f.wait(f"({SESSION}).session.practice?.sing?.view === 'words'", timeout=20, what="Words view")
    f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), fitSaid: true, keyChosen: true }};
        s.practise(s.session.parts.find((p) => p.templatePartKey === 'alto')); s.savePractice();""")
    f.wait(STRIP, timeout=20, what="the chord strip")


def journey(f):
    failures = []
    open_song(f, {"instrument": "guitar", "leftHanded": False, "since": "2026-12-01"})
    desktop = f.js("innerWidth") >= 900
    assert f.js(NOW) == "G", f"NOW is the song's first chord: {f.js(NOW)!r}"
    assert f.js(CHIP) == t(f, "sing.play.stripNoCapo", {"key": "G"}), f"the chip: {f.js(CHIP)!r}"
    box = f.js(f"(() => {{ const r = {STRIP}.querySelector('[data-strip-now] svg').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }})()")
    assert box[1] >= 48, f"the current chord's diagram is at least 48 px tall: {box}"
    assert f.js(f"{STRIP}.querySelector('[data-strip-now] svg').getAttribute('aria-label')").lower().startswith("g major"), "the diagram says its chord to a screen reader"
    if not desktop:
        assert f.js(f"getComputedStyle({STRIP}.querySelector('.cs-box-sm')).display") != "none", "a tall phone shows NEXT's diagram"
    nxt = f.js(f"{STRIP}.querySelector('.cs-next-name')?.textContent.trim()")
    dots = f.js(f"{STRIP}.querySelectorAll('[data-beat-dots] i').length")
    assert nxt and dots >= 1, f"NEXT with its beat dots: {nxt!r}, {dots}"
    # Where it sits: over the words on a phone, the right-hand panel on a desktop with the song's chords.
    stage = "document.querySelector('[data-stage-wrap] [data-ui=sing-stage]')"
    if desktop:
        side = f.js(f"(() => {{ const s = {STRIP}.getBoundingClientRect(), g = {stage}.getBoundingClientRect(); return [Math.round(s.left), Math.round(g.right), Math.round(s.width)]; }})()")
        assert side[0] >= side[1] - 1 and side[2] == 300, f"the strip is the right-hand panel: {side}"
        listed = f.js(f"{STRIP}.querySelector('[data-in-song]').textContent")
        assert all(c in listed for c in ("G", "C", "D")), f"In this song: {listed!r}"
    else:
        above = f.js(f"{STRIP}.getBoundingClientRect().bottom <= {stage}.getBoundingClientRect().top + 1")
        assert above, "the strip is a band over the words on a phone"
        assert not f.js(f"!!{STRIP}.querySelector('[data-in-song]')?.offsetParent"), "the song's chords list waits for the panel"
    # Chords over the words, never on a word.
    f.wait("document.querySelectorAll('[data-chords-over] .kl-chord').length > 0", what="chords over the words")
    assert f.js(ON_WORDS) == [], f"a chord sits on a word: {f.js(ON_WORDS)}"
    # The first line opens on its G, though the Easy G starts on the pickup and the alto comes in a beat later (ai-voice).
    opening = f.js("[...document.querySelectorAll('[data-chords-over] .kl-chord')].map((c) => c.textContent.trim())")
    assert opening[:1] == ["G"], f"the first line's chords start with G: {opening}"
    f.no_sideways("the strip at rest")
    f.shot("strip")
    check(f, "the chord strip", failures)

    # Playing: NOW and the dots follow the clock, the chord sounding over the words lit.
    before = f.js(NOW)
    f.run(f"await (await import('/js/audio.js')).unlock(); {DISC}.click()")
    f.wait(f"({SESSION}).session.playing", timeout=20, what="playing")
    f.wait(f"{STRIP}.querySelectorAll('[data-beat-dots] i[data-on]').length > 0 || {NOW} !== {json.dumps(before)}", timeout=15, what="the strip following the clock")
    f.wait("!!document.querySelector('[data-chords-over] .kl-chord[data-on]')", timeout=15, what="the chord sounding lit over the words")
    f.wait(f"{STRIP}.querySelector('[data-strip-next][data-soon]')", timeout=20, what="NEXT in the part's colour a beat before the change")
    f.shot("playing")
    f.run(f"{DISC}.click()")
    f.wait(f"!({SESSION}).session.playing", timeout=10, what="stopped")

    # Capo 2: F shapes, named so everywhere.
    f.run(f"const s = {SESSION}; s.session.practice.playCapo = 2; s.savePractice?.();")
    f.wait(f"{CHIP} === {json.dumps(t(f, 'sing.play.stripCapo', {'capo': 2, 'key': 'F'}))}", timeout=10, what="the chip at capo 2")
    assert f.js(NOW) == "F", f"G under capo 2 is an F shape: {f.js(NOW)!r}"
    assert "F" in f.js("[...document.querySelectorAll('[data-chords-over] .kl-chord')].map((c) => c.textContent).join(' ')"), "the chords over the words follow the capo"
    f.run(f"const s = {SESSION}; s.session.practice.playCapo = null; s.savePractice?.();")

    # Left-handed: mirrored diagrams. Ukulele: its own shapes.
    f.run(f"{PREFS}.play = {{ ...{PREFS}.play, leftHanded: true }};")
    f.wait(f"{STRIP}.querySelector('[data-strip-now] svg[data-left-handed]')", timeout=10, what="left-handed diagrams")
    f.run(f"{PREFS}.play = {{ ...{PREFS}.play, instrument: 'ukulele', leftHanded: false }};")
    f.wait(f"{STRIP}.querySelector('[data-strip-now] svg')?.querySelectorAll('.cb-string').length === 4", timeout=10, what="the ukulele's four strings")

    # A small phone: nothing scrolls sideways.
    if not desktop:
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 320, "height": 568, "deviceScaleFactor": 2, "mobile": True})
        time.sleep(0.6)
        # A short phone: the strip compacts, NEXT without its diagram, NOW's still over 48 px tall.
        short = f.js(f"(() => {{ const s = {STRIP}; const now = s.querySelector('[data-strip-now] svg').getBoundingClientRect(); const nx = s.querySelector('.cs-box-sm'); return [Math.round(s.getBoundingClientRect().height), Math.round(now.height), nx ? getComputedStyle(nx).display : 'none']; }})()")
        assert short[0] <= 190 and short[1] >= 48 and short[2] == "none", f"the strip compacts on a short phone (height, NOW's diagram, NEXT's diagram): {short}"
        f.no_sideways("the strip at 320 px")
        under = f.js(f"(() => {{ const s = {STRIP}.getBoundingClientRect(); return [...document.querySelectorAll('[data-stage-wrap] [data-ui=sing-stage] > *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().top < s.bottom - 1).map((e) => e.className.slice(0, 40)); }})()")
        assert under == [], f"at 320 px the stage slides under the strip: {under}"
        assert f.js(ON_WORDS) == [], f"at 320 px a chord sits on a word: {f.js(ON_WORDS)}"
        f.shot("strip-320")
    if f.skin == "game":
        font = f.js(f"getComputedStyle({STRIP}.querySelector('.cs-name')).fontFamily")
        assert "Pixel" in font, f"NOW in pixel caps: {font}"
        assert f.js(f"getComputedStyle({STRIP}.querySelector('[data-strip-next]')).borderTopLeftRadius") == "0px", "NEXT square"
    f.run(f"sessionStorage.removeItem('stackapella.mockPlayAlong'); {PREFS}.play = null;")
    assert not failures, "accessibility:\n" + "\n".join(failures[:12])


if __name__ == "__main__":
    run("chord_strip", journey)
