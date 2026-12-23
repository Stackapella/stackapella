"""Fly the Song's opening (js/fly-boot.js; Hillel, 2026-12-22: "we shouldn't see the other stuff"): from the first frame to the start card
there's its paper, the picture washing in on it and nothing else: every frame is looked at from the navigation on, and the app's waiting logo, its
loading frame, a spinner, a header or a dark ground is never what's on top. On a first visit, again with everything kept, on a slow line, in light
and dark, and from inside the app. Sing to fly is there only once it works. Home still has its logo and its own ground, and gets them back when
the game is left. The message for a game that can't start is dark on the paper.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE  # noqa: E402

# Every frame: what of the app's own is on top where it stands, and how light the ground is at five places.
WATCH = r"""(() => {
    const seen = window.__seen = { app: {}, dark: 0, frames: 0, sheet: 0, live: null, button: null, line: null, told: [], stop: false };
    const APP = { logo: '.app-splash svg', loading: '[data-screen-loading]', spinner: '.spinner', header: '#app header', skeleton: '.skeleton' };
    const rgba = (el) => (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
    const light = ([r, g, b]) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    window.__look = () => {
        for (const [name, selector] of Object.entries(APP)) for (const el of document.querySelectorAll(selector)) {
            const at = el.getBoundingClientRect();
            if (!at.width || !at.height) continue;
            const top = document.elementFromPoint(Math.min(innerWidth - 1, at.x + at.width / 2), Math.min(innerHeight - 1, at.y + Math.min(at.height / 2, 200)));
            if (top && (el.contains(top) || top === el)) seen.app[name] = (seen.app[name] ?? 0) + 1;
        }
        for (const [x, y] of [[0.5, 0.5], [0.06, 0.5], [0.94, 0.5], [0.5, 0.97], [0.5, 0.3]]) {
            const under = document.elementsFromPoint(innerWidth * x, innerHeight * y);
            const ground = under.find((el) => (el.tagName === 'CANVAS' && getComputedStyle(el).opacity === '1') || (rgba(el)[3] ?? 1) > 0.95 && rgba(el).length);
            if (!ground || (ground.tagName !== 'CANVAS' && !ground.closest('[data-kite] button') && light(rgba(ground)) < 0.8)) seen.dark += 1;
        }
        seen.frames += 1;
        if (document.querySelector('[data-fly-paper]')) seen.sheet += 1;
        const now = performance.now();
        const told = document.querySelector('[data-fly-progress]')?.ariaValueNow;
        if (told && Number(told) !== seen.told.at(-1)) seen.told.push(Number(told));
        if (document.querySelector('[data-fly-slow]')) seen.line ??= now;
        const start = document.querySelector('[data-kite-start-button]');
        const canvas = document.querySelector('[data-kite] canvas');
        if (canvas && getComputedStyle(canvas).opacity > 0.02) seen.live ??= now;
        if (start && getComputedStyle(document.querySelector('[data-kite-intro]')).opacity > 0.5) seen.button ??= now;
    };
    const every = () => { if (seen.stop) return; if (document.body) window.__look(); requestAnimationFrame(every); };
    requestAnimationFrame(every);
})()"""
READY = f"{PHASE} === 'ready'"


def seen(f):
    got = f.js("(window.__seen.stop = true, window.__seen)")
    assert got["frames"] > 5, f"hardly a frame was looked at: {got}"
    return got


def only_paper(f, what):
    f.wait(READY, timeout=90, what=f"{what}: the start card")
    got = seen(f)
    assert not got["app"], f"{what}: the app showed through: {got}"
    assert not got["dark"], f"{what}: a dark ground showed: {got}"
    assert got["sheet"], f"{what}: the paper was never there: {got}"
    assert got["button"] and (not got["live"] or got["button"] - got["live"] < 1500), f"{what}: Sing to fly came long after the picture: {got}"
    f.wait("document.querySelector('[data-kite-drawn]') && !document.querySelector('[data-fly-paper]')", timeout=90, what=f"{what}: the picture")
    assert not f.js("!!document.querySelector('[data-fly-paper]')"), f"{what}: the opening's sheet was left behind"
    # The paper goes once the picture covers it, which may be before the card has faded in (its lettering, 0.4 s at most, then 0.6 s).
    f.wait("getComputedStyle(document.querySelector('[data-kite-intro]')).opacity === '1'", timeout=3, what=f"{what}: the card settled")
    assert f.js("document.querySelector('meta[name=theme-color]').content") == "#fcf8ee", f"{what}: the browser's bar"
    print(f"  {what}: {got['frames']} frames, {got['sheet']} on the paper")


def journey(f):
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("localStorage.removeItem('stackapella.flight')")
    watch = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": WATCH})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})

    f.go("/fly-the-song", "window.__seen")
    only_paper(f, "opened by its address")
    assert "Fly the Song" in f.js("document.title"), f.js("document.title")
    missed = f.js("import('/js/i18n.js').then((m) => m.words.missed)")
    assert not missed, f"words the first list hasn't: {missed}"
    f.shot("settled")

    f.go("/fly-the-song", "window.__seen")
    only_paper(f, "opened again")

    for scheme in ("light", "dark"):
        f.scheme(scheme)
        f.go("/fly-the-song?song=happy-birthday", "window.__seen")
        only_paper(f, f"on a {scheme} device")

    # A slow line: the light painting is there while the game loads.
    f.chrome.send("Network.enable")
    f.chrome.send("Network.emulateNetworkConditions", {"offline": False, "latency": 60, "downloadThroughput": 400_000, "uploadThroughput": 200_000})
    f.go("/fly-the-song", "document.querySelector('[data-fly-paper] img')")
    # It fills in as the game's files really come, and after a moment one quiet line says what's happening.
    f.wait("Number(document.querySelector('[data-fly-progress]')?.ariaValueNow) >= 30", timeout=90, what="the light painting filling in")
    f.shot("light-painting")
    # Sing to fly comes over the light painting, before the land is there. Tapped then, it says what it waits for and flies when it can.
    # Tapped as it comes, not once its card has settled: the land is less than a second behind it.
    f.wait("document.querySelector('[data-kite-start-button]')", timeout=90, what="Sing to fly, on a slow line")
    assert not f.js("!!document.querySelector('[data-kite-drawn]')"), "on a slow line, Sing to fly waited for the picture"
    f.run(HEADPHONES)
    f.run("document.querySelector('[data-kite-start-button]').click()")
    assert f.js("document.querySelector('[data-kite-start-button]').ariaBusy") == "true", "the tap isn't said to be heard"
    f.shot("heard")
    f.wait(f"{PHASE} === 'tone'", timeout=90, what="the flight, once its land is there")
    got = seen(f)
    assert not got["app"] and not got["dark"], f"on a slow line: {got}"
    assert len(got["told"]) >= 4 and got["told"] == sorted(got["told"]), f"it fills in little by little, and never back: {got['told']}"
    assert got["line"] and got["line"] < got["button"], f"the line comes before the start card: {got}"
    f.wait("!document.querySelector('[data-fly-paper]')", what="the paper gone")
    f.chrome.send("Network.emulateNetworkConditions", {"offline": False, "latency": 0, "downloadThroughput": -1, "uploadThroughput": -1})

    # Home is as it was: its logo first, its own ground; and from there the paper is laid with no frame between.
    f.go("/", "document.querySelector('#app header') && window.__seen.frames > 5")
    home = f.js("window.__seen")
    assert home["app"].get("header") and not home["sheet"], f"Home has its own header and no paper: {home}"
    bar = f.js("document.querySelector('meta[name=theme-color]').content")
    ground = f.js("getComputedStyle(document.body).backgroundColor")
    f.run("window.__seen.stop = true")
    f.run("""const { navigate } = await import('/js/router.js'); const seen = window.__seen; Object.assign(seen, { app: {}, dark: 0, frames: 0, sheet: 0, live: null, button: null, line: null, told: [], stop: false });
        navigate('/fly-the-song'); await 0; const every = () => { if (seen.stop) return; window.__look(); requestAnimationFrame(every); }; requestAnimationFrame(every);""")
    only_paper(f, "from Home")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait("document.querySelector('#app header') && !document.querySelector('[data-kite]')", what="Home again")
    assert f.js("document.querySelector('meta[name=theme-color]').content") == bar and not f.js("document.documentElement.style.background"), "the paper went with the game"
    assert f.js("getComputedStyle(document.body).backgroundColor") == ground

    # Less motion: no wash, a plain fade, and all of it still there.
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    f.go("/fly-the-song", "window.__seen")
    only_paper(f, "with less motion")
    f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", watch)


if __name__ == "__main__":
    run("fly_intro", journey)
