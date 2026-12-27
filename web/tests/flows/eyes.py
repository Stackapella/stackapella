"""The contrast of a page's words against what is really behind them (WCAG: 4.5 to 1, 3 to 1 for large words), for the site's audits
(site_integration.py, site_audit_integration.py).

A word whose ground is one plain color, with no picture, gradient or see-through piece where it stands, is read from the styles. Any
other word is looked at, and so is one the styles call too faint, so a painting is never taken for the color under it (2026-12-26: the
home's words on the painted night sky read 1.00). Looking is three pictures of the same screen: the letters white, black and clear, no
shadows (docs/design-rules.md, "Contrast is measured without shadows"). White less black says which pixels the letters cover, whatever
their color; the clear picture says what's behind just those. The ratio is the word's color against the worst of them (the faintest 2%,
so one stray pixel of a painting says nothing), and only the worst screen a word was seen on counts.

Not read: words nobody sees (covered, clipped, off the side), words filled with a gradient, and words still fading in. `--test` runs its
own cases: python3 -I tests/flows/eyes.py --test
"""
import base64
import hashlib
import json
import os
import re
import sys
import time
from contextlib import contextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tool"))
from cdp import Chrome  # noqa: E402

SHOTS = Path(__file__).resolve().parent / "shots" / "contrast"

# window.__eyes: the page's words, which of them must be looked at, and what the pictures say of them.
EYES = r"""(() => {
  const rgb = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const part = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = (r, g, b) => 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
  // A color over a ground (what an rgb with alpha looks like there), and their ratio.
  const ratio = (c, r, g, b) => { const a = lum(...[r, g, b].map((v, i) => c[i] * c[3] + v * (1 - c[3]))) + 0.05, z = lum(r, g, b) + 0.05; return Math.max(a, z) / Math.min(a, z); };
  const crosses = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const boxes = (node) => { const range = document.createRange(); range.selectNodeContents(node); return [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1); };

  // Whatever isn't a plain color: a picture, a background image, a see-through ground, on the element or in its ::before and ::after.
  const things = [];
  for (const el of document.querySelectorAll('body, body *')) {
    const box = el.getBoundingClientRect(); if (!box.width || !box.height) continue;
    let art = el.matches('img, picture, canvas, video, svg'), past = false;
    const look = [el.tagName, el.currentSrc, ...[box.left, box.top + scrollY, box.width, box.height].map(Math.round)];
    for (const pseudo of art ? [] : [null, '::before', '::after']) {
      const st = getComputedStyle(el, pseudo); if (pseudo && (st.content === 'none' || st.content === 'normal' || st.display === 'none')) continue;
      const c = rgb(st.backgroundColor);
      look.push(pseudo, st.color, st.backgroundColor, st.backgroundImage, st.backgroundPosition, st.backgroundSize, (+st.opacity).toFixed(1), st.filter);
      if (st.backgroundImage !== 'none' || (c && c[3] > 0 && c[3] <= 0.99) || (pseudo && c && c[3] > 0)) { art = true; past ||= !!pseudo; }
      if (!pseudo && (st.backdropFilter !== 'none' || st.mixBlendMode !== 'normal')) art = true;
    }
    if (!art || el.closest('svg svg')) continue;
    // What a ::before or ::after paints may reach past its element's own box, so it counts for its parent's box too.
    const wide = past && el.parentElement ? el.parentElement.getBoundingClientRect() : box;
    things.push({ el, look: look.join(' '), box: { left: Math.min(box.left, wide.left), top: Math.min(box.top, wide.top), right: Math.max(box.right, wide.right), bottom: Math.max(box.bottom, wide.bottom) } });
  }
  const ground = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && c[3] > 0.99) return { e, c }; } return null; };

  // Words for a screen reader alone, in a box of a pixel or so.
  const tucked = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) if (e.clientWidth <= 2 && e.clientHeight <= 2 && e.clientHeight > 0 && getComputedStyle(e).overflow !== 'visible') return true; return false; };
  const words = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.textContent.trim() || !el || el.closest('svg, script, style, noscript') || tucked(el)) continue;
    const st = getComputedStyle(el), color = rgb(st.color), size = parseFloat(st.fontSize);
    if (!color || !size) continue;
    // Drawn letters (aria-hidden) and a control that's off aren't judged, but they're letters another word's box may hold.
    words.push({ node, el, judged: !el.closest('[aria-hidden="true"], :disabled'), need: size >= 24 || (size >= 18.66 && +st.fontWeight >= 700) ? 3 : 4.5, look: null, worst: null });
  }
  // A word is looked at unless its ground is a plain color with nothing painted between: read once, as the page stands.
  const sort = (word) => {
    const at = ground(word.el); if (!at) return true;
    const color = rgb(getComputedStyle(word.el).color);
    if (ratio(color, ...at.c) < word.need) return true;
    const here = boxes(word.node);
    return things.some(({ el, box }) => !(el !== at.e && el.contains(at.e)) && here.some((r) => crosses(r, box)));
  };
  for (const word of words) word.look = word.judged && sort(word);

  const sheet = (fill) => { const s = new CSSStyleSheet(); s.replaceSync(`*, *::before, *::after { transition: none !important; animation-play-state: paused !important; ${fill ? `text-shadow: none !important; -webkit-text-stroke-color: transparent !important; -webkit-text-fill-color: ${fill} !important; text-decoration-color: transparent !important;` : ''} }`); return s; };
  const kept = [...document.adoptedStyleSheets];
  const faded = (el) => { for (let e = el; e; e = e.parentElement) if (+getComputedStyle(e).opacity < 1) return true; return false; };
  const filled = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).webkitBackgroundClip === 'text') return true; return false; };
  const shows = (el) => el.isConnected && el.checkVisibility({ visibilityProperty: true }) && !faded(el);
  const dressed = (el) => { const at = ground(el); return getComputedStyle(el).color + (at ? at.c : ''); };
  const inside = (r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  let now = [];
  return window.__eyes = {
    looked: () => words.filter((w) => w.look).length,
    /** Each word to look at, as one text: what it says, where, its color, its ground and all that's painted across it. The same text has the same reading. */
    keys: () => words.filter((w) => w.look).map((w) => {
      const here = boxes(w.node), at = ground(w.el);
      const across = things.filter(({ el, box }) => !(at && el !== at.e && el.contains(at.e)) && here.some((b) => crosses(b, box))).map((t) => t.look);
      return [location.pathname, innerWidth, w.need, w.node.textContent, ...here.map((b) => [b.left, b.top + scrollY, b.right].map(Math.round)), getComputedStyle(w.el).color, at?.c, ...across].join(' ');
    }),
    /** The readings another theme's page gave, in keys' order: null for a word not read yet, -1 for one no screen showed. */
    know(readings) { words.filter((w) => w.look).forEach((w, i) => { if (readings[i] !== null) { w.worst = readings[i] < 0 ? Infinity : readings[i]; w.at = null; } }); },
    readings: () => words.filter((w) => w.look).map((w) => (w.worst === null || w.worst === Infinity ? -1 : w.worst)),
    /** Where the next word to look at is that no screen has shown, down the page; null when there's none. */
    next(from) {
      const tops = words.filter((w) => w.look && w.worst === null && shows(w.el) && !filled(w.el)).flatMap((w) => boxes(w.node).slice(0, 1).map((r) => r.top + scrollY)).filter((y) => y >= from);
      return tops.length ? Math.min(...tops) : null;
    },
    /** The letters in one fill ('' puts the page back). */
    fill(color) { document.adoptedStyleSheets = color === null ? kept : [...kept, sheet(color)]; },
    /** The words on this screen, with their colors as they stand here (a closed menu's words keep their boxes: checkVisibility knows). */
    hold() {
      const shown = words.filter((w) => shows(w.el)).map((word) => ({ word, boxes: boxes(word.node) }));
      now = shown.filter(({ word }) => word.look && !filled(word.el)).map(({ word, boxes: all }) => {
        const own = all.filter(inside);
        // Letters in another word's box may be the other's (a bar over a heading, a tall sign beside a chip): counted for neither.
        const others = shown.filter((o) => o.word !== word).flatMap((o) => o.boxes).filter((b) => own.some((r) => crosses(r, b)));
        return { word, color: rgb(getComputedStyle(word.el).color), stands: dressed(word.el), boxes: own, others };
      }).filter((n) => n.boxes.length);
      return now.length;
    },
    /** Whether every word held is still where it was (a late picture moves a page) and as it was (a button that has just come on). */
    still: () => now.every(({ word, stands, boxes: was }) => { const is = boxes(word.node).filter(inside); return dressed(word.el) === stands && is.length === was.length && is.every((r, i) => Math.abs(r.left - was[i].left) < 0.6 && Math.abs(r.top - was[i].top) < 0.6); }),
    /** What the three pictures of this screen say. */
    async read(white, black, clear) {
      const pixels = async (b64) => {
        const map = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' }));
        const g = new OffscreenCanvas(map.width, map.height).getContext('2d', { willReadFrequently: true });
        g.drawImage(map, 0, 0); return g.getImageData(0, 0, map.width, map.height);
      };
      const [w, b, c] = [await pixels(white), await pixels(black), await pixels(clear)];
      const scale = w.width / innerWidth;
      for (const { word, color, boxes: rects, others } of now) {
        const seen = [];
        for (const r of rects) {
          for (let y = Math.floor(r.top * scale); y < Math.min(w.height, Math.ceil(r.bottom * scale)); y++) {
            for (let x = Math.floor(r.left * scale); x < Math.min(w.width, Math.ceil(r.right * scale)); x++) {
              const i = 4 * (y * w.width + x), d = [0, 1, 2].map((k) => w.data[i + k] - b.data[i + k]);
              // The same step in red, green and blue is a letter; anything else moved behind it between two pictures.
              if (d[0] > 127 && Math.abs(d[0] - d[1]) < 12 && Math.abs(d[0] - d[2]) < 12 && !others.some((o) => x / scale >= o.left - 1 && x / scale <= o.right + 1 && y / scale >= o.top - 1 && y / scale <= o.bottom + 1)) seen.push(ratio(color, c.data[i], c.data[i + 1], c.data[i + 2]));
            }
          }
        }
        if (seen.length < 4) continue; // nobody sees it here
        const worst = seen.sort((p, q) => p - q)[Math.floor(seen.length * 0.02)];
        if (word.worst === null || worst < word.worst) { word.worst = worst; word.at = { y: scrollY, left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)), right: Math.max(...rects.map((r) => r.right)), bottom: Math.max(...rects.map((r) => r.bottom)) }; }
      }
    },
    low: () => words.filter((w) => w.look && w.worst !== null && w.worst < w.need).map((w) => ({ said: `${w.el.tagName.toLowerCase()}.${w.el.className || ''} "${w.node.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)}" ${w.worst.toFixed(2)}`, at: w.at })),
    /** The faint words, set aside to be read again, and the places on the page to look from. */
    doubt() {
      const faint = words.filter((w) => w.look && w.at && w.worst < w.need);
      for (const w of faint) { w.first = { worst: w.worst, at: w.at }; w.worst = null; }
      return [...new Set(faint.map((w) => w.first.at.y))].sort((a, b) => a - b);
    },
    /** The better of the two readings stands; a word the second look didn't see keeps its first. */
    settle() { for (const w of words) if (w.first && (w.worst === null || w.worst < w.first.worst)) { w.worst = w.first.worst; w.at = w.first.at; } },
    /** How many of the words looked at were seen on some screen. */
    seen: () => words.filter((w) => w.look && w.worst !== null).length,
  };
})()"""

# The screen as it stays: finished transitions, the pictures on it here, two frames drawn.
# Settled, or said why not: each wait ends by itself, so a screen Chrome paints no frame of, or a font that never comes, can't hold the
# check for good (2026-12-26: no answer in 300 s, on a page nobody could name). Answers what it gave up waiting for, or null.
SETTLED = """(async () => {
  const late = [];
  const within = (ms, what, promise) => Promise.race([promise, new Promise((ok) => setTimeout(() => { late.push(what); ok(); }, ms))]);
  const frame = () => within(3000, 'a frame', new Promise((ok) => requestAnimationFrame(() => setTimeout(ok))));
  const finish = () => { for (const a of document.getAnimations()) { const end = a.effect?.getComputedTiming().endTime; if (Number.isFinite(end)) a.finish(); } };
  finish();
  await frame();
  const loading = [...document.images].filter((i) => !i.complete && i.getBoundingClientRect().top < innerHeight && i.getBoundingClientRect().bottom > 0);
  await Promise.race([Promise.all(loading.map((i) => i.decode().catch(() => {}))), new Promise((ok) => setTimeout(ok, 3000))]);
  await within(10000, 'the fonts', document.fonts.ready);
  let count = -1;
  for (let n = 0; n < 20 && count !== performance.getEntriesByType('resource').length; n++) { count = performance.getEntriesByType('resource').length; await new Promise((ok) => setTimeout(ok, 60)); }
  finish();
  await frame(); await frame();
  return late.length ? location.pathname + ' at ' + Math.round(scrollY) + ' px: waited in vain for ' + [...new Set(late)].join(' and ') : null;
})()"""


_read = {}


def _settle(chrome):
    """Waits for the screen to settle, and says so in the log when it never quite did."""
    late = chrome.evaluate(SETTLED)
    if late:
        print(f"     {late}", flush=True)


def _look(chrome):
    """The three pictures of the screen as it stands, and what they say of its words."""
    _settle(chrome)
    for _ in range(3):
        chrome.evaluate("__eyes.fill('')")
        pictures = []
        if chrome.evaluate("__eyes.hold()"):
            for fill in ("#fff", "#000", "transparent"):
                chrome.evaluate(f"__eyes.fill({json.dumps(fill)})")
                pictures.append(chrome.send("Page.captureScreenshot", {"format": "png", "optimizeForSpeed": True})["data"])
        still = chrome.evaluate("__eyes.still()")
        chrome.evaluate("__eyes.fill(null)")
        if still and pictures:
            chrome.evaluate(f"__eyes.read({', '.join(json.dumps(p) for p in pictures)})")
        if still:
            break
        _settle(chrome)


@contextmanager
def no_pictures(chrome):
    """The pages opened inside get no picture at all, as on a slow connection: what's left under a painting is the page's own color."""
    said = len(chrome.errors)
    chrome.send("Network.enable")  # without it Chrome takes the list and blocks nothing
    chrome.send("Network.setCacheDisabled", {"cacheDisabled": True})
    chrome.send("Network.setBlockedURLs", {"urls": ["*.avif*", "*.webp*", "*.png*", "*.jpg*"]})
    try:
        yield
    finally:
        chrome.send("Network.setBlockedURLs", {"urls": []})
        chrome.send("Network.setCacheDisabled", {"cacheDisabled": False})
        chrome.send("Network.disable")
        del chrome.errors[said:]  # each picture held back is an error in the console


def low_contrast(chrome, shots=None, bare=False):
    """What _low_contrast says. A page whose own script never ends answers nothing, not even SETTLED's waits, so the call that gave up
    on it says which page it was (`shots`: the page, theme, width and hour)."""
    try:
        return _low_contrast(chrome, shots, bare)
    except TimeoutError as error:
        raise TimeoutError(f"{shots or 'a page without a name'}: {error}") from error


def _low_contrast(chrome, shots, bare):
    """Every word of the page that's too faint for what's behind it, the faintest first. `shots`: a name for the pictures of them, kept in
    shots/contrast. A word painted just as this run has read it on the page before (most are, in another theme) isn't looked at again.
    `bare`: the page was opened without its pictures (no_pictures), so nothing read with them counts for it."""
    began = time.monotonic()
    _settle(chrome)
    chrome.evaluate(f"void {EYES}")
    keys = [hashlib.sha256(f"{bare} {key}".encode()).hexdigest() for key in chrome.evaluate("__eyes.keys()")]
    chrome.evaluate(f"__eyes.know({json.dumps([_read.get(key) for key in keys])})")
    y = chrome.evaluate("scrollY")
    turns = 0
    # The screen it opens on first, then each next word nobody has seen yet, near the top of its screen but under a bar that stays.
    while turns < 80 and (turns or chrome.evaluate('__eyes.next(0)') is not None):
        turns += 1
        _look(chrome)
        following = chrome.evaluate(f"__eyes.next({y + 1})")
        if following is None:
            break
        y = max(following, y + 1)
        chrome.evaluate(f"scrollTo({{ top: {y} - Math.min(160, innerHeight / 4), behavior: 'instant' }})")
    # A word found faint is looked at once more, where it was: a button whose ground came in between two pictures isn't faint twice.
    for y in chrome.evaluate("__eyes.doubt()"):
        chrome.evaluate(f"scrollTo({{ top: {y}, behavior: 'instant' }})")
        _look(chrome)
    chrome.evaluate("__eyes.settle()")
    _read.update(zip(keys, chrome.evaluate("__eyes.readings()")))
    low = sorted(chrome.evaluate("__eyes.low()"), key=lambda one: float(one["said"].rsplit(" ", 1)[1]))
    if low and shots:
        SHOTS.mkdir(parents=True, exist_ok=True)
        for index, one in enumerate([one for one in low if one["at"]][:5]):
            at = one["at"]
            chrome.evaluate(f"scrollTo({{ top: {at['y']}, behavior: 'instant' }})")
            _settle(chrome)
            clip = {"x": max(0, at["left"] - 24), "y": max(0, at["top"] - 24) + chrome.evaluate("scrollY"), "width": at["right"] - at["left"] + 48, "height": at["bottom"] - at["top"] + 48, "scale": 1}
            name = re.sub(r"[^a-z0-9]+", "-", f"{shots} {index + 1}".lower()).strip("-")
            (SHOTS / f"{name}.png").write_bytes(base64.b64decode(chrome.send("Page.captureScreenshot", {"format": "png", "clip": clip})["data"]))
    chrome.evaluate("scrollTo({ top: 0, behavior: 'instant' })")
    came = chrome.evaluate("[...document.images].filter((i) => i.naturalWidth > 0 && /\\.(avif|webp|png|jpg)/.test(i.currentSrc)).map((i) => i.currentSrc.split('/').pop())") if bare else []
    seen = {f"a picture came though all are held back: {name}": None for name in came[:3]}
    for one in low:
        seen.setdefault(one["said"], None)
    if os.environ.get("SHOW_LOOKS"):
        print(f"     {shots or chrome.evaluate('location.pathname.slice(0, 40)')}: {turns} screens, {chrome.evaluate('__eyes.looked()')} words looked at, {time.monotonic() - began:.1f} s", flush=True)
    return list(seen)


# A page with words whose reading is known: id, whether it must be reported.
CASES = """<!DOCTYPE html><html><meta charset="utf-8"><style>
body { margin: 0; background: #fff; font: 16px/1.4 Arial; color: #222 } p { position: relative; margin: 0 0 14px; padding: 8px; width: 340px }
.night { background: #101440 linear-gradient(#101440, #101440) } .half::before { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(90deg, #fff 60%, #333 60%) } .half { z-index: 0 }
</style><body>
<p class="plain" data-ok>Dark words on a plain page</p>
<p class="plain" style="color:#bbb" data-low>Faint words on a plain page</p>
<p class="wrap" data-ok><span style="position:absolute;inset:0;background:linear-gradient(#101440,#101440)"></span><b style="position:relative;color:#fff">Cream words on a painted sibling</b></p>
<p class="wrap" data-low><span style="position:absolute;inset:0;background:linear-gradient(#fdf6e8,#fdf6e8)"></span><b style="position:relative;color:#fff">White words on a pale painting</b></p>
<p class="half" data-low>Dark words that run on into the dark</p>
<p class="wrap" style="color:#777;background:#777" data-low>Words of the ground's own color</p>
<p class="wrap" data-low><span style="position:absolute;inset:0;background:linear-gradient(#fff,#fff)"></span><b style="position:relative;color:#ddd;text-shadow:0 0 6px #000,0 0 6px #000">Only a shadow holds these</b></p>
<p class="wrap" style="font-size:26px;color:#888" data-ok>Large words need less</p>
<p class="wrap" style="color:#bbb" data-ok><span style="position:absolute;inset:0;background:#fff;z-index:2"></span>Faint, but nobody sees them</p>
<p class="wrap night" style="color:#fff;margin:0" data-ok>Words on the night above</p>
<p class="wrap" style="background:#fff linear-gradient(#fff,#fff);margin-top:-20px;padding-top:20px;clip-path:inset(18px 0 0)" data-ok>Dark words whose box reaches into it</p>
<div style="position:sticky;top:0;height:50px;z-index:3;background:#101440 linear-gradient(#101440,#101440);color:#fff;overflow:hidden"><p data-ok>A bar that stays over the rest</p></div>
<p class="wrap" style="background:#a04000 linear-gradient(#a04000,#a04000);color:#fff" data-ok><span style="position:absolute;width:1px;height:1px;overflow:hidden;color:#a04000">Hidden name</span><b aria-hidden="true">S</b> A disc's letter over a hidden name</p>
<p class="wrap" style="background:#101440 linear-gradient(#101440,#101440);color:#fff" data-ok>Words under a closed menu<svg width="90" height="20"><text x="2" y="15" fill="currentColor">drawn ones</text></svg><details style="position:absolute;left:0;top:0"><summary style="display:none"></summary><div style="position:absolute;left:0;top:8px;width:300px;color:#101440">A closed menu's words lie here, unseen</div></details></p>
<p style="height:1500px"></p>
<p class="wrap" data-low><span style="position:absolute;inset:0;background:linear-gradient(#fff,#fff)"></span><b style="position:relative;color:#bbb">Faint, far down the page</b></p>
"""


class _Stuck:
    """A browser whose page never answers."""

    def evaluate(self, expression):
        raise TimeoutError("Runtime.evaluate: no answer in 300 s")


def test():
    failures = []
    try:
        low_contrast(_Stuck(), "/songs stage-dark 390px 9h")
        failures.append("a page that never answers was read")
    except TimeoutError as error:
        if str(error) != "/songs stage-dark 390px 9h: Runtime.evaluate: no answer in 300 s":
            failures.append(f"a page that never answers isn't named: {error}")
    for width, mobile in ((390, True), (1280, False)):
        chrome = Chrome(None, width, 900, mobile)
        try:
            chrome.goto("data:text/html;base64," + base64.b64encode(CASES.encode()).decode(), "document.readyState === 'complete'")
            said = low_contrast(chrome)
            for mark in ("ok", "low"):
                for text in chrome.evaluate(f"[...document.querySelectorAll('[data-{mark}]')].map((p) => p.textContent.trim().slice(0, 30))"):
                    if any(f'"{text}"' in one for one in said) != (mark == "low"):
                        failures.append(f"{width}px: {'missed' if mark == 'low' else 'reported'}: {text} ({said})")
            # Read again, as another theme's page is: the same answers from memory, and only a word that changed is looked at.
            if low_contrast(chrome) != said:
                failures.append(f"{width}px: a second reading differs")
            chrome.evaluate("document.querySelector('.night').style.color = '#445'")
            if not any("Words on the night above" in one for one in low_contrast(chrome)):
                failures.append(f"{width}px: a word that changed color wasn't read again")
        finally:
            chrome.close()
    print("ok   eyes: its own cases" if not failures else "FAIL eyes\n     " + "\n     ".join(failures))
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    test()
