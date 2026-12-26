"""Nothing runs off the side (Hillel's report: the home's right column cut off): every main screen, at
widths from 320 to 1920, with a long name, Plus and a course under way, has no sideways scroll and no
element past the right edge (bands that scroll sideways on purpose aside).
Its page header (components/page.js) never overlaps: the title, the back button and the page's action stay apart, and the
title's words stay in its box ("Choir groups" ran into Start a group at 360 in game mode until the action dropped under it).
Every screen's bar is on the site's grid (Hillel, 2026-11-10: "can we make the app and admin header and page width match the
marketing site"; docs/design-rules.md, "One grid"): Back sits where the site's logo does, 16 px in on a phone; from 900 px
its paper starts where the logo's does, 8 px outside the 1200 px row, centred in the 84 px bar (60 on a phone). Home's logo is logo_match's. The studio, Sing and a
lesson have bars as wide as the window: their Back may sit further out, toward the window's edge, never further in than
the site's logo (Hillel, 2026-11-10: "The logo can be further to the sides but shouldn't be further in").
It opens 132 pages, and on a busy Mac Chrome now and then cancels a page's own requests to the app's worker, a dozen in
the same millisecond with every file whole in its cache (1 load in 356, 2026-12-26): the app can't start and says
"Stackapella couldn't load", with Reload (js/boot-watch.js). This presses it, as a person would, and says so; Reload not
bringing the app, or more than OFTEN in a run, fails.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

WIDTHS = [320, 360, 390, 640, 768, 896, 1024, 1100, 1233, 1280, 1440, 1920]
OVER = """JSON.stringify((() => {
    const edge = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll('body *')].filter((e) => {
        const box = e.getBoundingClientRect();
        return box.width && box.right > edge + 1 && !e.closest('[class*=overflow-x-auto], [class*=overflow-hidden]') && getComputedStyle(e).position !== 'fixed';
    });
    return { scroll: document.documentElement.scrollWidth - edge, wide: wide.slice(0, 4).map((e) => e.tagName + '.' + String(e.className).slice(0, 60)) };
})())"""
LONG = "const { account } = await import('/js/stores/account.js'); if (account.me) account.me = { ...account.me, name: 'Hillel Coren-Montgomery', plan: 'plus' }; const { learning } = await import('/js/stores/learning.js'); learning.progress.startedAt = Date.now(); learning.progress.xp = { ...learning.progress.xp, total: 40123456 };"


HEADER = """(() => {
  const h = document.querySelector('[data-ui=page-header]');
  if (!h) return [];
  const bad = [];
  const kids = [...h.children].filter((k) => k.getClientRects().length);
  const rects = kids.map((k) => k.getBoundingClientRect());
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j];
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(kids[i].tagName + ' overlaps ' + kids[j].tagName);
  }
  const title = h.querySelector('h1');
  if (title && title.scrollWidth > title.clientWidth + 1) bad.push('the title runs past its box (' + title.scrollWidth + ' > ' + title.clientWidth + ')');
  return bad;
})()"""


# Where the bar's first control sits against the site's grid (css/input.css app-wrap, app-bar): its left edge on the
# row's inset, and, when the bar is one row, centred in the bar's height. `outward`: a workspace's, which may sit further
# out than the inset, never further in.
GRID = """((outward) => {
  const vw = document.getElementById('app').getBoundingClientRect().width; // the width laid out (a scrollbar's gutter aside)
  const wide = window.innerWidth >= 900; // the media query's width
  const bar = document.querySelector('#app header');
  const first = bar && [...bar.querySelectorAll('a, button')].find((e) => e.getClientRects().length);
  if (!first) return 'no bar or no control in it';
  const inset = Math.max(0, (vw - 1248) / 2) + (wide ? 24 - 8 : 16); // from 900 px Back's paper starts where the logo's does, 8 px outside the row
  const height = wide ? 84 : 60;
  const b = first.getBoundingClientRect(), h = bar.getBoundingClientRect();
  const bad = [];
  const mark = inset + (wide ? 8 : 0); // the logo's mark itself
  if (outward) return b.left > mark + 1 ? `its first control at ${Math.round(b.left)} px, further in than the site's logo at ${mark}` : '';
  if (Math.abs(b.left - inset) > 1) bad.push(`its first control at ${Math.round(b.left)} px, the grid's ${inset}`);
  if (Math.round(h.height) <= height + 1 && Math.abs(b.top - h.top - (height - b.height) / 2) > 1) bad.push(`its first control ${Math.round(b.top - h.top)} px down a ${Math.round(h.height)} px bar`);
  return bad.join('; ');
})"""
# The studio's title keeps real room from 640 px: from 768 px its buttons once squeezed it to 10 px (app_audit,
# 2026-11-12); the song's name and its line under it get 12rem at least, the buttons taking a row of their own before that.
STUDIO_TITLE = """(() => { const input = document.querySelector('#song-name'); if (!input) return null;
    const w = (el) => Math.round(el.getBoundingClientRect().width); const info = input.nextElementSibling;
    return w(input) < 180 || w(info) < 180 ? `the title ${w(input)} px, its line ${w(info)} px` : null; })()"""
BOOT_FAILED = "document.querySelector('[data-boot-failed]')"
# A screen's place is there before its bar: measured then, on a busy Mac, the studio had "no bar" and had it a second later (2026-12-26).
BAR_DRAWN = "[...document.querySelectorAll('#app header')].some((bar) => [...bar.querySelectorAll('a, button')].some((e) => e.getClientRects().length))"
OFTEN = 3
WORKSPACES = ("/p/", "/learn/")  # the studio, Sing and a lesson: their bars the window's width, Back never further in than the site's logo


def open_page(f, path, reloaded):
    """Opens `path`; the app's "couldn't load" screen has its Reload pressed, once, and the page is added to `reloaded`."""
    bar = "document.querySelector('#app header, #app h1, #app main')"
    f.go(path, f"{bar} || {BOOT_FAILED}")
    if not f.js(f"!!{BOOT_FAILED}"):
        return
    reloaded.append(path)
    print(f"     the app didn't start at {path}; its own Reload pressed ({len(reloaded)} this run)", flush=True)
    assert len(reloaded) <= OFTEN, f"the app didn't start {len(reloaded)} times in a run: {reloaded}"
    f.expected_errors.append("404 (Not Found) " + f.base + "/api/counts")  # boot-watch's count, which the mock has no answer for
    f.run(f"{BOOT_FAILED}.querySelector('button').click()")
    f.wait(f"window.stackapellaStarted && {bar}", timeout=30, what=f"the app after its Reload at {path}")


def journey(f):
    f.go("/?api=mock&as=admin", "document.querySelector('#app header')")
    studio = f.js("(async () => { const { startFromTemplate } = await import('/js/stores/projects.js'); const { loadTemplate } = await import('/js/templates.js'); return (await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 })).id; })()")
    screens = ["/", "/settings", "/learn", "/learn/1-match", "/plus", "/groups", "/voice", "/storage", "/create", f"/p/{studio}", f"/p/{studio}/sing"]
    problems, reloaded = [], []
    for path in screens:
        for width in WIDTHS:
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 1, "mobile": width < 768})
            open_page(f, path, reloaded)
            f.wait(BAR_DRAWN, timeout=20, what=f"a bar with a control in it at {path}, {width}px")
            f.run(LONG)
            time.sleep(0.6)
            found = json.loads(f.js(OVER))
            if found["scroll"] > 0 or found["wide"]:
                problems.append(f"{path} at {width}px: {found}")
            if path == f"/p/{studio}" and width >= 640:  # a phone's title shares its row with Sing and More, as it always has
                f.wait("document.querySelector('#song-name')", what="the studio's title")
                squeezed = f.js(STUDIO_TITLE)
                if squeezed:
                    problems.append(f"{path} at {width}px, the studio's title squeezed: {squeezed}")
            for clash in f.js(HEADER):
                problems.append(f"{path} at {width}px, its header: {clash}")
            if path != "/":
                off = f.js(f"{GRID}({'true' if path.startswith(WORKSPACES) else 'false'})")
                if off:
                    problems.append(f"{path} at {width}px, off the site's grid: {off}")
    f.run(f"(await import('/js/stores/projects.js')).deleteProject({json.dumps(studio)})")
    assert not problems, "runs off the side:\n" + "\n".join(problems)


if __name__ == "__main__":
    run("widths", journey, sizes=("desktop",))
