"""Hillel: "more consistent with less clutter". Sing's header holds back, the title, the part chip
and Settings, nothing else (the view, What you hear and your guide live in Settings); Settings is in
the top-right corner. A phone's part chip is Settings' first row. The modes are centred, with no
"You'll hear" line under them.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import SESSION, clear_projects, light_first, new_song, t  # noqa: E402


def journey(f):
    f.go("/voice", "document.querySelector('#app header, #app main')")
    light_first(f)
    clear_projects(f)
    song = new_song(f)
    f.go(f"/p/{song}/sing", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length > 3", what="the parts")
    f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'whole', fitSaid: true, keyChosen: true }};
        s.practise(s.session.parts.find((p) => p.templatePartKey === 'alto')); s.savePractice();""")
    f.wait("document.querySelector('header [data-settings-open]')", what="Sing's header")
    f.shot("header")
    if f.size != "desktop":
        f.no_sideways("Sing")
    controls = f.js("[...document.querySelectorAll('header button, header [role=meter], header [role=group]')].filter((e) => e.getClientRects().length && !e.closest('[data-ui=view-switch] button')).length")
    # A phone's part chip is Settings' first row; Words / Notes / Staff is one control (Hillel, 2026-11-22).
    expected = 3 if f.size != "desktop" else 4
    assert controls == expected, f"the header has {controls} controls, not {expected}"
    assert not f.js("document.querySelector('[data-hear-line]')"), "the You'll hear line is back"
    modes = f.js("(() => { const g = document.querySelector('[role=group][aria-label]:not([data-ui=view-switch])'); const r = g.getBoundingClientRect(); const p = g.parentElement; const box = p.getBoundingClientRect(); return Math.abs((r.left + r.right) / 2 - (box.left + p.clientWidth / 2)); })()")
    assert modes < 4, f"the modes aren't centred ({modes}px off)"
    # Hillel: scrolling Settings scrolled the screen behind. A real wheel over the sheet scrolls the
    # sheet; the page and Sing's stage hold still, and the page unlocks when it closes.
    f.run("document.querySelector('[data-settings-open]').click()")
    f.wait("document.querySelector('[data-session-settings]')", what="Session settings")
    stage = "(document.querySelector('[data-stage-view]')?.scrollTop ?? 0)"
    before = f.js(f"[scrollY, {stage}]")
    box = f.js("(() => { const r = document.querySelector('[data-session-settings]').getBoundingClientRect(); return [r.left + r.width / 2, Math.min(innerHeight - 40, r.top + 200)]; })()")
    for _ in range(4):
        f.chrome.send("Input.dispatchMouseEvent", {"type": "mouseWheel", "x": box[0], "y": box[1], "deltaX": 0, "deltaY": 300})
    # The sheet scrolls when it's taller than the window; on a wide screen it fits (Hillel's 2026-11-23 panel), and the wheel
    # must still leave the screen behind alone.
    sheet = "document.querySelector('[data-session-settings]').closest('[role=dialog], .overflow-y-auto')"
    if f.js(f"{sheet}.scrollHeight > {sheet}.clientHeight + 1"):
        f.wait(f"{sheet}.scrollTop > 0", what="the sheet scrolled")
    else:
        f.js("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
    assert f.js(f"[scrollY, {stage}]") == before, "the screen behind Settings scrolled"
    assert f.js("document.documentElement.classList.contains('overflow-hidden')"), "the page isn't held while Settings is open"
    f.press("Escape")
    f.wait("!document.documentElement.classList.contains('overflow-hidden')", what="the page free again")
    # Your part: Settings' first row on a phone, the header's chip on a wide screen. Every part is there to pick, and a
    # pick is the part you sing (the sheet was empty for four days: tests/view-names.test.js).
    if f.size != "desktop":
        f.run("document.querySelector('[data-settings-open]').click()")
        f.wait("document.querySelector('[data-part-picker]')", what="Settings' part picker")
        f.shot("settings-part")
        f.run("document.querySelector('[data-part-picker]').click()")
    else:
        f.click(t(f, "sing.yourPart.open", {"part": t(f, "parts.alto")}))
    rows = "[...document.querySelectorAll('[role=dialog] li > button[aria-pressed]')]"
    f.wait(f"{rows}.length === {SESSION}.session.parts.filter((p) => p.templatePartKey).length", what="every part in Your part")
    assert f.js(f"{rows}.map((b) => b.getAttribute('aria-pressed')).join()") == "false,true,false,false", "your part isn't the one marked"
    f.shot("your-part")
    f.run(f"{rows}[2].click()")
    f.wait(f"{SESSION}.session.focusPart?.templatePartKey === 'tenor' && {rows}[2].getAttribute('aria-pressed') === 'true'", what="the tenor picked")
    # Hillel: no zooming by accident. No double-tap zoom anywhere; a pinch on the lane doesn't zoom the page.
    assert f.js("getComputedStyle(document.documentElement).touchAction") == "manipulation", "a double tap can zoom"
    f.sing_view("notes")
    f.wait("document.querySelector('main canvas')", what="the notes lane")
    assert "pan-y" in f.js("getComputedStyle(document.querySelector('main canvas')).touchAction"), "a pinch on the lane zooms the page"
    # Guide voices only when some part has a real voice to choose.
    f.run("document.querySelector('[data-settings-open]').click()")
    f.wait("document.querySelector('[data-hearing]')", what="What you hear")
    shown = f.js("document.querySelector('[data-hearing]').innerText.includes((await import('/js/i18n.js')).t('sing.settings.voices'))")
    assert not shown, "Guide voices shows with no real voice to choose"
    # Split ears (practice tracks, slice 2): only with headphones, off until turned on; then your part left, the others right.
    audio = "(await import('/js/audio.js'))"
    f.run(f"{audio}.chooseRoute('speakers')")
    f.wait("!document.querySelector('[data-split-ears]')", what="no Split ears on a speaker")
    f.run(f"{audio}.chooseRoute('wired')")
    f.wait("document.querySelector('[data-split-ears][role=switch]')?.getAttribute('aria-checked') === 'false'", what="Split ears, off, with headphones")
    f.run("document.querySelector('[data-split-ears][role=switch]').click()")
    pans = f.js("""(async () => { const s = await import('/js/stores/session.js'); const levels = s.levels(); const focus = s.session.practice.focus;
        const mine = levels.get(focus + ':guide')?.pan; const other = [...levels.entries()].find(([id]) => id.endsWith(':guide') && !id.startsWith(focus))?.[1].pan;
        return { split: s.session.practice.split, mine, other }; })()""")
    assert pans == {"split": True, "mine": -1, "other": 1}, pans
    f.shot("split-ears")
    f.run("document.querySelector('[data-split-ears][role=switch]').click()")
    f.press("Escape")
    # Slow practice renders the guides again at that speed (they once kept full speed under a slower tempo).
    guide = f"(async () => {{ const s = {SESSION}; await s.ready(); return s.session.parts.find((p) => p.templatePartKey).guideSeconds; }})()"
    f.js("(await import('/js/audio.js')).unlock()")
    full = f.js(guide)
    f.js(f"(async () => {{ await {SESSION}.setSpeed(0.85); return true; }})()")
    slow = f.js(guide)
    assert abs(slow - full / 0.85) < 0.5, f"at 85% the guide lasts {slow:.2f} s, at full speed {full:.2f} s"
    f.js(f"(async () => {{ await {SESSION}.setSpeed(1); return true; }})()")
    assert abs(f.js(guide) - full) < 0.05, "back at full speed"
    f.sing_view("words")
    top_right = f.js("""(() => { const s = document.querySelector('header [data-settings-open]').getBoundingClientRect();
        return s.top < 80 && innerWidth - s.right < 40; })()""")
    assert top_right, "Settings isn't in the top-right corner"


if __name__ == "__main__":
    run("sing_header", journey)
