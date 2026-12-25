"""Adding a score to a leaderboard, by a tap (docs/one-look-ux.md, section 5): a take that beats your best on its part offers "Add it to
the leaderboard", with who will see it, and nothing is sent before the tap. Then where it stands, in place, and Take it off, which
takes it off and offers it again. One that doesn't beat it offers nothing; under 18 it says initials; someone who had game mode on
and is on the leaderboard goes on as before; with the guide on nothing is offered.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from boards import MOUNT, as_adult, checked_timing, transport  # noqa: E402
from eight_themes import dark, every_theme, light  # noqa: E402
from help_shots import t  # noqa: E402

BOX = "document.querySelector('#best-test')"
STEP = f"{BOX}?.querySelector('[data-take-best]')?.dataset.step"
SENT = "window.boardCalls.filter((c) => c === 'boards.scores.submit').length"


def journey(f):
    f.go("/?app&api=mock&scenario=&as=member", "document.querySelector('#app header')")
    as_adult(f, on_global=False)
    checked_timing(f)
    f.run("localStorage.removeItem('stackapella.boards.takenOff')")
    transport(f, you=None)
    f.run(MOUNT)
    f.wait(f"{STEP} === 'offer'", what="the offer")
    who = f.js(f"{BOX}.querySelector('[data-who-sees]').textContent.trim()")
    assert who == t(f, "boards.add.who", {"score": 87}), f"who will see it: {who}"
    assert f.js(SENT) == 0, "sent before the tap"
    f.no_sideways("the offer")
    f.shot("offer")
    every_theme(f, "the offer")
    light(f)
    f.shot("offer-light")
    dark(f)
    transport(f, you=87)
    f.run(f"{BOX}.querySelector('[data-add-to-board]').click()")
    f.wait(f"{STEP} === 'added'", what="on the leaderboard")
    assert f.js(SENT) == 1, "sent once, by the tap"
    assert t(f, "boards.add.on", {"score": 87}) in f.js(f"{BOX}.innerText"), f.js(f"{BOX}.innerText")
    f.wait(f"{BOX}.contains(document.activeElement)", what="focus on what changed")
    f.no_sideways("on the leaderboard")
    f.shot("added")
    every_theme(f, "on the leaderboard")
    # Take it off: gone, and the offer is there again.
    f.run(f"{BOX}.querySelector('[data-take-off]').click()")
    f.wait(f"{STEP} === 'offer' && window.boardCalls.includes('boards.scores.remove')", what="taken off, offered again")
    assert t(f, "boards.add.off") in f.js(f"{BOX}.innerText"), "says so"
    f.shot("taken-off")
    # Not better than what's there: nothing.
    transport(f, you=92)
    f.run(MOUNT)
    f.wait("window.boardCalls.includes('boards.show')", what="the leaderboard read")
    f.run("await new Promise((r) => setTimeout(r, 500))")
    assert f.js(f"!({STEP})") and f.js(SENT) == 0, "offered though it isn't a best"
    # With the guide on, it wouldn't count: never offered, nothing read.
    transport(f, you=None)
    f.run(MOUNT.replace("guideMuted: true", "guideMuted: false"))
    f.run("await new Promise((r) => setTimeout(r, 500))")
    assert f.js("window.boardCalls.length") == 0 and f.js(f"!({STEP})"), "a take that can't count is offered"
    # Under 18: initials.
    as_adult(f, adult=False)
    f.run(MOUNT)
    f.wait(f"{STEP} === 'offer'", what="the offer under 18")
    assert f.js(f"{BOX}.querySelector('[data-who-sees]').textContent.trim()") == t(f, "boards.add.whoInitials", {"score": 87}), "initials, said first"
    # A server that says no says why, and stops offering.
    as_adult(f)
    transport(f, you=None, submit={"counted": False, "why": "speed", "best": None, "improved": False})
    f.run(MOUNT)
    f.wait(f"{STEP} === 'offer'", what="the offer")
    f.run(f"{BOX}.querySelector('[data-add-to-board]').click()")
    f.wait_text(t(f, "boards.why.speed"))
    # Someone who had game mode on, and is on this leaderboard: as before. Not once they've taken one off.
    f.run("const c = JSON.parse(localStorage.getItem('stackapella.appearance') || '{}'); localStorage.setItem('stackapella.appearance', JSON.stringify({ ...c, skin: 'game', at: Date.now() })); localStorage.removeItem('stackapella.boards.takenOff');")
    transport(f, you=80)
    f.run(MOUNT)
    f.wait(f"{STEP} === 'added'", what="added by itself, as before")
    assert f.js(SENT) == 1, "sent once"
    f.run("localStorage.setItem('stackapella.boards.takenOff', '1')")
    transport(f, you=80)
    f.run(MOUNT)
    f.wait(f"{STEP} === 'offer'", what="asked for, after one was taken off")
    assert f.js(SENT) == 0, "sent though they take their scores off"
    f.run("localStorage.removeItem('stackapella.boards.takenOff'); localStorage.removeItem('stackapella.appearance'); window.stackapellaTheme.apply()")


if __name__ == "__main__":
    run("take_board", journey)
