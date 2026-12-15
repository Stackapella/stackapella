"""Lesson and course screens share their pieces (docs/design-rules.md, "Lesson screens share their pieces"; Hillel,
2026-12-15): an eyebrow, a pill button, an accent chip, a list card or a panel comes from js/components/lesson-ui.js,
never its own class string, so a style change there reaches every screen. A ratchet while the batches move the screens
over: each file not yet moved keeps at most the copies it had (LEFT), and a file not listed has none. Lower a count, or
drop the file, as its copies move; never raise one. The admin pages are out of scope.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PIECES = {
    "an eyebrow": re.compile(r"uppercase tracking-\["),
    "a pill button": re.compile(r"rounded-full border border-edge bg-panel px-"),
    "an accent chip": re.compile(r"rounded-full bg-accent/15 px-3 py-1"),
    "a list card": re.compile(r"divide-y divide-line overflow-hidden rounded-2xl"),
    "a panel": re.compile(r"rounded-3xl border border-edge bg-panel"),
}
# Copies still to move, by file (batches 2 to 5, 2026-12-15).
LEFT = {
    "components/choir-waiting.js": 1, "components/choose.js": 1, "components/chord-again.js": 1, "components/course-map.js": 3,
    "components/idea-voice.js": 1, "components/keep-song.js": 1, "components/page.js": 1, "components/results.js": 1,
    "components/session-wrap.js": 3, "components/sing/choir-review.js": 1, "components/sing/choir-take.js": 2,
    "components/sing/coach.js": 1, "components/sing/stage.js": 2, "components/skill-line.js": 1, "components/song-moment.js": 1,
    "components/studio.js": 1, "components/theme-switch.js": 1, "components/voice-capture.js": 1, "components/voice-card.js": 1,
    "components/whatsnext.js": 1, "views/learn.js": 2, "views/own-choir.js": 1, "views/plus-course.js": 3, "views/warmup.js": 1,
}

problems = []
for path in sorted((ROOT / "js").rglob("*.js")):
    name = str(path.relative_to(ROOT / "js"))
    if name == "components/lesson-ui.js" or name.startswith("admin/"):
        continue
    found = []
    for number, line in enumerate(path.read_text().splitlines(), 1):
        for piece, pattern in PIECES.items():
            found += [(number, piece)] * len(pattern.findall(line))
    if len(found) > LEFT.get(name, 0):
        for number, piece in found:
            problems.append(f"js/{name}:{number}: {piece} written out: use components/lesson-ui.js ({len(found)} here, {LEFT.get(name, 0)} allowed)")
for problem in problems:
    print(problem)
print(f"lesson ui: {len(problems)} problems")
sys.exit(1 if problems else 0)
