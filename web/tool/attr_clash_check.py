#!/usr/bin/env python3
"""No two components share a data-attribute that input.css styles by itself.

A rule that begins with a bare attribute ([data-song-card] { ... }, with no value and no other part to it) dresses every
element that carries it. On 2026-12-07 a new card took a name Home's library cards already had, and they wore its padding and
columns, live, with the new card switched off. So an attribute styled that way belongs to one file's templates: a second
file either picks another name, or the sharing is meant and is listed in SHARED.

    tool/attr_clash_check.py          # the problems; exits 1 on any
    tool/attr_clash_check.py --list   # every shared attribute, listed or not, with its files
"""
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
# Shared as of 2026-12-07, by the files that have it; one more file is a problem like any other.
SHARED = {
    # One look, meant: the same piece drawn in each (the lesson's end and the song's, a bar, a level, a printed page, the styleguide's copy).
    "data-chord-again-bar": ["js/components/chord-again.js", "js/components/chord-moment.js", "js/components/song-moment.js"],
    "data-choir-screen": ["js/components/sing/choir-review.js", "js/components/sing/choir-take.js", "js/views/own-choir.js"],
    "data-combo": ["js/components/exercise.js", "js/views/sing.js"],
    "data-end-level": ["js/components/lesson-complete.js", "js/components/results.js"],
    "data-end-place": ["js/components/lesson-complete.js", "js/components/results.js", "js/components/song-end.js"],
    "data-end-xp": ["js/components/lesson-complete.js", "js/components/results.js"],
    "data-lc-about": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lc-ahead": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lc-chip": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lc-go": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lc-head": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lc-line": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lc-list": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lc-tick": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lc-unit": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lc-ways": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-song-top": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lead": ["js/admin/styleguide-game.js", "js/components/home.js"],
    "data-lesson-complete": ["js/components/lesson-complete.js", "js/components/song-end.js"],
    "data-lesson-end": ["js/components/lesson-complete.js", "js/components/results.js", "js/components/song-end.js"],
    "data-lesson-path": ["js/components/course-map.js", "js/components/home.js"],
    "data-level-bar": ["js/admin/styleguide-game.js", "js/components/home.js", "js/components/lesson-complete.js", "js/components/results.js"],
    "data-loading": ["js/components/home-song.js", "js/components/home.js", "js/components/week-song.js", "js/views/projects.js"],
    "data-plan-step": ["js/components/home.js", "js/components/one-path.js"],
    "data-playing": ["js/components/chord-moment.js", "js/components/hear-first.js", "js/components/sing/chord-strip.js"],
    "data-print-page": ["js/views/print.js", "js/views/score-sheet.js"],
    "data-print-system": ["js/views/print.js", "js/views/score-sheet.js"],
    # One name by accident, staff screens only: rename these when next there.
    "data-ask": ["js/admin/singers.js", "js/admin/styleguide-game.js", "js/components/install.js", "js/components/session-wrap.js"],
    "data-home-question": ["js/admin/support.js", "js/components/home-question.js"],
    "data-paused": ["js/admin/choir-groups.js", "js/views/sing.js"],
}
BARE = re.compile(r"^\[(data-[a-z0-9-]+)\](?::[a-z-]+(?:\([^()]*\))?)*$")


def split(text, on):
    """`text` split on the characters `on`, outside any brackets."""
    out, depth, part = [], 0, ""
    for c in text:
        depth += (c in "([") - (c in ")]")
        if c in on and depth == 0:
            out.append(part)
            part = ""
        else:
            part += c
    return [p.strip() for p in [*out, part] if p.strip()]


def selectors(css):
    """Every style rule's selectors, one at a time, with its line."""
    css = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group()), css, flags=re.S)
    start = 0
    for m in re.finditer(r"[{};]", css):
        head = css[start:m.start()].strip()
        if m.group() == "{" and head and not head.startswith("@"):
            at = start + len(css[start:m.start()]) - len(css[start:m.start()].lstrip())
            for one in split(head, ","):
                if "[data-" in one:
                    yield one, css.count("\n", 0, at) + 1
        start = m.end()


def opens_on(selector):
    """The attributes a selector begins on alone, past the page's own state (:root[data-skin=game], html...)."""
    parts = [p for p in split(selector, " >+~\n\t") if not re.match(r"^(:root|html|body|:where\(:root|:is\(:root)", p)]
    if not parts:
        return []
    inner = re.match(r"^:(?:is|where)\((.*)\)$", parts[0], re.S)
    return [m.group(1) for p in (split(inner.group(1), ",") if inner else [parts[0]]) if (m := BARE.match(p))]


def worn(attrs):
    """The files whose templates put each of `attrs` on an element."""
    out = {}
    for path in sorted((WEB / "js").rglob("*.js")):
        text = path.read_text(encoding="utf-8")
        if not any(attr in text for attr in attrs):
            continue
        text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
        text = re.sub(r"^\s*(//|\*|/\*).*$", "", text, flags=re.M)
        for tag in re.finditer(r"<[a-zA-Z][\w-]*(?:\s+[^\s\"'=<>`]+(?:=\"[^\"]*\"|=[^\s\"'>]+)?)*\s*/?>", text):
            for attr in re.findall(r"\s:?(data-[a-z0-9-]+)(?=[\s=/>])", re.sub(r"=\"[^\"]*\"", "=", tag.group())):
                out.setdefault(attr, set()).add(str(path.relative_to(WEB)))
    return out


def main():
    styled = {}
    for selector, line in selectors((WEB / "css/input.css").read_text(encoding="utf-8")):
        for attr in opens_on(selector):
            styled.setdefault(attr, line)
    files = worn(styled)
    shared = {a: sorted(files[a]) for a in styled if len(files.get(a, ())) > 1}
    if "--list" in sys.argv:
        for attr in sorted(shared):
            print(f"{attr} (input.css:{styled[attr]}): {', '.join(shared[attr])}")
        print(f"{len(styled)} styled alone, {len(shared)} shared")
        return 0
    problems = [a for a in sorted(shared) if set(shared[a]) - set(SHARED.get(a, ()))]
    for attr in problems:
        print(f"css/input.css:{styled[attr]}: [{attr}] is styled by itself, and {' and '.join(shared[attr])} both have it: the rule dresses both (pick another name, or list it in tool/attr_clash_check.py)")
    print(f"attribute clashes: {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
