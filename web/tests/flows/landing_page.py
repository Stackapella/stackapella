"""The landing, the site's home page at / and /es (pages/landing.blade.php, js/public/landing.js, css/landing.css; Hillel,
2026-11-16: "make next-final the main home page"; 2026-11-23: "when you scroll, you just scroll like a normal page"): the
headline and the ways in, the song's four lanes once, how harmony clicks (lesson 1's moment, then a rail), then free, the plans, the
finale and the site's footer, nothing pinned; a small player rises only while the song plays out of view. On a desktop
and a phone:

- with no light or dark chosen, the calm page is the device's from the first paint, the browser bar's colour too (a song
  page too);
- the first frame is the server's: the headline, the four lanes and every gem are there before any script, and nothing
  sounds until a press (the recorded voices start coming in a quiet moment);
- only the recorded voices sing (they're stubbed here: this machine's database has none): a press waits for their
  download and shows how far it is, a second press cancels, a failure says so and the next press tries again, and the
  app's practice voice is never made; the page is its own document with its own small sheet
  (none of the site's);
- Play plays: the page says so, the time and the song's place move, gems light and the sung line follows; the control
  says Stop (a square, never a pause), and Stop puts the song back at its start;
- the song builds as the showreel does: both passes in the time, only the first lane lit at the start with the others
  waiting, and the stage says who sings;
- a lane heard alone, then all four again, from the same spot (the place never goes back), said to a screen reader; a
  voice alone wins over the joins (no lane waits while one is), and the lanes still to join wait again after it;
- the dock is Play, the time and Start singing (no voice buttons);
- how harmony clicks (Hillel, 2026-12-01, direction B): lesson 1's card sings one chord of the song from the recorded
  voices, the middle voice alone then the guides around it, its rows lighting as each sounds, said to a screen reader;
  it ends by itself, Stop stops it, and it and the song never sing over each other;
- down the page, a strip of lanes in view is the song itself while it plays, and a picture again once it stops;
- the top line has no switch between two looks, and someone who had game mode on gets this page, in their own light or dark;
- the page scrolls like a page: nothing pinned, the lanes go by with it, each step comes in as it enters with its picture
  (pictures only: hidden from a screen reader, no stops), nothing scrolls inside itself; the small player rises while
  the song plays out of view and goes when the lanes are back;
- scrolling never stops or moves the song;
- the keyboard: Try the first lesson, then Play, are the first controls in the page's main part, the lanes are one stop (the arrows move between them,
  Space hears one alone), and focus on a step's link brings it into view;
- light and dark by the top line's switch;
- the first painting follows the visitor's own hour, one fetched, its words and the browser bar with it;
- reduced motion: nothing is pinned, every scene shows, and the song still plays with its gems lit in place;
- it's the site's home: its canonical address, the site's footer with its links, the Start links marked for the funnel
  (from=start), its counts sent as the landing's (site_visit and its section), and the candidates' old addresses lead
  to it;
- Spanish at /es; no console errors anywhere.

Runs against the site (SITE, as landing_audio.py):  SITE=http://127.0.0.1:8412 python3 -I tests/flows/landing_page.py
"""
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import flow  # noqa: E402

SITE = os.environ.get("SITE", "http://127.0.0.1:8412")
# The page's own script and the player's are both up (each marks the same root).
READY = "document.getElementById('lnf')?.hasAttribute('data-lnf-ready') && document.getElementById('lnf').hasAttribute('data-ready')"
# Light or dark, from the top line's Language and appearance (the site header's own pill; Hillel, 2026-11-16: "combine
# the two buttons"): the menu opened, the other look pressed, the menu closed.
FLIP = """(() => { const menu = document.querySelector('.lnf-top [data-look-menu]'); menu.open = true;
    const light = (document.documentElement.dataset.theme ?? '').endsWith('-light');
    menu.querySelector(`[data-look-mode=${light ? 'dark' : 'light'}]`).click(); menu.open = false; })()"""
# Every beacon the page sends, and every request for sound, kept for the checks.
WATCH = """window.__beacons = []; const send = Navigator.prototype.sendBeacon;
    Navigator.prototype.sendBeacon = function (url, data) { try { data?.text?.().then((t) => window.__beacons.push([String(url), t])); } catch (e) { window.__beacons.push([String(url), '']); } return send.apply(this, arguments); };"""
STATE = """(() => { const s = document.getElementById('lnf'); return {
    playing: s.hasAttribute('data-playing'), p: Number.parseFloat(s.querySelector('[data-play]').style.getPropertyValue('--p')) || 0,
    t: Number.parseFloat(s.querySelector('.lnf-tr').style.getPropertyValue('--lnf-t')) || 0,
    lit: s.querySelectorAll('.lnf-g[data-ring]').length, sung: s.querySelectorAll('.lnf-g[data-state=settled]').length,
    line: [...s.querySelectorAll('.lnf-line')].find((l) => !l.hidden)?.textContent.trim() ?? '',
    now: s.querySelectorAll('.lnf-line [data-now]').length,
    alone: [...s.querySelectorAll('[data-voice][data-solo]')].map((l) => l.dataset.voice),
    live: s.querySelector('[data-lnf-live]').textContent, time: s.querySelector('[data-time]').textContent,
    tail: s.hasAttribute('data-tail') }; })()"""
# A machine without the song's render (it lives on the media disk): the player says so and its own voices sing, as
# site_keyboard.py allows too. Where the render is there, the flow plays it.
RENDER = "/media/song-audio/"
WAITS = "[...document.querySelectorAll('[data-lnf-lanes] [data-voice][data-wait]')].map((l) => l.dataset.voice)"
NOW = "document.querySelector('[data-lnf-now]').textContent"
# The recorded voices, for a machine whose database has none: the song's own answer (/api/templates/<song>) gains a
# default voice for each part, and each voice's file is a tone made here, served in pieces (window.__voiceDelay ms
# apart, so a download can be watched; window.__voiceFail refuses them). The practice voice's worker is kept if it's
# ever made (js/synth-worker.js sings it: the page must never make it; the worker that softens breaths is another).
VOICES = """(() => {
    const SECONDS = 36.2, RATE = 8000, FRAMES = Math.round(SECONDS * RATE);
    const tones = { soprano: 523, alto: 392, tenor: 330, bass: 196 };
    window.__voiceDelay = /voiceslow/.test(location.search) ? 220 : 0; window.__voiceFail = /voicefail/.test(location.search);
    window.__workers = []; const W = window.Worker;
    window.Worker = class extends W { constructor(url, options) { if (String(url).includes('synth-worker')) window.__workers.push(String(url)); super(url, options); } };
    const wav = (hz) => { const b = new ArrayBuffer(44 + FRAMES * 2), v = new DataView(b); const text = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
        text(0, 'RIFF'); v.setUint32(4, 36 + FRAMES * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
        v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, FRAMES * 2, true);
        for (let i = 0; i < FRAMES; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * hz * i / RATE) * 6000), true); return new Uint8Array(b); };
    const fetched = window.fetch;
    window.fetch = async function (url, ...rest) {
        const name = String(url?.url ?? url);
        if (name.startsWith('https://voices.test/')) {
            if (window.__voiceFail) return new Response('', { status: 503 });
            const bytes = wav(tones[name.split('/').pop().replace('.wav', '')] ?? 440); let at = 0;
            const body = new ReadableStream({ async pull(controller) {
                if (window.__voiceDelay) await new Promise((r) => setTimeout(r, window.__voiceDelay));
                if (at >= bytes.length) return controller.close();
                controller.enqueue(bytes.slice(at, at + 40000)); at += 40000; } });
            return new Response(body, { status: 200, headers: { 'Content-Type': 'audio/wav', 'Content-Length': String(bytes.length) } });
        }
        const response = await fetched.call(this, url, ...rest);
        if (!name.endsWith('/api/templates/amazing-grace') || !response.ok) return response;
        const answer = await response.json();
        answer.data.voices = Object.keys(tones).map((key) => ({ id: `t-${key}`, partKey: key, sampleRate: RATE, frames: FRAMES, offsetFrames: 0, credit: null, default: true, url: `https://voices.test/${key}.wav` }));
        return new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
})();"""


def first_frame(f):
    # As the server sends it, before any script: the headline, the lanes, the gems, the first sung line.
    html = f.js("fetch(location.pathname).then((r) => r.text())")
    for piece in ('class="lnf-h1"', 'data-voice="soprano"', 'data-voice="bass"', 'class="lnf-g gem-note"', 'class="lnf-line"'):
        assert piece in html, f"the page as served has {piece}"
    assert html.count('class="lnf-g gem-note"') > 60, "every note of the song is a gem in the page"
    assert f.js("document.querySelectorAll('h1').length") == 1, "one h1"
    state = f.js(STATE)
    assert not state["playing"] and state["lit"] == 0, f"at rest nothing plays or is lit: {state}"
    # The recorded voices start coming in a quiet moment, before any press; the practice voice is never made.
    f.wait("performance.getEntriesByType('resource').some((r) => /\\/api\\/templates\\/amazing-grace/.test(r.name))", timeout=15, what="the recorded voices asked for ahead of a press")
    assert f.js("JSON.parse(document.querySelector('#lnf [data-song]').textContent).realOnly") is True, "the page asks for the recorded voices only"
    f.no_sideways("the first scene")
    # Its own document and its own small sheet: none of the site's kit.
    sheets = f.js("[...document.querySelectorAll('link[rel=stylesheet]')].map((l) => new URL(l.href).pathname).filter((p) => p !== '/css/fly-pitch.css')")  # Fly the Song's card brings its own sheet, where the game is open
    assert sheets == ["/site-css/home.css", "/site-css/look.css"], f"its own sheet, and Language and appearance's: {sheets}"
    scripts = f.js("performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname).filter((n) => n.endsWith('.js'))")
    assert "/js/public/cabinet.js" not in scripts, f"the old landing's game isn't loaded: {scripts}"
    assert f.js("performance.getEntriesByType('resource').some((r) => r.name.includes('/fonts/figtree-latin.woff2'))"), "the font is asked for at once"


GLASS = """(() => {
    const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const probe = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const rgb = (colour) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = colour; probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = (c) => { const [r, g, b] = rgb(c); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const gems = [...document.querySelectorAll('[data-lnf-lanes] .lnf-g')];
    const lanes = [...document.querySelectorAll('[data-lnf-lanes] [data-voice]')].map((lane) => {
        const gem = getComputedStyle(lane.querySelector('.lnf-g'));
        const c = gem.getPropertyValue('--c').trim(), ink = gem.getPropertyValue('--gem-ink').trim();
        const dark = gem.getPropertyValue('--gem-ink-dark').trim(), light = gem.getPropertyValue('--gem-ink-light').trim();
        return { voice: lane.dataset.voice, ink: Math.round(ratio(ink, c) * 100) / 100, best: rgb(ink).join() === rgb(ratio(dark, c) >= ratio(light, c) ? dark : light).join() };
    });
    const ring = document.querySelector('.lnf-g[data-ring]');
    return {
        lanes,
        fitted: gems.filter((g) => g.dataset.fit).length, gems: gems.length,
        inside: gems.filter((g) => g.dataset.fit === 'in').length,
        clipped: gems.filter((g) => g.dataset.fit === 'in' && g.querySelector('.gem-word').getBoundingClientRect().right > g.getBoundingClientRect().right + 0.5).length,
        ring: ring ? getComputedStyle(ring).boxShadow.split(/,(?![^(]*\\))/).length : 0,
        old: gems.some((g) => getComputedStyle(g).outlineStyle !== 'none' || getComputedStyle(g).filter !== 'none'),
    };
})()"""


def glass(f):
    """The gems are the app's (docs/glass-spec.md): ink by contrast at 4.5:1 or better, every gem's words placed by the
    fit (none clipped), the note sounding ringed, and none of the old outline or filter left."""
    f.wait("document.querySelectorAll('[data-lnf-lanes] .lnf-g[data-fit]').length === document.querySelectorAll('[data-lnf-lanes] .lnf-g').length", timeout=10, what="every gem's words placed")
    g = f.js(GLASS)
    for lane in g["lanes"]:
        assert lane["ink"] >= 4.5 and lane["best"], f"a gem's words are its ink by contrast, 4.5:1 or better: {lane}"
    assert g["inside"] > 20 and g["clipped"] == 0, f"words inside their gems, none clipped: {g}"
    assert g["ring"] >= 3, f"the note sounding has its gold ring, with paper between: {g}"
    assert not g["old"], f"no gem keeps the old outline or filter: {g}"


# Where the first screen's controls sit on the page: both Plays, Try the first lesson and the three ways in.
CONTROLS = "['.lnf-play', '.lnf-song-go', '.lnf-try', '.lnf-paths'].map((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top + scrollY), Math.round(b.width), Math.round(b.height)]; })"


def play_and_solo(f):
    # A press moves nothing (Hillel, 2026-11-24: "pressing Play ... makes the buttons move"): Play keeps its size whatever
    # it says, and nothing beside or under it shifts, while it loads or plays.
    before = f.js(CONTROLS)
    f.run("document.querySelector('[data-lnf-play]').click()")
    f.wait("document.getElementById('lnf').hasAttribute('data-playing')", timeout=40, what="the song playing")
    time.sleep(2.5)
    assert f.js(CONTROLS) == before, f"a press on Play moves nothing around it: {before} then {f.js(CONTROLS)}"
    a = f.js(STATE)
    assert a["p"] > 0 and a["t"] > 0 and a["lit"] >= 1, f"the song moves and gems light: {a}"
    assert a["now"] == 1 and a["line"], f"the sung line follows, one word at a time: {a}"
    assert "Amazing Grace" in a["live"], f"a screen reader is told it's playing: {a['live']!r}"
    # Both labels keep their place (Play's size never changes): the one shown is the one visible.
    assert f.js("[getComputedStyle(document.querySelector('.lnf-play-w > .lnf-i-stop')).visibility, getComputedStyle(document.querySelector('.lnf-play-w > .lnf-i-play')).visibility]") == ["visible", "hidden"], "the big button says Stop while it plays"
    assert f.js("getComputedStyle(document.querySelector('.lnf-disc .lnf-i-stop')).display") != "none", "the dock's disc shows the square"
    assert f.js("!!document.querySelector('.lnf [data-icon=pause], .lnf svg[class*=pause]')") is False, "never a pause"
    # The song builds: both passes in the time, the first lane alone at the start, the others waiting, and the stage says so.
    assert a["time"].endswith("/ 1:12") and f.js("document.querySelector('.lnf-play-w small').textContent").endswith("1:12"), f"the time is both passes: {a['time']}"
    assert f.js(WAITS) == ["alto", "tenor", "bass"], f"only the first lane is lit at the start: {f.js(WAITS)}"
    assert "soprano" in f.js(NOW).lower(), f"the stage says who sings: {f.js(NOW)!r}"
    # A waiting lane's notes are pale and wordless; the singing lane's are full paint (the painted home, 2026-12-24: flat, no gloss).
    paint = f.js("(() => { const g = (v) => { const n = document.querySelector(`[data-voice=${v}] .lnf-g:not([data-state=settled], [data-ring])`), cs = getComputedStyle(n), w = n.querySelector('.gem-word'); return [cs.backgroundColor, cs.boxShadow !== 'none', !w || getComputedStyle(w).display === 'none', getComputedStyle(n, '::before').display]; }; return [g('soprano'), g('bass')]; })()")
    assert paint[0][1] and not paint[1][1] and paint[1][2] and paint[0][0] != paint[1][0], f"a waiting lane's notes are pale, the singing lane's painted: {paint}"
    assert [p[3] for p in paint] == ["none", "none"], f"no note has a gloss: {paint}"
    glass(f)
    assert f.js("getComputedStyle(document.querySelector('[data-voice=bass] .lnf-mt i')).animationName") == "none", "a waiting lane's meter is still"

    # The alto alone, by its lane; then all four again, and the song never goes back.
    f.run("document.querySelector('[data-voice=alto] [data-hear-alone]').click()")
    f.wait("document.querySelector('[data-voice=alto]').hasAttribute('data-solo')", timeout=20, what="the alto alone")
    time.sleep(1.5)
    b = f.js(STATE)
    assert b["alone"] == ["alto"] and b["playing"] and b["p"] > a["p"], f"the alto alone, from the same spot: {b}"
    assert f.js("document.querySelector('[data-voice=alto] [data-hear-alone]').getAttribute('aria-pressed')") == "true", "the lane's button says it's pressed"
    assert f.js("getComputedStyle(document.querySelector('[data-voice=alto] .lnf-solo-on')).display") != "none", "the lane's Solo says Heard alone in words"
    assert "alto" in b["live"].lower(), f"a screen reader is told which voice: {b['live']!r}"
    assert f.js(WAITS) == [] and "alto" in f.js(NOW).lower(), f"a voice alone wins over the joins: {f.js(WAITS)}, {f.js(NOW)!r}"
    f.run("document.querySelector('[data-voice=alto] [data-hear-alone]').click()")
    f.wait("!document.querySelector('[data-voice][data-solo]')", timeout=20, what="all four again")
    time.sleep(1.2)
    c = f.js(STATE)
    assert c["playing"] and c["alone"] == [], f"all four again: {c}"
    if c["p"] * 72 < 16:
        assert "bass" in f.js(WAITS) and "tenor" in f.js(WAITS), f"the lanes still to join wait again: {f.js(WAITS)}"
    # The tenor alone by its lane (the dock has no voices), and back by the same lane.
    assert f.js("document.querySelectorAll('[data-lnf-voice], .lnf-dock [data-hear-alone]').length") == 0, "the dock has no voice buttons"
    if c["playing"]:
        f.run("document.querySelector('[data-voice=tenor] [data-hear-alone]').click()")
        f.wait("document.querySelector('[data-voice=tenor]').hasAttribute('data-solo')", timeout=20, what="the tenor alone, by its lane")
        assert f.js("document.querySelector('[data-voice=tenor] [data-hear-alone]').getAttribute('aria-pressed')") == "true", "the tenor's lane says it's alone"
        f.run("document.querySelector('[data-voice=tenor] [data-hear-alone]').click()")
        f.wait("!document.querySelector('[data-voice][data-solo]')", timeout=20, what="all four again, by the tenor's lane")
        time.sleep(0.8)
        c = f.js(STATE)
    # The voices apart sing the whole play (the render has no voice alone): all four again carries on from the same spot.
    assert c["p"] > b["p"], f"all four again, carrying on: {b['p']} then {c['p']}"
    assert not f.js("performance.getEntriesByType('resource').some((r) => /song-audio/.test(r.name))"), "the song's render is never fetched"
    return c


def strip(f):
    """Down the page the calm home shows paintings (Hillel's drawing, 2026-12-24) where strips of the song's lanes
    were. The song plays on with the small player, and stops from it."""
    f.run("window.scrollTo(0, document.getElementById('lnf-s5').getBoundingClientRect().top + scrollY)")
    time.sleep(0.8)
    assert f.js("[...document.querySelectorAll('.lnf-floor')].every((x) => x.getAttribute('aria-hidden') === 'true' && getComputedStyle(x).display === 'none')"), "no strip of lanes"
    f.wait("(() => { const i = document.querySelector('#lnf-s5 img'); return i && i.complete && i.naturalWidth > 0 && i.getAttribute('alt') === ''; })()", timeout=10, what="the free lessons' painting, a picture a screen reader skips")
    if not f.js(STATE)["playing"]:
        f.run("document.querySelector('[data-play]').click()")
        f.wait("document.getElementById('lnf').hasAttribute('data-playing')", timeout=40, what="the song playing, down the page")
    f.wait(DOCK, timeout=5, what="the small player over the painting")
    f.run("document.querySelector('[data-play]').click()")
    f.wait("!document.getElementById('lnf').hasAttribute('data-playing')", timeout=10, what="stopped, down the page")
    assert f.js(WAITS) == [] and f.js(NOW) == "", "stopped, every lane is lit and the stage says nothing"


def one_look(f):
    """The top line has light and dark and the language, and no switch between two looks."""
    assert f.js("!document.querySelector('[data-game-toggle], .s-look-game, .lnf-game')"), "a switch of the old look in the top line"
    f.run("document.cookie = 'sa_theme=' + encodeURIComponent(JSON.stringify({ skin: 'game', gameMode: 'dark', mode: 'light', at: Date.now() })) + '; path=/'; localStorage.removeItem('stackapella.appearance');")
    f.go("/", READY)
    assert f.js("document.documentElement.dataset.skin + ' ' + document.documentElement.dataset.theme") == "serious warm-light", "someone who had game mode on, in calm and in their own light"
    assert "Alegreya" in f.js("getComputedStyle(document.querySelector('.lnf-h1')).fontFamily"), "the page's own type"
    loaded = f.js("performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /landing-game|site-game|game-toggle|game-css|toggle\\.css|vt323|bungee|pixel/i.test(n))")
    assert not loaded, f"the arcade's files fetched: {loaded}"
    f.no_sideways("the home, after game mode")
    f.run("document.cookie = 'sa_theme=; path=/; max-age=0'; localStorage.removeItem('stackapella.appearance');")
    f.go("/", READY)


def recorded_only(base, size):
    """Only the recorded voices sing: a press waits for their download and shows how far it is, a second press cancels,
    a failure says so and the next press tries again, and the practice voice is never made."""
    root = "document.getElementById('lnf')"
    load = "document.querySelector('.lnf-play-w [data-lnf-load]').textContent"
    f = flow.Flow(base, size, "landing_voices", skin="serious")
    f.expected_errors.append("voices.test")
    f.expected_errors.append("The recorded voices could not load")
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": VOICES})
    try:
        # A slow download: the press says it's loading at once, in words, and the share grows on the button.
        f.go("/?voiceslow", READY)
        f.run("document.querySelector('[data-lnf-play]').click()")
        f.wait(f"{root}.hasAttribute('data-loading')", timeout=5, what="the press says it's loading")
        assert f.js("document.querySelector('[data-play]').getAttribute('aria-busy')") == "true", "the button is busy, for a screen reader"
        f.wait(f"{root}.dataset.load !== undefined && Number({root}.dataset.load) > 0", timeout=20, what="the download's share shows")
        first = f.js(f"[Number({root}.dataset.load), {load}, {root}.hasAttribute('data-playing'), Number.parseFloat({root}.style.getPropertyValue('--lnf-load'))]")
        assert "Loading the voices" in first[1] and f"{first[0]}%" in first[1], f"the words say how far: {first}"
        assert not first[2] and 0 < first[3] < 1, f"nothing sounds while it loads: {first}"
        assert "Loading the voices" in f.js("document.querySelector('[data-play-status]')?.textContent ?? ''"), "a screen reader hears it's loading"
        assert f.js("getComputedStyle(document.querySelector('.lnf-play .lnf-orb'), '::after').backgroundImage").startswith("conic-gradient"), "the ring fills with the share"
        # The words take the length's place: it keeps its room on a wide screen (Play never changes size), hidden.
        assert f.js("(() => { const m = getComputedStyle(document.querySelector('.lnf-meta')); return m.display === 'none' || m.visibility === 'hidden'; })()"), "the words take the place of the length"
        f.wait(f"Number({root}.dataset.load) > {first[0]}", timeout=20, what="the share grows")
        # It starts by itself the moment the voices are in, with nothing more pressed.
        f.wait(f"{root}.hasAttribute('data-playing')", timeout=60, what="the song starting once the voices are in")
        assert f.js(load) == "" and f.js(f"{root}.dataset.load") is None, "the loading words are gone once it plays"
        assert f.js("window.__workers") == [], f"the practice voice is never made: {f.js('window.__workers')}"
        assert f.js("performance.getEntriesByType('resource').some((r) => r.name.includes('/js/soften-breaths.js'))"), "the voices' breaths are ducked before they sing"
        # (The page clears its live line and writes it on the next frame, so a screen reader hears a repeat: waited for.)
        f.wait("document.querySelector('[data-lnf-live]').textContent.includes('Amazing Grace')", timeout=5, what="a screen reader hears it play")
        time.sleep(1.5)
        assert f.js(STATE)["p"] > 0, "and it moves"
        f.run("document.querySelector('[data-play]').click()")

        # A second press while it loads cancels: nothing plays, then or later.
        f.go("/?voiceslow&again", READY)
        f.run("document.querySelector('[data-lnf-play]').click()")
        f.wait(f"{root}.hasAttribute('data-loading')", timeout=5, what="loading again")
        f.run("document.querySelector('[data-lnf-play]').click()")
        f.wait(f"!{root}.hasAttribute('data-loading')", timeout=5, what="the second press cancels")
        time.sleep(6)
        assert not f.js(f"{root}.hasAttribute('data-playing')") and f.js(load) == "", "cancelled: nothing plays once the voices are in"

        # The voices can't be had: an honest message, never the practice voice; the next press tries again and plays.
        f.go("/?voicefail", READY)
        f.run("document.querySelector('[data-lnf-play]').click()")
        f.wait(f"{root}.hasAttribute('data-failed')", timeout=20, what="the failure said")
        assert "Couldn't load the voices" in f.js(load), f"in words under Play: {f.js(load)!r}"
        assert "Couldn't load the voices" in f.js("document.querySelector('[data-play]').getAttribute('aria-label')"), "and on the button, for a screen reader"
        assert not f.js(f"{root}.hasAttribute('data-playing')") and f.js("window.__workers") == [], "nothing sounds, and the practice voice isn't made"
        f.no_sideways("the failure")
        f.run("window.__voiceFail = false; document.querySelector('[data-lnf-play]').click()")
        f.wait(f"{root}.hasAttribute('data-playing')", timeout=40, what="the next press tries again and plays")
        assert not f.js(f"{root}.hasAttribute('data-failed')") and f.js(load) == "", "the message is gone"
        f.run("document.querySelector('[data-play]').click()")
    finally:
        f.close()


def chord(base, size):
    """Lesson 1's card sings one chord of the song (direction B): only the recorded voices, a press answers at once, the
    middle voice alone (the guides waiting), then the chord with both guides, said to a screen reader; it ends by
    itself; Stop stops it; and the song's Play stops it, never singing over it."""
    card = "document.querySelector('[data-chord-moment]')"
    rows = f"Object.fromEntries([...{card}.querySelectorAll('[data-chord-row]')].map((r) => [r.dataset.chordRow, r.hasAttribute('data-on') ? 'on' : r.hasAttribute('data-wait') ? 'wait' : '']))"
    said = f"{card}.querySelector('[role=status]').textContent"
    f = flow.Flow(base, size, "landing_chord", skin="serious")
    f.expected_errors.append(RENDER)
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": VOICES})
    try:
        f.go("/?voiceslow&chord", READY)
        f.run(f"{card}.scrollIntoView({{ block: 'center' }})")
        button = f.js("(() => { const b = document.querySelector('[data-chord-play]'); const r = b.getBoundingClientRect(); return { hidden: b.hidden, name: b.textContent.trim(), h: Math.round(r.height), w: Math.round(r.width) }; })()")
        assert not button["hidden"] and button["name"] == "Hear a chord from Amazing Grace" and button["h"] >= 44, f"the chord's button, named and big enough: {button}"
        f.run("document.querySelector('[data-chord-play]').click()")
        f.wait(f"{card}.hasAttribute('data-loading')", timeout=2, what="the press answers at once")
        assert "Loading the voices" in f.js(said) and f.js("document.querySelector('[data-chord-play]').getAttribute('aria-busy')") == "true", f"it says it's loading: {f.js(said)!r}"
        f.wait(f"{card}.hasAttribute('data-playing')", timeout=60, what="the chord playing once its voices are in")
        f.wait(f"Object.values({rows}).some(Boolean)", timeout=5, what="the rows lit")  # a frame after the card says it's playing
        alone = f.js(rows)
        assert alone == {"top": "wait", "you": "on", "low": "wait"}, f"the middle voice alone first, the guides waiting: {alone}"
        assert "middle" in f.js(said), f"a screen reader hears it: {f.js(said)!r}"
        stop = f.js("(() => { const b = document.querySelector('[data-chord-play]'); return { text: b.textContent.trim(), label: b.getAttribute('aria-label'), h: Math.round(b.getBoundingClientRect().height) }; })()")
        assert stop["text"] == "Stop" and stop["label"] is None and stop["h"] <= button["h"], f"the button says Stop, its name what it shows, no taller: {stop}"
        assert f.js("window.__workers") == [], "never the practice voice"
        assert not f.js("document.getElementById('lnf').hasAttribute('data-playing')"), "the song's player stays quiet"
        f.wait(f"{rows}.top === 'on' && {rows}.low === 'on' && {rows}.you === 'on'", timeout=8, what="the chord, all three")
        assert "chord" in f.js(said), f"a screen reader hears the chord: {f.js(said)!r}"
        f.shot("chord-playing")
        f.no_sideways("the chord playing")
        f.wait(f"!{card}.hasAttribute('data-playing')", timeout=8, what="the chord ending by itself")
        assert set(f.js(rows).values()) == {""}, f"the rows at rest again: {f.js(rows)}"
        assert f.js("document.querySelector('[data-chord-play]').textContent.trim()") == "Hear a chord from Amazing Grace", "its words back when it ends"
        # Again, from what's already here: at once; Stop stops it.
        f.run("document.querySelector('[data-chord-play]').click()")
        f.wait(f"{card}.hasAttribute('data-playing')", timeout=3, what="again, at once")
        f.run("document.querySelector('[data-chord-play]').click()")
        f.wait(f"!{card}.hasAttribute('data-playing')", timeout=2, what="Stop stopping it")
        # The song's Play while the chord sings: the chord stops, the song plays.
        f.run("document.querySelector('[data-chord-play]').click()")
        f.wait(f"{card}.hasAttribute('data-playing')", timeout=3, what="the chord once more")
        f.run("document.querySelector('[data-lnf-play]').click()")
        f.wait(f"!{card}.hasAttribute('data-playing')", timeout=3, what="the song's Play stopping the chord")
        f.wait("document.getElementById('lnf').hasAttribute('data-playing')", timeout=60, what="the song playing")
        # And the chord while the song plays: the song stops.
        f.run("document.querySelector('[data-chord-play]').click()")
        f.wait(f"{card}.hasAttribute('data-playing')", timeout=5, what="the chord over the song")
        f.wait("!document.getElementById('lnf').hasAttribute('data-playing')", timeout=3, what="the song stopping for the chord")
        f.run("document.querySelector('[data-chord-play]').click()")
    finally:
        f.close()


def over(f, what):
    """Nothing of `what` lies under the dock: its bottom is above the dock's top (the phone's dock starts at its pill)."""
    return f.js(f"""(() => {{ const el = document.querySelector({what!r}); const dock = document.querySelector('.lnf-dock');
        const top = innerWidth < 900 ? document.querySelector('.lnf-tp').getBoundingClientRect().top : dock.getBoundingClientRect().top;
        return Math.round(el.getBoundingClientRect().bottom - top); }})()""")


DOCK = "getComputedStyle(document.querySelector('.lnf-dock')).visibility === 'visible'"


def page(f, before):
    """The page scrolls like a page (Hillel, 2026-11-23): nothing pinned, the lanes go by with it, each step comes in with
    its picture, and the small player rises only while the song plays out of view."""
    # The credit under the lanes in full (Hillel, 2026-11-24): who sings, then who wrote it, each on its own line, never cut.
    cut = f.js("[...document.querySelectorAll('.lnf-cred > span')].filter((s) => s.scrollWidth > s.clientWidth + 1 || getComputedStyle(s.parentElement).textOverflow === 'ellipsis').map((s) => s.textContent)")
    assert cut == [], f"no credit is cut short: {cut}"
    assert f.js("['.lnf-stage', '.lnf-world', '.lnf-deck'].every((s) => !['sticky', 'fixed'].includes(getComputedStyle(document.querySelector(s)).position))"), "nothing is pinned"
    assert not f.js(DOCK), "the small player waits while the lanes are in view"
    # How harmony clicks (direction B): lesson 1's moment, then the rail, each coming in as it enters.
    for n, section in ((1, ".lnf-moment"), (3, ".lnf-then")):
        f.run(f"document.getElementById('lnf-s{n}').scrollIntoView({{ block: 'center' }})")
        f.wait(f"document.querySelector('{section}').hasAttribute('data-in')", timeout=5, what=f"{section} comes in as it enters")
        time.sleep(1.0)
        f.no_sideways(f"step {n}")
        assert f.js(f"[...document.querySelector('{section}').children].every((c) => getComputedStyle(c).opacity === '1')"), f"{section} shows whole"
        assert f.js("document.querySelector('.lnf-world').getBoundingClientRect().bottom < innerHeight / 2"), f"step {n}: the lanes went by with the page"
        assert not f.js("document.getElementById('lnf').hasAttribute('data-tail')"), f"step {n} is the story's"
    assert f.js("(() => { const c = document.querySelector('.lnf-chord'); return c.getAttribute('aria-hidden') === 'true' && !c.querySelector('a, button, [tabindex]'); })()"), "the chord's rows are a picture: hidden from a screen reader, no stops"
    assert f.js("document.querySelectorAll('.lnf-then li').length") == 3, "the rail's three steps"
    state = f.js(STATE)
    if state["playing"]:
        assert state["p"] > before["p"], f"scrolling never stops or rewinds the song: {before['p']} then {state['p']}"
        f.wait(DOCK, timeout=5, what="the small player rises while the song plays out of view")
    else:
        assert state["p"] == 0, f"the song ended by itself while the steps went by, never stopped part way: {state}"
    for scene in (5, 7, 8):
        f.run(f"window.scrollTo(0, document.getElementById('lnf-s{scene}').getBoundingClientRect().top + scrollY)")
        f.wait("document.getElementById('lnf').hasAttribute('data-tail')", timeout=10, what=f"section {scene}, past the story")
        f.no_sideways(f"section {scene}")
    strip(f)
    inside = f.js("[...document.querySelectorAll('.lnf-tail, .lnf-tail *, .lnf-stage, .lnf-stage *')].filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY)).map((el) => el.className)")
    assert inside == [], f"nothing scrolls inside itself: {inside}"
    places = f.js("[...document.querySelectorAll('.lnf-sc, .lnf-tail .lnf-cap, .lnf-faq, .lnf-plans, .lnf-slabs')].map((el) => getComputedStyle(el).position)")
    assert all(place in ("static", "relative") for place in places), f"the page's pieces are in its flow: {places}"
    # Hillel's redesign (2026-12-24): one column down the page, and each path's paper leans while its words stay level.
    edges = f.js("[...document.querySelectorAll('.lnf-slabs, .lnf-paths ul, .lnf-dirband, .lnf-plan, .lnf-asks > *')].filter((el) => innerWidth >= 1280 && el.offsetWidth > 1100).map((el) => { const r = el.getBoundingClientRect(); return [Math.round((r.left + r.right) / 2 - document.documentElement.clientWidth / 2), Math.round(r.width)]; })")
    assert all(abs(middle) <= 2 and width <= 1216 for middle, width in edges), f"every wide piece stands on the one column: {edges}"
    level = f.js("[...document.querySelectorAll('.lnf-path :is(b, span, small)')].map((el) => { for (let at = el; at && !at.matches('.lnf-paths'); at = at.parentElement) { const t = getComputedStyle(at).transform; if (t !== 'none' && Math.abs(new DOMMatrix(t).b) > 0.0001) return at.className || at.tagName; } return ''; })")
    assert level and not any(level), f"the paths' words are level: {level}"
    # The top line: smaller on the way down, whole again on the way up.
    f.run("window.scrollTo(0, document.documentElement.scrollHeight)")
    time.sleep(0.6)
    f.run("document.getElementById('lnf-s3').scrollIntoView({ block: 'start' })")
    time.sleep(0.6)
    assert f.js("document.querySelector('[data-lnf]').dataset.top") is None, "the top line is back on the way up"
    # Out of view the small player has the song: it rises with it, and the lanes back in view take it again.
    f.run("document.querySelector('[data-play]').click()")
    f.wait("document.getElementById('lnf').hasAttribute('data-playing')", timeout=40, what="playing, from down the page")
    f.wait(DOCK, timeout=5, what="the small player, while the lanes have gone by")
    f.run("window.scrollTo(0, document.documentElement.scrollHeight)")
    time.sleep(0.6)
    assert over(f, ".lnf-foot-wrap .s-foot-legal") <= 0, f"the footer's last line clears the small player ({over(f, '.lnf-foot-wrap .s-foot-legal')} px under it)"
    f.run("window.scrollTo(0, 0)")
    f.wait("!(" + DOCK + ")", timeout=5, what="the lanes in view: the small player goes")
    # Stop is a stop: the song is back at its start, and the page shows it.
    f.run("document.querySelector('[data-lnf-play]').click()")
    f.wait("!document.getElementById('lnf').hasAttribute('data-playing')", timeout=10, what="stopped")
    time.sleep(0.6)
    stopped = f.js(STATE)
    assert stopped["time"].startswith("0:00") and stopped["lit"] == 0 and stopped["t"] == 0, f"stopped, the song is back at its start: {stopped}"
    assert f.js("getComputedStyle(document.querySelector('.lnf-disc .lnf-i-play')).display") != "none", "the disc says Play again"


FIRST_PAINT = "new MutationObserver((_, o) => { if (document.body) { window.__firstPaint = [document.documentElement.dataset.theme, document.querySelector('meta[name=theme-color]')?.content]; o.disconnect(); } }).observe(document, { childList: true, subtree: true });"


def unchosen(f):
    """Nothing chosen yet, the calm skin follows the device from the first paint, here and on a song page (Hillel,
    2026-11-17: "Auto everywhere, calm"): light on a light phone or laptop, dark on a dark one, the browser bar's colour too
    (the home's is its own stage's ground, dark and light; a song page's the site's)."""
    first = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FIRST_PAINT})["identifier"]
    for device, home, song in (("light", ["warm-light", "#f8f1e3"], ["warm-light", "#faf5ee"]), ("dark", ["graphite-dark", "#11163a"], ["graphite-dark", "#151617"])):  # calm dark is Graphite until chosen (Hillel, 2026-11-23)
        f.scheme(device)
        for path, want in (("/", home), ("/songs/amazing-grace", song)):
            f.go(path, "document.readyState !== 'loading'")
            assert f.js("JSON.parse(localStorage.getItem('stackapella.appearance') || '{}').mode ?? null") is None, "no light or dark chosen"
            assert f.js("window.__firstPaint") == want, f"{path} on a {device} device: {f.js('window.__firstPaint')}, not {want}"
    f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": first})
    f.scheme(os.environ.get("FLOW_SCHEME", "dark"))


SKY = """(() => { const name = (p) => (/icons.home.(sunrise|afternoon|sunset|evening)(-phone)?[.]avif/.exec(p) || [])[0]?.split('/').pop();
    const paint = getComputedStyle(document.querySelector('.lnf-sky')).backgroundImage, ink = getComputedStyle(document.querySelector('.lnf-lede')).color.match(/[0-9]+/g).map(Number);
    return { hour: document.documentElement.dataset.hour, shown: name(paint), fetched: [...new Set(performance.getEntriesByType('resource').map((r) => name(r.name)).filter(Boolean))],
        words: ink[0] > 128 ? 'light' : 'dark', bar: document.querySelector('meta[name=theme-color]').content, asked: document.cookie.includes('hour') || Object.keys(localStorage).some((k) => k.includes('hour')) }; })()"""

LAST = "[...document.querySelectorAll('.pp-shore [data-late]')].map((e) => /home.([a-z]+)[.]/.exec(e.srcset || e.src)[1])"


def hours(f):
    """The first painting is the visitor's own hour (Hillel, 2026-12-24): only that one is fetched, the words over it are its own, nothing about
    the hour is kept; the dark theme is always the night, and ?hour= shows another. Without the script, a light page is the morning's sunrise."""
    f.run("document.cookie = 'sa_theme=; path=/; max-age=0'; localStorage.removeItem('stackapella.appearance');")  # nothing chosen: the look is the device's
    try:
        for scheme, hour, painting in (("light", 4, "evening"), ("light", 5, "sunrise"), ("light", 10, "sunrise"), ("light", 11, "afternoon"), ("light", 16, "afternoon"),
                                       ("light", 17, "sunset"), ("light", 20, "sunset"), ("light", 21, "evening"), ("light", 0, "evening"), ("dark", 9, "evening"), ("dark", 18, "evening")):
            f.scheme(scheme).hour(hour).go("/", READY)
            sky, want = f.js(SKY), f"{painting}{'-phone' if f.size == 'phone' else ''}.avif"
            assert sky["shown"] == want and set(sky["fetched"]) <= {want}, f"{hour} o'clock, {scheme}: {want} and no other painting: {sky}"
            assert sky["words"] == ("light" if painting == "evening" else "dark"), f"{hour} o'clock, {scheme}: the words are that sky's own: {sky}"
            assert sky["bar"] == ("#11163a" if painting == "evening" else "#f8f1e3"), f"{hour} o'clock, {scheme}: the browser bar goes on from the painting: {sky}"
            assert not sky["asked"], f"the hour is kept nowhere: {sky}"
            f.no_sideways(f"{hour} o'clock, {scheme}")
        # At night in the light theme the paper starts under the painting, and the bar is paper once someone scrolls.
        f.scheme("light").hour(23).go("/", READY)
        assert f.js("getComputedStyle(document.querySelector('.lnf')).backgroundColor") == "rgb(248, 241, 227)", "the page under the night is paper"
        assert f.js(LAST) == ['late', 'late'], f"the page that begins in the village at night ends elsewhere: {f.js(LAST)}"
        f.run("scrollTo(0, 400)")
        f.wait("document.querySelector('meta[name=theme-color]').content === '#f8f1e3' && getComputedStyle(document.querySelector('.lnf-nav a')).color === 'rgb(58, 43, 40)'", timeout=5, what="the bar on paper once scrolled")
        f.run("scrollTo(0, 0)")
        f.wait("document.querySelector('meta[name=theme-color]').content === '#11163a'", timeout=5, what="the night's bar at the top again")
        f.hour(None).go("/?hour=18", READY)
        assert f.js(SKY)["hour"] == "sunset", "?hour=18 shows the sunset"
        assert f.js(LAST) == ['night', 'night'], f"a day's page ends over the village: {f.js(LAST)}"
        f.run("document.documentElement.removeAttribute('data-hour')")
        assert f.js(SKY)["shown"].startswith("sunrise"), "a light page without the script is the morning"
    finally:
        f.scheme(os.environ.get("FLOW_SCHEME", "dark")).hour(9)


def theme(f):
    """Light and dark by the top line's Language and appearance, the site's own stored choice."""
    was = f.js("document.documentElement.dataset.theme")
    ground = f.js("getComputedStyle(document.querySelector('.lnf')).backgroundColor")
    pill = f.js("(() => { const r = document.querySelector('.lnf-top .s-look-btn').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), r.left >= 0 && r.right <= innerWidth]; })()")
    assert pill[0] >= 44 and pill[1] >= 44 and pill[2], f"the pill is big enough to press, inside the top line: {pill}"
    f.run(FLIP)
    f.wait(f"document.documentElement.dataset.theme !== {was!r}", timeout=5, what="the other look")
    now = f.js("document.documentElement.dataset.theme")
    assert was.endswith("-light") != now.endswith("-light"), f"the switch changes light and dark: {was} then {now}"
    assert f.js("getComputedStyle(document.querySelector('.lnf')).backgroundColor") != ground, "the page's ground follows"
    f.run(FLIP)
    f.wait(f"document.documentElement.dataset.theme === {was!r}", timeout=5, what="the first look again")


def keyboard(f):
    f.go("/?keys", READY)
    # The blueprint's one way in first (Try the first lesson), then Play.
    first = f.js("[...document.querySelector('main').querySelectorAll('a[href], button, summary, [tabindex=\"0\"]')].filter((el) => el.offsetParent).slice(0, 2).map((el) => el.hasAttribute('data-funnel-start') ? 'try' : el.hasAttribute('data-lnf-play') ? 'play' : el.outerHTML.slice(0, 60))")
    assert first == ["try", "play"], f"Try the first lesson, then Play, are the first controls in the page's main part: {first}"
    f.run("[...document.querySelectorAll('[data-lnf-play]')].find((el) => el.offsetParent).focus()")
    f.press("Enter")
    f.wait("document.getElementById('lnf').hasAttribute('data-playing')", timeout=40, what="Enter on Play plays")
    # The lanes are one stop: only one is in the tab order, and the arrows move between them.
    assert f.js("document.querySelectorAll('[data-lnf-lanes] [data-hear-alone][tabindex=\"0\"]').length") == 1, "the lanes are one tab stop"
    f.run("document.querySelector('[data-voice=soprano] [data-hear-alone]').focus()")
    f.press("ArrowDown")
    assert f.js("document.activeElement.closest('[data-voice]')?.dataset.voice") == "alto", "the down arrow moves to the alto"
    f.press(" ")
    f.wait("document.querySelector('[data-voice=alto]').hasAttribute('data-solo')", timeout=20, what="Space hears the alto alone")
    f.press("ArrowUp")
    assert f.js("document.activeElement.closest('[data-voice]')?.dataset.voice") == "soprano", "the up arrow moves back"
    ring = f.js("(() => { const cs = getComputedStyle(document.activeElement); return cs.outlineStyle !== 'none' && Number.parseFloat(cs.outlineWidth) >= 2; })()")
    assert ring, "the focused lane shows its focus"
    f.press("ArrowUp")
    assert f.js("document.activeElement.closest('[data-voice]')?.dataset.voice") == "bass", "up from the first voice goes round to the last"
    # Focus on the chord's button brings it into view (the page scrolls to it, as any page does), with its ring.
    f.run("document.querySelector('[data-chord-play]').focus()")
    f.wait("(() => { const r = document.querySelector('[data-chord-play]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()", timeout=5, what="the chord's button in view")
    ring = f.js("(() => { const cs = getComputedStyle(document.activeElement); return cs.outlineStyle !== 'none' && Number.parseFloat(cs.outlineWidth) >= 2; })()")
    assert ring, "the chord's button shows its focus"
    # The dock's controls are real buttons with names, each at least 40 px across and 44 px tall.
    sizes = f.js("[...document.querySelectorAll('.lnf-dock button, .lnf-dock a')].map((el) => { const r = el.getBoundingClientRect(); return [el.getAttribute('aria-label') || el.textContent.trim(), Math.round(r.width), Math.round(r.height)]; })")
    assert len(sizes) == 2 and all(name and w >= 44 and h >= 44 for name, w, h in sizes), f"the dock's two controls (Play, Start singing), named and big enough: {sizes}"
    f.run("document.querySelector('[data-play]').click()")


def home(f):
    """It's the site's home: its address for search, the site's footer, the funnel's Start links, the landing's counts."""
    f.go("/?home", READY)
    assert f.js("document.querySelector('link[rel=canonical]')?.getAttribute('href') ?? ''").endswith("/"), "its canonical address is the site's root"
    assert f.js("document.querySelectorAll('script[type=\"application/ld+json\"]').length") >= 1, "its structured data"
    assert "Stackapella" in f.js("document.title") and f.js("!!document.querySelector('meta[property=\"og:image\"]')"), "its title and its link card"
    foot = f.js("[...document.querySelectorAll('.lnf-foot-wrap footer a')].map((a) => [a.textContent.trim() || a.getAttribute('aria-label'), Math.round(a.getBoundingClientRect().height)])")
    assert len(foot) >= 20 and all(name for name, _ in foot), f"the site's footer, with its links: {len(foot)}"
    assert f.js("getComputedStyle(document.querySelector('.lnf-foot-wrap .s-foot-cols')).display") == "grid", "the footer is dressed by the page's sheet"
    # Worn on Christmas Eve and Christmas Day by the visitor's own calendar (js/public/season.js), hidden the rest of the year.
    hat = f.js("(async () => { const hat = document.querySelector('.lnf-logo .s-hat'); return [(await import('/js/public/season.js')).hatDay(), !!hat && !hat.hasAttribute('hidden') && getComputedStyle(hat).display !== 'none', !!hat]; })()")
    assert hat[2] and hat[0] == hat[1], f"the mark's hat is on at Christmas only: [a hat day, worn, there] {hat}"
    # The Start links are the funnel's: each says it was a Start press.
    starts = f.js("[...document.querySelectorAll('[data-funnel-start]')].map((a) => a.getAttribute('href'))")
    assert len(starts) == 5 and all("1-comfortable" in href and "from=start" in href for href in starts), f"the Start links are marked: {starts}"
    # Its counts are the landing's: the visit with its source's place, and its section, once a person is there.
    f.run("document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); document.body.click();")
    time.sleep(1.5)
    beacons = f.js("window.__beacons")
    counts = " ".join(body for url, body in beacons if url.endswith("/api/counts"))
    assert '"site_visit"' in counts and '"sv_home"' in counts, f"the landing's own counts are sent: {beacons}"
    assert "sv_next" not in counts, f"no candidate's count: {counts}"
    assert any(url.endswith("/api/live/beat") for url, _ in beacons), f"Admin > Live's heartbeat: {beacons}"
    # The candidates' old addresses lead here.
    for gone in ("/next-final", "/next-claude", "/next-grok", "/next-gemini", "/next-chatgpt"):
        landed = f.js(f"fetch('{gone}').then((r) => [r.redirected, new URL(r.url).pathname])")
        assert landed == [True, "/"], f"{gone} leads home: {landed}"
    assert f.js("fetch('/es/next-final').then((r) => new URL(r.url).pathname)") == "/es", "the Spanish one to the Spanish home"
    # A mudeo arrival and an outreach partner's visitor get their line, and the top line sits under it.
    f.go("/?ref=mudeo", READY)
    assert f.js("!!document.querySelector('[data-lnf-note]') && !!document.getElementById('mudeo')"), "a mudeo arrival sees the line and the letter"
    under = f.js("(() => { const note = document.querySelector('[data-lnf-note]').getBoundingClientRect(); return document.querySelector('.lnf-top').getBoundingClientRect().top - note.bottom; })()")
    assert -1 <= under <= 1, f"the top line sits under the line above the page: {under}"
    f.no_sideways("a mudeo arrival")
    assert f.js("[...document.querySelectorAll('[data-funnel-start]')].every((a) => a.getAttribute('href').includes('ref=mudeo'))"), "its links carry where it came from"


def spanish(f):
    f.go("/es", READY)
    assert f.js("document.documentElement.lang") == "es", "the Spanish page says its language"
    assert "armonía" in f.js("document.querySelector('h1').textContent").lower(), "the headline is in Spanish"
    end = f.js("Math.max(...[...document.querySelectorAll('.lnf-play-w > *')].filter((el) => el.offsetParent && getComputedStyle(el).visibility !== 'hidden').map((el) => el.getBoundingClientRect().right)) - innerWidth")
    assert end <= -16, f"Play's longer Spanish words end inside the page's edge: {end}"
    assert f.js("document.querySelector('link[rel=canonical]')?.getAttribute('href') ?? ''").endswith("/es"), "the Spanish page's own address"
    for scene in (0, 1, 2, 3, 4):
        f.run(f"document.getElementById('lnf-s{scene}').scrollIntoView({{ block: 'center' }})")
        time.sleep(0.4)
        f.no_sideways(f"the Spanish scene {scene}")
    for scene in (5, 7, 8):
        f.run(f"window.scrollTo(0, document.getElementById('lnf-s{scene}').getBoundingClientRect().top + scrollY)")
        time.sleep(0.3)
        f.no_sideways(f"the Spanish scene {scene}")
    assert f.js("document.querySelector('[data-chord-play]').textContent.trim()") == "Oír un acorde de Amazing Grace", "the chord's button is in Spanish"


def still(base, size):
    """Reduced motion: nothing pinned, every scene in the page, and the song plays with its gems lit in place."""
    f = flow.Flow(base, size, "landing_still", skin="serious")
    f.expected_errors.append(RENDER)
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": VOICES})
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        f.go("/?still", READY)
        assert f.js("getComputedStyle(document.querySelector('.lnf-stage')).position") != "sticky", "nothing is pinned"
        shown = f.js("[...document.querySelectorAll('[data-s]')].every((s) => getComputedStyle(s).opacity === '1' && s.getBoundingClientRect().height > 40)")
        assert shown, "every scene shows, in the page's flow"
        tops = f.js("[...document.querySelectorAll('[data-s]')].map((s) => Math.round(s.getBoundingClientRect().top + scrollY))")
        # In order down the page; the step cards (1 to 3) share a row on a wide screen (Hillel's 2026-11-24 design).
        assert tops == sorted(tops), f"the scenes come one after another: {tops}"
        f.no_sideways("the still page")
        f.run("document.querySelector('[data-lnf-play]').click()")
        f.wait("document.getElementById('lnf').hasAttribute('data-playing')", timeout=40, what="the song playing, still")
        time.sleep(2.5)
        state = f.js(STATE)
        assert state["lit"] >= 1 and state["now"] == 1, f"gems and words light in place: {state}"
        moved = f.js("getComputedStyle(document.querySelector('.lnf-tr')).translate")
        assert moved in ("none", "0px", "0px 0px"), f"the lanes stand still on the first line: {moved}"
        # The joins, still: the lanes switch state at once, and the strips down the page stay pictures.
        assert "bass" in f.js(WAITS), f"a lane still to join waits, with reduced motion too: {f.js(WAITS)}"
        assert f.js("getComputedStyle(document.querySelector('[data-voice=bass]')).transitionDuration.split(',').every((d) => parseFloat(d) === 0)"), "a lane changes state with no animation"
        assert f.js("document.querySelectorAll('.lnf-floor[data-live], .lnf-floor b').length") == 0, "the strips stay still"
        f.run("document.querySelector('[data-voice=tenor] [data-hear-alone]').click()")
        f.wait("document.querySelector('[data-voice=tenor]').hasAttribute('data-solo')", timeout=20, what="a lane alone, still")
        f.run("document.querySelector('[data-play]').click()")
    finally:
        f.close()


# Play pressed by the page itself at a moment no clock could hit, the same every time: as the button comes into the page (before any
# of the page's scripts), or as the player is up and the page's own script, with the big buttons' handlers, isn't.
EARLY = """(() => { const how = new URLSearchParams(location.search).get('early'); let done = false;
    const press = () => document.querySelector('[data-lnf-play]').click();
    new MutationObserver((_, watch) => {
        const root = document.getElementById('lnf');
        if (done || !(how === 'between' ? root?.hasAttribute('data-ready') : document.querySelector('[data-lnf-play]'))) return;
        done = true; watch.disconnect();
        window.__early = { player: root.hasAttribute('data-ready'), page: root.hasAttribute('data-lnf-ready') };
        press(); window.__early.loading = root.hasAttribute('data-loading');
        if (how === 'twice') press();
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ready'] });
})()"""


def early(base, size):
    """The first press of Play is never lost, however early (2026-12-25), and a second one still takes it back."""
    f = flow.Flow(base, size, "landing_early", skin="serious")
    f.expected_errors.append(RENDER)
    for source in (VOICES, EARLY):
        f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": source})
    try:
        for how, player in (("first", False), ("between", True)):
            f.go(f"/?early={how}", READY)
            at = f.js("window.__early")
            assert at["player"] is player and not at["page"], f"pressed when meant, {how}: {at}"
            assert at["loading"], f"the press is answered at once, {how}"
            f.wait("document.getElementById('lnf').hasAttribute('data-playing')", timeout=40, what=f"the song playing from an early press, {how}")
            assert f.js("[...document.querySelectorAll('[data-lnf-play][data-label-stop], [data-play]')].every((b) => b.getAttribute('aria-label') === b.dataset.labelStop)"), f"every Play says Stop, {how}"
            f.run("document.querySelector('[data-lnf-play]').click()")
            f.wait("!document.getElementById('lnf').hasAttribute('data-playing')", timeout=5, what=f"the next press stops it, {how}")
        f.go("/?early=twice", READY)
        time.sleep(3)
        assert f.js("window.__early.loading && !document.getElementById('lnf').matches('[data-loading], [data-playing], [data-played], [data-failed]')"), "two early presses: nothing plays"
    finally:
        f.close()


def main():
    failures = []
    for size in ("desktop", "phone"):
        f = flow.Flow(SITE, size, "landing_page", skin="serious")
        f.expected_errors.append(RENDER)
        f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": WATCH})
        f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": VOICES})
        try:
            unchosen(f)
            f.go("/", READY)
            first_frame(f)
            page(f, play_and_solo(f))
            theme(f)
            hours(f)
            one_look(f)
            keyboard(f)
            home(f)
            spanish(f)
        except AssertionError as error:
            failures.append(f"{size}: {error}")
        finally:
            try:
                f.close()
            except AssertionError as error:
                failures.append(str(error))
        try:
            still(SITE, size)
        except AssertionError as error:
            failures.append(f"{size}, still: {error}")
        try:
            early(SITE, size)
        except AssertionError as error:
            failures.append(f"{size}, an early press: {error}")
        try:
            recorded_only(SITE, size)
        except AssertionError as error:
            failures.append(f"{size}, recorded voices: {error}")
        try:
            chord(SITE, size)
        except AssertionError as error:
            failures.append(f"{size}, the chord: {error}")
    print("FAIL landing_page\n     " + "\n     ".join(failures) if failures else "ok   landing_page")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
