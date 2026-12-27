"""The public site's audit (docs/public-site-plan.md, "Tests"): a page of every kind (KINDS), at 360,
768 and 1280 wide, in the light and the dark theme. Each page has its language, one main landmark,
headings that never skip a level, a name for every link, button and field, alt on every picture, no
duplicate ids, no positive tabindex, no em dash, no endless animation when motion is reduced, no
torn paper with its joins showing, and no sideways scroll; every visible word passes AA (4.5:1, or 3:1 for large words) against what's really behind it (eyes.py); every link to a
page of ours answers; and every page stays inside the weight budget (WEIGHT_SENT_KB, the first load
before any scroll, as production sends it: sent.py). Needs the server's pages:
`API=http://127.0.0.1:8000 tool/flows.sh site_audit_integration`, or
`python3 -I tests/flows/site_audit_integration.py http://127.0.0.1:8000`. AUDIT_PAGES=/a,/b
narrows it, AUDIT_PAGES=all takes the whole sitemap; AUDIT_WIDTHS=1280 one width.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tool"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from cdp import Chrome  # noqa: E402
from eyes import SETTLED, low_contrast, no_pictures  # noqa: E402
from sent import kb, missing, sent  # noqa: E402
from site_integration import HOURS, PINNED, hours_of  # noqa: E402

WIDTHS = [int(w) for w in os.environ.get("AUDIT_WIDTHS", "360,768,1280").split(",")]
THEMES = ["stage-light", "stage-dark"]
# A page's first load as production sends it, in KB (sent.py): by width, since a wider screen gets larger paintings. The heaviest page
# measured at each and about 10 more (Christmas carols 348 and 446, the help page with its pictures 420; 2026-12-26). What every page
# shares lands on the heaviest one first, so the next 50 KB of our own source, 12 or so as sent, stops here (docs/performance.md).
WEIGHT_SENT_KB = {360: 358, 768: 430, 1280: 456}
HEAVIER = {"/press": 610}  # the press page shows the pictures it hands out: 600 at 1280

AUDIT = r"""(() => {
  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden';
  const named = (el) => {
    const label = el.getAttribute('aria-label') || el.getAttribute('title');
    if (label && label.trim()) return true;
    const by = el.getAttribute('aria-labelledby');
    if (by && by.split(/\s+/).some((id) => document.getElementById(id)?.textContent.trim())) return true;
    if (el.textContent.trim()) return true;
    return [...el.querySelectorAll('img[alt]')].some((img) => img.alt.trim());
  };
  const say = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
  const bad = [];
  if (!document.documentElement.lang) bad.push('no lang on <html>');
  if (document.querySelectorAll('main').length !== 1) bad.push(`${document.querySelectorAll('main').length} <main>`);
  let last = 0;
  for (const h of document.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    if (!visible(h) && !h.closest('details')) continue;
    const level = +h.tagName[1];
    if (last && level > last + 1) bad.push(`heading skips from h${last} to h${level}: "${h.textContent.trim().slice(0, 40)}"`);
    last = level;
  }
  for (const el of document.querySelectorAll('a[href], button, summary, [role=button]')) if (visible(el) && !el.closest('[inert]') && !named(el)) bad.push(`no name: ${say(el)}`);
  for (const el of document.querySelectorAll('input:not([type=hidden]), select, textarea')) {
    if (el.closest('[aria-hidden="true"]')) continue;
    const labelled = el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.title;
    if (!labelled) bad.push(`no label: ${say(el)}`);
  }
  for (const img of document.querySelectorAll('img')) if (!img.hasAttribute('alt')) bad.push(`no alt: ${img.getAttribute('src')}`);
  const ids = {};
  for (const el of document.querySelectorAll('[id]')) ids[el.id] = (ids[el.id] || 0) + 1;
  for (const [id, n] of Object.entries(ids)) if (n > 1) bad.push(`id "${id}" ${n} times`);
  for (const el of document.querySelectorAll('[tabindex]')) if (+el.getAttribute('tabindex') > 0) bad.push(`tabindex ${el.getAttribute('tabindex')}: ${say(el)}`);
  const words = [document.title, document.querySelector('meta[name=description]')?.content ?? '', document.body.innerText].join(' ');
  if (words.includes('—')) bad.push(`an em dash: "${words.slice(Math.max(0, words.indexOf('—') - 30), words.indexOf('—') + 10)}"`);
  // A sheet of torn paper that's tilted or moved shows a hairline where its edge's pieces meet, at every zoom, unless it has a layer of its own (translateZ(0)).
  // On a computer: on a phone the home's cards go without (css/landing-paper.css).
  if (innerWidth >= 900) for (const el of document.querySelectorAll('.pp-sheet')) {
    if (!visible(el) || !getComputedStyle(el).borderImageSlice.endsWith('fill')) continue;
    for (let at = el, layer = false; at; at = at.parentElement) {
      const s = getComputedStyle(at), still = [s.transform, s.translate, s.rotate, s.scale].every((how) => how === 'none');
      layer ||= s.willChange.includes('transform') || (s.transform !== 'none' && !at.computedStyleMap().get('transform').is2D);
      if (still || layer) continue;
      bad.push(`torn paper turned or moved with no layer of its own: ${say(el)}`);
      break;
    }
  }
  if (document.documentElement.scrollWidth > innerWidth) bad.push(`scrolls sideways by ${document.documentElement.scrollWidth - innerWidth}px`);
  return bad;
})()"""

# Animations still running endlessly while motion is reduced.
ENDLESS = "document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming?.().iterations === Infinity).map((a) => a.animationName || a.constructor.name).slice(0, 3)"

# The first load's files: the page and every one it fetched before any scroll, weighed as they're sent (sent.py). Not what it fetches
# ahead for the app at idle (<link rel=prefetch>, js/public/app-prefetch.js), which counted or not by whether it came in time (a song's
# page read 1,370 KB, 2026-12-26): site_integration.py's PREFETCH_SENT_KB is its budget. A file the page asks for itself too counts.
# What it asks the API isn't a file: an answer of a few hundred bytes, for this visitor alone.
FILES = r"""(() => {
  const hrefs = (links) => new Set([...document.querySelectorAll(links)].map((l) => l.href));
  const ahead = hrefs('link[rel=prefetch]');
  const linked = hrefs('link:not([rel=prefetch])');
  const own = performance.getEntriesByType('resource').filter((e) => e.name.startsWith(location.origin) && !e.name.startsWith(location.origin + '/api/') && (!ahead.has(e.name) || e.initiatorType !== 'link' || linked.has(e.name)));
  return [...new Set([location.href.split('#')[0], ...own.map((e) => e.name)])];
})()"""

LINKS = "[...new Set([...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith(location.origin)).map((h) => h.split('#')[0]))]"


# The public pages allow 120 requests a minute from one address (config/limits.php): the audit keeps
# under it, so it never reads a 429 as the page.
_last = [0.0]


def paced():
    wait = _last[0] + 0.6 - time.monotonic()
    if wait > 0:
        time.sleep(wait)
    _last[0] = time.monotonic()


def status(url):
    paced()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, method="GET"), timeout=20) as response:
            return response.status
    except urllib.error.HTTPError as error:
        return error.code


# A page of every kind the sitemap lists (2,580 pages, 2026-12-26: a look at each takes days, and one kind's pages share their template).
# Fly the Song's is the game itself, the app's own page (app_audit.py).
KINDS = ["/", "/songs", "/songs/amazing-grace", "/songs/amazing-grace/alto", "/songs/silent-night", "/songs/christmas-carols", "/songs/rounds", "/songs/alto-parts",
         "/courses", "/courses/barbershop", "/courses/counterpoint", "/courses/vibrato", "/courses/harmony/find-your-voice", "/guides", "/guides/singing-in-tune", "/guides/satb-explained",
         "/tools", "/tools/tuner", "/tools/embed", "/chords", "/chords/major", "/intervals", "/intervals/minor-second", "/voice-types", "/voice-types/bass", "/warmups", "/warmups/lip-trills",
         "/singing-test", "/ai-harmony-singing", "/features", "/features/learn-a-part", "/for", "/for/beginners", "/for/choir-directors", "/pricing", "/compare", "/compare/howli",
         "/how-it-works", "/about", "/about/ai-voices", "/press", "/whats-new", "/open-source", "/selfhost", "/integrations", "/integrations/event-schedule", "/legal/terms",
         "/help", "/help/getting-started", "/es", "/es/songs/silent-night"]

# Read once more with every picture held back: a painting comes late on a slow connection, and the words on it are read before it does.
BARE = ["/", "/es"]


def pages(base):
    if os.environ.get("AUDIT_PAGES", "all") != "all":
        return os.environ["AUDIT_PAGES"].split(",")
    if not os.environ.get("AUDIT_PAGES"):
        return KINDS
    with urllib.request.urlopen(base + "/sitemap.xml", timeout=20) as response:
        locs = re.findall(r"<loc>([^<]+)</loc>", response.read().decode())
    return sorted({re.sub(r"^https?://[^/]+", "", loc) or "/" for loc in locs})


def main():
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8081").rstrip("/")
    failures = []
    paths = list(pages(base))
    for path in list(paths):
        code = status(base + path)
        if code == 404 and not os.environ.get("AUDIT_PAGES"):
            # A page of KINDS behind a switch this server has off (config/flags.php).
            print(f"     not open on this server, not read: {path}")
            paths.remove(path)
        elif code != 200:
            failures.append(f"{path}: in the sitemap but answers {code}")
    links = set()
    heaviest = []
    for width in WIDTHS:
        for theme in THEMES:
            chrome = Chrome(None, width, 900, width < 900)
            try:
                chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": PINNED})
                chrome.goto(base + "/", "document.readyState === 'complete'")
                family, mode = theme.split("-")
                chrome.evaluate(f"localStorage.setItem('stackapella.appearance', {json.dumps(json.dumps({'mode': mode, 'colour': family, 'at': 1}))})")
                chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
                for path in paths:
                    chrome.send("Network.clearBrowserCookies")
                    # As a first visitor: pictures kept from the page before (a song's page in the other language, read to its end) come at once, lazy or not, and would be weighed.
                    chrome.send("Network.clearBrowserCache")
                    paced()
                    chrome.goto(base + path, "document.readyState === 'complete'")
                    where = f"{path} {theme} {width}px"
                    failures += [f"{where}: {problem}" for problem in chrome.evaluate(AUDIT)]
                    failures += [f"{where}: runs endlessly with motion reduced: {name}" for name in chrome.evaluate(ENDLESS)]
                    if theme == THEMES[0]:
                        chrome.evaluate(SETTLED)  # weighed once it has stopped fetching, or a slow moment decides which pictures count
                        files = chrome.evaluate(FILES)
                        weight = kb(files)
                        failures += [f"{where}: asks for a file that isn't there: {name.replace(base, '')}" for name in files if name in missing]
                        heaviest.append((weight, f"{path} {width}px"))
                        budget = HEAVIER.get(path) or WEIGHT_SENT_KB.get(width, max(WEIGHT_SENT_KB.values()))
                        if weight > budget:
                            most = ", ".join(f"{name.replace(base, '')} {size / 1024:.0f} KB" for name, size in sorted(sent(files).items(), key=lambda one: -one[1])[:3])
                            failures.append(f"{where}: weighs {weight:.0f} KB as sent, over {budget} KB: {most}")
                        if width == WIDTHS[-1]:
                            links.update(chrome.evaluate(LINKS))
                    # Last, as it scrolls the page to its end: what that fetches isn't the page's first weight.
                    for hour in hours_of(path, theme):
                        if hour != HOURS[0]:
                            chrome.evaluate(f"sessionStorage.setItem('flow.hour', '{hour}')")
                            paced()
                            chrome.goto(base + path, "document.readyState === 'complete'")
                        failures += [f"{where} at {hour}: below AA: {low}" for low in low_contrast(chrome, f"{where} {hour}h")]
                    chrome.evaluate("sessionStorage.removeItem('flow.hour')")
                    if path in BARE:
                        with no_pictures(chrome):
                            paced()
                            chrome.goto(base + path, "document.readyState === 'complete'")
                            failures += [f"{where} before its pictures: below AA: {low}" for low in low_contrast(chrome, f"{where} bare", bare=True)]
                errors = [e for e in chrome.errors if "favicon" not in e]
                if errors:
                    failures.append(f"{theme} {width}px: page errors {errors[:3]}")
            finally:
                chrome.close()
    for link in sorted(links):
        if re.fullmatch(r"/[a-z]{2}", link.replace(base, "")):
            continue  # another language's home: the menu names every language while this one's switch is off (LanguageMenu)
        code = status(link)
        if code >= 400:
            failures.append(f"a link to {link.replace(base, '')} answers {code}")
    heaviest.sort(reverse=True)
    print("     heaviest, as sent: " + ", ".join(f"{name} {weight:.0f} KB" for weight, name in heaviest[:None if os.environ.get("SHOW_WEIGHTS") else 5]))
    print(f"{'ok  ' if not failures else 'FAIL'} site_audit_integration ({len(paths)} pages)")
    for failure in failures[:200]:
        print("     " + failure)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
