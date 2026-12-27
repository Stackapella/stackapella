"""Guards the words of the one look (docs/one-look-plan.md; run by tool/test.sh): a line of the app that names stars, XP or a streak
asks rewards() first, and no public word names the arcade look, which went on 2026-12-24. That no stylesheet names it either is
tool/one_look_css.py --check's.
"""
import json
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]

# Reward words in the app's own words. A key whose English names stars, XP or a streak is one: a line of the app that says it must ask
# rewards() on that line (Settings > Stars and badges; js/stores/appearance.js), or live in js/game/ or js/admin/, so nobody who turned
# them off is told about a star. The lines below are inside a block that asks already, each saying which.
# And no public word names the look that went on 2026-12-24 (docs/one-look-plan.md): GONE.
LOCALE = WEB / "locales" / "en.json"
JS = WEB / "js"
GONE = re.compile(r"\bgame mode\b|\bserious mode\b|\barcade\b|\bhigh scores?\b|\bstage (?:clear|select)\b|\bboss\b", re.I)
GONE_ALLOWED = {"newHere.retired"}  # the one line that says it went
GAME_WORD = re.compile(r"\bstars?\b|★|\bXP\b|\bcombos?\b|\bstreaks?\b", re.I)
WORDS_ALLOWED = {
    "components/home.js: results.levelLabel": "LevelBar, drawn only by CourseStats' v-if=\"rewards()\"",
    "components/home.js: results.levelXp": "LevelBar, drawn only by CourseStats' v-if=\"rewards()\"",
    "components/lesson-complete.js: results.xp": "rowMeasure's `earned`, empty without rewards()",
    "components/lesson-complete.js: results.dayStreak": "rowMeasure's `earned`, empty without rewards()",
    "components/results.js: results.xp": "LessonEnd's `earned`, shown only under v-if=\"rewards()\"",
    "components/results.js: results.dayStreak": "LessonEnd's `earned`, shown only under v-if=\"rewards()\"",
    "components/results.js: course.starsLabel": "StarDiscs, whose own template asks rewards()",
    "components/new-here.js: newHere.line": "newHereDue asks rewards()",
    "components/new-here.js: newHere.lineStars": "newHereDue asks rewards()",
    "components/new-here.js: newHere.retired": "says that stars, XP and badges are kept, once, on or off",
    "views/settings.js: settings.rewards.title": "the switch itself",
    "views/settings.js: settings.rewards.hint": "the switch's own help",
    "components/share.js: kite.end.stars": "a flight's share, the game's own (as views/kite.js)",
    "components/share.js: kite.share.anyone": "a flight's share, the game's own (as views/kite.js)",
    "components/flight-stars.js: kite.praise.stars": "a flight's end, the game's own (as views/kite.js)",
    "components/flight-stars.js: kite.praise.of": "a flight's end, the game's own (as views/kite.js)",
    "components/flight-stars.js: kite.praise.said": "a flight's end, the game's own (as views/kite.js)",
    "views/kite.js: kite.fact.best": "Fly the Song's own stars, whatever the switch says (docs/design-rules.md; Hillel, 2026-12-21)",
    "views/kite.js: kite.fact.bestBare": "Fly the Song's own stars, whatever the switch says (docs/design-rules.md; Hillel, 2026-12-21)",
    "views/kite.js: kite.fact.bestShort": "Fly the Song's own stars, whatever the switch says (docs/design-rules.md; Hillel, 2026-12-21)",
    "components/flight-picker.js: kite.fact.bestRings": "Fly the Song's own stars, whatever the switch says (docs/design-rules.md; Hillel, 2026-12-21)",
    "views/kite.js: kite.end.stars": "Fly the Song's own stars, whatever the switch says (docs/design-rules.md; Hillel, 2026-12-21)",
    "views/kite.js: kite.with.stars": "Fly the Song's own stars, whatever the switch says (docs/design-rules.md; Hillel, 2026-12-21)",
    "views/kite.js: kite.share.text": "Fly the Song's own stars, whatever the switch says (docs/design-rules.md; Hillel, 2026-12-21)",
    "views/kite.js: kite.paper.locked": "Fly the Song's own stars, whatever the switch says (docs/design-rules.md; Hillel, 2026-12-21)",
    "views/kite.js: kite.end.share": "Fly the Song's own stars, whatever the switch says (docs/design-rules.md; Hillel, 2026-12-21)",
}


def _strings(node, path=""):
    if isinstance(node, dict):
        for key, value in node.items():
            yield from _strings(value, f"{path}.{key}" if path else key)
    elif isinstance(node, str):
        yield path, node


def words(locale_text, js_files):
    """A reward word said on a line that doesn't ask rewards(), and any public word that names the arcade look."""
    said = dict(_strings(json.loads(locale_text)))
    keys = {k for k, s in said.items() if GAME_WORD.search(s) and not k.startswith(("admin.", "game.", "badges."))}
    found = [f"en.json: {k} names the arcade look: {s[:60]!r}" for k, s in said.items() if GONE.search(s) and k not in GONE_ALLOWED and not k.startswith(("admin.", "styleguide", "game."))]
    for name, text in js_files:
        if name.startswith(("admin/", "game/")):
            continue
        for number, line in enumerate(text.splitlines(), 1):
            if "rewards()" in line:
                continue
            for key in re.findall(r"""\b(?:t|tk)\(['"]([\w.]+)['"]""", line):
                if key in keys and f"{name}: {key}" not in WORDS_ALLOWED:
                    found.append(f"js/{name}:{number}: {key} names a reward: ask rewards() on that line")
    return found


if __name__ == "__main__":
    js_files = [(str(f.relative_to(JS)), f.read_text()) for f in sorted(JS.rglob("*.js"))]
    found = words(LOCALE.read_text(), js_files)
    for line in found:
        print(line)
    print(f"one look, its words: {len(found)} problems")
    sys.exit(1 if found else 0)
