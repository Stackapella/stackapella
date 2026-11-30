r"""A template's attribute quotes are whole (ai-voice, 2026-11-30: settings.js's AI voices section had
`class=""scroll-mt-6 space-y-3"`, a doubled opening quote; Chrome drew the page anyway, so no flow saw it, while iOS
Safari threw on the stray attribute name and Settings broke for everyone who saw the section). For every template in
web/js (`template: \`...\``), an empty value followed at once by more of a name (`=""scroll`) is that typo. Fails naming
the file, the line and the text.

    python3 -I web/tool/template_attrs_check.py [file ...]
"""
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
TEMPLATE = re.compile(r"\btemplate:\s*`")
# An attribute's empty value with more of a value or a name straight after it: `class=""scroll-mt-6`.
DOUBLED = re.compile(r"""[\w:@.-]=""(?=[\w$:@.-])""")


def templates(source):
    """Each template literal's text and where it starts."""
    for m in TEMPLATE.finditer(source):
        start = m.end()
        end = start
        while end < len(source):
            if source[end] == "\\":
                end += 2
                continue
            if source[end] == "`":
                break
            end += 1
        yield start, source[start:end]


def problems_in(path):
    source = path.read_text(encoding="utf-8")
    out = []
    for start, text in templates(source):
        for m in DOUBLED.finditer(text):
            line = source.count("\n", 0, start + m.start()) + 1
            near = text[max(0, m.start() - 20):m.end() + 30].replace("\n", " ")
            out.append(f"{path.relative_to(WEB)}:{line}: a doubled quote in an attribute: …{near}…")
    return out


def main(argv):
    files = [Path(a).resolve() for a in argv] or sorted((WEB / "js").rglob("*.js"))
    problems = [p for f in files for p in problems_in(f)]
    for p in problems:
        print(p)
    print(f"template attributes: {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
