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
# A title the browser hyphenates breaks a word mid-way at title size ("Your com- / fortable note", 2026-12-17): never.
HYPHENS = re.compile(r"\bhyphens-auto\b")
# Not lesson or course screens (the choir, the studio, Sing, the appearance panel, every page's header): left as they
# are, by the plan's scope (batch 5, 2026-12-17). A count only goes down.
LEFT = {
    "components/choir-waiting.js": 1,
    "components/page.js": 1,
    "components/sing/choir-review.js": 1, "components/sing/choir-take.js": 2,
    "components/sing/coach.js": 1, "components/sing/stage.js": 2,
    "components/studio.js": 1, "components/theme-switch.js": 1,
    "views/own-choir.js": 1,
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
    for number, line in enumerate(path.read_text().splitlines(), 1):
        if HYPHENS.search(line) and "<table" not in line:  # a narrow table's cells may hyphenate
            problems.append(f"js/{name}:{number}: hyphens-auto: a title never breaks mid-word (design-rules, Titles never hyphenate)")
    if len(found) > LEFT.get(name, 0):
        for number, piece in found:
            problems.append(f"js/{name}:{number}: {piece} written out: use components/lesson-ui.js ({len(found)} here, {LEFT.get(name, 0)} allowed)")
for problem in problems:
    print(problem)
print(f"lesson ui: {len(problems)} problems")
sys.exit(1 if problems else 0)
