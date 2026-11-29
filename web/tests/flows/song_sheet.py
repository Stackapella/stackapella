"""The song sheet (Hillel's design and the UX review he picked, 2026-11-29; shots-review/song-sheet-mockup/ux-review.md),
against the mock: the facts as one quiet line, How many parts with who sings them, What you'll hear as one block, More
ways with each row's own line (aria-describedby to it), the credits as one line, and Hear it and Sing it in one row pinned
in view, Sing it the wider. With a saved AI voice (the mock's choir state keeps one): Practice voice | My voice, and on a
song not made in it yet the primary becomes Make it in my voice, to the choir page; without one, no choice at all. On a
desktop, Hear it's tooltip shows on hover. Both skins (FLOW_SKINS=game,serious), phone and desktop.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

LEARNING = "(await import('/js/stores/learning.js')).learning"
SHEET = "document.querySelector('[role=dialog]')"
# SHEET_LANG=es: the same sheet in Spanish, for shots (Amazing Grace and My voice only; Silent Night has its own title there).
LANG = os.environ.get("SHEET_LANG", "")
Q = f"&lang={LANG}" if LANG else ""


def past_first_week(f):
    lessons = {f"l{i}": {"stars": 2} for i in range(3)}
    f.run(f"{LEARNING}.progress.lessons = {json.dumps(lessons)};")


def sheet(f, song):
    card = f"[...document.querySelectorAll('#home-songs [data-song-card]')].find((c) => c.textContent.includes({json.dumps(song)}))"
    f.run("document.querySelector('[data-browse-all]')?.click()")
    f.wait(card, what=f"{song}'s card")
    f.run(f"{card}.querySelector('button').click()")
    f.wait(f"{SHEET}?.innerText.includes({json.dumps(song)}) && {SHEET}.querySelector('[data-song-start]:not([disabled]), [data-song-make]')", what=f"{song}'s sheet")


def home(f, choir):
    f.go(f"/?api=mock&scenario=&as=member{Q}", "document.querySelector('#app header')")
    f.run("sessionStorage.removeItem('stackapella.mockChoir'); sessionStorage.removeItem('stackapella.mockNoVoice');"
          + ("sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.removeItem('stackapella.mockChoirState');" if choir == 'voice'
             else "sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.setItem('stackapella.mockNoVoice', '1');" if choir == 'novoice'
             else "sessionStorage.setItem('stackapella.mockOwnChoir', '0');"))
    f.go(f"/?api=mock&scenario=&as=member{Q}", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    past_first_week(f)


def journey(f):
    home(f, 'off')
    sheet(f, "Amazing Grace")
    # The facts as one quiet line, never chips; How many parts with who sings them as words, never tiles.
    assert f.js(f"{SHEET}.querySelector('[data-song-facts]').tagName") == "P" and not f.js(f"{SHEET}.querySelector('[data-song-facts] .chip')"), "the facts aren't one line"
    assert f.js(f"{SHEET}.querySelector('[data-song-singers] .set-row-title').textContent.trim()") == f.js("(await import('/js/i18n.js')).t('templates.singers.question')")
    assert len(f.js(f"{SHEET}.querySelector('[data-song-parts]').textContent.trim()")) > 4, "who sings isn't said"
    # More ways: each row's line always shown, and the row described by it.
    rows = f.js(f"[...{SHEET}.querySelectorAll('[data-song-more] button')].map((b) => [b.querySelector('.song-more-name').textContent.trim(), document.getElementById(b.getAttribute('aria-describedby'))?.textContent.trim() ?? '', b.getBoundingClientRect().height])")
    assert len(rows) >= 2 and all(r[1] for r in rows) and all(r[2] >= 44 for r in rows), f"More ways' rows: {rows}"
    # Take it with you's line names the learning track, and while tracks are sold it says the first song is free, then Plus.
    take_line = f.js(f"document.getElementById({SHEET}.querySelector('[data-song-take]').getAttribute('aria-describedby')).textContent")
    sold = f.js("(async () => { const p = await import('/js/stores/plan.js'); return p.tracksSold() && !p.isPlus(); })()")
    plus_words = f.js("(await import('/js/i18n.js')).t('templates.more.takePlus')")
    assert (plus_words in take_line) == sold, f"the take line's Plus clause ({sold}): {take_line}"
    assert f.js(f"!!{SHEET}.querySelector('[data-song-more] [data-song-take]') && !!{SHEET}.querySelector('[data-song-more] [data-song-edit]')"), "Download a practice track and Edit a copy under More ways"
    # The credits one line, no fold; no AI choir row (no saved voice), no choice.
    assert not f.js(f"!!{SHEET}.querySelector('[data-song-credits-toggle], [data-song-choir], [data-song-voice-choice]')"), "a fold, a choir row or a voice choice"
    # Hear it and Sing it: one row, Sing it the wider, in view without scrolling.
    boxes = f.js(f"[{SHEET}.querySelector('[data-song-play]'), {SHEET}.querySelector('[data-song-start]')].map((b) => {{ const r = b.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.width), Math.round(r.bottom)]; }})")
    assert abs(boxes[0][0] - boxes[1][0]) <= 1 and boxes[1][1] > boxes[0][1] and boxes[1][2] <= f.js("innerHeight"), f"the foot isn't one row in view, Sing it wider: {boxes}"
    f.no_sideways("the song sheet")
    f.shot("sheet")
    if f.size == "desktop":
        # The tooltip: Hear it's on hover, described by it, hidden otherwise.
        tip = f"document.getElementById({SHEET}.querySelector('[data-song-play]').getAttribute('aria-describedby'))"
        assert f.js(f"getComputedStyle({tip}).display") == "none", "a tooltip showing before any hover"
        x, y = f.js(f"(() => {{ const r = {SHEET}.querySelector('[data-song-play]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }})()")
        f.chrome.send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y})
        f.wait(f"getComputedStyle({tip}).display === 'block' && {tip}.textContent.trim().length > 10", what="Hear it's tooltip on hover")
        f.shot("sheet-tip")
        f.chrome.send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": 2, "y": 2})
    f.press("Escape")

    # A saved voice: Practice voice | My voice. Amazing Grace isn't made in it, so the primary makes it, on the choir page.
    home(f, 'voice')
    f.wait("(await import('/js/own-choir-state.js')).savedVoice()", what="the saved voice loaded")
    sheet(f, "Amazing Grace")
    f.wait(f"{SHEET}.querySelector('[data-song-voice-choice] [data-voice-mode=mine]')", what="My voice")
    assert f.js(f"{SHEET}.querySelector('[data-voice-mode=practice]').getAttribute('aria-checked')") == "true", "Practice voice chosen at first"
    f.run(f"{SHEET}.querySelector('[data-voice-mode=mine]').click()")
    f.wait(f"{SHEET}.querySelector('[data-song-make]') && {SHEET}.querySelector('[data-song-mine]')", what="Make it in my voice")
    assert not f.js(f"!!{SHEET}.querySelector('[data-song-start]')"), "Sing it beside Make it in my voice (one primary)"
    f.shot("sheet-my-voice")
    f.run(f"{SHEET}.querySelector('[data-song-make]').click()")
    f.wait("location.pathname === '/t/amazing-grace/choir'", what="the choir page")
    if LANG:
        return

    # Silent Night is made in it: My voice keeps Sing it, and its line says so.
    home(f, 'voice')
    sheet(f, "Silent Night")
    f.wait(f"{SHEET}.querySelector('[data-voice-mode=mine]')", what="My voice")
    f.run(f"{SHEET}.querySelector('[data-voice-mode=mine]').click()")
    f.wait(f"{SHEET}.querySelector('[data-song-mine]') && {SHEET}.querySelector('[data-song-start]')", what="Sing it with My voice, made")
    assert not f.js(f"!!{SHEET}.querySelector('[data-song-make]')"), "Make it in my voice on a song already made"
    f.press("Escape")

    # No saved voice: nothing about it.
    home(f, 'novoice')
    sheet(f, "Amazing Grace")
    assert not f.js(f"!!{SHEET}.querySelector('[data-song-voice-choice], [data-song-choir]')"), "a voice choice with no saved voice"
    f.press("Escape")


if __name__ == "__main__":
    run("song_sheet", journey)
