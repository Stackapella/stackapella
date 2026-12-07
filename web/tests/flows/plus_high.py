"""Plus's pushed offer choir_first (docs/plus-sales-plan.md, section 6; components/plus-high.js), against the mock: the
visit after a member's first AI choir song played to its end, before any other ask of that day (Hillel, 2026-12-07), a quiet card on Home (Get Plus a secondary beside Home's
own action, and Not now), within the ask caps and once a device; never on a visit where the choir ask showed, never to
a guest, and never on the day the device arrived. On the choir song's page the same card sits under Listen. (Its
course_end place: tests/plus-high.test.js.)"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

CARD = "document.querySelector('[data-plus-high][data-moment=choir_first]')"
FRESH = """const day = 86400000; const d = new Date(Date.now() - 3 * day); const arrived = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const funnel = JSON.parse(localStorage.getItem('stackapella.funnel') || '{}'); localStorage.setItem('stackapella.funnel', JSON.stringify({ firsts: {}, variant: null, ...funnel, arrived }));
    for (const k of ['plusHigh', 'asks']) localStorage.removeItem('stackapella.' + k);
    localStorage.setItem('stackapella.asks', JSON.stringify({ stopped: ['install', 'install_songs', 'reminders', 'remind'] }));
    localStorage.setItem('stackapella.choirFirstHeard', '1');
    for (const k of ['choirHeardThisVisit', 'choirAskThisVisit']) sessionStorage.removeItem('stackapella.' + k);"""


TODAY = "JSON.parse(localStorage.getItem('stackapella.asks') ?? '{}').today"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def home(f, who="member"):
    f.go(f"/?api=mock&scenario=&as={who}", "document.querySelector('#app main')")


def journey(f):
    home(f)
    f.run("sessionStorage.setItem('stackapella.mockOwnChoir', '1');")
    f.run(FRESH)
    home(f)
    f.wait(CARD, what="choir_first on Home, the visit after")
    assert t(f, "plus.high.choirFirst.title") in f.js(f"{CARD}.innerText")
    assert f.js(f"{CARD}.querySelectorAll('.btn-primary').length") == 0, "Get Plus a primary beside Home's own"
    assert f.js("JSON.parse(localStorage.getItem('stackapella.plusHigh')).choir_first > 0"), "kept as shown"
    f.no_sideways("Home with choir_first")
    assert f.js(TODAY) == "plus_high", "the week song's ask, due today too, had the day"
    f.run(f"{CARD}.scrollIntoView({{ block: 'center' }})")
    f.shot("home")
    f.run(f"{CARD}.querySelector('[data-plus-high-not-now]').click()")
    f.wait(f"!{CARD}", what="Not now puts it away")
    assert f.js("JSON.parse(localStorage.getItem('stackapella.asks')).nots") == 1, "the Not now kept in the ledger"
    home(f)
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js(f"!!{CARD}"), "shown again"

    # A visit where the choir ask showed: not on that visit.
    f.run(FRESH + " sessionStorage.setItem('stackapella.choirAskThisVisit', '1');")
    f.go("/t/silent-night/choir?api=mock&scenario=&as=member", "document.querySelector('[data-choir-play]')")
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js(f"!!{CARD}"), "beside the choir ask's visit"
    # Another visit: under Listen on the choir song's page.
    f.run(FRESH)
    f.go("/t/silent-night/choir?api=mock&scenario=&as=member", "document.querySelector('[data-choir-play]')")
    f.wait(CARD, what="choir_first under Listen")
    f.run(f"{CARD}.scrollIntoView({{ block: 'center' }})")
    f.shot("choir-page")
    f.run(f"{CARD}.querySelector('[data-plus-go]').click()")
    f.wait("location.pathname === '/plus' && location.search.includes('from=choir_first')", what="the Plus page, from choir_first")

    # Never to a guest, nor on the day the device arrived.
    f.run(FRESH)
    home(f, "signedOut")
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js(f"!!{CARD}"), "offered to a guest"
    assert f.js(TODAY) != "plus_high", "a guest's day kept for an offer they never see"
    f.run(FRESH.replace("Date.now() - 3 * day", "Date.now()"))
    home(f)
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js(f"!!{CARD}"), "offered on the first day"
    assert f.js(TODAY) != "plus_high", "the first day's ask kept for it"
    # An ordinary device past its first week, where the install ask is due too: the offer first, then not again.
    f.run(FRESH.replace("3 * day", "10 * day").replace("JSON.stringify({ stopped: ['install', 'install_songs', 'reminders', 'remind'] })", "'{}'"))
    home(f)
    f.wait(CARD, what="choir_first before the install ask")
    home(f)
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js(f"!!{CARD}"), "shown twice on a device"
    # Another ask already had today: it waits for another day.
    f.run(FRESH + " localStorage.setItem('stackapella.asks', JSON.stringify({ day: new Date().toDateString(), today: 'install' }));")
    home(f)
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js(f"!!{CARD}") and f.js(TODAY) == "install", "a second ask in a day"
    f.run("sessionStorage.removeItem('stackapella.mockOwnChoir'); localStorage.removeItem('stackapella.choirFirstHeard');")


if __name__ == "__main__":
    run("plus_high", journey)
