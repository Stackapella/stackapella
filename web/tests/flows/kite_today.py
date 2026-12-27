"""The song of the day on Fly the Song's start (docs/decisions.md, 2026-12-27; js/flight-today.js): a newcomer never sees it. Somebody who has flown before sees one line: the
song, its small painting and why it's theirs, the same on every opening that day and another the next. The game still opens on what it always did. A tap makes it the song.
Flown to its end it's counted once and the line goes. Over their own last flight, with two ways to sing asked, it's there where the screen has room for both. No size scrolls or lets it touch the button.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SENT, SING, lift_off  # noqa: E402

LINE = "document.querySelector('[data-kite-today]')"
SONG = f"{ROOT}?.dataset.kiteSongId"
KEPT = "JSON.parse(localStorage.getItem('stackapella.flight') ?? 'null')"
DAY = "(await import('/js/flight-today.js')).dayOf()"
FLOWN = """const day = %s; localStorage.setItem('stackapella.flight', JSON.stringify({ stars: 24, finished: 1, best: { 'twinkle-twinkle-little-star': { stars: 24, points: 9, by: 3, last: 9, lastBy: 3, day: day - 1, dayStars: 3 } } }));""" % DAY
SIZES = {"390": (390, 844, True), "320": (320, 568, True), "side": (844, 390, True), "small-side": (568, 320, True), "1440": (1440, 900, False)}
FITS = """(() => { const at = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
    const over = document.querySelector('[data-kite-say]'), card = document.querySelector('[data-kite-intro]'), name = document.querySelector('[data-kite-today-song]');
    return { button: document.querySelector('[data-kite-foot] [data-kite-start-button]')?.offsetWidth ?? 0, line: at('[data-kite-today]'), foot: at('[data-kite-foot]'), facts: at('[data-kite-facts]'), over: at('[data-kite-say]'), wide: innerWidth, tall: innerHeight, scrolls: card.scrollHeight - card.clientHeight, squeezed: over ? over.scrollHeight - over.clientHeight : 0, cut: name.scrollWidth - name.clientWidth, whyCut: document.querySelector('[data-kite-today-why]').scrollWidth - document.querySelector('[data-kite-today-why]').clientWidth }; })()"""

# Anything to press or read on the start that lies on another, or whose words run past it or the screen (the strict look's round 3, 2026-12-27).
TOUCHES = """(() => { const all = [...document.querySelectorAll('[data-kite-name] > .fly-chip, [data-kite-name] .fly-facts > button, [data-kite-foot] .fly-chip, [data-kite-foot] .fly-btn, [data-kite-back]')].filter((e) => e.offsetWidth > 2 && (e.closest('.fly-facts')?.offsetWidth ?? 9) > 2);
    const box = new Map(all.map((e) => [e, e.getBoundingClientRect()])); const name = (e) => Object.keys(e.dataset)[0] ?? e.className; const out = [];
    for (const e of all) { const r = box.get(e); if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || e.scrollWidth > e.clientWidth + 1) out.push([name(e), 'past an edge']);
        for (const o of all) { const q = box.get(o); if (o !== e && e.contains(o) && (q.left < r.left - 0.5 || q.right > r.right + 0.5)) out.push([name(o), 'out of', name(e)]);
            if (o !== e && !o.contains(e) && !e.contains(o) && all.indexOf(e) < all.indexOf(o) && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 0.5 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 0.5) out.push([name(e), 'over', name(o)]); } }
    return out.length ? out : null; })()"""


def ready(f, address="/fly-the-song"):
    f.go(address, f"{PHASE} === 'ready'")
    f.run(HEADPHONES)


def fits(f, label, spanish=False, none=()):
    """The line at every size: whole on the screen, clear of what's over and under it, nothing to scroll; at `none` there's no room for it, and it isn't there."""
    if spanish:
        f.run("await (await import('/js/i18n.js')).loadLanguage(['es'])")
    for size, (width, height, mobile) in SIZES.items():
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2 if mobile else 1, "mobile": mobile})
        time.sleep(0.9)
        if size in none:
            assert not f.js(f"!!{LINE}"), f"{label} at {size}: no room for it"
            f.shot(f"{label}-{size}")
            continue
        at = f.js(FITS)
        print(f"  {label} {size}: {json.dumps(at)}", flush=True)
        left, top, right, bottom = at["line"]
        assert left >= 0 and right <= at["wide"] and bottom <= at["foot"][1], f"{label} at {size}: {at}"
        assert top >= (at.get("over") or at["facts"])[3] and at["scrolls"] <= 0 and at["squeezed"] <= 0, f"{label} at {size}: {at}"
        touch = f.js(TOUCHES)
        assert not touch, f"{label} at {size}: over one another, or past an edge: {touch}"
        if size == "side":
            assert at["foot"][1] - bottom >= 6 and right - left <= at["button"], f"{label} at {size}: clear of the main button, and no wider: {at}"
        assert at["whyCut"] <= 0, f"{label} at {size}: why it's theirs is cut: {at}"
        f.shot(f"{label}-{size}")
    if spanish:
        f.run("await (await import('/js/i18n.js')).loadLanguage(['en'])")
    width, height, mobile = SIZES["390" if f.size == "phone" else "1440"]
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2 if mobile else 1, "mobile": mobile})
    time.sleep(0.9)


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("localStorage.removeItem('stackapella.flight'); sessionStorage.setItem('stackapella.mockFlySong', '1')")
    ready(f)
    f.wait("document.querySelector('[data-kite-start-button]')")
    assert not f.js(f"!!{LINE}") and not f.js(f"{KEPT}?.today"), "a newcomer is offered nothing more"

    f.run(FLOWN)
    ready(f)
    f.wait(LINE, what="the song of the day")
    kept = f.js(f"{KEPT}.today")
    assert f.js(SONG) == "twinkle-twinkle-little-star" and kept["id"] != f.js(SONG), "the game opens on what it always did"
    assert "missed" not in f.js(f"{LINE}.innerText").lower(), "never a word about a day missed"
    fits(f, "today")
    fits(f, "today-es", spanish=True)
    ready(f, "/fly-the-song?song=amazing-grace")
    assert f.js(SONG) == "amazing-grace", "a link opens its own song"
    ready(f)
    f.wait(LINE)
    assert f.js(f"{KEPT}.today.id") == kept["id"], "the same all day"
    sent = f.js(SENT)
    f.run("const all = %s; all.today.day -= 1; localStorage.setItem('stackapella.flight', JSON.stringify(all));" % KEPT)
    ready(f)
    f.wait(LINE)
    after = f.js(f"{KEPT}.today")
    assert after["id"] != kept["id"], f"another the next day, not {after['id']}"
    print("  counted:", sent, f.js(SENT), flush=True)

    # Flown: the short one of the six, so that the flight isn't long.
    f.run("const all = %s; Object.assign(all.today, { id: 'amazing-grace', why: 'land' }); localStorage.setItem('stackapella.flight', JSON.stringify(all));" % KEPT)
    ready(f)
    f.wait(LINE)
    f.run(f"{LINE}.click()")
    f.wait(f"{SONG} === 'amazing-grace' && {PHASE} === 'ready' && !{LINE}", what="it's the song, and the line has gone")
    f.wait("document.activeElement?.matches('[data-kite-start-button]')", what="Start is next")
    f.run("window.countsSent = []")
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end")
    assert f.js(SENT).count("flight_today_flown") == 1, f"flown, counted once: {f.js(SENT)}"
    f.run("await new Promise((r) => setTimeout(r, 2500))")
    ready(f)
    assert not f.js(f"!!{LINE}"), "flown today: nothing more is said"

    # Over their own last flight, two ways to sing are asked: another song's line fits under them.
    f.run("const all = %s; Object.assign(all.today, { id: 'happy-birthday', why: 'land' }); localStorage.setItem('stackapella.flight', JSON.stringify(all));" % KEPT)
    ready(f, "/fly-the-song?song=amazing-grace")
    f.wait(f"{LINE} && document.querySelector('[data-kite-over]')", what="the two ways, and the line")
    fits(f, "over-own", none=("320", "side", "small-side"))


if __name__ == "__main__":
    run("kite_today", journey)
