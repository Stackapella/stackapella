"""A segmented control never wraps (Hillel's 84.png: the studio's Room, "Chapel" alone on a second row
inside the pill). At 320 px wide, the narrowest phone, every segmented control on the screens that
have them sits on one row, or, when its options don't fit, becomes a grid of equal segments
(seg-stack), with nothing cut off; Export's Room is one row of four or two by two.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import SESSION, clear_projects, new_song  # noqa: E402

# Every visible segmented control: on one row with nothing overflowing, or stacked as a grid.
CHECK = """(() => [...document.querySelectorAll('.seg')].filter((s) => s.getClientRects().length).map((s) => {
    const tops = new Set([...s.children].map((c) => Math.round(c.getBoundingClientRect().top)));
    const box = s.getBoundingClientRect(); const room = s.parentElement.getBoundingClientRect();
    const overflowing = s.scrollWidth > s.clientWidth + 1 || [...s.children].some((c) => c.scrollWidth > c.clientWidth + 1) || box.right > room.right + 1 || box.left < room.left - 1;
    const stacked = s.classList.contains('seg-stack');
    return { label: s.getAttribute('aria-label') || s.textContent.trim().slice(0, 30), rows: tops.size, stacked, overflowing };
}).filter((s) => s.overflowing || (s.rows > 1 && !s.stacked)))()"""


def width(f, px):
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": px, "height": 760, "deviceScaleFactor": 2, "mobile": True})
    f.js("new Promise((r) => setTimeout(r, 300))")


def check(f, where):
    f.js("new Promise((r) => setTimeout(r, 250))")
    bad = f.js(CHECK)
    assert not bad, f"{where}: segmented controls that wrap or overflow: {json.dumps(bad)}"
    sideways = f.js("document.documentElement.scrollWidth - innerWidth")
    assert sideways <= 1, f"{where}: the page scrolls sideways by {sideways} px"


def journey(f):
    if f.size != "phone":
        return  # the narrow widths are the point
    width(f, 320)
    for path, ready in [
        ("/styleguide?api=mock&scenario=&as=admin", "document.querySelector('.seg')"),
        ("/settings?api=mock&scenario=", "document.querySelector('form')"),
        ("/admin/usage?api=mock&as=admin", "document.querySelector('[data-usage-updated]')"),
        ("/admin/funnel?api=mock&as=admin", "document.querySelector('.seg')"),
        ("/admin/posts?api=mock&as=admin", "document.querySelector('.seg')"),
        ("/admin/support?api=mock&as=admin", "document.querySelector('.seg')"),
        ("/admin/reports?api=mock&as=admin", "document.querySelector('.seg')"),
        ("/ideas?api=mock&as=member&scenario=", "document.querySelector('#app .seg')"),
    ]:
        f.go(path, ready)
        check(f, path.split("?")[0])

    # An option that grows inside a row whose own box doesn't (a face that loads late, a choice v-show brings in) still
    # stacks it, and it goes back to a row when there's room again (the Ideas tabs, 2026-11-10: game mode's pixel face
    # arrived after the first fit and the page ran 64 px sideways).
    f.run("""const box = document.createElement('div'); box.id = 'seg-grow'; box.style.cssText = 'position: fixed; left: 0; top: 0; width: 240px; z-index: 99';
        box.innerHTML = '<div class="seg flex"><button type="button" class="seg-option flex-1">A</button><button type="button" class="seg-option flex-1">B</button></div>';
        document.body.append(box);""")
    frames = "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50))))"
    f.js(frames)
    assert not f.js("document.querySelector('#seg-grow .seg').classList.contains('seg-stack')"), "two short options stacked"
    f.run("document.querySelector('#seg-grow button').textContent = 'A much longer choice than fits'")
    f.js(frames)
    assert f.js("document.querySelector('#seg-grow .seg').classList.contains('seg-stack')"), "an option grew past its row and the control never stacked"
    f.run("document.querySelector('#seg-grow button').textContent = 'A'")
    f.js(frames)
    assert not f.js("document.querySelector('#seg-grow .seg').classList.contains('seg-stack')"), "back to short, the control stayed stacked"
    f.run("document.querySelector('#seg-grow').remove()")

    # A song: Sing's settings, then the studio's Export with Polished's Room.
    f.go("/voice?api=mock&scenario=", "document.querySelector('#app header, #app main')")
    clear_projects(f)
    song = new_song(f)
    f.go(f"/p/{song}/sing", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length > 3", what="the parts")
    f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'parts', fitSaid: true, keyChosen: true }};
        s.practise(s.session.parts.find((p) => p.templatePartKey === 'alto')); s.savePractice();""")
    f.wait("document.querySelector('header [data-settings-open]')", what="Sing's header")
    f.run("document.querySelector('[data-settings-open]').click()")
    f.wait("document.querySelector('[data-session-settings]')", what="Sing's settings")
    check(f, "Sing's settings")
    f.press("Escape")
    f.go(f"/p/{song}", "document.querySelector('header details')")
    f.run("document.querySelector('header details').open = true")
    f.click(f.js("(await import('/js/i18n.js')).t('studio.export')"))
    f.wait("document.querySelector('[data-export]')", what="Export")
    room = "[...document.querySelectorAll('[data-export] .seg')].find((s) => s.getAttribute('aria-label') === " + json.dumps(f.js("(await import('/js/i18n.js')).t('polish.room.label')")) + ")"
    f.wait(f"{room}", what="the Room choices")
    check(f, "Export at 320 px")
    f.run(f"{room}.scrollIntoView({{ block: 'center' }})")
    f.shot("room-320")
    # On its own line under its name there, the four fit side by side; else two by two, never three and one.
    rows = f.js(f"Object.values(Object.groupBy([...{room}.children], (c) => Math.round(c.getBoundingClientRect().top))).map((r) => r.length)")
    assert rows in ([4], [2, 2]), f"Room's four at 320 px: {rows}"
    width(f, 390)
    check(f, "Export at 390 px")
    f.run(f"{room}.scrollIntoView({{ block: 'center' }})")
    f.shot("room-390")
    clear_projects(f)


if __name__ == "__main__":
    run("segments_fit", journey)
