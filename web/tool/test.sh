#!/usr/bin/env bash
# Runs the web tests (tests/index.html and tests/flight.html) in muted headless Chrome: the maths, and the audio engine
# over loopback. No npm: Chrome is driven by tool/cdp.py.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PORT:-8197}"
php -S "127.0.0.1:$PORT" tool/serve.php > /dev/null 2>&1 &
SERVER=$!
disown $SERVER  # its end, at exit, unannounced: the last line stays the verdict
REPORT=$(mktemp "${TMPDIR:-/tmp}/stk-web-report.XXXXXX")
SAID=$(mktemp "${TMPDIR:-/tmp}/stk-web-said.XXXXXX")
FLIGHT_REPORT=$(mktemp "${TMPDIR:-/tmp}/stk-web-report.XXXXXX")
FLIGHT_SAID=$(mktemp "${TMPDIR:-/tmp}/stk-web-said.XXXXXX")
trap 'kill $SERVER 2> /dev/null || true; rm -f "$REPORT" "$SAID" "$FLIGHT_REPORT" "$FLIGHT_SAID"' EXIT
sleep 0.5

# serve.php's /contract/ must never reach the rest of the repo (.env, .git).
if curl -s --path-as-is "http://127.0.0.1:$PORT/contract/../LICENSE" | grep -q "ATTRIBUTION ASSURANCE"; then
  echo "FAIL serve.php serves files outside contract/"; exit 1
fi

# theme-boot.js runs before the import map: a module load there (a modulepreload, an import()) makes Firefox ignore
# the map, and the app never starts (2026-11-02). Module preloads belong in js/preload.js, after the map.
if grep -nE "modulepreload|import\(" js/theme-boot.js; then
  echo "FAIL js/theme-boot.js starts a module load before the import map (move it to js/preload.js)"; exit 1
fi
python3 -I tool/i18n_check.py
python3 -I tool/spelling_check.py
python3 -I tool/offline_check.py
python3 -I tool/api_check.py
python3 -I tool/dialog_check.py
python3 -I tool/counts_check.py
python3 -I tool/choir_rules_check.py
python3 -I tool/plus_from_check.py
python3 -I tool/component_keys_check.py
python3 -I tool/template_names_check.py
python3 -I tool/lost_imports_check.py
python3 -I tool/template_attrs_check.py
python3 -I tool/word_hyphens_check.py --test
python3 -I tool/word_hyphens_check.py
python3 -I tool/attr_clash_check.py
python3 -I tool/public_imports_check.py
python3 -I tool/app_css.py --check
python3 -I tool/course_check.py
python3 -I tool/experiments_check.py
python3 -I tool/flags_check.py
python3 -I tool/skin_check.py
python3 -I tool/one_look_css.py --test
python3 -I tool/one_look_css.py --check
python3 -I tool/preload_list.py --check
python3 -I tool/tool_preloads.py --check
python3 -I tool/torn_edges.py --check
python3 -I tool/cdn_pins_check.py
python3 -I tool/lesson_ui_check.py

# Two pages at once, a Chrome each: Fly the Song's own (tests/flight.html: long sums over whole landscapes, no sound), and
# every other test (tests/index.html), which plays through the audio clock and so runs in turn. In one page they passed the
# limit on GitHub's machines (2026-12-22). Every test file is on one of them, once: one on neither would never run.
python3 -I - <<'PY'
import re, sys
from collections import Counter
from pathlib import Path
listed = Counter(name for page in ("index", "flight") for name in re.findall(r"^\s*import '\./([\w.-]+\.test\.js)';", Path(f"tests/{page}.html").read_text(), re.M))
files = {path.name for path in Path("tests").glob("*.test.js")}
wrong = [f"{name} is listed {listed[name]} times" for name in sorted(files | set(listed)) if listed[name] != 1 or name not in files]
print("\n".join(["FAIL tests/index.html and tests/flight.html list every test file once between them:", *wrong]) if wrong else f"test pages: {len(files)} files, each listed once")
sys.exit(1 if wrong else 0)
PY

# The tests that ask for a file that isn't there on purpose (a language with no words, a guide that won't load) get a
# 404, as production answers; those two are expected, any other page error fails the run.
# When no report comes (Chrome never started, or the tests never finished: a load of 25, 2026-11-17), the last line says
# why in cdp.py's own words, as a caller shows only the run's last lines.
# 480 s a page: on GitHub's machines the game's page took about 240 (2026-12-24, twice over it, nothing wrong).
page() { # the page, its report, what cdp.py said
  python3 -I tool/cdp.py eval "http://127.0.0.1:$PORT/tests/$1" "JSON.stringify(window.testReport)" --wait "window.testReport" --timeout 1200 \
    --expect "/locales/xx" --expect "/tests/fixtures/missing.m4a" > "$2" 2> "$3"
}
CDP=0; FLIGHT_CDP=0
page flight.html "$FLIGHT_REPORT" "$FLIGHT_SAID" & FLIGHT=$!
page "" "$REPORT" "$SAID" || CDP=$?
wait $FLIGHT || FLIGHT_CDP=$?
cat "$FLIGHT_SAID" "$SAID" >&2
python3 -I -c '
import json, re, sys
passed = True
for name, report, said, code in zip(*[iter(sys.argv[1:])] * 4):
    report, said, code = open(report).read().strip(), open(said).read().splitlines(), int(code)
    report = json.loads(json.loads(report)) if report else None
    if not isinstance(report, dict):
        # The error it ended on (the last "Name: message" line of a traceback), else its last words.
        words = [line.strip() for line in said if line.strip()]
        why = next((w for w in reversed(words) if re.match(r"[A-Za-z_][\w.]*(Error|Exception|DidNotStart|Died)\b", w)), words[-1] if words else "it said nothing")
        print(f"FAILED: {name} gave no report (tool/cdp.py exited {code}: {why})")
        passed = False
        continue
    for r in report["results"]:
        print(("ok   " if r["ok"] else "FAIL ") + r["name"] + ("" if r["ok"] else "\n" + r["error"]))
    seconds = sum(r.get("ms", 0) for r in report["results"]) / 1000
    print(name + ": " + str(len(report["results"])) + " tests, " + str(round(seconds)) + " s")
    if report["passed"] and code:
        print(f"FAILED: page errors in {name} (above; tool/cdp.py exited {code})")
    passed = passed and report["passed"] and not code
print("passed" if passed else "FAILED")
sys.exit(0 if passed else 1)' "Fly the Song's tests" "$FLIGHT_REPORT" "$FLIGHT_SAID" "$FLIGHT_CDP" "the web tests" "$REPORT" "$SAID" "$CDP"
