"""Writes what a first visit's lesson 1 needs (the coordinator's first-load steps, 2026-10-30), from
the import statements themselves:

- js/preload.js's module list: every module js/main.js imports, and everything those import,
  nearest first. A first visit fetches them all at once (modulepreload) instead of finding them one
  import at a time, a round trip each level down.
- js/preload.js's lesson list: what a lesson draws once begun (js/components/lazy-lesson.js's import()s: the
  exercise, the results, the lesson's end), the song stores (js/lazy-stores.js's) and everything they import
  that main.js's list hasn't. They're off
  lesson 1's first screen, fetched all at once as it's drawn (lazy-lesson.js prefetchLesson).
- js/preload.js's Home and Fly the Song lists: the view a visit opens on there, and what it imports beyond the lists above.
- js/preload.js's signin and template lists: those views (/signin, /t/<song>), and what they import beyond main.js's.
- js/preload.js's song list: the song's sheet and what it imports beyond main.js's and Home's, for a link to a song (/?song=).
  The song pages fetch it ahead too (App\\Support\\Site\\AppPrefetch).
- locales/lesson1/en.json (home1 and fly1, the same for those two; open1, for signing in and a song's own page; song1, what a song's sheet says beyond Home's): only the words the modules of the main and lesson lists use (t(), tk() and sk() keys, as the words
  check finds them), so a first visit's lesson 1 waits for about a quarter of en.json; the rest
  follows when the page is idle, or when a view loaded later needs it (js/i18n.js allWords).

No bundling and no build tool: the files stay as they are. Run by tool/test.sh with --check, which
fails when either is stale.

    python3 -I web/tool/preload_list.py           # rewrite both
    python3 -I web/tool/preload_list.py --check   # fail if either is out of date

LearnView is one of main.js's own imports, so the landing's Start (/learn/<lesson 1>) loads exactly
this graph before the lesson shows; the views loaded with import() (studio, settings and the rest)
aren't in it, nor the lesson's own later parts (the lesson list, above). Python standard library only.
"""
import json
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
ENTRY = WEB / "js" / "main.js"
PRELOAD = WEB / "js" / "preload.js"
ENGLISH = WEB / "locales" / "en.json"
# A static import or re-export (`import x from './y.js'`, `import './y.js'`, `export { x } from './y.js'`),
# never import() and never a bare specifier (vue, which preload.js preloads on its own).
STATIC = re.compile(r"""^\s*(?:import|export)\s+(?:[^'"`;()]*?\s+from\s+)?['"](\.{1,2}/[^'"]+|/[^'"]+)['"]""", re.M)
BEGIN, END = "    // preload_list.py: begin", "    // preload_list.py: end"
LESSON_BEGIN, LESSON_END = "    // preload_list.py: lesson begin", "    // preload_list.py: lesson end"
HOME_BEGIN, HOME_END = "    // preload_list.py: home begin", "    // preload_list.py: home end"
HOME_VIEW = WEB / "js" / "views" / "projects.js"
WELCOME_BACK = WEB / "js" / "components" / "welcome-back.js"  # comes with Home for someone back after a day (js/welcome-back.js): only its words are listed
SONG_BEGIN, SONG_END = "    // preload_list.py: song begin", "    // preload_list.py: song end"
SONG_SHEET = WEB / "js" / "components" / "song-sheet.js"
FLY_BEGIN, FLY_END = "    // preload_list.py: fly begin", "    // preload_list.py: fly end"
FLY_VIEWS = (WEB / "js/views/kite.js", WEB / "js/kite-watercolor.js", WEB / "js/flight-world/index.js", WEB / "js/flight-world/life/life.js")
SIGNIN_BEGIN, SIGNIN_END = "    // preload_list.py: signin begin", "    // preload_list.py: signin end"
SIGNIN_VIEW = WEB / "js" / "views" / "auth.js"
TEMPLATE_BEGIN, TEMPLATE_END = "    // preload_list.py: template begin", "    // preload_list.py: template end"
TEMPLATE_VIEW = WEB / "js" / "views" / "template.js"
TEMPLATE_LATER = "/js/components/boards.js"  # its picked part's leaderboard link, loaded by js/game/modules.js: only its words are needed first
LEARN_BEGIN, LEARN_END = "    // preload_list.py: learn begin", "    // preload_list.py: learn end"
LEARN_VIEW = WEB / "js" / "views" / "learn.js"
LESSON_LOADERS = (WEB / "js" / "components" / "lazy-lesson.js", WEB / "js" / "lazy-stores.js")
DYNAMIC = re.compile(r"""import\(\s*['"](\.{1,2}/[^'"]+)['"]\s*\)""")
# The words check's own patterns (tool/i18n_check.py): t('key'), tk('key'), sk('serious.key', 'game.key').
KEY = re.compile(r"""\bt[k]?\(\s*['"]([\w.]+)['"]""")
SKIN_KEYS = re.compile(r"""\bsk\(\s*['"]([\w.]+)['"]\s*,\s*['"]([\w.]+)['"]""")


def imports(path):
    for spec in STATIC.findall(path.read_text()):
        target = (WEB / spec.lstrip("/")) if spec.startswith("/") else (path.parent / spec)
        target = target.resolve()
        if not target.is_file():
            sys.exit(f"{path.relative_to(WEB)} imports {spec}, which isn't there")
        yield target


def graph(entries=(ENTRY,), known=()):
    """Every module the entries reach by static imports, breadth first (what the browser asks for first, first),
    leaving out those `known` already."""
    seen, order, level = {*entries, *known}, [], list(entries)
    while level:
        following = []
        for module in level:
            for target in imports(module):
                if target not in seen:
                    seen.add(target)
                    order.append(target)
                    following.append(target)
        level = following
    return [f"/{p.relative_to(WEB).as_posix()}" for p in order]


def learn_modules(modules):
    """The lesson's view (views/learn.js, which main.js loads with import()) and what it imports that main.js's haven't."""
    known = {(WEB / m.lstrip("/")).resolve() for m in modules}
    view = LEARN_VIEW.resolve()
    return ([] if view in known else [f"/{view.relative_to(WEB).as_posix()}"]) + graph((view,), known)


def lesson_modules(modules):
    """lazy-lesson.js's and lazy-stores.js's import()s, then what they import that `modules` (main.js's) and the lesson's
    view haven't."""
    own = [(loaders.parent / spec).resolve() for loaders in LESSON_LOADERS for spec in DYNAMIC.findall(loaders.read_text())]
    known = {(WEB / m.lstrip("/")).resolve() for m in modules + learn_modules(modules)}
    own = [m for m in dict.fromkeys(own) if m not in known]
    return [f"/{p.relative_to(WEB).as_posix()}" for p in own] + graph(own, known)


def home_modules(modules):
    """Home's view (views/projects.js) and what it imports that main.js's and the lesson's lists haven't: a first visit
    that opens the app at "/" asks for them at once instead of after Vue has run (2026-11-12, the speed pass)."""
    # Never one already listed on the same visit (main.js's): console_clean wants each preloaded once. The
    # lesson's lists are a lesson visit's, never Home's.
    known = {(WEB / m.lstrip("/")).resolve() for m in modules}
    view = HOME_VIEW.resolve()
    return ([] if view in known else [f"/{view.relative_to(WEB).as_posix()}"]) + graph((view,), known)


def song_modules(modules):
    """The song's sheet, which main.js loads at start on a link to a song (/?song=), and what it imports that main.js's and
    Home's lists haven't: found one import level at a time, they came a round trip after the sheet's own file."""
    known = {(WEB / m.lstrip("/")).resolve() for m in modules + home_modules(modules)}
    sheet = SONG_SHEET.resolve()
    return ([] if sheet in known else [f"/{sheet.relative_to(WEB).as_posix()}"]) + graph((sheet,), known)


def fly_modules(modules):
    """Fly the Song's view and what it loads for its first picture (its painter, the world, its life: views/kite.js fetchBrushes), with what
    they import that main.js's list hasn't: a visit that opens on the game asks for them all at once."""
    known = {(WEB / m.lstrip("/")).resolve() for m in modules}
    own = [m.resolve() for m in FLY_VIEWS if m.resolve() not in known]
    return [f"/{p.relative_to(WEB).as_posix()}" for p in own] + graph(own, known)


def view_modules(modules, view):
    """A view main.js loads with import() (signing in, a song's own page) and what it imports that main.js's list hasn't."""
    known = {(WEB / m.lstrip("/")).resolve() for m in modules}
    return ([] if view.resolve() in known else [f"/{view.relative_to(WEB).as_posix()}"]) + graph((view.resolve(),), known)


def block(text, begin, end, name, modules):
    lines = [begin, f"    const {name} = ["]
    lines += [f"        '{m}'," for m in modules]
    lines += ["    ];", end]
    start, stop = text.index(begin), text.index(end) + len(end)
    return text[:start] + "\n".join(lines) + text[stop:]


def written(modules):
    text = block(PRELOAD.read_text(), BEGIN, END, "MODULES", modules)
    text = block(text, LEARN_BEGIN, LEARN_END, "LEARN", learn_modules(modules))
    text = block(text, LESSON_BEGIN, LESSON_END, "LESSON", lesson_modules(modules))
    text = block(text, HOME_BEGIN, HOME_END, "HOME", home_modules(modules))
    text = block(text, SONG_BEGIN, SONG_END, "SONG", song_modules(modules))
    text = block(text, SIGNIN_BEGIN, SIGNIN_END, "SIGNIN", view_modules(modules, SIGNIN_VIEW))
    text = block(text, TEMPLATE_BEGIN, TEMPLATE_END, "TEMPLATE", view_modules(modules, TEMPLATE_VIEW))
    return block(text, FLY_BEGIN, FLY_END, "FLY", fly_modules(modules))


# The translated languages (each with its .source.json, as js/i18n.js SOURCED): each first-words bundle in them too, the
# same keys from <lang>.json and <lang>.source.json, so a first visit in Spanish starts as small as one in English.
TRANSLATED = sorted(p.name.split(".")[0] for p in (WEB / "locales").glob("*.source.json"))


def keys(modules):
    """The keys main.js and these modules use."""
    used = set()
    for path in [ENTRY, *(WEB / m.lstrip("/") for m in modules)]:
        # Comments don't count, as in the words check.
        source = "\n".join("" if line.strip().startswith(("//", "*", "/*")) else line for line in path.read_text().splitlines())
        used.update(KEY.findall(source))
        used.update(key for pair in SKIN_KEYS.findall(source) for key in pair)
    return used


def words(modules, of=ENGLISH, beyond=()):
    """`of` (en.json, or a translation or its .source.json) with only the keys these modules use, in its order; without those
    the modules `beyond` use, whose words are in already."""
    used = keys(modules) - (keys(beyond) if beyond else set())

    def keep(node, prefix):
        out = {}
        for name, value in node.items():
            key = f"{prefix}{name}"
            if key in used:
                out[name] = value
            elif isinstance(value, dict) and (inner := keep(value, f"{key}.")):
                out[name] = inner
        return out

    return json.dumps(keep(json.loads(of.read_text()), ""), ensure_ascii=False, separators=(",", ":")) + "\n"


def bundles(modules):
    """Every first-words file and its text: lesson 1's, Home's, Fly the Song's a song's sheet's, and signing in's with a song's own page's, in English and in each translated language."""
    sets = {"lesson1": modules + learn_modules(modules) + lesson_modules(modules), "home1": modules + home_modules(modules) + view_modules(modules + home_modules(modules), WELCOME_BACK), "fly1": modules + fly_modules(modules)}
    # A song's sheet opens over Home, whose words are in: only what it says beyond them.
    sets["song1"] = song_modules(modules)
    # Signing in and a song's own page share one.
    sets["open1"] = list(dict.fromkeys(modules + view_modules(modules, SIGNIN_VIEW) + view_modules(modules, TEMPLATE_VIEW) + [TEMPLATE_LATER]))
    out = {}
    for folder, used in sets.items():
        for name in ["en", *TRANSLATED]:
            for suffix in ([""] if name == "en" else ["", ".source"]):
                out[WEB / "locales" / folder / f"{name}{suffix}.json"] = words(used, WEB / "locales" / f"{name}{suffix}.json", sets["home1"] if folder == "song1" else ())
    return out


def main():
    modules = graph()
    new = written(modules)
    files = bundles(modules)
    count = len(modules)
    if "--check" in sys.argv:
        if new != PRELOAD.read_text():
            sys.exit("FAIL js/preload.js's module list is out of date: run python3 -I web/tool/preload_list.py")
        for path, text in files.items():
            if not path.exists() or text != path.read_text():
                sys.exit(f"FAIL {path.relative_to(WEB)} is out of date: run python3 -I web/tool/preload_list.py")
        print(f"preload: {count} modules and their words, up to date")
        return
    PRELOAD.write_text(new)
    for path, text in files.items():
        path.parent.mkdir(exist_ok=True)
        path.write_text(text)
    sizes = ", ".join(f"{path.parent.name}/{path.name} {len(text) // 1024} KB" for path, text in files.items())
    print(f"preload: wrote {count} modules into js/preload.js, and the first words: {sizes}")


if __name__ == "__main__":
    main()
