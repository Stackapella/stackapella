"""The app's screens as people really have them: every switch as it stands on the live site (js/api-mock.js, "As production";
the file web/tool/production_switches.py keeps true), for a guest, a member and Plus, on a phone and a computer. On 2026-12-26 a
switch on in production and off in the mock had hidden a guest's broken top bar from every picture and flow (docs/decisions.md).

On each of the eighteen drawn screens, and the ones the switches open beside them: nothing runs off the side; the top bar's
controls are on the screen, clear of each other, on one line each, and round where they're round; nothing is left loading;
words over a painting can be read; and nothing of ours in the console. A screen that asks a guest for an account still has all that.

    bash tool/flows.sh as_production                                  # the check
    OUT=~/Code/shots-review/as-production bash tool/flows.sh as_production   # and each screen whole, light and dark
    WHO=signedOut ONLY=home,plus                                      # some of them
"""
import base64
import io
import json
import os
import re
import site
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import help_shots as shots  # noqa: E402
from flow import SIZES, run  # noqa: E402
from lesson_complete import lesson_end  # noqa: E402
from widths import BOOT_FAILED  # noqa: E402

WHO = [w for w in os.environ.get("WHO", "signedOut,member,plus").split(",") if w]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
OUT = Path(os.environ["OUT"]).expanduser() if os.environ.get("OUT") else None

# The top bar, whatever screen it's on.
BAR = """(() => { const bar = document.querySelector('#app header'); if (!bar) return ''; const wrong = [];
  const all = [...bar.querySelectorAll('a, button, summary')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('details:not([open]) > :not(summary)') && !e.parentElement.closest('a, button'))
    .map((e) => ({ e, r: e.getBoundingClientRect(), says: (e.getAttribute('aria-label') || e.innerText).trim().slice(0, 40) })).filter(({ r }) => r.width > 1);
  for (const [i, { e, r, says }] of all.entries()) {
    if (r.left < -1 || r.right > innerWidth + 1) wrong.push(`${says}: off the screen`);
    for (const other of all.slice(i + 1)) if (r.left < other.r.right - 1 && other.r.left < r.right - 1 && r.top < other.r.bottom - 1 && other.r.top < r.bottom - 1) wrong.push(`${says}: over ${other.says}`);
    const cs = getComputedStyle(e), lines = new Set([...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).flatMap((n) => { const range = document.createRange(); range.selectNodeContents(n); return [...range.getClientRects()].map((b) => Math.round(b.top)); }));
    if (lines.size > 1) wrong.push(`${says}: on ${lines.size} lines`);
    const icon = e.children.length === 1 && e.firstElementChild.tagName === 'svg' && !e.innerText.trim();
    if (icon && parseFloat(cs.borderRadius) >= r.height / 2 - 1 && Math.abs(r.width - r.height) > 6) wrong.push(`${says}: ${Math.round(r.width)} by ${Math.round(r.height)}, not round`);
  }
  return wrong.join('; '); })()"""


# A sung lesson's stars are its own: right under its ring, nothing over them.
STARS = """[...document.querySelectorAll('[data-lesson-stars]')].filter((s) => s.children.length && s.getClientRects().length).filter((s) => { const r = s.getBoundingClientRect(), ring = s.parentElement.querySelector('button').getBoundingClientRect();
  return Math.abs((r.left + r.right) / 2 - (ring.left + ring.right) / 2) > 3 || r.top < ring.bottom - 1 || [...document.querySelectorAll('[data-path-lesson] > button')].some((b) => { const o = b.getBoundingClientRect(); return o.left < r.right - 1 && r.left < o.right - 1 && o.top < r.bottom - 1 && r.top < o.bottom - 1; }); }).length"""


# Words that stand on the screen's painting itself, with no paper or button of their own under them, numbered.
ON_PAINTING = """(() => { const band = document.querySelector('.pa-band'); if (!band) return 0; const b = band.getBoundingClientRect(); let n = 0;
  for (const e of document.querySelectorAll('#app :is(h1, h2, h3, p, a, span, button, label)')) {
    if (band.contains(e) || ![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 6 || r.top > b.bottom - 8 || r.right < 0 || r.left > innerWidth || r.left < -1) continue;
    let own = false; for (let a = e; a && !a.contains(band) && !own; a = a.parentElement) { const cs = getComputedStyle(a); own = cs.borderImageSource !== 'none' || cs.backgroundImage !== 'none' || !/(, 0\\)|transparent|\\/ 0\\))$/.test(cs.backgroundColor); }
    if (!own) e.dataset.onPainting = n++; }
  return n; })()"""


def on_painting(f):
    """The words that don't stand out from the painting right behind them, in light and dark: measured on the picture itself with
    the words taken away (docs/design-rules.md: 4.5 to 1, 3 to 1 for large words)."""
    if site.getusersitepackages() not in sys.path:
        sys.path.append(site.getusersitepackages())  # Pillow, where pip put it for this user alone: python3 -I leaves that out
    from PIL import Image

    def light(c):
        parts = [v / 255 / 12.92 if v / 255 <= 0.03928 else ((v / 255 + 0.055) / 1.055) ** 2.4 for v in c]
        return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]

    wrong = []
    for mode, colour in (("light", "warm"), ("dark", "graphite")):
        shots.theme(f, mode, colour)
        f.wait(f"document.documentElement.dataset.theme.endsWith('{mode}')", what=mode)
        time.sleep(0.6)
        f.run("scrollTo(0, 0); document.querySelectorAll('[data-on-painting]').forEach((e) => delete e.dataset.onPainting)")
        for n in range(f.js(ON_PAINTING)):
            selector = f'[data-on-painting="{n}"]'
            # The words' own lines, not their box, and the letters' own height: a line's box reaches over the sheet under it.
            box = f.js(f"""(() => {{ const e = document.querySelector({json.dumps(selector)}); if (!e || !e.getClientRects().length) return null; const own = [...e.childNodes].filter((c) => c.nodeType === 3 && c.textContent.trim()); const range = document.createRange(); range.setStartBefore(own[0]); range.setEndAfter(own.at(-1)); const r = range.getBoundingClientRect();
                const c = document.createElement('canvas').getContext('2d', {{ willReadFrequently: true }}); c.fillStyle = getComputedStyle(e).color; c.fillRect(0, 0, 1, 1); const [red, green, blue] = c.getImageData(0, 0, 1, 1).data;
                e.dataset.was = e.getAttribute('style') ?? ''; e.style.webkitTextFillColor = 'transparent'; e.style.textShadow = 'none'; e.style.textDecorationColor = 'transparent'; const trim = r.height * 0.14; return {{ x: r.left, y: r.top + scrollY + trim, width: r.width, height: r.height - 2 * trim, ink: [red, green, blue], says: e.textContent.trim().slice(0, 40), large: parseFloat(getComputedStyle(e).fontSize) >= 24 }}; }})()""")
            if not box:
                continue
            time.sleep(0.1)
            clip = {**{k: box[k] for k in ("x", "y", "width", "height")}, "scale": 1}
            behind = Image.open(io.BytesIO(base64.b64decode(f.chrome.send("Page.captureScreenshot", {"format": "png", "clip": clip})["data"]))).convert("RGB")
            f.run(f"const e = document.querySelector({json.dumps(selector)}); if (e) {{ e.setAttribute('style', e.dataset.was); delete e.dataset.was; }}")
            ink = light(box["ink"])
            ratios = sorted((max(ink, light(c)) + 0.05) / (min(ink, light(c)) + 0.05) for c in behind.getdata())
            worst = ratios[len(ratios) // 20]  # all but its worst twentieth: a star behind a letter hides nothing
            if worst < (3 if box["large"] else 4.5):
                wrong.append(f"“{box['says']}” {worst:.1f} to 1 in {mode}")
    shots.theme(f, "dark", "graphite")
    return "; ".join(wrong)


def dropped(f, line):
    """Whether `line` is Chrome dropping one of the app's files on a crowded Mac (tests/flows/widths.py): the very file it names is
    there when asked for again, and the app mended itself (every screen is looked at after). A file that's missing isn't forgiven."""
    address = re.search(r"Failed to fetch dynamically imported module: (http\S+?\.js)", line)
    if not address:
        return False
    try:
        with urllib.request.urlopen(address[1], timeout=20) as answer:
            there = answer.status == 200
    except OSError:
        return False
    if there:
        print(f"     dropped once, and there: {address[1].split('/js/')[-1]}")
        f.expected_errors.append(address[1])
    return there


def go(f, who, path, ready, settle=1.2):
    f.go(f"{path}{'&' if '?' in path else '?'}api=mock&scenario=&as={who}", f"{ready} || {BOOT_FAILED}")
    if f.js(f"!!{BOOT_FAILED}"):  # Chrome dropped the app's files on a crowded Mac (tests/flows/widths.py): its own Reload, as a person would
        print(f"     the app didn't start at {path}; its own Reload pressed", flush=True)
        f.expected_errors.append("404 (Not Found) " + f.base + "/api/counts")
        f.run(f"{BOOT_FAILED}.querySelector('button').click()")
        f.wait(f"window.stackapellaStarted && {ready}", timeout=30, what=f"the app after its Reload at {path}")
    time.sleep(settle)
    f.run("document.activeElement?.blur()")


def whole(f, name):
    """The screen from its top to its end, light and dark."""
    width, height, mobile = SIZES[f.size]
    size = {"width": width, "deviceScaleFactor": 1.5 if mobile else 1, "mobile": mobile}
    for mode, colour in (("light", "warm"), ("dark", "graphite")):
        shots.theme(f, mode, colour)
        f.wait(f"document.documentElement.dataset.theme.endsWith('{mode}')", what=mode)
        f.run("""if (!document.querySelector('#whole')) document.head.append(Object.assign(document.createElement('style'), { id: 'whole', textContent: '::-webkit-scrollbar{display:none!important}' }));
            await document.fonts.ready;""")
        long = min(4200, max(height, f.js("document.documentElement.scrollHeight")))
        f.chrome.send("Emulation.setDeviceMetricsOverride", {**size, "height": long})
        f.run("document.querySelectorAll('img[loading=lazy]').forEach((i) => (i.loading = 'eager')); await Promise.race([Promise.all([...document.images].map((i) => i.decode().catch(() => null))), new Promise((r) => setTimeout(r, 4000))]);")
        time.sleep(0.8)
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / f"{name}-{f.size}-{mode}.png").write_bytes(base64.b64decode(f.chrome.send("Page.captureScreenshot", {"format": "png"})["data"]))
        f.chrome.send("Emulation.setDeviceMetricsOverride", {**size, "height": height})
    shots.theme(f, "dark", "graphite")


def journey(f):
    f.as_production(choir="")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    assert f.js("(await (await import('/js/stores/account.js')).loadAuthConfig()).feedback2") is True, "not as production"
    f.run("localStorage.setItem('stackapella.asks', JSON.stringify({ stopped: ['install'] })); localStorage.setItem('stackapella.directsChoir', '1');")
    f.mic_checked()
    wrong = []

    def look(who, name):
        try:
            f.no_sideways(f"{name}, {who}")
        except AssertionError as error:
            wrong.append(str(error))
        wrapped = f.js("""[...document.querySelectorAll('header.app-bar h1, header.app-bar [data-header-compact]')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5).map((e) => e.innerText)""")
        if wrapped and name in ("groups", "course"):
            wrong.append(f"[{f.size}] {name}, {who}: its title takes two lines: {wrapped}")
        bar = f.js(BAR)
        if bar:
            wrong.append(f"[{f.size}] {name}, {who}, its top bar: {bar}")
        stars = f.js(STARS)
        if stars:
            wrong.append(f"[{f.size}] {name}, {who}: {stars} lessons' stars aren't under their own rings")
        faint = on_painting(f)
        if faint:
            wrong.append(f"[{f.size}] {name}, {who}: words lost in the painting: {faint}")
        # Something still "loading" by now never comes: a guest's Home kept a director's empty sheet (2026-12-26).
        try:
            f.wait("![...document.querySelectorAll('[data-loading]')].some((e) => e.getClientRects().length)", timeout=8, what="everything loaded")
        except (AssertionError, TimeoutError):
            wrong.append(f"[{f.size}] {name}, {who}: still loading, " + str(f.js("[...document.querySelectorAll('[data-loading]')].filter((e) => e.getClientRects().length).map((e) => Object.keys(e.dataset).join(' ')).join('; ')")))
        if OUT:
            whole(f, f"{name}-{who}")
        print(f"     {name}, {who}", flush=True)

    for who in WHO:
        guest = who == "signedOut"
        begun = {"1-match": {"stars": 3}, "1-comfortable": {"stars": 3}, "1-high-low": {"stars": 2}}

        def fresh():
            shots.progress(f, {}, 0, 0, ", home: null, range: null")

        def home_first():
            """The first visit: nothing started, so the welcome's own painting goes far down the page."""
            shots.clear_projects(f)
            shots.progress(f, {}, 0, 0, ", startedAt: null, home: null, range: null")
            go(f, who, "/", "document.querySelector('[data-pa-first] [data-lead-sheet]')", 2)

        def under_way():
            shots.progress(f, begun, 240, 3, ", home: 57, range: { low: 55, high: 76 }, startedAt: Date.now() - 30 * 86400000")

        def home():
            shots.clear_projects(f)
            fresh()
            go(f, who, "/", "document.querySelector('[data-lead-sheet], [data-plan-grid]')")

        def home_under_way():
            shots.clear_projects(f)
            under_way()
            shots.new_song(f)
            go(f, who, "/", "document.querySelector('[data-plan-grid], [data-lead-sheet]')", 2)

        def studio():
            shots.clear_projects(f)
            song = shots.new_song(f)
            go(f, who, f"/p/{song}", "document.querySelectorAll('canvas').length > 1")
            shots.sung_takes(f, ["soprano", "alto"])
            shots.guides_ready(f)
            time.sleep(1)
            f.run("scrollTo(0, 0)")
            return song

        def export():
            studio()
            if f.size != "desktop":
                f.run("document.querySelector('header details').open = true")
            f.click_t("studio.export")
            f.wait("document.querySelector('[data-export]')", what="the export window")
            time.sleep(0.8)

        def sing():
            song = studio()
            go(f, who, f"/p/{song}/sing", "document.querySelector('h1')")

        def create():
            go(f, who, "/", "document.querySelector('[data-new-song]')")
            f.run("document.querySelector('[data-new-song]').click()")
            f.click_t("home.new.make")
            f.run("document.querySelector('[data-make-option]').click()")  # Sing it, the first way in
            f.wait("document.querySelector('[data-create-tempo]')", what="Make a song's tempo")
            time.sleep(1)

        def note():
            fresh()
            go(f, who, "/learn/1-comfortable", "document.querySelector('main h1')")

        def lesson():
            fresh()
            go(f, who, "/learn/1-match", "document.querySelector('main h1, [data-ui=screen] h1')")

        def course():
            under_way()
            go(f, who, "/learn", "document.querySelector('[data-course-map]')")

        def warmup():
            under_way()
            go(f, who, "/workout", "document.querySelector('h1')")

        def group(plans):
            """A director's own group: `plans`, with Keep your choir going, once on each device from the day after the trial's
            rehearsal (choir-plan.js offerDue); then the page itself, as every time after."""
            f.run("Object.keys(localStorage).filter((k) => k.startsWith('stackapella.planOffer.')).forEach((k) => localStorage.removeItem(k))")
            go(f, who, "/groups/Gp4rQs", "document.querySelector('#app h1, #app main h2, [data-account-wall]')", 1.8)
            if not plans:
                go(f, who, "/groups/Gp4rQs", "document.querySelector('#app h1, #app main h2, [data-account-wall]')", 1.8)
                assert not f.js("!!document.querySelector('[role=dialog]')"), "a sheet over the group's page a second time"

        def page(path, ready="document.querySelector('#app h1, #app main h2, [data-account-wall]')"):
            return lambda: go(f, who, path, ready, 1.8)

        screens = {
            "home-first": home_first, "home": home, "home-under-way": home_under_way, "note": note, "course": course, "lesson": lesson,
            "lesson-end": lambda: lesson_end(f, None, 0 if guest else 1, 0 if guest else -1, percent=96, stars=3, who=who),
            "part": page("/t/amazing-grace"), "sing": sing, "studio": studio, "export": export, "voice": page("/voice"), "warm-up": warmup,
            "choir": page("/t/silent-night/choir"), "create": create, "group-plan": lambda: group(True), "group": lambda: group(False), "plus": page("/plus"), "settings": page("/settings"),
            # And what the switches open beside them.
            "contact": page("/contact?from=/settings&moment=settings"), "groups": page("/groups"), "test": page("/voice/test"),
            "requests": page("/requests"), "voices": page("/voices"), "storage": page("/storage"),
        }
        if guest:
            del screens["group-plan"]  # a director's alone
            screens["sign-in"] = page("/signin")
        for name, open_it in screens.items():
            if ONLY and name not in ONLY:
                continue
            try:
                open_it()
            except (AssertionError, TimeoutError) as error:
                wrong.append(f"[{f.size}] {name}, {who}, didn't open: {str(error)[:200]} ({f.js('location.pathname')})")
                f.shot(f"{name}-{who}-not-open")
                continue
            look(who, name)
    shots.clear_projects(f)
    said = [w for w in f.chrome.warnings if "favicon" not in w and "preloaded" not in w and not dropped(f, w)]
    for error in list(f.chrome.errors):
        dropped(f, error)
    assert not wrong and not said, "as production:\n" + "\n".join(wrong + [f"console: {w[:200]}" for w in said[:6]])


if __name__ == "__main__":
    run("as_production", journey)
