"""Fails on a way to the Plus page whose `from` the page doesn't know (2026-12-07: a sale from a learning track, Practise
away, the first AI choir or a course's end was recorded as Settings', as views/plus.js knew only some of them). Every
`from` used in js/ and in the site's own links (server/app, server/resources/views) must be in views/plus.js's FROM (what
the page says first) and in usage.js's PLUS_FROMS (what's counted and sent with Checkout); every link to /plus in the app
says where it's from; and a `from` made in code must be one this check can read (DYNAMIC). Run by tool/test.sh.
"""
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
REPO = WEB.parent
plus = (WEB / "js/views/plus.js").read_text()
usage = (WEB / "js/usage.js").read_text()
known = set(re.findall(r"^    '?([a-z_\-]+)'?: (?:null|\{)", re.search(r"^const FROM = \{\n(.*?)^\};", plus, re.M | re.S).group(1), re.M))
counted = set(re.findall(r"'([a-z_\-]+)'", re.search(r"PLUS_FROMS = \[([^\]]*)\]", usage).group(1)))

# A `from` given by a variable: where its values are read from (a file and a pattern), so a new one is still checked.
DYNAMIC = {
    "PRIVATE_MOMENT": ("js/components/private-plus.js", r"PRIVATE_MOMENT = '([a-z_]+)'"),
    "PART_LIMIT_MOMENT": ("js/components/part-limit.js", r"PART_LIMIT_MOMENT = '([a-z_]+)'"),
    "videoPlus": ("js/components/share.js", r"^    (video_[a-z]+): \{ title: tk\("),
    "trackFrom": ("js/views/studio.js", r"trackFrom(?:: | = )(?:\$event\.pack \? )?'([a-z_]+)'(?: : '([a-z_]+)')?"),
    "plusFor": ("js/views/studio.js", r"PLUS_TITLES = \{([^}]*)\}"),
    "surface": ("js/components/plus-high.js", r"^    ([a-z_]+): \{ title: tk\("),
}
MAKERS = {"js/components/plus-moment.js", "js/components/flight-plus.js", "js/components/plus-high.js", "js/components/paused-note.js"}  # they pass on the `from` they're given
TAG = re.compile(r"<(?:PlusMoment|FlightPlus|PausedNote|TrackSheet)\b((?:[^>\"]|\"[^\"]*\")*)>")
problems, used = [], []

for path in sorted((WEB / "js").rglob("*.js")):
    name, text = str(path.relative_to(WEB)), path.read_text()
    at = lambda m: f"{name}:{text.count(chr(10), 0, m.start()) + 1}"
    for m in re.finditer(r"/plus\?from=([a-z_\-]*)", text):
        if m.group(1):
            used.append((m.group(1), at(m)))
        elif name not in MAKERS:
            problems.append(f"{at(m)}: a `from` this check can't read (write it out, or add it to DYNAMIC)")
    for m in re.finditer(r"""(?:navigate\(|href=)\\?['"`]+/plus['"`]""", text):
        problems.append(f"{at(m)}: a link to /plus that doesn't say where it's from (?from=)")
    for m in TAG.finditer(text):
        plain, bound = re.search(r'\sfrom="([a-z_\-]+)"', m.group(1)), re.search(r'\s:from="([^"]+)"', m.group(1))
        if plain:
            used.append((plain.group(1), at(m)))
        elif bound and bound.group(1) not in DYNAMIC:
            problems.append(f"{at(m)}: :from=\"{bound.group(1)}\" isn't in DYNAMIC, so its values aren't checked")
    for m in re.finditer(r"<PlusHighCard\b[^>]*?\ssurface=\"([a-z_]+)\"|plusHighDue\('([a-z_]+)'\)|keepNext\([^()]*(?:\([^()]*\))?[^()]*, '([a-z_]+)'\)", text):
        used.append((next(g for g in m.groups() if g), at(m)))

for name, (path, pattern) in DYNAMIC.items():
    text, values = (WEB / path).read_text(), set()
    for m in re.finditer(pattern, text, re.M | re.S):
        for group in filter(None, m.groups()):
            values |= set(re.findall(r"(?:^|[{,\n])\s*([a-z_]+):\s", group)) if ":" in group else {group}
    if not values:
        problems.append(f"{path}: nothing found for {name} (the code moved: update DYNAMIC)")
    used += [(v, f"{path} ({name})") for v in values]

for folder in ("server/app", "server/resources/views"):
    for path in sorted((REPO / folder).rglob("*.php")):
        text = path.read_text()
        for m in re.finditer(r"/plus\?from=([a-z_\-]+)", text):
            used.append((m.group(1), f"{path.relative_to(REPO)}:{text.count(chr(10), 0, m.start()) + 1}"))

for value, where in used:
    if value not in known:
        problems.append(f"{where}: from={value} isn't in views/plus.js's FROM: the page says nothing of it")
    if value not in counted:
        problems.append(f"{where}: from={value} isn't in usage.js's PLUS_FROMS: its sales read as another place's")
problems += [f"views/plus.js: FROM has {v}, which usage.js's PLUS_FROMS doesn't" for v in sorted(known - counted)]
for line in problems:
    print(line)
print(f"plus from: {len(set(v for v, _ in used))} ways in, {len(problems)} problems")
sys.exit(1 if problems else 0)
