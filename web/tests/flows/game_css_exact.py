"""Game mode's own sheet (docs/css-split-plan.md, step 3; tool/app_css.py game_source) changes nothing anyone sees: each
of css/app.css and css/site.css less its game skin's rules, with css/app-game.css or css/site-game.css right after it in
game mode, looks exactly as the whole sheet did. On every public page site_css_exact visits and on the app's screens,
in both skins, at a phone's and a desktop's width, each element's computed style and box with the served sheets is
compared with the same page given the whole build (built here from css/input.css, as tool/tailwind.sh built it before
step 3) in the served sheet's place. Not one element may differ. And serious mode never fetches a game sheet, while game
mode links its own right after the page's sheet, before the first paint.

    python3 -I tests/flows/game_css_exact.py http://127.0.0.1:8000 http://127.0.0.1:8441   # the site, then the mock app
"""
import re
import subprocess
import os
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from course_css_exact import PROPS  # noqa: E402
from flow import Flow, once_more_if_chrome_dies  # noqa: E402
from site_css_exact import EXTRA, SITE_SHEET  # noqa: E402
from site_integration import PAGES  # noqa: E402

WEB = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WEB / "tool"))
import app_css  # noqa: E402

APP_SCREENS = ["/", "/settings", "/learn", "/learn/1-comfortable", "/plus", "/groups", "/voice", "/storage", "/create", "/t/amazing-grace",
               "/workout", "/styleguide/game", "{studio}", "{studio}/sing"]
LOOKS = (("serious", ("warm", "light")), ("game", ("stage", "dark")), ("game", ("warm", "light")))
# course_css_exact's snapshot, over the whole page (the app's header and dialogs too), not just main.
SNAP = """(() => { for (const a of document.getAnimations()) a.cancel();
    if (!document.getElementById('cv-all')) document.head.append(Object.assign(document.createElement('style'), { id: 'cv-all', textContent: '*{content-visibility:visible!important}' }));
    document.body.getBoundingClientRect();
    return [...document.querySelectorAll('body *:not(script):not(style)')].map((e) => { const c = getComputedStyle(e);
    const r = e.getBoundingClientRect(); const box = [r.left, r.top + scrollY, r.width, r.height].map((n) => Math.round(n)).join(',');
    return [e.tagName + '.' + [...e.classList].join('.'), PROPS.map((p) => c.getPropertyValue(p)).join('|') + '|' + box]; }); })()""".replace("PROPS", repr(PROPS))


def build_whole():
    """css/.app-whole.css and css/.site-whole.css: app.css and site.css as tailwind.sh built them before step 3. And the
    served pair as one sheet, css/.app-split.css and css/.site-split.css (app.css then app-game.css): the same cascade as
    the two links one after the other, since the game sheet has no @layer, @import or @charset of its own, so each side
    is one sheet swapped for another (the landing's cabinet sizes its canvas from the layout it saw last, so a swap of
    two sheets one by one would leave it a few pixels apart for no difference in any rule)."""
    for name in ("app", "site"):
        game = (WEB / f"css/{name}-game.css").read_text(encoding="utf-8")
        if re.search(r"@(layer|import|charset)\b", game):
            raise SystemExit(f"game css: css/{name}-game.css has an @layer, @import or @charset, so it can't be read as one with css/{name}.css")
        (WEB / f"css/.{name}-split.css").write_text((WEB / f"css/{name}.css").read_text(encoding="utf-8") + "\n" + game, encoding="utf-8")
    version = re.search(r"^VERSION=(\S+)", (WEB / "tool/tailwind.sh").read_text(), re.M).group(1)
    text = (WEB / "css/input.css").read_text(encoding="utf-8")
    for name, source in (("app", app_css.app_source(text)), ("site", app_css.site_source(text))):
        src = WEB / f"css/.{name}-whole-input.css"
        src.write_text(source, encoding="utf-8")
        try:
            subprocess.run([str(WEB / f"bin/tailwindcss-{version}"), "-i", str(src), "-o", str(WEB / f"css/.{name}-whole.css"), "--minify"], check=True, capture_output=True)
        finally:
            src.unlink()


def swap(base, whole):
    """The page's sheet and its game sheet out, the whole build in the page sheet's place, and its fonts in before anything is
    measured (a face the swapped sheet names again could measure on its fallback: one page in a run, at random)."""
    return f"""const old = [...document.querySelectorAll('link[rel=stylesheet]')].find((l) => (l.getAttribute('href') ?? '').split('?')[0] === {base!r});
    await new Promise((done) => {{ const l = Object.assign(document.createElement('link'), {{ rel: 'stylesheet', href: {whole!r} }}); l.onload = done; l.onerror = done; old.after(l); }});
    old.remove(); document.querySelector('link[data-game-css]')?.remove();
    document.body.offsetWidth; await document.fonts.ready;"""  # a layout, so the faces the new sheet names are asked for, then loaded


def family_split(site, base, families):
    """css/.<family>-split.css: the family's served pair as one sheet (its sheet, then its game sheet), as build_whole writes
    css/.site-split.css, so compare() swaps it in exactly as it does the whole site.css's pair."""
    name = base.split("/")[-1][:-4]
    if name in families:
        return
    sheet, game = (urllib.request.urlopen(site + path, timeout=60).read().decode("utf-8") for path in (base, base.replace(".css", "-game.css")))
    if re.search(r"@(layer|import|charset)\b", game):
        raise SystemExit(f"game css: {base}'s game sheet has an @layer, @import or @charset, so it can't be read as one with it")
    (WEB / f"css/.{name}-split.css").write_text(sheet + "\n" + game, encoding="utf-8")
    families.add(name)


# What the page fetched and linked: the game sheets it asked for (any way), and the order of its stylesheet links.
FETCHED = "performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname).filter((p) => /-game\\.css$/.test(p))"
LINKS = "[...document.querySelectorAll('link[rel=stylesheet]')].map((l) => new URL(l.href).pathname + (l.dataset.gameCss !== undefined ? '#game' : ''))"


# A song part page's player loads its song when it's seen, and its time then reads "0:00 / 3:12" for "0:00": loaded between
# the two snapshots, that text (and the head's wrap around it) read as a difference in the sheets (2026-12-11, the bass's
# page at 390 and God Rest Ye's soprano at 1440). Seen and loaded first, or hidden as a song it can't play hides it.
PLAYER_SETTLED = "(() => { const t = document.querySelector('[data-part-player] [data-ui=part-time]'); return !t || t.hidden || t.textContent.includes('/'); })()"


def settle_part_player(f):
    if not f.js("!!document.querySelector('[data-part-player]')"):
        return
    f.run("document.querySelector('[data-part-player]').scrollIntoView({ block: 'center' })")
    f.wait(PLAYER_SETTLED, timeout=30, what="the part player's song loaded")
    f.run("scrollTo(0, 0)")
    time.sleep(0.3)


def compare(f, path, base, whole, skin, width, failed):
    links = f.js(LINKS)
    fetched = f.js(FETCHED)
    if skin == "serious":
        if fetched and path != "/styleguide/game":  # the one page that shows the game skin whatever the skin is
            failed.append(f"serious {width} {path}: fetched {fetched}")
    else:
        mine = base.replace(".css", "-game.css")
        at = links.index(base) if base in links else -1
        if at < 0 or at + 1 >= len(links) or links[at + 1] != mine + "#game":
            failed.append(f"game {width} {path}: the game sheet isn't right after {base}: {links}")
    # With its game sheet (game mode, or the game styleguide in either): the served pair as one sheet (build_whole); without
    # (serious): the served sheet alone, swapped for itself.
    paired = f.js("!!document.querySelector('link[data-game-css]')")
    mine = "/css/." + base.split("/")[-1].replace(".css", "-split.css") if paired else base + "?again=1"
    f.run(swap(base, mine))
    time.sleep(0.4)
    own = f.js(SNAP)
    f.run(swap(mine.split("?")[0], whole))
    time.sleep(0.4)
    full = f.js(SNAP)
    if len(own) != len(full):
        failed.append(f"{skin} {width} {path}: {len(own)} elements with the split sheets, {len(full)} with the whole")
    for (tag, a), (_, b) in zip(own, full):
        if a != b:
            changed = [f"{([*PROPS, 'box'])[i]} {x} (whole: {y})" for i, (x, y) in enumerate(zip(a.split("|"), b.split("|"))) if x != y]
            failed.append(f"{skin} {width} {path} {tag[:60]}: {', '.join(changed[:3])}")


# Motion off on both sides of the comparison: the device prefers reduced motion, and every CSS animation and transition
# settles at once, from the first paint. An animation mid-way (a course page's held-breath bar, its vibrato line) caught at
# a different moment on each side read as a difference that isn't one (2026-11-23).
STILL = """(() => { const s = document.createElement('style'); s.dataset.stillForCheck = '';
    s.textContent = '*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; transition-duration: 0s !important; transition-delay: 0s !important; }';
    document.documentElement.appendChild(s); })();"""


def still(f):
    # setEmulatedMedia replaces the list: the scheme the Flow set (FLOW_SCHEME, dark by default) goes in again.
    scheme = {"name": "prefers-color-scheme", "value": os.environ.get("FLOW_SCHEME", "dark")}
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [scheme, {"name": "prefers-reduced-motion", "value": "reduce"}]})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": STILL})


def look(f, skin, colour, mode):
    f.run(f"window.stackapellaTheme.choose({{ colour: '{colour}', mode: '{mode}', skin: '{skin}' }})")
    time.sleep(0.3)


def main():
    site, app = sys.argv[1].rstrip("/"), sys.argv[2].rstrip("/")
    build_whole()
    failed, checked, families, whole_pages = [], 0, set(), set()
    try:
        for skin, (colour, mode) in LOOKS:
            for size, width in (("phone", 390), ("desktop", 1440)):
                # The public pages, then the app's screens: each on its own Chrome, kept to itself until it ends, so
                # a Chrome that dies under a busy machine is tried once more from the start (flow.once_more_if_chrome_dies).
                def site_pages():
                    mine, seen, whole = [], 0, set()
                    f = Flow(site, size, "game-css", skin)
                    try:
                        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 1, "mobile": width < 768})
                        still(f)
                        f.go("/", "document.querySelector('body')")
                        look(f, skin, colour, mode)
                        for path in dict.fromkeys(PAGES + EXTRA):
                            f.go(path, "document.querySelector('body')")  # loaded in this look from the first paint
                            time.sleep(1.5)
                            settle_part_player(f)
                            base = f.js(SITE_SHEET)
                            if not base:
                                continue  # a page without the site's sheet (an embed has its own)
                            if base != "/css/site.css":
                                family_split(site, base, families)  # shared: its split files are removed at the end either way
                            else:
                                whole.add(path)
                            compare(f, path, base, "/css/.site-whole.css", skin, width, mine)
                            seen += 1
                    finally:
                        f.chrome.close()
                    return mine, seen, whole

                def app_screens():
                    mine, seen = [], 0
                    f = Flow(app, size, "game-css", skin)
                    try:
                        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 1, "mobile": width < 768})
                        still(f)
                        f.go("/?api=mock&as=admin", "document.querySelector('#app header')")
                        look(f, skin, colour, mode)
                        studio = f.js("(async () => { const { startFromTemplate } = await import('/js/stores/projects.js'); const { loadTemplate } = await import('/js/templates.js'); return (await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 })).id; })()")
                        for screen in APP_SCREENS:
                            path = screen.format(studio=f"/p/{studio}")
                            f.go(path, "document.querySelector('#app header, #app h1, #app main')")
                            time.sleep(1.5)
                            compare(f, path, "/css/app.css", "/css/.app-whole.css", skin, width, mine)
                            seen += 1
                    finally:
                        f.chrome.close()
                    return mine, seen

                mine, seen, whole = once_more_if_chrome_dies(f"game css: the site's pages ({skin}, {width})", site_pages)
                failed += mine
                checked += seen
                whole_pages |= whole
                mine, seen = once_more_if_chrome_dies(f"game css: the app's screens ({skin}, {width})", app_screens)
                failed += mine
                checked += seen
    finally:
        for name in ("app", "site"):
            (WEB / f"css/.{name}-whole.css").unlink(missing_ok=True)
            (WEB / f"css/.{name}-split.css").unlink(missing_ok=True)
        for name in families:
            (WEB / f"css/.{name}-split.css").unlink(missing_ok=True)
    if failed:
        print(f"game css: with the split sheets these differ from the whole build, or the sheets are linked wrong ({len(failed)} in all):")
        pages = {}
        for line in failed:
            key = " ".join(line.split(" ")[:3]).rstrip(":")
            pages[key] = pages.get(key, 0) + 1
        print("By page: " + "; ".join(f"{k} ({n})" for k, n in pages.items()))
        print("\n".join(failed[:40]))
        raise SystemExit(1)
    print(f"game css: {checked} page views (the site's and the app's), serious and game in dark and light, 390 and 1440: every element as with the whole build; serious fetched no game sheet, game linked its own right after the page's; family sheets: {', '.join(sorted(families)) or 'none'}; the whole site.css on: {', '.join(sorted(whole_pages)) or 'no page'}")


if __name__ == "__main__":
    main()
