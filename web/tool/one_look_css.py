"""Takes the old game look out of the stylesheets we edit (docs/one-look-plan.md, step 2), without changing what anything looks like.

<html data-skin="game"> is never set any more (js/theme-boot.js, 2026-12-24), so in every css/*.css we write by hand:

- a selector that needs [data-skin='game'] can never match: it leaves its list, and a rule with none left goes, with its own
  comment; so does an @media, @supports, @container or @layer block left empty.
- :not([data-skin='game']) always matches, but counts as one attribute when two rules compete. On the root it becomes :root
  (":root:not([data-skin='game']) .a" is ":root:root .a"): the same elements and exactly the same specificity, so no rule's
  order against another can change.
- inside :is(), :not() and :has(), what can never match leaves the list only where the list's specificity stays as it was.
- a selector that needs one of the old look's own classes or hooks (OLD below: the arcade's pieces, the game toggle's) goes when
  no code names it any more: what draws nothing can't be styled.
- @keyframes and @font-face that only the removed rules named go too.

Anything else that names the game look stops the run, saying where: nothing is guessed. Running it again changes nothing, so
after a merge that brings such rules back, run it again and build:

    python3 -I tool/one_look_css.py            # rewrites css/*.css in place, and says what went
    python3 -I tool/one_look_css.py --check    # fails if a run would change anything (tool/test.sh)
    python3 -I tool/one_look_css.py --test     # its own cases (tool/test.sh)

tests/flows/one_look_exact.py shows the pages before and after, element by element.
"""
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from app_css import blanked, statements, without_unrequired  # noqa: E402

WEB = Path(__file__).resolve().parent.parent
BUILT = {"app.css", "app-game.css", "site.css", "site-game.css", "courses.css"}  # tool/tailwind.sh's own
GAME = re.compile(r"\[\s*data-skin\s*=\s*(['\"]?)game\1\s*\]")
BLOCKS = ("@media", "@supports", "@container", "@layer")
COMMENT = re.compile(r"/\*.*?\*/", re.S)
# The old look's own classes and hooks: js/game's pieces, the game toggle, the landing's arcade, words told apart by look, and
# the intermission a game page took for conductors.
OLD = re.compile(r"\.((?:ge|gs|gt|lnfg|s-skin)-[\w-]+|s-(?:player|tag|emaker-game|teams-pause|teams-continue)(?![\w-]))|\[\s*(data-(?:game-toggle|skin-text))\b")
dead = set()  # those of them no code names (run())


class Unsure(Exception):
    """A form this tool has no proof for."""


# Selectors ------------------------------------------------------------------------------------------

def closing(text, i):
    """The index of the bracket that closes the one at `i`, past strings and escapes."""
    depth = 0
    while i < len(text):
        c = text[i]
        if c == "\\":
            i += 2
            continue
        if c in "\"'":
            j = i + 1
            while text[j] != c:
                j += 2 if text[j] == "\\" else 1
            i = j + 1
            continue
        if c in "([":
            depth += 1
        elif c in ")]":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    raise Unsure(f"an unclosed bracket in {text[:120]}")


def listed(text):
    """A selector list's parts, split at its top-level commas, each as written (spaces and comments with it)."""
    parts, start, i = [], 0, 0
    while i < len(text):
        c = text[i]
        if text.startswith("/*", i):
            i = text.index("*/", i) + 2
            continue
        if c == "\\":
            i += 2
            continue
        if c in "([":
            i = closing(text, i) + 1
            continue
        if c == ",":
            parts.append(text[start:i])
            start = i + 1
        i += 1
    return [*parts, text[start:]]


def specificity(selector):
    """(ids, classes, types) of one selector, as Selectors 4 counts it."""
    s, a, b, c, i = COMMENT.sub("", selector), 0, 0, 0, 0
    while i < len(s):
        ch = s[i]
        if ch in "#.":
            m = re.match(r"[#.](?:\\.|[\w-]|[^\x00-\x7f])+", s[i:])
            a, b = (a + 1, b) if ch == "#" else (a, b + 1)
            i += m.end()
        elif ch == "[":
            b += 1
            i = closing(s, i) + 1
        elif ch == ":":
            m = re.match(r"(::?)([\w-]+)", s[i:])
            element = m[1] == "::" or m[2] in ("before", "after", "first-line", "first-letter")
            i += m.end()
            inside = None
            if i < len(s) and s[i] == "(":
                j = closing(s, i)
                inside, i = s[i + 1:j], j + 1
            if element:
                c += 1
            elif m[2] == "where":
                pass
            elif m[2] in ("is", "not", "has"):
                x = max(map(specificity, listed(inside)))
                a, b, c = a + x[0], b + x[1], c + x[2]
            else:
                b += 1
                if m[2] in ("nth-child", "nth-last-child") and " of " in (inside or ""):
                    x = max(map(specificity, listed(inside.split(" of ", 1)[1])))
                    a, b, c = a + x[0], b + x[1], c + x[2]
        elif re.match(r"[A-Za-z_\\]|[^\x00-\x7f]", ch):
            c += 1
            i += re.match(r"(?:\\.|[\w-]|[^\x00-\x7f])+", s[i:]).end()
        else:
            i += 1
    return a, b, c


def draws_nothing(code):
    """Whether `code` (a selector, or rules) asks for a class or a hook in `dead`, outside :not(), :is() and :where()."""
    return any((m[1] or m[2]) in dead for m in OLD.finditer(without_unrequired(COMMENT.sub("", code))))


def one_look(selector):
    """`selector` where the game look is never on: None when it can't match, else one that matches the same elements with
    the same specificity."""
    if draws_nothing(selector):
        return None
    if not GAME.search(selector):
        return selector
    out, i, compound = [], 0, 0  # `compound`: where in `out` the compound selector being read begins
    while i < len(selector):
        ch = selector[i]
        if selector.startswith("/*", i):
            j = selector.index("*/", i) + 2
            out.append(selector[i:j])
            i = j
            continue
        if ch == "\\":
            out.append(selector[i:i + 2])
            i += 2
            continue
        if ch == "[":
            j = closing(selector, i) + 1
            if GAME.fullmatch(selector[i:j]):
                return None
            out.append(selector[i:j])
            i = j
            continue
        m = re.match(r":(is|where|not|has)\(", selector[i:]) if ch == ":" else None
        if m:
            j = closing(selector, i + m.end() - 1)
            inside, whole = selector[i + m.end():j], selector[i:j + 1]
            i = j + 1
            if not GAME.search(inside):
                out.append(whole)
                continue
            parts = listed(inside)
            kept = [k for k in map(one_look, parts) if k is not None]
            if not kept:
                if m[1] != "not":
                    return None
                # Always true: what it added to the specificity has to stay.
                if len(parts) != 1 or not GAME.fullmatch(parts[0].strip()):
                    raise Unsure(f"{whole} has no plain equal")
                if not re.match(r"\s*(?:html(?![\w-])|(?:\[[^\]]*\])*:root(?![\w-]))", "".join(out[compound:])):
                    raise Unsure(f"{whole} on something other than the root, in {selector.strip()[:160]}")
                out.append(":root")
                continue
            if m[1] != "where" and max(map(specificity, kept)) != max(map(specificity, parts)):
                raise Unsure(f"{whole} would weigh less without the game look")
            out.append(f":{m[1]}({','.join(kept).strip()})")
            continue
        if ch == "(":  # any other function's inside
            j = closing(selector, i) + 1
            if GAME.search(selector[i:j]):
                raise Unsure(f"the game look inside {selector[i:j]}")
            out.append(selector[i:j])
            i = j
            continue
        out.append(ch)
        i += 1
        if ch in " \t\n>+~":
            compound = len(out)
    return "".join(out)


def one_look_list(head):
    """A rule's selector list, as one_look; its parts keep the way they were written, one a line or in a row."""
    parts = listed(head)
    kept = [k for k in map(one_look, parts) if k is not None]
    if len(kept) == len(parts):
        return ",".join(kept)
    if not kept:
        return None
    space = re.match(r"\s*", parts[0])[0]
    end = re.search(r"\s*\Z", head)[0]
    return (space + ",".join(kept).lstrip()).rstrip() + end


# Rules ----------------------------------------------------------------------------------------------

def parted(chunk):
    """A statement as (what ends the line before it, the comments and space before it, its code)."""
    m = re.match(r"[ \t]*(?:/\*[^\n]*?\*/[ \t]*)+(?=\n)", chunk)
    trail = m[0] if m else ""
    rest = chunk[len(trail):]
    lead = re.match(r"(?:\s|/\*.*?\*/)*", rest, re.S)[0]
    return trail, lead, rest[len(lead):]


def without_game(text, gone):
    """`text` (a stylesheet, or a block's inside) in the one look; what goes is added to `gone`."""
    parts, tail = statements(text)
    out = []
    heading, orphan = "", ""  # comments whose rule went: kept for what follows, if it's theirs too
    went = False  # the statement before this one
    for a, b in parts:
        trail, lead, code = parted(text[a:b])
        new = statement(code, gone)
        if not went:
            out.append(trail)
        went = new is None
        apart = re.split(r"(?<=\*/)[ \t]*\n[ \t]*\n(?=\s*(?:/\*|\S|\Z))", lead)
        if new is None:
            # The rule's own comment goes with it. One set apart by an empty line is a heading: it stays if anything under
            # it does. One right above a run of rules stays if the next of them does.
            if not COMMENT.sub("", code).lstrip().startswith(BLOCKS):  # (a block's own rules are in it already)
                gone.append(code)
            if len(apart) > 1 and COMMENT.search("\n\n".join(apart[:-1])):
                heading, orphan = "\n\n".join(apart[:-1]) + "\n", ""
            own = apart[-1]
            if COMMENT.search(own):
                orphan = own if not re.search(r"game|arcade", own, re.I) else ""
            elif re.search(r"\n[ \t]*\n", own):
                orphan = ""
            continue
        if COMMENT.search(lead):
            if len(apart) == 1 and heading:
                lead = heading + lead
        elif orphan and not re.search(r"\n[ \t]*\n", lead):
            lead = heading + orphan
        elif heading:
            lead = heading + ("\n" + lead if not lead.startswith("\n") else lead)
        heading = orphan = ""
        out.append(lead + new)
    rest = text[tail:]
    if GAME.search(COMMENT.sub("", rest)):
        raise Unsure(f"the game look in {rest.strip()[:160]}")
    out.append(rest)
    return "".join(out)


def statement(code, gone):
    """One statement in the one look, or None when nothing of it is left."""
    bare = COMMENT.sub("", code)
    if not GAME.search(bare) and not draws_nothing(bare):
        return code
    if "{" not in bare:
        raise Unsure(f"the game look in {bare.strip()[:160]}")
    brace = blanked(code).index("{")
    head, inside = code[:brace], code[brace + 1:-1]
    if head.lstrip().startswith("@"):
        if GAME.search(COMMENT.sub("", head)):
            raise Unsure(f"the game look in {head.strip()[:160]}")
        new = without_game(inside, gone)
        if COMMENT.sub("", new).strip():
            return head + "{" + new + "}"
        if head.lstrip().startswith(BLOCKS):
            return None
        raise Unsure(f"nothing left of {head.strip()[:160]}")
    head = one_look_list(head)
    if head is None:
        return None
    if GAME.search(COMMENT.sub("", inside)) or draws_nothing(inside):
        inside = without_game(inside, gone)
        if not COMMENT.sub("", inside).strip():
            return None
    return head + "{" + inside + "}"


# What only the removed rules named --------------------------------------------------------------------

NAMED = re.compile(r"@(?:keyframes)\s+([\w-]+)")
FAMILY = re.compile(r"font-family\s*:\s*(['\"])(.+?)\1")


def named(code):
    """The name an @keyframes or @font-face statement gives, or None."""
    bare = COMMENT.sub("", code).strip()
    if m := NAMED.match(bare):
        return m[1]
    if bare.startswith("@font-face") and (m := FAMILY.search(bare)):
        return m[2]
    return None


def names_in(text):
    """Every @keyframes and @font-face name `text` gives, at its top level."""
    return {n for a, b in statements(text)[0] if (n := named(parted(text[a:b])[2]))}


def without_named(text, names, gone):
    """`text` less its @keyframes and @font-face of `names`, each with its comment."""
    parts, tail = statements(text)
    out = []
    for a, b in parts:
        trail, lead, code = parted(text[a:b])
        if named(code) in names:
            gone.append(code)
            out.append(trail)
            continue
        out.append(text[a:b])
    return "".join(out) + text[tail:]


def used(name, texts):
    """Whether any of `texts` names it other than where it's given."""
    texts = [t for t in texts if name in t]
    word = re.compile(rf"(?<![\w-]){re.escape(name)}(?![\w-])")
    given = re.compile(rf"@keyframes\s+{re.escape(name)}(?![\w-])|@font-face\s*\{{[^}}]*\}}")
    return any(word.search(given.sub("", COMMENT.sub("", t))) for t in texts)


def sources():
    return sorted(p for p in (WEB / "css").glob("*.css") if p.name not in BUILT and not p.name.startswith("."))


def code_texts():
    """What could name an animation, a face or a class besides the stylesheets: the app's and the site's code. Not the emails'
    (server/app/Support/Mail), which carry their own styles and load none of ours."""
    roots = [WEB / "js", WEB.parent / "server/resources/views", WEB.parent / "server/app"]
    files = [p for r in roots for p in r.rglob("*") if p.suffix in (".js", ".php") and "Mail" not in p.parts]
    return [p.read_text(encoding="utf-8", errors="ignore") for p in [WEB / "index.html", *files]]


def unnamed(sheets, code):
    """The old look's classes and hooks in `sheets` that nothing in `code` names, whole or by how they begin (`ge-${x}`)."""
    words, starts = set(), set()
    for text in code:
        words.update(re.findall(r"[\w-]+", text))
        starts.update(re.findall(r"([\w-]+-)(?=\$\{|\{\{|['\"`])", text))
    names = {m[1] or m[2] for text in sheets for m in OLD.finditer(COMMENT.sub("", text))}
    return {n for n in names if n not in words and not any(n.startswith(s) for s in starts if len(s) > 2)}


def run(files, code):
    """`files` (name to text) in the one look: (the same names to their new text, what went, the names that went); `code`,
    what could name a class or an animation of theirs."""
    gone, new = [], {}
    dead.clear()
    dead.update(unnamed(files.values(), code))
    for name, text in files.items():
        try:
            new[name] = without_game(text, gone)
        except Unsure as why:
            raise SystemExit(f"one look: css/{name}: {why}. Nothing was changed: it needs a person.") from why
    removed = list(gone)
    names = set()
    # Again until nothing more goes: only a name a removed rule used, and nothing left does.
    while removed:
        was = "\n".join(COMMENT.sub("", code) for code in removed)
        left = [*new.values(), *code]
        more = {n for text in new.values() for n in names_in(text) if re.search(rf"(?<![\w-]){re.escape(n)}(?![\w-])", was) and not used(n, left)}
        if not more:
            break
        names |= more
        removed = []
        new = {name: without_named(text, more, removed) for name, text in new.items()}
        gone += removed
    return new, gone, sorted(names)


def test():
    """Each case: a sheet, and the same in the one look (None: as it was)."""
    g, n = "[data-skin='game']", ":not([data-skin='game'])"
    cases = [
        (f":root{g} .a {{ x: 1; }}\n.b {{ y: 2; }}\n", "\n.b { y: 2; }\n"),
        (f".b,\n:root{g} .a,\n.c {{ y: 2; }}", ".b,\n.c { y: 2; }"),
        (f":root{g} .a, .c {{ y: 2; }}", ".c { y: 2; }"),
        (f":root{n} .a {{ y: 2; }}", ":root:root .a { y: 2; }"),
        (f"html{n} .a {{ y: 2; }}", "html:root .a { y: 2; }"),
        (f":root[data-theme='a, (b']{n}:lang(es) .a {{ y: 2; }}", ":root[data-theme='a, (b']:root:lang(es) .a { y: 2; }"),
        (f"body.s:is(:root{n} *) .a {{ y: 2; }}", "body.s:is(:root:root *) .a { y: 2; }"),
        (f".a:is(:root{g} *, .b .c) {{ y: 2; }}", ".a:is(.b .c) { y: 2; }"),  # both weigh (0,2,0)
        (f":where(:root{g}) .a, :where(.x, {g}) .b {{ y: 2; }}", ":where(.x) .b { y: 2; }"),
        (f"@media (a) {{ :root{g} .a {{ y: 2; }} }}\n.b {{ y: 1; }}", "\n.b { y: 1; }"),
        (f"@media (a) {{ @supports (b) {{ :root{g} .a {{ y: 2; }} }} .c {{ y: 1; }} }}", "@media (a) { .c { y: 1; } }"),
        (f"@utility u {{ y: 1; :root{g} & {{ y: 2; }} }}", "@utility u { y: 1; }"),
        (f"/* Cards. */\n\n/* game's */\n:root{g} .a {{ y: 2; }}\n.b {{ y: 1; }}", "/* Cards. */\n\n.b { y: 1; }"),
        (f".b {{ y: 1; }} /* so */\n:root{g} .a {{ y: 2; }}\n.c {{ y: 1; }}", ".b { y: 1; } /* so */\n.c { y: 1; }"),
        (f":root{g} .a {{ animation: zz-spin 1s; }}\n@keyframes zz-spin {{ to {{ y: 1; }} }}\n@keyframes zz-turn {{ to {{ y: 1; }} }}", "\n@keyframes zz-turn { to { y: 1; } }"),
        (":root[data-skin='serious'] .a, :root:not([data-skin]) .b { y: 2; }", None),
        (".gt-zz, .b { y: 2; } .ge-zz > i { y: 1; } :root [data-game-toggle] { y: 1; } .a:not(.gt-zz) { y: 1; }", ".b { y: 2; } .a:not(.gt-zz) { y: 1; }"),
        ("@media (a) { .s-skin-zz .b { y: 1; } } .gt { y: 1; }", " .gt { y: 1; }"),
        ("/* [data-skin='game'] */ .a { y: 1; }", None),
    ]
    refused = [f".a{n} {{ y: 2; }}", f":root:is({g}, a) {{ y: 2; }}", f":root:not(.b{g}) {{ y: 2; }}", f":host({g}) {{ y: 2; }}", f".a {{ content: \"{g}\"; }}"]
    weights = [(":root:root .a", (0, 3, 0)), (":root:not([data-skin='game']) .a", (0, 3, 0)), ("#a.b>c::before", (1, 1, 2)), (":is(.a, #b) :where(.c) d:hover", (1, 1, 1)), (r".min-\[9px\]\:x", (0, 1, 0))]

    def flat(sheet):
        return re.sub(r"\s+", " ", sheet).strip()

    wrong = []
    for given, want in cases:
        got = run({"case": given}, [])[0]["case"]
        if flat(got) != flat(given if want is None else want) or run({"case": got}, [])[0]["case"] != got:
            wrong.append(f"{given}\n   gave {got}\n   not  {given if want is None else want}")
    for given in refused:
        try:
            wrong.append(f"{given}\n   gave {run({'case': given}, [])[0]['case']}\n   not  a refusal")
        except SystemExit:
            pass
    wrong += [f"{selector} weighs {specificity(selector)}, not {want}" for selector, want in weights if specificity(selector) != want]
    if wrong:
        raise SystemExit("one look: its own cases fail:\n" + "\n".join(wrong))
    print(f"one look: its {len(cases) + len(refused) + len(weights)} cases hold")


def main():
    if sys.argv[1:] == ["--test"]:
        test()
        return
    files = {p.name: p.read_text(encoding="utf-8") for p in sources()}
    new, gone, names = run(files, code_texts())
    changed = [name for name in files if new[name] != files[name]]
    if sys.argv[1:] == ["--check"]:
        if changed:
            raise SystemExit(f"one look: rules for the old game look in {', '.join(changed)}; take them out with python3 -I tool/one_look_css.py, then tool/tailwind.sh")
        print("one look: no rule for the old game look")
        return
    for name in changed:
        (WEB / "css" / name).write_text(new[name], encoding="utf-8")
        print(f"css/{name}: {files[name].count(chr(10))} lines, now {new[name].count(chr(10))}")
    print(f"one look: {len(gone)} rules went; no longer named by anything: {', '.join(names) or 'nothing'}")


if __name__ == "__main__":
    main()
