"""Fly the Song remembers what they listen on (js/flight-take.js): a speaker is simply used again on the next visit; headphones only while the sound still
comes out of the same thing, by its name, which stays on the device. With another output, or in a browser that doesn't name them (Safari, Firefox), they're
asked once for the visit, their last answer marked: never switched to a speaker without a word. The start shows which it is, a tap to change, and that
headphones are best until they're on.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, PHASE, listen_on  # noqa: E402

# The outputs as Chrome names them once a mic is allowed; `stackapella.testOutput` is the one in use, none for a browser that doesn't say.
OUTPUTS = """(() => {
    const md = navigator.mediaDevices;
    const open = md.getUserMedia;
    let allowed = false;
    md.getUserMedia = async (asked) => { const stream = await open(asked); allowed = true; return stream; };
    md.enumerateDevices = async () => {
        const name = localStorage.getItem('stackapella.testOutput');
        const mic = { kind: 'audioinput', deviceId: 'mic-1', groupId: 'g1', label: allowed ? 'Laptop Mic' : '' };
        return name ? [mic, { kind: 'audiooutput', deviceId: 'default', groupId: 'g2', label: allowed ? 'Default - ' + name : '' }] : [mic];
    };
})()"""
LISTEN = "document.querySelector('[data-kite-listen-change]')"
HEARD = f"({LISTEN}.querySelector('.truncate') ?? {LISTEN}).textContent.trim()"  # what's seen; a screen reader has "Listening on:" before it
BEST = "document.querySelector('[data-kite-best]')"  # that headphones are best, said by the button
KEPT = "JSON.parse(localStorage.getItem('stackapella.flight.sound'))"
ROUTE = "document.querySelector('[data-kite-route-choice]')"
SPEAKER = "(await import('/js/flight-take.js')).onSpeaker()"


def visit(f, output):
    """A new visit, with the sound coming out of `output`: nothing answered in this tab yet."""
    f.run(f"sessionStorage.removeItem('stackapella.headphones'); {json.dumps(output)} ? localStorage.setItem('stackapella.testOutput', {json.dumps(output)}) : localStorage.removeItem('stackapella.testOutput')")
    f.go("/fly-the-song?song=amazing-grace", f"{PHASE} === 'ready'")


def fly(f, answer=None, marked=None):
    f.run("document.querySelector('[data-kite-start-button]').click()")
    if answer:
        f.wait(ROUTE, timeout=60, what="asked")
        said = {None: [], "speakers": ["speakers"]}.get(marked, ["headphones", marked])
        assert f.js("[...document.querySelectorAll('[data-kite-route-choice][aria-checked=true]')].map((el) => el.dataset.kiteRouteChoice)") == said, f"the last answer marked: {marked}"
        if marked == answer and answer != "speakers":
            f.run("document.querySelector('[data-kite-route-choice=headphones]').click()")  # one tap when it's still so
        else:
            listen_on(f, answer)
    f.wait(f"{PHASE} === 'tone' || {ROUTE}", timeout=60, what="the first note")
    assert f.js(PHASE) == "tone", "asked again, with an answer kept"


def heard(f, words, what):
    if words == "Headphones or a speaker?":
        words = t(f, "kite.sound.best")  # the line itself asks, so headphones are named once
    f.wait(f"{LISTEN} && {HEARD} === {json.dumps(words)}", what=f"{what}: {words}")
    # Headphones are best (Hillel, 2026-12-24), said by the button until they're on: whole on the screen, and read with it.
    line = f.js("(() => { const line = document.querySelector('[data-kite-best]'); const r = line?.getBoundingClientRect(); return line && { words: line.textContent.trim(), whole: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, read: document.querySelector('[data-kite-start-button]').getAttribute('aria-describedby')?.split(' ').includes(line.id) }; })()")
    assert line == (None if words == "Headphones" else {"words": t(f, "kite.sound.best"), "whole": True, "read": True}), f"{words}: headphones said to be best: {line}"


def best(f, said, what):
    assert f.js(f"!!{BEST}") is said, f"{what}: headphones are best, {'said' if said else 'not said to someone who has them'}"


def fits(f):
    """The line, the button and what's under it all on the first screen, also on the smallest phone and on one on its side."""
    for w, h in ((320, 568), (844, 390)):
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": w, "height": h, "deviceScaleFactor": 2, "mobile": True})
        f.wait(f"innerWidth === {w} && innerHeight === {h}", what=f"{w} x {h}")
        f.run("await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))")
        at = f.js("(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const { top, bottom, left, right } = e.getBoundingClientRect(); return [top, bottom, left, right].map(Math.round); }; return { button: r('[data-kite-start-button]'), best: r('[data-kite-best]'), sound: r('[data-kite-sound]'), how: r('[data-kite-how]') }; })()")
        f.shot(f"best-{w}")
        assert at["how"] and at["how"][0] >= at["button"][1] - 1 and at["how"][1] <= h and at["how"][2] >= 0 and at["how"][3] <= w, f"{w} x {h}: how it's flown, a first visit's one line, under the button: {at}"
        cut = f.js("[...document.querySelectorAll('[data-kite-intro] .fly-chip')].filter((el) => { const r = el.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || el.scrollWidth > el.clientWidth + 1; }).map((el) => el.innerText)")
        assert not cut, f"{w} x {h}: cut at the edge: {cut}"
        assert all(at.values()) and at["button"][0] >= 0 and at["best"][0] >= at["button"][1] - 1 and at["sound"][1] <= h and at["best"][2] >= 0 and at["best"][3] <= w, f"{w} x {h}: under the button and in sight: {at}"
        if w > h:  # on its side the words are down the right, and the picture is free at the left
            name = f.js("(() => { const r = document.querySelector('[data-kite-name]').getBoundingClientRect(); return [r.top, r.bottom, r.left, r.right].map(Math.round); })()")
            assert min(name[2], at["button"][2], at["best"][2]) >= w * 0.4 and name[1] <= at["button"][0], f"{w} x {h}: the name and the button beside the picture: {name}, {at}"
    f.chrome.send("Emulation.clearDeviceMetricsOverride")


def told(f):
    """Which kind of headphones is asked only where no name says it, and then with the mic open: one tap fewer for whoever's names do."""
    kept = f"{KEPT}, (await import('/js/audio.js')).audio.route"
    for output, route in (("Dana's AirPods Pro (Bluetooth)", "bluetooth"), ("External Headphones (Built-in)", "wired")):
        f.run("localStorage.removeItem('stackapella.flight.sound')")
        visit(f, output)
        f.run("document.querySelector('[data-kite-start-button]').click()")
        f.wait(ROUTE, what="headphones or a speaker?")
        f.run("window.asked = 0; new MutationObserver(() => { asked += !!document.querySelector('[data-kite-route-choice=wired]'); }).observe(document.querySelector('[data-kite]'), { childList: true, subtree: true }); document.querySelector('[data-kite-route-choice=headphones]').click()")
        f.wait(f"{PHASE} === 'tone'", timeout=60, what=f"{output}: the first note, one tap after the question")
        assert f.js("window.asked") == 0 and f.js(f"[{kept}]") == [{"route": route, "output": f"Default - {output}"}, route], f"{output}: {f.js(f'[{kept}]')}"

    f.run("localStorage.removeItem('stackapella.flight.sound')")
    visit(f, None)
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(ROUTE, what="headphones or a speaker?")
    assert not f.js("!!(await import('/js/audio.js')).engine.mic"), "no mic before the question, where it's said that the singing is recorded"
    f.run("document.querySelector('[data-kite-route-choice=headphones]').click()")
    f.wait("document.activeElement?.dataset.kiteRouteChoice === 'wired'", timeout=60, what="no name to tell by: which kind")
    marked = f.js("[...document.querySelectorAll('[data-kite-route-choice][aria-checked=true]')].map((el) => el.dataset.kiteRouteChoice)")
    assert marked == ["headphones"] and f.js("!!(await import('/js/audio.js')).engine.mic"), f"what they said stands, the kind isn't guessed: {marked}"
    for w, h in ((320, 568), (568, 320), (390, 844)):
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": w, "height": h, "deviceScaleFactor": 2, "mobile": True})
        f.wait(f"innerWidth === {w} && innerHeight === {h}", what=f"{w} x {h}")
        f.run("await new Promise((done) => setTimeout(done, 400))")
        f.shot(f"which-kind-{w}")
        kinds = f.js("[...document.querySelectorAll('.fly-kinds button')].map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(innerHeight - r.bottom), Math.round(r.height)]; })")
        cut = f.js("[...document.querySelectorAll('.fly-thing')].filter((el) => { const inside = el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).paddingRight) + 1; return [...el.querySelectorAll('span')].some((word) => word.getBoundingClientRect().right > inside || word.scrollWidth > word.clientWidth + 1 && getComputedStyle(word).display !== 'inline'); }).map((el) => el.innerText)")
        assert not cut, f"{w} x {h}: cut in its card: {cut}"
        assert len(kinds) == 2 and all(k[0] >= 0 and k[1] >= 0 and k[2] >= 44 for k in kinds), f"{w} x {h}: both kinds in sight without scrolling: {kinds}"
    f.chrome.send("Emulation.clearDeviceMetricsOverride")
    # Left there, nothing was answered: the mic closes, and the start asks the same again.
    f.run("document.querySelector('[data-kite-route]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
    f.wait(f"{PHASE} === 'ready' && !(await import('/js/audio.js')).engine.mic", what="the start, the mic closed")
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait("document.querySelector('[data-kite-route-choice=bluetooth]')", what="which kind, still")
    f.run("document.querySelector('[data-kite-route-choice=bluetooth]').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the first note")
    assert f.js(f"[{kept}]") == [{"route": "bluetooth", "output": None}, "bluetooth"], f"their own answer: {f.js(f'[{kept}]')}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC + ";" + OUTPUTS})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("localStorage.removeItem('stackapella.route'); localStorage.removeItem('stackapella.flight.sound'); localStorage.removeItem('stackapella.headphones.never')")

    visit(f, "Studio Headphones")
    heard(f, "Headphones or a speaker?", "nothing said yet")
    best(f, True, "nothing said yet")
    f.shot("best")
    fly(f, "wired")
    assert f.js(KEPT) == {"route": "wired", "output": "Default - Studio Headphones"}, f"kept with the output it was for: {f.js(KEPT)}"

    visit(f, "Studio Headphones")
    heard(f, "Headphones", "the next visit")
    best(f, False, "with headphones")
    fly(f)
    assert f.js(SPEAKER) is False, "the same headphones: flown with them"

    for output, what in (("Laptop Speakers", "another output"), (None, "a browser that doesn't name them")):
        visit(f, output)
        heard(f, "Headphones", f"{what}, what they last said")
        fly(f, "wired", marked="wired")
        assert f.js(SPEAKER) is False, f"{what}: flown with headphones, as they said"
        assert f.js(KEPT) == {"route": "wired", "output": output and f"Default - {output}"}, f"{what}: kept for that one now: {f.js(KEPT)}"
        f.run("document.querySelector('[data-kite-back]').click()")
        f.wait(f"{PHASE} === 'ready'", what="the start")
        fly(f)  # once a visit

    # Not named the last time: asked before the mic is opened. Left unanswered it's the start, with no mic open.
    visit(f, None)
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(ROUTE, what="asked again on the next visit")
    f.shot("asked-again")
    f.run("document.querySelector('[data-kite-route]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")
    f.wait(f"{PHASE} === 'ready' && !(await import('/js/audio.js')).engine.mic", what="the start, the mic closed")

    # Changed there: used at once, and the next time whatever the output.
    f.run(f"{LISTEN}.click()")
    f.wait(ROUTE, what="the choice")
    # Two large choices with a small thing painted on each, a few words, and which kind only once it's headphones.
    f.wait("[...document.querySelectorAll('[data-kite-route] img')].filter((img) => img.complete && img.naturalWidth).length === 2", what="the two painted things")
    said = f.js("(() => { const words = (el) => (el?.innerText ?? '').split(/\\s+/).filter(Boolean).length; return words(document.querySelector('[data-kite-route]')) - words(document.querySelector('[data-kite-recorded]')); })()")  # the recording's own sentence, said once at its foot, aside
    assert said <= 30, f"read at a glance: {said} words"
    listen_on(f, "speakers")
    f.wait(f"{PHASE} === 'ready'", what="the start")
    visit(f, "Studio Headphones")
    heard(f, "Speakers", "a speaker, the next visit")
    best(f, True, "on a speaker")
    fly(f)
    assert f.js(SPEAKER) is True, "a speaker is always used again"

    visit(f, None)
    fits(f)
    told(f)


if __name__ == "__main__":
    run("fly_sound", journey)
