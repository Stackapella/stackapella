"""The public site in every theme (docs/public-site-plan.md, "Tests"; Hillel: the person's theme runs
through every public page): each page in all eight themes, at 320, 360, 375, 390, 768, 1440 and 1920 wide, takes the theme chosen (its
<html data-theme>), never scrolls sideways (Hillel's iPhone, 2026-10-29: the landing's Share card ran
past the edge), has one h1, and shows no page errors; and at 390 wide every visible word passes AA against what's behind it (4.5:1, or 3:1 for
large words; docs/ux-spec.md 7; eyes.py), on the home at each hour its sky has (HOURS). On a phone (390 wide or less), no word, link, button or field on a
course page sticks out past either edge: their sections clip what overflows, so the page's own width
never shows it (Yodeling's valley echo and Barbershop's buttons, 2026-10-30). Once a page at 390 wide, the speed budget (SPEED: nothing from another site blocks the first paint, lazy images
below the fold, its own weight). Needs the server's pages:
`python3 -I tests/flows/site_integration.py http://127.0.0.1:8000`.
"""
import json
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tool"))
from cdp import Chrome  # noqa: E402
sys.path.insert(0, str(Path(__file__).resolve().parent))
from eyes import low_contrast  # noqa: E402
from flow import once_more_if_chrome_dies  # noqa: E402
from sent import kb, sent  # noqa: E402

# The landing (as everyone and as a mudeo singer), a page of each kind, and the pages other agents
# share the frame with. SitePagesTest renders every one of the rest.
PAGES = ["/", "/tools", "/tools/embed", "/tools/tuner", "/tools/metronome", "/tools/vocal-range-test", "/tools/pitch-pipe", "/tools/tuning-forks", "/tools/drone", "/tools/chord-transposer", "/tools/four-part-harmony", "/tools/pitch-matching", "/tools/note-frequency-chart", "/tools/tap-tempo", "/tools/mic-test", "/tools/vocal-key-finder", "/tools/chord-ear-training", "/tools/interval-ear-training", "/tools/audio-latency-test", "/tools/just-intonation-tuner", "/?ref=mudeo", "/how-it-works", "/courses", "/courses/other-languages", "/courses/barbershop", "/courses/yodeling", "/courses/counterpoint", "/courses/vibrato", "/courses/breath-and-stamina", "/courses/perfect-your-pitch", "/courses/ear-training", "/courses/folk-and-early-music", "/courses/pop-and-country", "/courses/improvising-harmony", "/courses/sight-singing", "/courses/range-and-registers", "/courses/a-cappella-bass", "/courses/musical-theater", "/courses/scat", "/courses/gospel-runs", "/courses/diction", "/courses/belting", "/features", "/features/course", "/features/choirs", "/compare", "/compare/howli", "/compare/cyberbass-and-choralia", "/features/learn-a-part", "/features/gallery", "/for/choir-directors", "/for/a-cappella", "/for/worship-teams", "/for/voice-teachers", "/for/coaches", "/for/friends-and-family", "/about", "/press", "/whats-new", "/guides", "/guides/how-to-sing-harmony", "/guides/satb-explained", "/guides/singing-in-tune", "/guides/practise-a-choir-part", "/guides/hold-your-part", "/guides/practise-intonation-with-a-drone", "/legal/privacy", "/songs", "/songs/amazing-grace", "/songs/amazing-grace/alto", "/songs/silent-night", "/es/songs/silent-night", "/songs/god-rest-ye/soprano", "/songs/christmas-carols", "/songs/hymns", "/songs/spirituals", "/songs/sea-shanties", "/songs/rounds", "/pricing", "/help", "/help/mic", "/help/getting-started"]
# The speed budget (the coordinator's site speed pass, 2026-11-02; measured on a slowed phone by
# tests/flows/site_speed_integration.py): nothing from another site holds back the first paint (the
# fonts' stylesheet had blocked a course page for 7 s); images far below the fold load lazily, and videos
# don't preload; and a page's own weight stays in budget (uncompressed, as the local server sends it).
OWN_KB = 650  # the page and its own files, its stylesheets aside (the landing is about 500)
CSS_KB = 700  # site.css (about 385 since the course pages' rules went to courses.css)
COURSES_KB = 90  # the page's course sheet, its courses only (/course-css/, about 17 to 55; courses.css whole is 310), only where a .cp- class shows
REQUESTS = 45  # the page's own files (the landing's demo about 32)
# The home alone, once scrolled to its end (the painted home, 2026-12-24; the coordinator): its paintings, path pictures and torn
# papers are pictures of its own, 12 files more than the page before it (45), and wait for the first scroll (<html data-far>, GamePreload) or
# for their place to come near (lazy). Before anyone scrolls it keeps REQUESTS and OWN_KB like every page.
HOME_SCROLLED_REQUESTS = 57
LAST_HOME = "/?ref=mudeo"  # the last page of PAGES that is the home
# The budgets below are in KB as production sends them (sent.py: gzip, our scripts without comments): the heaviest page measured and
# about 10 more, the size of 40 KB of our own source, so the next 50 KB is a decision and never slips in (docs/performance.md, "Weights as sent").
# What a page fetches ahead for the app's first screen, once it's idle (AppPrefetch): its own budget, never the page's weight, and it says
# which files are heaviest. On 2026-12-26 a song's page fetched the most, 323 KB in 180 files (Home and the song's sheet), and the home 298
# KB in 134 (lesson 1, its words and the courses). Before, it counted the files unpacked, comments and all (1,410 KB), and failed for days
# on bytes nobody downloads. 300 since 2026-12-27, down from 333: the admin's calls, the song builder's theory and the studio's dialogs came
# with the song's sheet and don't now (288 KB), and a limit left at 333 would let all of that back in unseen. Over it: take out what the
# app's first screen doesn't draw (docs/performance.md, "What a page fetches ahead"), and only then move it.
PREFETCH_SENT_KB = 300
HUB_SENT_KB = 306  # a song hub, its stylesheets aside: 229 to 299, the hymns' the heaviest, about 1 KB more a song (2026-12-31; 298 before twelve new hymns)
SPEED = """(async () => {
  const bad = [];
  const res = performance.getEntriesByType('resource');
  for (const r of res) if (r.renderBlockingStatus === 'blocking' && !r.name.startsWith(location.origin)) bad.push(`another site blocks the first paint: ${r.name.slice(0, 70)}`);
  for (const img of document.images) if (img.getBoundingClientRect().top > innerHeight * 1.5 && img.loading !== 'lazy') bad.push(`an image far below the fold loads at once: ${(img.currentSrc || img.src).replace(location.origin, '').slice(0, 60)}`);
  for (const v of document.querySelectorAll('video')) if (v.preload === 'auto' && !v.autoplay) bad.push(`a video preloads: ${(v.currentSrc || v.src || '').replace(location.origin, '').slice(0, 60)}`);
  // The app's first screen, prefetched while the visitor reads (<link rel=prefetch>, js/public/app-prefetch.js): idle-time and
  // low priority, so never the page's own weight or requests; it has its own budget, which names the biggest files.
  const prefetched = new Set([...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.href));
  const own = res.filter((r) => r.name.startsWith(location.origin) && !prefetched.has(r.name));
  const siteSheet = (r) => /\\/(css\\/site|site-css\\/[a-z-]+)\\.css(\\?|$)/.test(r.name);  // site.css, or its page family's cut of it, and the painted pages' (paper-songs)
  const css = own.filter(siteSheet).reduce((s, r) => s + r.decodedBodySize, 0) / 1024;
  const courseSheet = (r) => /\\/(css\\/courses|course-css\\/[a-z0-9.]+)\\.css(\\?|$)/.test(r.name);
  const courses = own.filter(courseSheet).reduce((s, r) => s + r.decodedBodySize, 0) / 1024;
  const sheet = (r) => siteSheet(r) || courseSheet(r);
  const kb = (performance.getEntriesByType('navigation')[0].decodedBodySize + own.filter((r) => !sheet(r)).reduce((s, r) => s + r.decodedBodySize, 0)) / 1024;
  // The course pages' rules where a .cp- class shows, and nowhere else: the page's own sheet (App\\Support\\Site\\CourseCss).
  const showsCourse = [...document.querySelectorAll('[class]')].some((el) => [...el.classList].some((c) => c.startsWith('cp-')));
  const linksCourses = [...document.querySelectorAll('link[rel=stylesheet]')].some((l) => /^\\/(css\\/courses|course-css\\/[a-z0-9.]+)\\.css$/.test((l.getAttribute('href') ?? '').split('?')[0]));
  if (showsCourse && !linksCourses) bad.push('a course class shows, but no course sheet is linked');
  if (!showsCourse && linksCourses) bad.push('a course sheet is linked, but no course class shows');
  if (courses > COURSES_KB) bad.push(`the course sheet is ${Math.round(courses)} KB (budget COURSES_KB)`);
  // A song hub is weighed as it's sent (HUB_SENT_KB).
  const hub = !!document.querySelector('.sh-hero, [data-songbook]');
  if (!hub && kb > OWN_KB) bad.push(`its own weight is ${Math.round(kb)} KB (budget OWN_KB)`);
  if (css > CSS_KB) bad.push(`site.css is ${Math.round(css)} KB (budget CSS_KB)`);
  if (own.length > REQUESTS) bad.push(`${own.length} requests for its own files (budget REQUESTS)`);
  return { bad, ahead: [...prefetched].filter((name) => name.startsWith(location.origin)), hub: hub ? [location.href.split('#')[0], ...own.filter((r) => !sheet(r)).map((r) => r.name)] : [] };
})()""".replace("OWN_KB", str(OWN_KB)).replace("COURSES_KB", str(COURSES_KB)).replace("CSS_KB", str(CSS_KB)).replace("REQUESTS", str(REQUESTS))
# Down the page a screen at a time, as someone reads it, then its own files counted as SPEED counts them.
SCROLLED = """(async () => {
  for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise((ok) => setTimeout(ok, 120)); }
  await new Promise((ok) => setTimeout(ok, 1200));
  const prefetched = new Set([...document.querySelectorAll('link[rel=prefetch]')].map((l) => l.href));
  const count = performance.getEntriesByType('resource').filter((r) => r.name.startsWith(location.origin) && !prefetched.has(r.name)).length;
  scrollTo(0, 0);
  return count;
})()"""
PREFETCH_DONE = """(() => {
  const list = document.querySelector('[data-app-prefetch]');
  if (!list) return true;
  const links = [...document.querySelectorAll('link[rel=prefetch]')];
  const names = new Set(performance.getEntriesByType('resource').map((r) => r.name));
  return links.length > 0 && links.every((l) => names.has(l.href));
})()"""
THEMES = [f"{family}-{mode}" for family in ("warm", "midnight", "graphite", "stage") for mode in ("light", "dark")]
WIDTHS = [int(w) for w in os.environ.get("SITE_WIDTHS", "320 360 375 390 768 1440 1920").split()]  # SITE_WIDTHS="390": some of them only
LOOKS = THEMES

# The hours the home's first painting changes at (App\Support\Site\GamePreload), one inside each: morning, afternoon, sunset and night.
# In the dark theme it's always the night.
HOURS = [9, 14, 18, 23]
# The clock a page reads its hour from, so a run says the same whenever it runs; AT_HOUR sets the next page's.
PINNED = "try { window.__stackapellaHour = Number(sessionStorage.getItem('flow.hour') ?? 9); } catch { window.__stackapellaHour = 9; }"


def hours_of(page, theme):
    """The hours to read a page's words at: every one its sky has."""
    return HOURS if re.sub(r"^/es(?=/|$)", "", page).split("?")[0] in ("", "/") and theme.endswith("-light") else HOURS[:1]


# Every visible word's contrast against the first solid background behind it (WCAG's formula): what the app's own audit starts from
# (app_audit.py). The site's pages stand on paintings, so theirs are looked at (eyes.py).
CONTRAST = r"""(() => {
  const rgb = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  // Words on a painting (Hillel's drawings, 2026-12-24) can't be read off a color: the painting is a sibling behind them. They're measured on
  // pictures of the page instead, each word against the pixels round it, so here they're left out (null), and so is the bar over it.
  const PAINTED = ':scope > :is(.pp-sky, .pp-shore, .lnf-sky, .cp-vi-under)';
  // A picture's credit has its own see-through dark chip on the picture: read as over white, the lightest a picture gets.
  const over = ({ r, g, b, a }) => ({ r: r * a + 255 * (1 - a), g: g * a + 255 * (1 - a), b: b * a + 255 * (1 - a), a: 1 });
  const behind = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a > 0.9) return c; } return rgb(getComputedStyle(document.body).backgroundColor); };
  // A short note's word stands beside its block, on the lane.
  // null for words on a painting, a color for a credit, undefined where behind() can read it (that one stays as it is: app_audit swaps parts of it).
  const painted = (el) => { for (let e = el; e; e = e.parentElement) { if (e.matches('.pp-gold')) return null; if (e.matches('.ln-page i > b') && getComputedStyle(e).position === 'absolute') return rgb(getComputedStyle(e.closest('.ln-lane')).backgroundColor); const c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a > 0.9) return; if (c && e.matches('.s-fpic-credit')) return over(c); if (e.querySelector(PAINTED) || (e.matches('.s-top, .yc-top') && document.querySelector('.pp-sky'))) return null; } };
  const bad = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement; if (!n.textContent.trim() || !el || !el.offsetParent || el.closest('[aria-hidden="true"], .sr-only, svg')) continue;
    // The home's lower sections go as its script starts and come in as they're scrolled to (landing.js): left out from the first instant, not only once they've faded.
    if (el.closest('.lnf[data-reveal] :is(.lnf-moment, .lnf-then, .lnf-tail .lnf-sc):not([data-in])')) continue;
    const st = getComputedStyle(el); if (+st.opacity < 1 || st.visibility !== 'visible') continue;
    // Gradient-filled words (background-clip: text) are painted by their background, not their colour.
    let clipped = false;
    for (let e = el; e && e !== document.body && !clipped; e = e.parentElement) { const c = getComputedStyle(e); clipped = c.backgroundClip === 'text' || c.webkitBackgroundClip === 'text'; }
    if (clipped) continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; if (op < 1) continue;
    const fg = rgb(st.color), art = painted(el), bg = art === undefined ? behind(el) : art; if (!fg || !bg) continue;
    const a = lum(fg) + 0.05, b = lum(bg) + 0.05, ratio = Math.max(a, b) / Math.min(a, b);
    const size = parseFloat(st.fontSize), large = size >= 24 || (size >= 18.66 && +st.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5)) bad.push(`${el.tagName.toLowerCase()}.${el.className || ''} "${n.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
  }
  return [...new Set(bad)].slice(0, 5);
})()"""

# Every visible word (its own box too), link, button and field that runs past either edge of the
# screen, by how far. The screen is the root's clientWidth: on a phone, something too wide stretches
# the layout, and innerWidth and scrollWidth stretch with it. Sideways scrollers (overflow-x auto or
# scroll, like Counterpoint's canon band) may hold more than fits, and hidden words and drawn art
# (svg, and aria-hidden pieces with no words of their own) are not read. Words a screen reader skips
# (aria-hidden, like Yodeling's echo) are still seen, so they count.
# A drawn line of a song (.ln-page) runs on past its lane's edge, as in the app: a picture, said whole in its label.
STICKS_OUT = r"""(() => {
  const W = document.documentElement.clientWidth, out = new Map();
  const scrolls = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const o = getComputedStyle(e).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
  const skip = (el) => !el || el.closest('svg, [hidden], .sr-only, .ln-page') || (el.closest('[aria-hidden="true"]') && !el.textContent.trim()) || getComputedStyle(el).visibility !== 'visible' || !el.getClientRects().length || scrolls(el);
  const by = (rects) => { let over = 0; for (const r of rects) { if (!r.width && !r.height) continue; if (r.right > W + 1) over = Math.max(over, r.right - W); if (r.left < -1) over = Math.max(over, -r.left); } return Math.round(over); };
  const note = (el, over, text) => { if (over <= 0) return; const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : ''; const key = `<${el.tagName.toLowerCase()}${cls} "${text.trim().replace(/\s+/g, ' ').slice(0, 30)}">`; out.set(key, Math.max(out.get(key) || 0, over)); };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim() || skip(n.parentElement)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    note(n.parentElement, Math.max(by(range.getClientRects()), by(n.parentElement.getClientRects())), n.textContent);
  }
  for (const el of document.querySelectorAll('a, button, input')) if (!skip(el)) note(el, by(el.getClientRects()), el.textContent || el.value || el.getAttribute('aria-label') || '');
  return [...out].sort((a, b) => b[1] - a[1]).slice(0, 5);
})()"""


def weighed(chrome, base, page):
    """What's wrong with the page's speed budget, as it stands loaded and before any scroll."""
    # The app prefetch starts at idle: weigh the page once its prefetches have all arrived, so the
    # budgets read the same every run (it ran 650 KB over or under by when the check happened). Up to 30 s:
    # with 12, a busy machine weighed a half-arrived list and a page over budget passed (2026-11-30).
    settle = time.time() + 30
    while time.time() < settle and not chrome.evaluate(PREFETCH_DONE):
        time.sleep(0.25)
    speed = chrome.evaluate(SPEED)
    bad = speed["bad"]
    for what, files, budget in (("the app prefetch", speed["ahead"], PREFETCH_SENT_KB), ("its own weight", speed["hub"], HUB_SENT_KB)):
        if files and os.environ.get("SHOW_WEIGHTS"):
            print(f"     {page}: {what} {kb(files):.0f} KB as sent, {len(files)} files", flush=True)
        if kb(files) > budget:
            heaviest = sorted(sent(files).items(), key=lambda one: -one[1])[:4]
            bad.append(f"{what} is {kb(files):.0f} KB as sent (budget {budget}): " + ", ".join(f"{name.replace(base, '')} {size / 1024:.0f} KB" for name, size in heaviest))
    # On the last home page only, for the same reason the weighing comes first.
    if page == LAST_HOME:
        count = chrome.evaluate(SCROLLED)
        if os.environ.get("SHOW_WEIGHTS"):
            print(f"     {page}: {count} requests once scrolled", flush=True)
        if count > HOME_SCROLLED_REQUESTS:
            bad.append(f"{count} requests for its own files once scrolled to the end (budget {HOME_SCROLLED_REQUESTS})")
    return bad


def main():
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8081").rstrip("/")
    failures = []
    for width in WIDTHS:
        # One Chrome per width, its findings kept to itself until it ends: a Chrome that dies under a busy machine is
        # tried once more (flow.once_more_if_chrome_dies; 2026-11-12, at the 1440 page load with the load near 200).
        def one_width(width=width):
            found = []
            chrome = Chrome(None, width, 900, width < 900)
            try:
                chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": PINNED})
                chrome.goto(base + "/", "document.readyState === 'complete'")
                if width == 390:
                    # Weighed before anything scrolls: what a scroll fetches stays in this Chrome's memory, and would count as the page's first load.
                    for page in PAGES:
                        chrome.send("Network.clearBrowserCookies")
                        chrome.goto(base + page, "document.readyState === 'complete'")
                        found += [f"{page} speed: {problem}" for problem in weighed(chrome, base, page)]
                for theme in LOOKS:
                    family, mode = theme.split("-")
                    chrome.evaluate(f"localStorage.setItem('stackapella.appearance', {json.dumps(json.dumps({'mode': mode, 'colour': family, 'at': 1}))})")
                    for page in PAGES:
                        # Each page as a new visitor: a mudeo visit's mark mustn't carry over to the next.
                        chrome.send("Network.clearBrowserCookies")
                        chrome.goto(base + page, "document.readyState === 'complete'")
                        # Against clientWidth, not innerWidth: on a phone the layout stretches to fit
                        # what's too wide, and innerWidth stretches with it (Yodeling's echo hid that way).
                        # Each page is read once it has settled.
                        facts = None
                        for _ in range(40):
                            facts = chrome.evaluate("({ theme: document.documentElement.dataset.theme, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, h1: document.querySelectorAll('h1').length })")
                            if isinstance(facts, dict) and "theme" in facts and chrome.evaluate("document.readyState") == "complete":
                                break
                            time.sleep(0.25)
                        where = f"{page} {theme} {width}px"
                        if facts["theme"] != theme:
                            found.append(f"{where}: shows {facts['theme']}")
                        if facts["over"] > 0:
                            found.append(f"{where}: scrolls sideways by {facts['over']}px")
                        if facts["h1"] != 1:
                            found.append(f"{where}: {facts['h1']} h1s")
                        if width <= 390 and page.startswith("/courses/"):
                            for thing, over in chrome.evaluate(STICKS_OUT):
                                found.append(f"{where}: sticks out by {over}px: {thing}")
                        if width == 390:
                            for hour in hours_of(page, theme):
                                if hour != HOURS[0]:
                                    chrome.evaluate(f"sessionStorage.setItem('flow.hour', '{hour}')")
                                    chrome.goto(base + page, "document.readyState === 'complete'")
                                for low in low_contrast(chrome, f"{where} {hour}h"):
                                    found.append(f"{where} at {hour}: below AA: {low}")
                            chrome.evaluate("sessionStorage.removeItem('flow.hour')")
                errors = [e for e in chrome.errors if "favicon" not in e]
                if errors:
                    found.append(f"{width}px: page errors {errors[:3]}")
            finally:
                chrome.close()
            return found

        failures += once_more_if_chrome_dies(f"site_integration ({width}px)", one_width)
        print(f"{'ok  ' if not failures else 'FAIL'} site_integration ({width}px)")
    for failure in failures:
        print("     " + failure)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
