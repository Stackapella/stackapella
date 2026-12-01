"""A game button's words keep their spaces (ai-voice, 2026-12-01: half-letter spaces ran "Hear the chord", "Course map" and
"Not now" together on a phone): on the app's main screens at 320 and 390 px, in game mode, every visible button's label
draws each space at least half as wide as its font's own space, and never under 1.5 px (a quarter of a pixel letter read as no space at all). Game mode tightens a button's spaces on a phone (the
pixel face draws a whole letter for one), never to nothing. Serious mode's spaces are the font's own.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

# Each space in a visible button's label, against the letter before it: the narrowest, per label.
SPACES = """JSON.stringify((() => {
  // The font's own space, as drawn in the element's font with no word-spacing: a probe in the same style.
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;left:-9999px;top:0';
  document.body.append(probe);
  const natural = (cs) => {
    for (const k of ['font', 'fontSizeAdjust', 'letterSpacing', 'textTransform', 'fontFeatureSettings']) probe.style[k] = cs[k];
    probe.style.wordSpacing = 'normal';
    probe.textContent = 'n n'; const two = probe.getBoundingClientRect().width;
    probe.textContent = 'nn'; return two - probe.getBoundingClientRect().width;
  };
  const out = [...document.querySelectorAll('button, a[class*=btn], [class*=link], .seg-option, [role=button]')]
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => {
      let worst = null;
      const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const s = n.textContent;
        const own = natural(getComputedStyle(n.parentElement));
        if (!(own > 0)) continue;
        for (let i = 1; i < s.length - 1; i++) {
          if (s[i] !== ' ' || s[i - 1] === ' ' || s[i + 1] === ' ') continue;
          const r = document.createRange();
          const box = (a, b) => { r.setStart(n, a); r.setEnd(n, b); return r.getBoundingClientRect(); };
          const before = box(i - 1, i), after = box(i + 1, i + 2);
          if (Math.abs(after.top - before.top) > 2 || !before.width) continue; // the line breaks there: no gap to draw
          const gap = after.left - before.right;
          const ratio = gap / own;
          if (worst === null || ratio < worst.ratio) worst = { ratio: Math.round(ratio * 100) / 100, gap: Math.round(gap * 10) / 10, at: s.slice(Math.max(0, i - 8), i + 9) };
        }
      }
      return worst && { label: e.innerText.trim().replace(/\\s+/g, ' ').slice(0, 40), ...worst };
    }).filter(Boolean);
  probe.remove();
  return out;
})())"""
FLOOR = 0.5


def journey(f):
    f.go("/?api=mock&as=admin", "document.querySelector('#app header')")
    problems = []
    for width in (320, 390):
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 2, "mobile": True})
        for path in ("/", "/learn", "/plus", "/settings", "/create", "/songs", "/groups", "/learn/1-match"):
            f.go(path, "document.querySelector('#app header, #app h1, #app main')")
            time.sleep(0.8)
            for b in json.loads(f.js(SPACES)):
                if b["ratio"] < FLOOR or b["gap"] < 1.5:
                    problems.append(f"{path} at {width}: {b}")
        if width == 320:
            f.go("/", "document.querySelector('#app header')")
            time.sleep(0.6)
            f.shot("home-320")
    assert not problems, "spaces drawn too narrow:\n" + "\n".join(problems[:20])


if __name__ == "__main__":
    run("game_spaces", journey, sizes=("phone",))
