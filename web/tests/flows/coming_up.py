"""/songs leads with the festival coming up (App\\Support\\Pages\\Festivals, js/public/coming-up.js; Hillel, 2026-11-12:
"have the main songs page automatically highlight which section is coming up next"): on the device's own date, the
festival on now or nearest as its card in its collection's tone, a second as a smaller line, and that collection's panel
first; nothing near, no card and the panels in their usual order. Only live collections take part (no American songs page
is open, so mid-July has nothing). Needs the real server (a site page). The server renders the cards of the festivals
opening within 60 days of its own day, so the flow reads them first and sets its own dates from theirs (the coordinator,
2026-12-10: it once named fixed days and failed once the calendar moved past them): for each card, a day shortly before
it and a day while it's on, and a day after them all. Before a festival its songs are to learn in time and its guide (if
any) shows; while it's on, its songs are to sing this week and the guide is gone."""
import json
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

# Date and time, from the page's first script on, as if it were this local moment (the clock still runs; as hanukkiah.py).
FAKE_NOW = """(() => {{ const Real = Date; const start = new Real({year}, {month}, {day}, {hour}, {minute}).getTime() - Real.now();
  class Fake extends Real {{ constructor(...a) {{ super(...(a.length ? a : [Real.now() + start])); }} static now() {{ return Real.now() + start; }} }}
  window.Date = Fake; }})();"""

LOOK = """JSON.stringify((() => {
  const box = document.querySelector('[data-coming-up]');
  const shown = box ? [...box.querySelectorAll('[data-festival]')].filter((c) => c.getClientRects().length) : [];
  const card = shown[0];
  const also = box ? [...box.querySelectorAll('[data-also]')].find((p) => p.getClientRects().length) : null;
  const text = (e) => e && e.getClientRects().length ? e.textContent.trim() : null;
  return {
    box: !!box && !box.hidden, cards: shown.length, key: card?.dataset.key ?? null,
    kick: text(card?.querySelector('[data-kick]')), when: text(card?.querySelector('[data-when]')), until: text(card?.querySelector('[data-until]')),
    songs: card ? card.querySelectorAll('.fc-songs li a').length : 0, link: card?.querySelector('.fc-all a')?.getAttribute('href') ?? null,
    also: also ? also.textContent.replace(/\\s+/g, ' ').trim() : null,
    learn: text(card?.querySelector('[data-learn]')), guide: !!card?.querySelector('[data-guide]') && !!text(card.querySelector('[data-guide]')),
    panels: [...document.querySelectorAll('.sh-grid > [data-band]')].map((p) => p.dataset.band),
    orders: [...document.querySelectorAll('.sh-grid > [data-band]')].map((p) => Number(p.dataset.order)),
  };
})())"""


def songs_on(f, when):
    y, m, d, h = when
    script = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_NOW.format(year=y, month=m - 1, day=d, hour=h, minute=0)})["identifier"]
    try:
        f.go("/songs", "document.querySelector('.sh-grid')")
        f.wait("document.readyState === 'complete' && document.fonts.status === 'loaded'", what="the page and its scripts")
        assert f.js("new Date().getDate()") == d, "the device's date wasn't set"
        return json.loads(f.js(LOOK))
    finally:
        f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": script})


CARDS = """JSON.stringify([...document.querySelectorAll('[data-coming-up] [data-festival]')].map((c) => ({
  key: c.dataset.key, band: c.dataset.band, from: c.dataset.from, until: c.dataset.until, ahead: Number(c.dataset.ahead),
  evening: c.hasAttribute('data-evening'), kick: c.dataset.tKick, kickOn: c.dataset.tKickOn,
  learn: c.querySelector('[data-learn]')?.dataset.tLearn ?? null, learnOn: c.querySelector('[data-learn]')?.dataset.tLearnOn ?? null,
  guide: !!c.querySelector('[data-guide]') })))"""


def ymd(text):
    return date(*map(int, text.split("-")))


def state(today, f):
    """coming-up.js's state(), at noon on `today`: days until it begins, whether it's on, whether its window is open."""
    days = (ymd(f["from"]) - today).days
    ended = today > ymd(f["until"])
    return {"days": days, "on": not ended and (days < 0 or (days == 0 and not f["evening"])), "open": f["ahead"] > 0 and not ended and days <= f["ahead"]}


def pick(today, cards):
    """coming-up.js's pick(): the open festivals, one on now first, then the nearest."""
    open_ = [(i, state(today, c)) for i, c in enumerate(cards) if state(today, c)["open"]]
    open_.sort(key=lambda x: (not x[1]["on"], ymd(cards[x[0]]["from"])))
    return [i for i, _ in open_]


def check(f, today, cards, label):
    seen = songs_on(f, (today.year, today.month, today.day, 12))
    order = pick(today, cards)
    if not order:
        assert not seen["box"] and seen["cards"] == 0 and seen["also"] is None, f"{label}: nothing near: {seen}"
        assert seen["orders"] == sorted(seen["orders"]), f"{label}: the panels in their usual order: {seen}"
        return
    c, s = cards[order[0]], state(today, cards[order[0]])
    assert seen["box"] and seen["cards"] == 1 and seen["key"] == c["key"], f"{label}: {c['key']}'s card: {seen}"
    assert seen["kick"] == (c["kickOn"] if s["on"] else c["kick"]), f"{label}: its kicker: {seen}"
    if s["on"]:
        assert seen["until"] and seen["when"] is None, f"{label}: until when, while it's on: {seen}"
    else:
        assert seen["when"] and seen["until"] is None, f"{label}: how soon: {seen}"
    if c["learn"]:
        assert seen["learn"] == (c["learnOn"] if s["on"] else c["learn"]), f"{label}: its songs' line: {seen}"
        assert seen["songs"] >= 1, f"{label}: its songs: {seen}"
    if c["guide"]:
        assert seen["guide"] == (not s["on"]), f"{label}: the guide only before it begins: {seen}"
    if c["band"] in seen["panels"]:
        assert seen["panels"][0] == c["band"], f"{label}: {c['band']}'s panel first: {seen['panels']}"
    else:  # the carols have their own page, not a panel: the panels keep their usual order
        assert seen["orders"] == sorted(seen["orders"]), f"{label}: the panels in their usual order: {seen}"
    if len(order) > 1:
        assert seen["also"], f"{label}: the second festival as the line: {seen}"
    else:
        assert seen["also"] is None, f"{label}: no second festival: {seen}"


# Every festival the site knows (config/site.php), by the name its card says in English and in Spanish.
NAMES = {
    "/songs": {"hanukkah": "Hanukkah", "christmas": "Christmas", "new-year": "New Year", "tu-bishvat": "Tu BiShvat", "burns-night": "Burns Night",
               "st-patricks-day": "St Patrick's Day", "purim": "Purim", "easter": "Easter", "passover": "Passover",
               "independence-day": "Independence Day", "thanksgiving": "Thanksgiving"},
    "/es/songs": {"hanukkah": "Janucá", "christmas": "Navidad", "new-year": "Año Nuevo", "burns-night": "Noche de Burns",
                  "st-patricks-day": "Día de San Patricio", "easter": "Pascua", "passover": "Pésaj",
                  "independence-day": "Día de la Independencia de EE. UU.", "thanksgiving": "Acción de Gracias"},
}
# How far each name's letters run past the room it has, on the card with the calendar's leaf.
SPILLS = """(() => { const name = [...document.querySelectorAll('.fc-when:has(> .fc-leaf) > .fc-name')].find((e) => e.offsetWidth);
  if (!name) return []; const card = name.closest('[data-festival]'); const was = [card.dataset.key, name.textContent]; const over = [];
  for (const [key, said] of Object.entries(NAMES)) { card.dataset.key = key; name.textContent = said;
    const letters = document.createRange(); letters.selectNodeContents(name);
    const past = Math.round(letters.getBoundingClientRect().right - name.getBoundingClientRect().right);
    if (past > 4 || document.documentElement.scrollWidth > document.documentElement.clientWidth) over.push(`${said}: ${past} px`); }
  [card.dataset.key, name.textContent] = was; return over; })()"""


def names_fit(f):
    """Each festival's name stays on its card, at every width: the longest came past a phone's edge at 320 (2026-12-25)."""
    for path, names in NAMES.items():
        for width in (320, 360, 390, 430, 768, 900, 1000, 1280, 1440):
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 900, "deviceScaleFactor": 1, "mobile": width < 768})
            f.go(path, "document.querySelector('.sh-grid')")
            f.no_sideways(f"{path} at {width}")
            over = f.js(SPILLS.replace("NAMES", json.dumps(names)))
            assert not over, f"{path} at {width} px, a festival's name runs past its room: {over}"


def journey(f):
    f.go("/songs", "document.querySelector('.sh-grid')")
    cards = json.loads(f.js(CARDS))
    days = []
    for c in cards:
        start = ymd(c["from"])
        days.append((start - timedelta(days=min(2, c["ahead"])), f"2 days before {c['key']}"))
        days.append((min(start + timedelta(days=1), ymd(c["until"])), f"while {c['key']} is on"))
    last = max([ymd(c["until"]) for c in cards], default=date.today())
    days.append((last + timedelta(days=1), "after them all"))
    for today, label in days:
        check(f, today, cards, f"{today} ({label})")
    f.no_sideways("coming up")
    f.shot("coming-up")
    names_fit(f)
    print(f"     coming_up: {len(cards)} festival cards, {len(days)} days checked")


run("coming_up", journey)
