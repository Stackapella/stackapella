"""A demo's start never covers its preview (Hillel, 2026-12-01; docs/design-rules.md): on every kind of demo page (the
shared slot, components/site/demo.blade.php), at 320, 390 and 1440 px, the start is its own row above the stage, inside
the page's width, with nothing over it or under it; the preview waits under its veil (the director's view's board stays
crisp, as before); in game mode the start is PRESS START, a square key. Pressing it starts the demo, the start goes, and
the stage stays where it was rather than jumping up by the start's height. Needs the real server (site pages):

    python3 -I tests/flows/demo_start.py http://127.0.0.1:8552
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import flow  # noqa: E402

# One page for each demo the slot shows, and a Spanish one; the ones whose start is pressed too.
PAGES = ["/features/learn-a-part", "/features/course", "/features/studio", "/features/real-voices", "/features/create", "/features/choirs", "/for/choir-directors", "/for/music-teachers", "/for/voice-teachers", "/for/a-cappella", "/for/coaches", "/guides/singing-in-tune", "/es/for/music-teachers"]
PRESS = {"/for/music-teachers", "/features/studio", "/for/choir-directors"}

# Where each slot's start sits against its stage and the page, and what (if anything) is drawn where the start is.
PLACE = """(() => [...document.querySelectorAll('[data-demo-src]')].map((slot) => {
  const start = slot.querySelector('[data-demo-start]');
  const stage = slot.querySelector('[data-demo-stage]');
  if (!start) return { missing: true };
  const s = start.getBoundingClientRect(), g = stage.getBoundingClientRect();
  const over = [];
  for (const e of slot.querySelectorAll('[data-demo-frame] *')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 1 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 1) over.push(e.tagName + ' ' + (e.textContent || '').trim().slice(0, 30));
  }
  const cs = getComputedStyle(start);
  return { src: slot.dataset.demoSrc.split('/').pop(), above: s.bottom <= g.top + 0.5, gap: Math.round(g.top - s.bottom), inside: s.left >= -0.5 && s.right <= document.documentElement.clientWidth + 0.5, over: over.slice(0, 3),
    veil: getComputedStyle(stage, '::after').content !== 'none', director: !!slot.closest('.s-dir-view'), radius: cs.borderTopLeftRadius, upper: cs.textTransform, words: start.innerText.trim() };
}))()"""
# Whatever is on top across the start, once it's in view: only the start itself (no bar, veil or picture over it).
ON_TOP = """((slot) => { const start = slot.querySelector('[data-demo-start]'); const r = start.getBoundingClientRect(); const bad = [];
  for (const fx of [0.15, 0.5, 0.85]) for (const fy of [0.3, 0.7]) { const e = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); if (!e || !start.contains(e)) bad.push(e ? e.tagName + '.' + String(e.className).slice(0, 40) : 'nothing'); }
  return bad; })"""


def journey(f):
    game = f.skin == "game"
    for path in PAGES:
        f.go(path, "document.readyState === 'complete' && !!document.querySelector('[data-demo-start]')")
        time.sleep(0.4)
        slots = f.js(PLACE)
        assert slots, f"{path}: no demo"
        for i, slot in enumerate(slots):
            what = f"{path} ({slot.get('src')}, {f.size}, {f.skin})"
            assert not slot.get("missing"), f"{what}: no start"
            assert slot["above"] and 0 <= slot["gap"] <= 32, f"{what}: the start isn't its own row above the stage: {slot}"
            assert slot["inside"], f"{what}: the start runs off the side: {slot}"
            assert not slot["over"], f"{what}: the preview sits under the start: {slot['over']}"
            assert slot["veil"] != slot["director"], f"{what}: the veil (the director's board crisp, every other preview under it): {slot}"
            if game:  # PRESS START in English, the language's own words for it elsewhere (pages.site.demo_press_start)
                assert slot["radius"] == "0px" and slot["upper"] == "uppercase" and slot["words"] and ("PRESS START" in slot["words"].upper() or path.startswith("/es")), f"{what}: game mode's start isn't PRESS START, a square key: {slot}"
            f.run(f"document.querySelectorAll('[data-demo-src]')[{i}].querySelector('[data-demo-start]').scrollIntoView({{ block: 'center' }})")
            time.sleep(0.3)
            covered = f.js(f"({ON_TOP})(document.querySelectorAll('[data-demo-src]')[{i}])")
            assert not covered, f"{what}: something sits over the start: {covered}"
        if path in PRESS:
            f.shot(path.strip("/").replace("/", "-") + "-idle")
            top = f.js("document.querySelector('[data-demo-stage]').getBoundingClientRect().top")
            room = f.js("scrollY")  # how far the page can scroll back up to hold the stage still
            f.run("document.querySelector('[data-demo-start]').click()")
            f.wait("['live', 'failed'].includes(document.querySelector('[data-demo-src]').dataset.state)", timeout=20, what=f"{path}: the demo starting")
            assert f.js("document.querySelector('[data-demo-src]').dataset.state") == "live", f"{path}: the demo didn't start"
            assert not f.js("!!document.querySelector('[data-demo-src] [data-demo-start]')"), f"{path}: the start stayed after it was pressed"
            moved = f.js("document.querySelector('[data-demo-stage]').getBoundingClientRect().top") - top
            # It holds still, except at the page's very top, where nothing is above to scroll back by (the director's view).
            assert abs(moved) <= 2 or (f.js("scrollY") == 0 and abs(moved) <= 2 + 96 - room), f"{path}: the stage jumped {moved:.0f} px when the start went (the page {room:.0f} px down)"
            time.sleep(0.5)
            f.shot(path.strip("/").replace("/", "-") + "-live")
    f.no_sideways("the demo pages")


if __name__ == "__main__":
    flow.run("demo_start", journey, sizes=("se", "phone", "desktop"))
