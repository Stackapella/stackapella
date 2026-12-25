"""Today's board (docs/one-look-ux.md, section 3; docs/game-server-spec.md, section 1): past the first week, Home's line for today's song has
Sing it and, once the day has a few names, "Today's board" beside it, which opens the day's leaderboard (names or initials) with
Sing it, and no week's cup, though the server still sends one for older apps. With two names or fewer there's no link (an
empty-looking board says nobody is here); in the first week, or with stars and badges off, neither. A take started from it, once
added by a tap, carries the day.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects, t  # noqa: E402
from eight_themes import dark, every_theme, light  # noqa: E402

LINE = "document.querySelector('[data-today]')"
BOARD = "document.querySelector('[data-today-board]')"
SHEET = "document.querySelector('[data-game-daily-sheet]')"
# The free course finished `days` after it began, so today's song is Home's one suggestion.
SEED = """const db = await import('/js/db.js'); const {{ emptyProgress, dayOf }} = await import('/js/course.js');
    const course = await (await fetch('/course/course.json')).json(); const at = Date.now() - 86400000;
    await db.put('learning', {{ ...emptyProgress(), startedAt: Date.now() - {days} * 86400000, home: 57, range: {{ low: 50, high: 67 }}, practice: {{ [dayOf(Date.now())]: 300, [dayOf(at)]: 300 }},
        lessons: {{ '1-comfortable': {{ stars: 3, bestPercent: 95, at }} }} }}, 'progress');"""
# Today's date on the example's challenge, `more` names on its board, and the cup or none; the pick asked again, as Home does.
TODAY = """const api = await import('/js/api.js'); const { mockFetch } = await import('/js/api-mock.js');
    const more = %s; const cup = %s;
    api.useTransport(async (url, init = {}) => {
        const answer = await mockFetch(url, init);
        if (init.operation !== 'boards.daily.show') return answer;
        const json = await answer.json(); json.data.date = new Date().toISOString().slice(0, 10); json.data.entries = [...json.data.entries, ...more];
        if (cup) json.data.cup = cup; else delete json.data.cup;
        return new Response(JSON.stringify(json), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const p = await import('/js/daily-pick.js'); while (p.dailyPick.loading) await new Promise((r) => setTimeout(r, 50)); p.dailyPick.today = null; p.dailyPick.asked = null; await p.loadPick();"""
THIRD = [{"id": "b3", "rank": 3, "name": "Kai Mori", "initials": None, "score": 801, "you": False}]


def cup(f):
    ends = f.js("new Date(Date.now() + 3 * 86400000).toISOString()")
    return {"week": "2026-W44", "startsOn": "2026-10-26", "endsAt": ends, "you": {"points": 270, "days": 3, "rank": 2},
            "entries": [{"id": "c1", "rank": 1, "name": None, "initials": "ZED", "points": 312, "days": 4, "you": False}, {"id": "c2", "rank": 2, "name": "Ana Ruiz", "initials": None, "points": 270, "days": 3, "you": True}]}


def home(f, days, more=(), with_cup=None):
    f.run(SEED.format(days=days))
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-lead]') && !document.querySelector('[data-lead] .skeleton')")
    f.run(TODAY % (json.dumps(list(more)), json.dumps(with_cup)))
    f.wait(f"{LINE}?.dataset.today === 'daily'", what="today's song on the Today line")
    f.js("new Promise((r) => setTimeout(r, 400))")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("sessionStorage.removeItem('stackapella.daily')")
    clear_projects(f)
    home(f, 3, THIRD)
    assert f.js(f"!{BOARD}"), "Today's board in the first week"
    home(f, 12)
    assert f.js(f"!{BOARD}"), "a board of two names"
    home(f, 12, THIRD)
    f.wait(BOARD, what="Today's board, by Sing it")
    f.no_sideways("Home with Today's board")
    f.run(f"{LINE}.scrollIntoView({{ block: 'center' }})")
    f.shot("home")
    every_theme(f, "Home with Today's board")
    f.run(f"{BOARD}.click()")
    f.wait("document.querySelectorAll('[data-daily-board] li').length === 3", what="the day's leaderboard")
    f.wait("!document.querySelector('[data-daily-take]').disabled", what="its song loaded")
    assert "ZED" in f.js(f"{SHEET}.innerText"), "an entry by initials"
    f.no_sideways("Today's board")
    f.shot("sheet")
    every_theme(f, "Today's board")
    light(f)
    f.shot("sheet-light")
    dark(f)
    f.run("document.querySelector('[data-daily-take]').click()")
    f.wait("location.pathname.endsWith('/sing')", timeout=20, what="into the song")
    started = f.js("JSON.parse(sessionStorage.getItem('stackapella.daily'))")
    assert started["partKey"] == "tenor" and started["templateId"] == "michael-row", started
    # A score added from it goes on the day's board too.
    sent = f.js("""(async () => { const b = await import('/js/components/boards.js'); const api = await import('/js/api.js'); const { mockFetch } = await import('/js/api-mock.js'); let body = null;
        api.useTransport(async (url, init = {}) => { if (init.operation === 'boards.scores.submit') body = JSON.parse(init.body); return mockFetch(url, init); });
        await b.submitScore({ templateId: 'michael-row', templateVersion: 2, partKey: 'tenor', score: 80, guideMuted: true }); return body; })()""")
    assert sent.get("daily") == f.js("new Date().toISOString().slice(0, 10)"), f"daily sent: {json.dumps(sent)[:200]}"
    # The server still sends the week's cup, for older apps: the sheet doesn't show it (Hillel, 2026-12-24), nor does Home.
    home(f, 12, THIRD, cup(f))
    f.wait(BOARD, what="Today's board again")
    f.run(f"{BOARD}.click()")
    f.wait("document.querySelectorAll('[data-daily-board] li').length === 3", what="the day's leaderboard, the cup sent")
    said = f.js(f"{SHEET}.innerText")
    assert "312" not in said and "cup" not in said.lower(), f"the week's cup: {said}"
    f.press("Escape")
    # Stars and badges off: today's song stays, its board goes.
    f.run("await (await import('/js/stores/appearance.js')).setRewards(false)")
    f.wait(f"!{BOARD} && !!document.querySelector('[data-today-daily-sing]')", what="Sing it alone")
    f.run("localStorage.removeItem('stackapella.rewards'); sessionStorage.removeItem('stackapella.mockAppearance'); sessionStorage.removeItem('stackapella.daily')")
    clear_projects(f)


if __name__ == "__main__":
    run("daily_board", journey)
