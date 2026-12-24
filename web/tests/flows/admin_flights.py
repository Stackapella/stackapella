"""Admin > Numbers > Flights (admin.growth.flights; Hillel, 2026-12-24): how Fly the Song is doing. A usual week against
the mock (the contract's example, invented numbers), today by the hour, the first two days, when little is counted and
nothing can be compared yet, and an answer that fails. Every picture says its numbers are examples.
"""
import base64
import copy
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import SHOTS, run  # noqa: E402

EXAMPLE = json.loads((Path(__file__).resolve().parents[3] / "contract/examples/admin.growth.flights.200.json").read_text())["data"]
TITLES = {s["song"]: s["title"] for s in EXAMPLE["songs"]["top"]}


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def today():
    """The same Thursday, by the hour, to 17:40."""
    d = copy.deepcopy(EXAMPLE)
    hours = [1, 0, 0, 0, 0, 1, 1, 2, 3, 2, 4, 5, 6, 5, 4, 6, 7, 4]
    before = [0, 0, 1, 0, 0, 0, 1, 1, 2, 3, 2, 3, 5, 3, 4, 3, 5, 3, 4, 5, 6, 4, 2, 1]
    d["period"] = {"key": "today", "from": "2027-01-14", "to": "2027-01-14", "cut": "17:40"}
    d["previous"] = {"from": "2027-01-07", "to": "2027-01-07"}
    d["chart"] = {"kind": "hours", "slots": [f"{h:02d}:00" for h in range(24)], "now": {"slot": 17, "fraction": 0.67},
                  "metrics": {"flights": {"now": hours + [None] * 6, "previous": before, "previousTotal": sum(before)}}}
    # Expected 35: 2 of the 3 in the 17:00 hour, by 17:40.
    for m, (now, was, verdict, change) in zip(d["metrics"], [(sum(hours), 35, "maybeUp", {"kind": "percent", "value": 46}), (28, 19, "same", {"kind": "count", "value": 9}), (6, 4, "same", {"kind": "count", "value": 2}), (2, 1, "tooFew", None)]):
        m["now"] = now
        m["previous"].update(expected=was, verdict=verdict, change=change)
    # The rest of the page is today's too: about an eighth of the week's, adding up to the cards above.
    exact = {"flight_open": 52, "flight_mic": 34, "kite_start": 51, "kite_end": 28, "kite_share": 9, "flight_link": 4, "flight_video": 2, "flight_sign_up": 2, "flight_second": 12,
             "flight_from:card": 19, "flight_from:none": 13, "flight_from:page": 8, "flight_from:link": 5, "flight_from:kept": 4, "flight_from:shared": 3,
             "flight_flew:card": 10, "flight_flew:none": 8, "flight_flew:page": 5, "flight_flew:link": 3, "flight_flew:kept": 2, "flight_flew:shared": 2}
    d["counts"] = [{**c, "n": exact.get(c["kind"], c["n"] and c["n"] // 8)} for c in d["counts"]]
    d["songs"]["top"] = [{"song": s, "title": TITLES[s], "started": a, "finished": b} for s, a, b in [("twinkle-twinkle-little-star", 20, 13), ("amazing-grace", 11, 5), ("happy-birthday", 8, 5), ("silent-night", 6, 2), ("row-row-row", 4, 3)]]
    d["kept"] = 8
    return d


def first_days():
    """24 December, 15:30: open since the day before, the newest counts not live yet."""
    d = copy.deepcopy(EXAMPLE)
    d["period"] = {"key": "7d", "from": "2026-12-18", "to": "2026-12-24", "cut": "15:30"}
    d["previous"] = {"from": "2026-12-11", "to": "2026-12-17"}
    d["chart"] = {"kind": "days", "slots": [f"2026-12-{n}" for n in range(18, 25)], "now": {"slot": 6, "fraction": 0.646},
                  "metrics": {"flights": {"now": [None] * 5 + [14, 23], "previous": [None] * 7, "previousTotal": None}}}
    few = {"flight_open": 41, "flight_mic": 24, "kite_start": 37, "kite_end": 19, "kite_share": 6, "flight_link": 2, "flight_video": 3, "flight_watched": 4, "flight_sign_up": 0, "flight_again": 8, "flight_with": 0, "flight_own": 2,
           "home_fly_shown": 52, "home_fly_tap": 7, "sheet_fly_tap": 1, "fly_pitch_shown:part": 64, "fly_pitch_tap:part": 3, "fly_pitch_shown:tool": 28, "fly_pitch_tap:tool": 0}
    d["counts"] = [{**c, "n": few[c["kind"]]} if c["kind"] in few else {**c, "n": None, "since": None} for c in d["counts"]]
    for m, now in zip(d["metrics"], [37, 19, 5, 0]):
        m["now"] = now
        m["previous"] = {"expected": None, "estimated": False, "verdict": "noHistory", "change": None, "comparesFrom": "2027-01-07" if m["key"] == "flightShares" else "2027-01-06"}
    d["songs"] = {"top": [{"song": "twinkle-twinkle-little-star", "title": TITLES["twinkle-twinkle-little-star"], "started": 22, "finished": 13}, {"song": "silent-night", "title": TITLES["silent-night"], "started": 9, "finished": 4}, {"song": "amazing-grace", "title": TITLES["amazing-grace"], "started": 4, "finished": 2}], "rest": {"songs": 0, "started": 0, "finished": 0}}
    d["kept"] = 5
    return d


def shown(f, data, what):
    """The page with this answer, as if the server had sent it."""
    f.run(f"const {{ api }} = await import('/js/api.js'); window.flightsAnswer = {json.dumps(data)}; api.admin.growth.flights = async (asked) => {{ (window.flightsAsked ??= []).push(asked.period); return {{ data: window.flightsAnswer }}; }};")
    key = data["period"]["key"]
    f.run("const s = document.querySelector('[data-flights-period-select]');"
          f"if (s.offsetParent) {{ s.value = {json.dumps(key)}; s.dispatchEvent(new Event('change')); }} else document.querySelector('[data-flights-periods] [data-period=\"{key}\"]').click();")
    f.wait(f"window.flightsAsked?.at(-1) === {json.dumps(key)} && document.querySelector('[data-flights-chart] [data-chart]') && document.querySelector('[data-metric=flights] [data-now]').textContent.trim() === {json.dumps(str(data['metrics'][0]['now']))}", what=what)


def pictured(f, name):
    """The whole page as one picture, marked as an example, light and dark."""
    f.run("const b = document.createElement('p'); b.id = 'example-mark'; b.textContent = 'Example numbers, made up for this picture'; b.style.cssText = 'margin:0 0 12px;padding:6px 12px;border:1px dashed currentColor;border-radius:8px;font-weight:600;font-size:14px;width:fit-content'; document.querySelector('#example-mark')?.remove(); document.querySelector('[data-flights]').prepend(b);")
    f.no_sideways(name)
    f.step += 1
    size = f.js("[document.documentElement.scrollWidth, document.documentElement.scrollHeight]")
    whole = f.chrome.send("Page.captureScreenshot", {"captureBeyondViewport": True, "clip": {"x": 0, "y": 0, "width": size[0], "height": size[1], "scale": 1}})
    SHOTS.mkdir(exist_ok=True)
    (SHOTS / f"{f.name}-{f.size}-{f.step:02d}-{name}.png").write_bytes(base64.b64decode(whole["data"]))


def journey(f):
    f.go("/admin/flights?api=mock&scenario=&as=admin", "document.querySelector('[data-flights] [data-flights-metrics]')")
    assert f.js("document.querySelector('[data-nav-sections] [aria-current=page]').getAttribute('href')") == "/admin/flights"
    # The four numbers, each with its verdict against the week before.
    cards = f.js("[...document.querySelectorAll('[data-flights-metrics] [data-metric]')].map((m) => [m.dataset.metric, m.querySelector('[data-now]').textContent.trim(), m.querySelector('[data-verdict]').dataset.verdict].join(' '))")
    assert cards == ["flights 431 up", "flown 236 up", "flightShares 53 same", "flightSignUps 17 same"], cards
    assert f.js("document.querySelectorAll('[data-flights-chart] [data-before-tick]').length") == 7
    # The way through: a share only of what a step is part of, and the one place most stop.
    shares = f.js("[...document.querySelectorAll('[data-flights-way] [data-step]')].filter((s) => s.querySelector('[data-portion]')).map((s) => s.dataset.step)")
    assert shares == ["mic", "ended"], shares
    assert f.js("document.querySelector('[data-worst]').closest('[data-step]').dataset.step") == "ended"
    assert f.js("document.querySelector('[data-flights-worst]').textContent.trim()") == t(f, "admin.flights.worst.ended", {"count": 195, "of": "431"})
    assert t(f, "admin.flights.secondShare", {"share": "43%"}) in f.js("document.querySelector('[data-row=second]').textContent")
    # The doors and the cards, the most first; the songs by their names.
    assert f.js("[...document.querySelectorAll('[data-door]')].map((d) => d.dataset.door)") == ["card", "none", "page", "link", "kept", "shared"]
    assert f.js("document.querySelector('[data-card]').dataset.card") == "home_fly_tap"
    assert f.js("document.querySelector('[data-song=\"row-row-row\"] th').textContent.trim()") == "Row, Row, Row Your Boat (round)", "a song by its own title"
    assert "%" not in f.js("document.querySelector('[data-song=\"simple-gifts\"]').textContent"), "no percentage under 30"
    if f.size in ("phone", "desktop"):
        pictured(f, "week")
        # Light from here on, once its colors have settled.
        f.scheme("light")
        time.sleep(1)
        pictured(f, "week-light")
    # Today, by the hour, beside last Thursday; the choice is remembered.
    shown(f, today(), "today by the hour")
    assert t(f, "admin.growth.chart.lastWeekday", {"weekday": "Thursday"}) in f.js("document.querySelector('[data-chart-legend]').textContent")
    if f.size in ("phone", "desktop"):
        pictured(f, "today")
    f.no_sideways("today")
    assert f.js("localStorage.getItem('stackapella.admin.flights.period')") == "today"
    # The first two days: nothing said of a week before, no percentage of a few, and what isn't counted yet says so.
    shown(f, first_days(), "the first two days")
    text = f.js("document.querySelector('[data-flights-chart]').textContent")
    assert t(f, "admin.growth.chart.before.7d") not in text and " had " not in text, text
    assert f.js("document.querySelectorAll('[data-flights-chart] [data-before-tick]').length") == 0
    assert f.js("document.querySelector('[data-metric=flights] [data-verdict]').dataset.verdict") == "noHistory"
    assert "Dec 23" in f.js("document.querySelector('[data-flights-opened]').textContent")
    assert t(f, "admin.growth.compare.noneYet") in f.js("document.querySelector('[data-row=second]').textContent")
    assert f.js("document.querySelectorAll('[data-door], [data-plus]').length") == 0
    assert "%" not in f.js("document.querySelector('[data-flights-songs]').textContent")
    if f.size in ("phone", "desktop"):
        pictured(f, "first-days")
    f.no_sideways("the first two days")
    # An answer that fails says so, with Try again.
    f.run("(await import('/js/api.js')).api.admin.growth.flights = async () => { throw new Error('no answer'); }; const s = document.querySelector('[data-flights-period-select]'); if (s.offsetParent) { s.value = '28d'; s.dispatchEvent(new Event('change')); } else document.querySelector('[data-flights-periods] [data-period=\"28d\"]').click();")
    f.wait(f"document.querySelector('[data-flights]').textContent.includes({json.dumps(t(f, 'common.tryAgain'))})", what="Try again")
    assert not f.js("document.documentElement.outerHTML.includes('—')"), "no em dash"


if __name__ == "__main__":
    run("admin_flights", journey)
