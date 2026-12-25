"""css/site.css scanned only from what the public pages load (docs/css-split-plan.md, step 2; tool/app_css.py public_js),
and each page family's sheet cut from it (step 4, /site-css/<family>.css), looks exactly as the build scanned from all of web/: on every public page site_integration visits, a song's part pages, the
reference pages and the tool embeds, in light and dark, at a phone's and a desktop's width, each element's computed style and
box with the served site.css is compared with the same page given the full build instead. Not one element may differ.
The home page is left out, in every form (/ and /?ref=...): it has its own sheets.
Needs the server's pages and the full build somewhere the server serves it:

    python3 -I tests/flows/site_css_exact.py http://127.0.0.1:8000 /css/.site-full.css
"""
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from course_css_exact import PROPS, SNAP  # noqa: E402
from flow import Flow  # noqa: E402
from site_integration import PAGES  # noqa: E402

EXTRA = ["/songs/amazing-grace/soprano", "/songs/amazing-grace/bass", "/intervals", "/intervals/perfect-fifth", "/chords/major", "/voice-types/alto",
         "/courses/vibrato/smaller-waves", "/tools/drone/embed", "/tools/pitch-pipe/embed", "/for/organizations"]


# Never the home, whatever its query: its own two sheets aren't cut from site.css (App\Support\Site\HomeCss).
PATHS = [path for path in dict.fromkeys(PAGES + EXTRA) if path.split("?")[0] != "/"]


# The public page's own sheet: its family's (docs/css-split-plan.md, step 4: /site-css/<family>.css, site.css less what the
# family can't use), or the whole site.css when it shows a class its family's manifest lacks.
# Never the home's own two sheets (/site-css/home.css and toggle.css, App\Support\Site\HomeCss): those aren't cut from site.css.
SITE_SHEET = "[...document.querySelectorAll('link[rel=stylesheet]')].map((l) => new URL(l.href).pathname).find((p) => p === '/css/site.css' || /^\\/site-css\\/(?!(?:home|toggle)\\.css)[a-z]+\\.css$/.test(p)) ?? null"


def swap(base, full):
    # In the served sheet's own place, so it cascades exactly where the served one did.
    return f"""const old = [...document.querySelectorAll('link[rel=stylesheet]')].find((l) => (l.getAttribute('href') ?? '').split('?')[0] === {base!r});
    await new Promise((done) => {{ const l = Object.assign(document.createElement('link'), {{ rel: 'stylesheet', href: {full!r} }}); l.onload = done; l.onerror = done; old.after(l); }});
    old.remove();"""


def main():
    site, full = sys.argv[1].rstrip("/"), sys.argv[2]
    failed, differs, checked, skipped, sheets = [], Counter(), 0, set(), set()
    for colour, mode in (("warm", "light"), ("graphite", "dark")):
        for size, width in (("phone", 390), ("desktop", 1440)):
            f = Flow(site, size, "site-css")
            try:
                f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 1, "mobile": width < 768})
                for path in PATHS:
                    f.go(path, "document.querySelector('body')")
                    time.sleep(1.5)
                    f.run(f"window.stackapellaTheme?.choose({{ colour: '{colour}', mode: '{mode}' }})")
                    time.sleep(1)
                    base = f.js(f"document.querySelector('main') ? {SITE_SHEET} : null")
                    if not base:
                        skipped.add(path)  # a page without the site's sheet (an embed has its own): nothing to compare
                        continue
                    sheets.add(base)
                    # Both snapshots after one swap each (the served sheet for itself, then the full build): a page that
                    # sizes itself from its layout (the landing's cabinet canvas) re-measures on any swap, CSS or not.
                    f.run(swap(base, base + "?again=1"))
                    time.sleep(0.4)
                    own = f.js(SNAP)
                    f.run(swap(base, full))
                    time.sleep(0.4)
                    whole = f.js(SNAP)
                    checked += 1
                    for (tag, a), (_, b) in zip(own, whole):
                        if a != b:
                            changed = [f"{([*PROPS, 'box'])[i]} {x} (full: {y})" for i, (x, y) in enumerate(zip(a.split("|"), b.split("|"))) if x != y]
                            differs[path] += 1
                            failed.append(f"{mode} {width} {path} {tag[:60]}: {', '.join(changed[:3])}")
            finally:
                f.chrome.close()
    if failed:
        print("site css: the served site.css styles these differently from the full build:")
        print("\n".join(f"{count:6} {path}" for path, count in differs.most_common()))
        print(f"the first {min(40, len(failed))} of {len(failed)}:")
        print("\n".join(failed[:40]))
        raise SystemExit(1)
    print(f"site css: {checked} page views, light and dark, 390 and 1440: every element as with the full build (served: {', '.join(sorted(sheets))}; no site sheet, skipped: {sorted(skipped)})")


if __name__ == "__main__":
    main()
