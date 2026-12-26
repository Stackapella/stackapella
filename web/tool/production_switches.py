#!/usr/bin/env python3
"""Whether the mock's "as production" is still what production is: compares web/tests/fixtures/production-switches.json with
the live site's public answer (GET /api/auth/config, what the app asks on every start, signed out) and names every difference.

    python3 web/tool/production_switches.py                    # exits 1 when anything differs
    python3 web/tool/production_switches.py --write            # and brings the file up to date
    python3 web/tool/production_switches.py --url http://127.0.0.1:8000

Run by hand after a deploy or a switch turned, never in CI: the network isn't its business. It only reads. Names and on or
off only are kept or printed, never an id, an address or a key. A name it doesn't know is said, so a new switch can't pass
unseen. Why: on 2026-12-26 a switch on in production and off in the mock hid a broken top bar from every picture and flow.
"""
import argparse
import datetime
import json
import sys
import urllib.request
from pathlib import Path

FILE = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "production-switches.json"
LIVE = "https://app.stackapella.com"
# What auth.config says besides its switches: settings, numbers, songs, and what's an account's own.
NOT_SWITCHES = {"aiMark", "earlyAccess", "experiment", "experiments", "flightVideo", "giftSongs", "instrumentsIndexUrl", "methods", "mixes",
                "passwordMinLength", "plusLimits", "sentryDsn", "signups", "tracks", "turnstileSiteKey", "withheldSongs"}


def switches(data):
    """The answer's switches: on or off, the languages by code, and the two that are an object while on."""
    found = {name: value for name, value in data.items() if isinstance(value, bool)}
    if "choirGallery" in data:
        found["choirGallery"] = {"on": bool((data["choirGallery"] or {}).get("on"))}
    if "partLimit" in data:
        found["partLimit"] = {"on": data["partLimit"] is not None}
    if "languages" in data:
        found["languages"] = data["languages"]
    return dict(sorted(found.items()))


def said(value):
    value = value["on"] if isinstance(value, dict) else value
    return ("on" if value else "off") if isinstance(value, bool) else ", ".join(value)


def differences(kept, live, data):
    out = []
    for name in sorted(kept.keys() | live.keys()):
        if name not in live:
            out.append(f"{name}: the mock has it, the live site doesn't say it")
        elif name not in kept:
            out.append(f"{name}: new, {said(live[name])} on the live site, not in the mock's file")
        elif kept[name] != live[name]:
            out.append(f"{name}: {said(live[name])} on the live site, {said(kept[name])} in the mock's file")
    unknown = sorted(data.keys() - live.keys() - NOT_SWITCHES)
    return out + [f"{name}: new in auth.config, and not a plain on or off: add it to this script" for name in unknown]


def main():
    args = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    args.add_argument("--url", default=LIVE)
    args.add_argument("--write", action="store_true", help="bring the file up to date")
    args = args.parse_args()
    request = urllib.request.Request(args.url.rstrip("/") + "/api/auth/config", headers={"Accept": "application/json", "User-Agent": "switch-check"})
    with urllib.request.urlopen(request, timeout=30) as answer:
        data = json.load(answer)["data"]
    file = json.loads(FILE.read_text())
    live = switches(data)
    wrong = differences(file["switches"], live, data)
    for line in wrong:
        print(line)
    if not wrong:
        print(f"as production: all {len(live)} switches as on the live site (the file was read {file['read']})")
    elif args.write:
        FILE.write_text(json.dumps({**file, "read": datetime.date.today().isoformat(), "switches": live}, indent=4, ensure_ascii=False) + "\n")
        print(f"written: {FILE}; look at what changed on the screens before it lands")
    else:
        print(f"{len(wrong)} differ: run again with --write, and look at the screens they change")
    sys.exit(1 if wrong and not args.write else 0)


if __name__ == "__main__":
    main()
