"""A passing message never covers the header (docs/design-rules.md): the toast sits just under the bar at the top of
the screen, measured as it shows (js/components/ui.js Toasts, topBarBottom). Home's bar, a screen's Back and title, a
lesson's bar and the admin's sticky bar, at the top and scrolled, at phone and desktop size.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import SESSION, clear_projects, light_first, new_song  # noqa: E402

SHOW = "(await import('/js/components/ui.js')).toast('A message that passes by', { seconds: 30 })"
CLEAR = "(await import('/js/components/ui.js')).toasts.list = []"
GAP = """(() => { const toast = document.querySelector('[data-toast-tone]'); const x = document.documentElement.clientWidth / 2;
    const header = document.elementsFromPoint(x, 2).map((el) => el.closest('header')).find((h) => h && !h.closest('[data-toasts]'));
    return header ? Math.round(toast.getBoundingClientRect().top - header.getBoundingClientRect().bottom) : 99; })()"""


def clear_of_header(f, where, within=3):
    f.run(CLEAR)
    f.run(SHOW)
    f.wait("document.querySelector('[data-toast-tone]')", what=f"the toast on {where}")
    f.wait(f"{GAP} >= 0", what=f"the toast under the header on {where} ({f.js(GAP)} px)")
    # And on screen, near the top: never pushed below the window (it once sat at 1044 px in an 844 px phone).
    top = f.js("Math.round(document.querySelector('[data-toast-tone]').getBoundingClientRect().top)")
    assert 0 <= top <= f.js("innerHeight") / within, f"the toast near the top on {where}: {top} px"


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    clear_of_header(f, "Home")
    f.shot("home")
    f.run("(await import('/js/router.js')).navigate('/settings')")
    f.wait("document.querySelector('[data-ui=page-header]')", what="Settings")
    clear_of_header(f, "Settings")
    f.go("/learn/1-comfortable?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    clear_of_header(f, "a lesson")
    # Sing's mode bar (Listen / Sing along / On your own) is the bar's last row: a toast sits under it, and on a narrow
    # phone it stays one row that scrolls sideways, never three stacked rows (ai-voice's check at 320 px).
    f.go("/voice?api=mock&scenario=&as=member", "document.querySelector('#app header, #app main')")
    light_first(f)
    clear_projects(f)
    song = new_song(f)
    f.go(f"/p/{song}/sing", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length > 3", what="the parts")
    f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'whole', fitSaid: true, keyChosen: true }};
        s.practise(s.session.parts.find((p) => p.templatePartKey === 'alto')); s.savePractice();""")
    f.wait("document.querySelector('[data-mode-bar] .seg-option')", what="Sing's mode bar")
    clear_of_header(f, "Sing", within=2)  # Sing's bar is its header, tabs and mode bar: 198 px of a 568 px phone
    f.wait("document.querySelector('[data-toast-tone]').getBoundingClientRect().top >= document.querySelector('[data-mode-bar]').getBoundingClientRect().bottom - 1", what="the toast under Sing's mode bar")
    rows = f.js("new Set([...document.querySelectorAll('[data-mode-bar] .seg-option')].map((b) => Math.round(b.getBoundingClientRect().top))).size")
    assert rows == 1, f"Sing's mode bar in {rows} rows"
    # Its track holds all three (it scrolls as one), never options spilling out past its edge.
    spill = f.js("(() => { const seg = document.querySelector('[data-mode-bar] .seg').getBoundingClientRect(); return [...document.querySelectorAll('[data-mode-bar] .seg-option')].some((b) => b.getBoundingClientRect().right > seg.right + 1); })()")
    assert not spill, "an option spills past the mode bar's track"
    f.shot("sing")
    f.go("/admin/feedback?api=mock&as=admin", "document.querySelector('h1')")
    clear_of_header(f, "the admin")
    f.shot("admin")
    # Scrolled, the admin's bar stays (sticky) and the toast follows it.
    f.run("document.body.style.minHeight = '300vh'; window.scrollTo(0, 800)")
    f.wait(f"{GAP} >= 0", what="under the sticky bar, scrolled")
    f.run(CLEAR)


run("toast_clear", journey, sizes=("phone", "se", "desktop"))  # se: 320 x 568, where Sing's mode bar once stacked
