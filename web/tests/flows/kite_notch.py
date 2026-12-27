"""Fly the Song on a phone with a notch, turned on its side and back (js/views/kite.js, css/input.css `.fly-*`): at the start, at the headphones' question, in the middle
of the song, while it stands still and at the end card, in both languages. Every button and every word stays clear of the notch, the rounded corners and the bar at the foot, nothing
stands on anything else, the page never goes sideways, and a turn in the middle of a line stops nothing: the flight goes on, and every ring sung is there.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, TONE  # noqa: E402
from kite_pause import BEAT, FROM, HELD, SIGN  # noqa: E402
from kite_watch import FIND  # noqa: E402

# An iPhone with a notch, as Safari reports it: upright, then on its side with the notch at the left (the right has as much room taken).
UPRIGHT = (393, 852, {"top": 59, "bottom": 34, "left": 0, "right": 0})
ASIDE = (852, 393, {"top": 0, "bottom": 21, "left": 59, "right": 59})
SMALL_ASIDE = (667, 331, {"top": 0, "bottom": 21, "left": 44, "right": 44})
# What a finger or an eye needs, and isn't inside the safe part: buttons and links whole, words by their own letters. What's scrolled out of its card isn't in sight.
LOST = """(({ top, bottom, left, right }) => { const out = []; const safe = { l: left, t: top, r: innerWidth - right, b: innerHeight - bottom };
    const seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('[inert], [aria-hidden=true], .sr-only');
    const shown = (el, r) => { for (let up = el.parentElement; up; up = up.parentElement) { if (!/auto|scroll/.test(getComputedStyle(up).overflowY)) continue; const c = up.getBoundingClientRect(); if (r.bottom > c.bottom + 1 || r.top < c.top - 1) return false; } return true; };
    const tell = (name, r) => { if (r.left < safe.l - 1 || r.right > safe.r + 1 || r.top < safe.t - 1 || r.bottom > safe.b + 1) out.push([name.slice(0, 30), Math.round(r.left), Math.round(r.top), Math.round(innerWidth - r.right), Math.round(innerHeight - r.bottom)]); };
    const root = document.querySelector('[data-kite]');
    for (const el of root.querySelectorAll('button, a')) { const r = el.getBoundingClientRect(); if (r.width && seen(el) && shown(el, r)) tell('button ' + (el.innerText.trim() || el.ariaLabel || el.className), r); }
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const range = document.createRange();
    while (walk.nextNode()) { const node = walk.currentNode, el = node.parentElement; if (!node.data.trim() || !seen(el) || el.closest('[data-kite-words], button, a')) continue; range.selectNodeContents(node); const r = range.getBoundingClientRect(); if (r.width > 1 && shown(el, r)) tell('words ' + node.data.trim(), r); }
    return out; })"""
# Buttons that lie on one another.
CROWDED = """(() => { const all = [...document.querySelectorAll('[data-kite] :is(button, a)')].filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('[inert]')).map((el) => { let r = el.getBoundingClientRect(); return [el, r]; }).filter(([, r]) => r.width && r.height);
    const out = []; for (const [a, p] of all) { const x = (p.left + p.right) / 2, y = (p.top + p.bottom) / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue; const top = document.elementFromPoint(x, y); if (top && !a.contains(top) && top.closest('button, a') && top.closest('button, a') !== a) out.push([a.innerText.trim() || a.ariaLabel, top.closest('button, a').innerText.trim()]); } return out; })()"""


def turn(f, to, wait=0.7):
    width, height, insets = to
    f.chrome.send("Emulation.setSafeAreaInsetsOverride", {"insets": insets})
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2, "mobile": True})
    f.wait(f"innerWidth === {width} && innerHeight === {height}", what=f"turned to {width} x {height}")
    f.run(f"await new Promise((r) => setTimeout(r, {round(wait * 1000)}))")


def clear(f, what, turns=(ASIDE, SMALL_ASIDE, UPRIGHT), langs=("es", "en"), wait=0.7):
    bad = []
    for to in turns:
        turn(f, to, wait)
        for lang in langs:
            if len(langs) > 1:
                f.run(f"await (await import('/js/i18n.js')).loadLanguage(['{lang}']); await new Promise((r) => setTimeout(r, 400))")
            f.shot(f"{what}-{to[0]}-{lang}")
            lost, crowded, over = f.js(f"[{LOST}({to[2]}), {CROWDED}, document.documentElement.scrollWidth - innerWidth]")
            if lost or crowded or over > 0:
                bad.append(f"{what}, {to[0]} x {to[1]}, {lang}: under the notch or off the screen {lost}; on one another {crowded}; sideways {over}")
    print("\n".join(["  " + line for line in bad] or [f"  {what}: clear at every turn"]), flush=True)
    return bad


def journey(f):
    if f.size != "phone":
        return
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("sessionStorage.removeItem('stackapella.headphones')")
    turn(f, UPRIGHT)
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.wait("getComputedStyle(document.querySelector('[data-kite-intro]')).opacity === '1'", what="the start")
    assert f.js("(() => { const probe = document.createElement('i'); probe.style.paddingTop = 'env(safe-area-inset-top)'; document.body.append(probe); const at = getComputedStyle(probe).paddingTop; probe.remove(); return at; })()") == "59px", "the notch is there"
    f.js(FIND)
    bad = clear(f, "start")
    assert f.js(f"{LOST}({{ top: 160, bottom: 0, left: 0, right: 0 }}).length") >= 3, "a notch as deep as the title hides what's under it, and this check sees that"

    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait("document.querySelector('[data-kite-route-choice=headphones]')", what="the question")
    bad += clear(f, "question")
    f.run(f"{HEADPHONES}; document.querySelector('[data-kite-route]').dispatchEvent(new KeyboardEvent('keydown', {{ key: 'Escape', bubbles: true }}))")
    f.wait(f"{PHASE} === 'ready'", what="the start again")
    f.run("await new Promise((r) => setTimeout(r, 700)); document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the first note")
    bad += clear(f, "first-note")
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what="the count")
    f.js(SING)

    # In the middle of the song, sung all the while: turned, and turned back.
    f.wait(f"{ROOT}.dataset.kiteRingStates.replace(/a/g, '').length >= 9", timeout=60, what="ring 10")
    f.run("window.stood = 0; window.beats = []; (function look() { if (document.querySelector('[data-kite]').dataset.kiteHeld) window.stood += 1; if (!window.looked) requestAnimationFrame(look); })()")
    bad += clear(f, "flying", langs=("en",), wait=1.2)
    assert not f.js("window.stood") and f.js(HELD) is None and f.js(PHASE) == "flying", "a turn stopped the flight"
    rings = f.js(f"{ROOT}.dataset.kiteRingStates")
    assert "m" not in rings, f"a turn lost a ring: {rings}"
    # The next word to sing is on the screen as soon as it's turned.
    turn(f, ASIDE, 0.3)
    words = f.js("[...document.querySelectorAll('[data-kite-words] canvas')].map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.top), Math.round(innerHeight - r.bottom)]; }).filter(([wide]) => wide)")
    print("  the words' own picture, wide, top, foot:", words)
    assert words and all(wide <= 852 for wide, _, _ in words), words

    f.wait(f"{BEAT} > 40", timeout=60, what="further on")
    f.run("window.looked = true; document.querySelector('[data-kite-pause], [data-flight-pause]')?.click()")
    f.wait(f"{HELD} === 'held' && {SIGN}", what="stopped")
    bad += clear(f, "paused")
    turn(f, UPRIGHT)
    f.run(f"window.gone = {ROOT}.dataset.kiteRingStates; {SIGN}.click()")
    f.wait(f"{HELD} === null", timeout=15, what="on again")
    f.js(FROM.replace("AFTER", str(f.js(BEAT))))
    f.wait(f"{PHASE} === 'done' && document.querySelector('[data-kite-end]')", timeout=80, what="its end")
    f.run("await new Promise((r) => setTimeout(r, 6000))")
    bad += clear(f, "end")
    assert not bad, "\n".join(bad)


if __name__ == "__main__":
    run("kite_notch", journey)
