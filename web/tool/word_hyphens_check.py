"""A word's own hyphen never shows as two (2026-12-27: five of the app's pieces would have shown "one--horse").

In a song's words "-" after a syllable says its word goes on, and "--" that the word has a hyphen there itself (one-horse,
Star-spangled). What shows a syllable takes that out: `.replace('--', '-')` keeps the word's hyphen as one, `.replace(/-$/, '')`
does where syllables are joined into words, js/glass.js's gemWord drops both. So in js/components, js/views, js/public and
js/embed every place that reads a note's `lyric` or a `syllable` does one of those, only asks about it (is there one, does it
go on), or is listed in PASSES with why it may show or hand it on as it's written. So does every `s.text` in a template where s
is one of a word's or a line's syllables. A new place fails here until it's one of the three.

    python3 -I tool/word_hyphens_check.py           # the app's code (tool/test.sh)
    python3 -I tool/word_hyphens_check.py --test    # its own cases (tool/test.sh)
"""
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
FOLDERS = ("components", "views", "public", "embed")
COMMENT = re.compile(r"/\*.*?\*/|(?<![:'\"\w])//[^\n]*|<!--.*?-->", re.S)

# A read of a syllable, and what may follow it that isn't showing it.
READ = re.compile(r"(?P<of>!?[\w$.?\[\]()]*?[\w$\])])(?P<dot>\?\.|\.)(?P<field>lyric|syllable)\b(?!\s*(?:=(?!=)|:))")
FALLBACK = r"(?:\s*\?\?\s*'')?\)?"
HANDLED = re.compile(r"(?:\?\.trim\(\))?" + FALLBACK + r"\??\.(?:replace|endsWith|startsWith|length)\b")
ASKED = re.compile(r"\s*(?:&&|\|\|\s*\w+\.br\b|\?(?![.?])|[=!]==)|\)*\s*(?:\?(?![.?])|&&)|\"[ >]")
PREDICATE = re.compile(r"\.(?:filter|some|every|find|findIndex|findLast|findLastIndex)\(\(?[\w$, ]+\)?\s*=>\s*[^{}]*$")
LOOP = re.compile(r"v-for=\"\(?(\w+)(?:,\s*\w+)*\)?\s+in\s+(?:\w+\.)*(?:word|syllables)\"")

# Places that hand a syllable on, or show it as it's written, on purpose: the file, the code, and why.
PASSES = {
    ("components/create/editor.js", ":value=\"note.lyric ?? ''\""): "a syllable's own box: what was typed is what's edited",
    ("components/create/editor.js", "this.word = this.note"): "the same, typed note by note",
    ("components/exercise.js", "lyric: n.lyric ?? null, vibrato"): "an exercise's notes laid out: noteWord and wordsAbove show them",
    ("components/one-path.js", "onSyllable(template, part, def.syllable)"): "a lesson's one sung sound (\"oo\"), never a word's part",
    ("components/wave-lane.js", "{{ exercise.lyric ?? '' }}"): "the same",
    ("components/sing/parts.js", "partSaying(p.name"): "js/sing.js's partSaying takes every hyphen off",
    ("views/sing.js", "partSaying(this.partName"): "the same",
    ("components/sing/recorded.js", "trouble.lyric"): "js/report.js has cleaned it",
    ("components/song-moment.js", "({ text: n.lyric, seconds: n.beat * perBeat })"): "the tune's words: the template's s.text shows them",
    ("public/demos/chord-builder.js", "el('span', { text: note.lyric })"): "the demo's own tune, written there",
    ("public/lanes.js", "syllable(n.lyric)"): "its syllable() takes every hyphen off",
    ("embed/lane.js", "({ beat: n.beat, text: n.lyric })"): "js/lane-painter.js cleans what it paints",
    ("embed/lane.js", "emit('note'"): "told to the page around the lane, as the song's written",
}


def without_comments(code):
    return COMMENT.sub(lambda m: re.sub(r"[^\n]", " ", m[0]), code)


def shown_raw(code):
    """[(line, the code there)] for each syllable read and neither cleaned nor only asked about."""
    code = without_comments(code)
    found = []

    def add(at):
        line = code.count("\n", 0, at) + 1
        found.append((line, code[code.rfind("\n", 0, at) + 1:(code + "\n").index("\n", at)].strip()))

    for m in READ.finditer(code):
        after = code[m.end():m.end() + 60]
        before = code[max(0, m.start() - 160):m.start()]
        if code[m.start() - 1:m.start()] == "'":  # a words' key: 'create.edit.syllable'
            continue
        if HANDLED.match(after) or m["of"].startswith("!") or ASKED.match(after):
            continue
        if PREDICATE.search(before.rsplit("\n", 1)[-1]) and re.match(r"\s*(?:\)|&&|\|\|)", after):
            continue
        add(m.start())
    for name in set(LOOP.findall(code)):
        for m in re.finditer(r"\{\{[^}]*?\b" + name + r"\.text\b(?!\.(?:replace|endsWith)\()[^}]*\}\}", code):
            add(m.start())
    return sorted(set(found))


def test():
    raw = [
        "{{ n.lyric }}",
        "<span v-if=\"p.syllable\" translate=\"no\">{{ p.syllable }}</span>",
        "const text = n.lyric?.trim();",
        "return n.lyric || this.name(n.pitch);",
        "return n.lyric || '';",
        "t('course.turns.note', { n: number, sound: n.lyric })",
        "const word = this.waitNote?.lyric?.trim();",
        "<span v-for=\"s in word\" :key=\"s.i\">{{ s.text }}</span>",
        "<template v-for=\"(s, k) in line.syllables\" :key=\"k\"><b>{{ s.text }}{{ s.text.endsWith('-') ? '' : ' ' }}</b></template>",
        "notes.map((n) => ({ word: n.lyric ?? '' }))",
    ]
    fine = [
        "{{ n.lyric.replace('--', '-') }}",
        "{{ (n.lyric ?? '').replace(/-$/, '') }}",
        "const text = n.lyric?.trim().replace('--', '-');",
        "<span v-if=\"p.syllable\">{{ p.syllable.replace('--', '-') }}</span>",
        "return n.lyric?.replace('--', '-') || this.name(n.pitch);",
        "<span v-for=\"s in word\">{{ s.text.replace('--', '-') }}{{ s.text.endsWith('-') ? '' : ' ' }}</span>",
        "notes.filter((n) => n.lyric).length",
        "if (!note.lyric || note.lyric.endsWith('-')) return;",
        "// n.lyric as it's written",
        "note.lyric = null;",
        "{{ t('create.edit.syllable') }}",
        "<p v-for=\"p in lines\">{{ p.text }}</p>",
    ]
    wrong = [f"not seen: {c}" for c in raw if not shown_raw(c)] + [f"seen for nothing: {c}" for c in fine if shown_raw(c)]
    print("\n".join(["FAIL tool/word_hyphens_check.py's own cases:", *wrong]) if wrong else f"word hyphens: {len(raw) + len(fine)} cases")
    return 1 if wrong else 0


def main():
    if sys.argv[1:] == ["--test"]:
        return test()
    bad, used, files = [], set(), 0
    for folder in FOLDERS:
        for path in sorted((WEB / "js" / folder).rglob("*.js")):
            files += 1
            name = path.relative_to(WEB / "js").as_posix()
            for line, code in shown_raw(path.read_text(encoding="utf-8")):
                passed = [key for key in PASSES if key[0] == name and key[1] in code]
                used.update(passed)
                if not passed:
                    bad.append(f"js/{name}:{line}: {code[:180]}")
    bad += [f"PASSES names code that's gone: {name}: {code}" for name, code in PASSES if (name, code) not in used]
    if bad:
        print("FAIL a syllable is read as it's written, so a word's own hyphen would show as two (.replace('--', '-'); see tool/word_hyphens_check.py):")
        print("\n".join(bad))
        return 1
    print(f"word hyphens: {files} files, a word's own hyphen shows as one")
    return 0


sys.exit(main())
