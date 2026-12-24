"""A module that uses another module's name says where it comes from (2026-12-24: joining branches lost the import of
kite-game.js's startOf from views/kite.js, nothing said so until it ran, and a flight stopped in its first line stood
still for good). Every name some module of ours exports, used in a module that neither imports nor declares it, fails
here, by its file and line. Only our own modules' names are looked for, so the browser's need no list; a name declared
anywhere in the file counts as declared. Templates are strings and are template_names_check.py's.

    python3 -I web/tool/lost_imports_check.py [web folder]
"""
import re
import sys
from pathlib import Path

WEB = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
NAME = re.compile(r"[A-Za-z_$][\w$]*")
TOKEN = re.compile(r"[A-Za-z_$][\w$]*|\d[\w.]*|=>|\.\.\.|\?\.(?!\d)|[^\s\w]")
TEMPLATE_STOP = re.compile(r"[\\`]|\$\{")
# What a slash after one of these begins: a regular expression, not a division.
BEFORE_REGEX = set("(,=:[!&|?{};+-*%<>~^") | {"=>", "...", "return", "typeof", "case", "of", "in", "do", "else", "void", "delete", "await", "yield"}
NOT_METHODS = {"if", "for", "while", "switch", "catch", "function"}


def tokens(source):
    """The code's tokens as (text, line), with comments left out, and a string, a template's text or a regular expression as '\"\"'. What's in a template's ${...} is code."""
    out, i, line, inside = [], 0, 1, []  # inside: for each open template, how many braces are open in its ${...}, or None in its text
    while i < len(source):
        ch = source[i]
        if inside and inside[-1] is None:
            if source.startswith("${", i):
                inside[-1] = 0
                out.append(("(", line))
                i += 2
            elif ch == "`":
                inside.pop()
                out.append(('""', line))
                i += 1
            else:
                end = i + 2 if ch == "\\" else TEMPLATE_STOP.search(source, i + 1).start()
                line += source.count("\n", i, end)
                i = end
            continue
        if ch.isspace():
            line += ch == "\n"
            i += 1
        elif source.startswith("//", i):
            end = source.find("\n", i)
            i = len(source) if end < 0 else end
        elif source.startswith("/*", i):
            end = source.index("*/", i) + 2
            line += source.count("\n", i, end)
            i = end
        elif ch in "'\"":
            i += 1
            while source[i] != ch:
                i += 2 if source[i] == "\\" else 1
            i += 1
            out.append(('""', line))
        elif ch == "`":
            inside.append(None)
            i += 1
        elif ch == "/" and (not out or out[-1][0] in BEFORE_REGEX):
            i, group = i + 1, False
            while source[i] != "/" or group:
                if source[i] == "\\":
                    i += 1
                elif source[i] in "[]":
                    group = source[i] == "["
                i += 1
            i += 1
            out.append(('""', line))
        else:
            if inside and ch == "}" and inside[-1] == 0:
                inside[-1] = None
                out.append((")", line))
                i += 1
                continue
            if inside and ch in "{}":
                inside[-1] += 1 if ch == "{" else -1
            text = TOKEN.match(source, i).group(0)
            out.append((text, line))
            i += len(text)
    return out


def pairs(words):
    """Where each bracket opened is closed, and each closed one opened."""
    match, open_ = {}, []
    for i, word in enumerate(words):
        if word in ("(", "[", "{"):
            open_.append(i)
        elif word in (")", "]", "}") and open_:
            match[i] = open_.pop()
            match[match[i]] = i
    return match


def read(source):
    """What a module exports, what it declares anywhere, and where each name it uses is first used."""
    code = tokens(source)
    words = [text for text, _ in code]
    match = pairs(words)
    at = lambda i: words[i] if 0 <= i < len(words) else ""
    exports, declared, used = set(), set(), {}

    def binds(start, end):
        """The names a pattern or a list of parameters gives: all but the keys in it, and what a default asks for."""
        i = start
        while i < end:
            word = words[i]
            if word == "=":  # a default: to the next comma at this depth
                while i < end and words[i] not in (",", "}", "]", ")"):
                    i = match[i] if words[i] in ("(", "[", "{") else i
                    i += 1
                continue
            if NAME.fullmatch(word) and at(i + 1) != ":":
                declared.add(word)
            i += 1

    for i, word in enumerate(words):
        if word in ("const", "let", "var"):
            j = i + 1
            while True:  # each of `a = 1, { b } = c`
                end = match.get(j, j) + 1
                binds(j, end)
                exports.update(n for n in words[j:end] if at(i - 1) == "export" and NAME.fullmatch(n))
                depth_end = end
                while depth_end < len(words) and at(depth_end) not in (",", ";", ")", "}", "]", "of", "in", "const", "let", "function", "return", "export"):
                    depth_end = match.get(depth_end, depth_end) + 1 if at(depth_end) in ("(", "[", "{") else depth_end + 1
                if at(depth_end) != "," or not (NAME.fullmatch(at(depth_end + 1)) or at(depth_end + 1) in ("{", "[")):
                    break
                j = depth_end + 1
        elif word in ("function", "class"):
            j = i + 2 if at(i + 1) == "*" else i + 1
            if NAME.fullmatch(at(j)) and at(j) != "extends":
                declared.add(words[j])
                before = i - 2 if at(i - 1) in ("async", "default") else i - 1
                if at(before) == "export":
                    exports.add(words[j])
        elif word == "import" and at(i + 1) not in ("(", "."):
            j = i + 1
            while at(j) not in ("from", '""'):
                if NAME.fullmatch(words[j]) and at(j + 1) != "as":
                    declared.add(words[j])
                j += 1
        elif word == "export" and at(i + 1) == "{":
            end = match[i + 1]
            exports.update(words[j] for j in range(i + 2, end) if NAME.fullmatch(words[j]) and at(j + 1) != "as")
            if at(end + 1) == "from":
                declared.update(words[i + 2:end])
        elif word == "=>":
            binds(match[i - 1] + 1, i - 1) if at(i - 1) == ")" else declared.add(at(i - 1))
        elif word == "(" and i in match and at(match[i] + 1) == "{" and at(i - 1) not in ("if", "for", "while", "switch"):
            binds(i + 1, match[i])  # a function's, a method's or a catch's

    opened = []  # the bracket each token is in
    for i, word in enumerate(words):
        if word in (")", "]", "}") and opened:
            opened.pop()
        in_braces = bool(opened) and words[opened[-1]] == "{"
        if word in ("(", "[", "{"):
            opened.append(i)
        if not NAME.fullmatch(word) or at(i - 1) in (".", "?.") or at(i + 1) == "as":  # `x as y`, of an import or an export
            continue
        key = in_braces and at(i + 1) == ":" and at(i - 1) in ("{", ",", "}")
        method = at(i + 1) == "(" and i + 1 in match and at(match[i + 1] + 1) == "{" and word not in NOT_METHODS
        if not key and not method and not (word in ("get", "set") and NAME.fullmatch(at(i + 1))):
            used.setdefault(word, code[i][1])
    return exports, declared, used


def main():
    files = sorted([*(WEB / "js").rglob("*.js"), *(WEB / "tests").glob("*.js")])
    modules = {file: read(file.read_text()) for file in files}
    ours = set().union(*(exports for exports, _, _ in modules.values()))
    lost = [f"{file.relative_to(WEB)}:{line} uses {name}, which it never imports" for file, (_, declared, used) in modules.items() for name, line in sorted(used.items(), key=lambda use: use[1]) if name in ours - declared]
    print("\n".join(f"FAIL {one}" for one in lost) if lost else f"lost imports: {len(files)} modules, 0 problems")
    return 1 if lost else 0


if __name__ == "__main__":
    sys.exit(main())
