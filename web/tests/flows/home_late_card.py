"""Home on day 7 with the first week card's own file served late (js/home-card-slot.js; the coordinator, 2026-12-24): Install is due
too, and its code is already there. The first week card leads (`rules.firstWeekLeads`, one line; off, Install goes first), so
its turn is kept until the file is in, and Install doesn't flash up before it. The flow reads which, and holds Home to it.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week import TODAY, day  # noqa: E402

HELD = "/js/components/session-wrap.js"
WEEK = "!!document.querySelector('[data-first-week]')"
INSTALL = "!!document.querySelector('main [data-install]')"
HOME = "/?api=mock&scenario=&as=member"
SETTLED = "Promise.all([import('/js/stores/account.js'), import('/js/stores/learning.js')]).then(([a, l]) => a.account.loaded && l.learning.loaded)"


def journey(f):
    chrome = f.chrome
    f.go(HOME, "document.querySelector('#app header')")
    f.run("localStorage.clear(); sessionStorage.clear();")
    day(f, 7)
    f.run(f"""const db = await import('/js/db.js'); const kept = await db.get('learning', 'progress');
        await db.put('learning', {{ ...kept, practice: {{ ...(kept.practice ?? {{}}), [{TODAY}]: 60 }} }}, 'progress'); await db.get('learning', 'progress');""")

    held, holding = [], [True]
    serve = chrome.answer_cdn

    def answer(params):
        if holding[0] and params["request"]["url"].split("?")[0].endswith(HELD):
            held.append(params["requestId"])  # left paused: the card's code is still on its way
            return
        serve(params)

    chrome.answer_cdn = answer
    chrome.send("Network.enable")
    chrome.send("Network.setCacheDisabled", {"cacheDisabled": True})
    patterns = [{"urlPattern": "*" + HELD + "*", "requestStage": "Request"}]
    if chrome.cdn:
        patterns.append({"urlPattern": "https://cdn.jsdelivr.net/*", "requestStage": "Request"})
    chrome.send("Fetch.enable", {"patterns": patterns})
    try:
        f.go(HOME, "document.querySelector('#app header')")
        f.run("(await import('/js/install-prompt.js')).install.prompt ??= { prompt() {}, userChoice: Promise.resolve({}) };")  # Chrome's offer, in
        f.wait(SETTLED, what="the account and the course")
        deadline = time.time() + 20
        while not held and time.time() < deadline:
            f.js("1")  # lets the paused request's event in
            time.sleep(0.1)
        assert held, "Home never asked for the first week card's file"
        time.sleep(1)
        leads = f.js("import('/js/home-card-slot.js').then((m) => m.rules.firstWeekLeads)")
        assert not f.js(WEEK), "the card without its file"
        assert f.js(INSTALL) == (not leads), f"Install {'flashes up before the first week card' if leads else 'waits for a card that comes after it'}"

        holding[0] = False
        for request in held:
            chrome.send("Fetch.continueRequest", {"requestId": request})
        f.wait(f"{WEEK} || {INSTALL}", what="one of the two")
        time.sleep(1)
        assert [f.js(WEEK), f.js(INSTALL)] == [leads, not leads], f"the file in: first week {f.js(WEEK)}, Install {f.js(INSTALL)}, leads {leads}"
        f.shot("late-card")
    finally:
        holding[0] = False
        chrome.answer_cdn = serve
        if not chrome.cdn:
            chrome.send("Fetch.disable")
        else:
            chrome.send("Fetch.enable", {"patterns": [{"urlPattern": "https://cdn.jsdelivr.net/*", "requestStage": "Request"}]})


if __name__ == "__main__":
    run("home_late_card", journey)
