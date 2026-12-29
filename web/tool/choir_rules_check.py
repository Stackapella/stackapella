"""Fails when the app's check of a choir take (js/choir-take-check.js RULES, js/choir-take-tune.js TUNE_RULES) no longer goes by the
renderer's own numbers (voices/scripts/ref_prep.py and make_meta.py, and voices/batch/choir.py's CLIP_ ones) or the server's (config/own_choir.php): looser, people
send takes that come back refused; stricter, good ones are turned away. How both sides measure is held by the takes in
tests/fixtures/choir-takes.json. Skipped where voices/ isn't (the public repository). Run by tool/test.sh. Python's standard
library only.
"""
import ast
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
ROOT = WEB.parent
SOURCES = [ROOT / "voices/batch/choir.py", ROOT / "voices/scripts/make_meta.py", ROOT / "voices/scripts/ref_prep.py"]
CONFIG = ROOT / "server/config/own_choir.php"


def constants(path):
    """The numbers a module sets by name, a tuple as a list."""
    out = {}
    for node in ast.parse(path.read_text(encoding="utf-8")).body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            try:
                value = ast.literal_eval(node.value)
            except ValueError:
                continue
            out[node.targets[0].id] = list(value) if isinstance(value, tuple) else value
    return out


def differences(rules, theirs):
    return [f"{name} is {value} in the app and {theirs.get(name, 'nowhere')} in the renderer" for name, value in rules.items() if theirs.get(name) != value]


def main():
    if not all(p.exists() for p in SOURCES):
        print("choir rules: no renderer here, skipped")
        return 0
    js = (WEB / "js/choir-take-check.js").read_text(encoding="utf-8")
    tune = (WEB / "js/choir-take-tune.js").read_text(encoding="utf-8")
    theirs = {name: value for path in SOURCES for name, value in constants(path).items()}
    problems, count = [], 1
    for name, text, least in (("RULES", js, 11), ("TUNE_RULES", tune, 12)):
        body = re.search(rf"export const {name} = Object\.freeze\(\{{(.*?)\n\}}\);", text, re.S).group(1)
        rules = {key: ast.literal_eval(value) for key, value in re.findall(r"^\s*([A-Z_]+): (\[[^\]]*\]|-?[\d.]+),", body, re.M)}
        count += len(rules)
        problems += differences(rules, theirs) if len(rules) >= least else [f"only {len(rules)} of {name} read"]
    singer = float(re.search(r"QUIET_SINGER_DB = (-?[\d.]+)", js).group(1))
    hint = re.search(r"'hint' => 'quietSinger', 'measure' => 'levelDb', 'below' => (-?[\d.]+)", CONFIG.read_text(encoding="utf-8")) if CONFIG.exists() else None
    if CONFIG.exists() and (not hint or float(hint.group(1)) != singer):
        problems.append(f"QUIET_SINGER_DB is {singer} in the app and {hint.group(1) if hint else 'nowhere'} in config/own_choir.php")
    for problem in problems:
        print(f"FAIL {problem}")
    print(f"choir rules: {count} numbers, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
