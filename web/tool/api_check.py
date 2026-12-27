"""Checks that web/js/api.js is the only module that calls /api (run by tool/test.sh), as the
contract requires (docs/parallel-agents-plan.md, "Testing the contract from both sides"). The public
pages' scripts, which can't load api.js, may call a contract path api.js lists. The admin's operations are in
js/admin/operations.js, which only the admin's code has: nothing outside js/admin may call api.admin."""
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
problems = []
# The public pages (js/public) have no import map, so they can't load api.js: they may call a path
# api.js's operations list has (the contract's), and nothing else.
CLASSIC = {"boot-watch.js"}
KNOWN = set(re.findall(r"""\[\s*'[A-Z]+',\s*'(/api/[^']+)'\s*\]""", "".join((WEB / "js" / f).read_text() for f in ("api.js", "admin/operations.js"))))
for path in sorted((WEB / "js").rglob("*.js")):
    if path.name in ("api.js", "api-mock.js") or path == WEB / "js" / "admin" / "operations.js":
        continue
    # A classic script that runs before the app (boot-watch.js, which counts boot_failed when the app never started) can't
    # load api.js either: the public pages' rule.
    public = path.parent.name == "public" or path.name in CLASSIC
    for number, line in enumerate(path.read_text().splitlines(), 1):
        if "api.admin." in line and "admin" not in path.relative_to(WEB / "js").parts and not line.strip().startswith(("//", "*")):
            problems.append(f"{path.relative_to(WEB)}:{number}: api.admin is there only once the admin's code is loaded (js/admin/operations.js)")
        if not re.search(r"""['"`]/api/""", line) or line.strip().startswith(("//", "*")):
            continue
        if public and all(p in KNOWN for p in re.findall(r"""['"`](/api/[^'"`?]+)""", line)):
            continue
        problems.append(f"{path.relative_to(WEB)}:{number}: calls /api directly; add an operation to api.js" + (" (a public page may call only an api.js operation's path)" if public else ""))
for problem in problems:
    print(problem)
sys.exit(1 if problems else 0)
