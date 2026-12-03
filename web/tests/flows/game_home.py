"""Home as the title screen, by reskinning what's there (docs/game-elements-plan.md; Hillel: "reskinned
these elements to be more game like"): in game mode the course card is a stage card ("Stage 1 · Find
your voice" in HUD type, its progress a power bar), Continue lesson is the Press start button (its
arrow blinks 5 times), the week's day bars are marquee bulbs (lit for each day that counted), and the
avatar chip says P1 at your level. Nothing new is stacked above the card. The Title screen switch and
serious mode give today's Home.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from game_frames import dark, every_theme, frames, light  # noqa: E402
from home import home, progress, t  # noqa: E402
from help_shots import clear_projects  # noqa: E402

PRESS = "document.querySelector('[data-press-start]')"
# The lesson step's eyebrow as seen (layout 1b: "Lesson · Stage 1 · ..."; its "Step 1" is for a screen reader).
EYEBROW = "(e => (e.querySelector('[aria-hidden]:not([data-plan-mark])') ?? e).innerText)(document.querySelector('[data-lead-eyebrow]'))"


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("localStorage.removeItem('stackapella.gameEffects')")
    progress(f, ["1-comfortable", "1-match", "1-high-low"], 150)
    home(f, "member")
    # A learner in no choir group (the mock member directs one, and a director's Home has Your choir's Open as its one
    # primary, so no Press start): the groups list emptied, then Home again.
    f.run("""const { api } = await import('/js/api.js'); api.groups.list = async () => ({ data: [] });
        (await import('/js/router.js')).navigate('/settings');""")
    f.wait("location.pathname === '/settings'", what="away from Home")
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("document.querySelector('[data-lead]') && !document.querySelector('[data-your-choir]')", what="Home, no choir to direct")
    unit = t(f, "home.lead.unit", {"number": 1, "title": "Find your voice"})
    if f.skin == "serious":
        assert f.js(f"!{PRESS} && !document.querySelector('[data-game-player]')"), "serious mode: today's Home"
        assert f.js(EYEBROW).upper().endswith(unit.upper()), "the unit's own words"
        return
    f.wait(PRESS, what="Press start")
    assert f.js(EYEBROW).upper().endswith(t(f, "game.home.stage", {"number": 1, "title": "Find your voice"}).upper()), f.js(EYEBROW)
    assert t(f, "home.lead.continueLesson") in f.js(f"{PRESS}.innerText") or f.js(f"{PRESS}.textContent").startswith(t(f, "home.lead.continueLesson")), "its name still says what it does"
    level = f.js("(await import('/js/course.js')).levelFor(150).level")
    if f.size == "desktop":
        assert t(f, "game.home.level", {"level": level}).upper() in f.js("document.querySelector('[data-game-player]').innerText").upper(), "P1 at your level in the avatar chip"
        assert f.js("document.querySelectorAll('[data-week-day][data-day-done]').length") >= 1, "today counted: a bulb lit"
    # One level word per card (the UX check, 2026-11-29): no Level bar in the course card; its XP is the P1 chip's bar.
    assert not f.js("!!document.querySelector('[data-lead] [data-level-bar]')"), "a Level bar in the course card"
    # The chip says the level on every screen; a wide one adds the XP bar beside it.
    assert t(f, "game.home.level", {"level": level}).upper() in f.js("document.querySelector('[data-game-player]').innerText").upper(), "the level in the P1 chip"
    if f.size == "desktop":
        assert f.js("(() => { const b = document.querySelector('[data-game-player] [data-p1-xp]'); return !!b && getComputedStyle(b).display !== 'none'; })()"), "the XP bar in the P1 chip"
    # Choir groups carry their initials, never P1 (that's you).
    slots = f.js("[...document.querySelectorAll('[data-group-initial]')].map((e) => e.textContent.trim())")
    assert all(len(s) == 1 for s in slots), slots
    # Nothing stacked between the header and the course card.
    assert f.js("document.querySelector('#app header').nextElementSibling.contains(document.querySelector('[data-lead]'))"), "the course card comes straight after the header"
    # A sung lesson: the arcade's STAGE and HI (game/fresh.js clears data-game-fresh).
    hi = "[...document.querySelectorAll('.gs-hi, .gs-score')].some((e) => getComputedStyle(e).display !== 'none')"
    assert f.js("!document.documentElement.hasAttribute('data-game-fresh')") and f.js(hi), "a sung lesson: STAGE and HI"
    f.no_sideways("the title screen")
    frames(f, "home", [0, 250, 600, 2600])
    f.shot("home")
    every_theme(f, "the title screen")
    light(f)
    f.shot("home-light")
    dark(f)
    # The Title screen switch off: today's Home.
    f.run("(await import('/js/game/effects.js')).effects.title = false")
    f.wait(f"!{PRESS}", what="Continue lesson back")
    assert f.js(EYEBROW).upper().endswith(unit.upper()) and f.js("!document.querySelector('[data-game-player]')"), "the switch turns it all off"
    f.run("(await import('/js/game/effects.js')).effects.title = true")
    # Before a first song (the first-session review, proposal 5): no STAGE 01 or HI 000000, a score for a game not
    # yet played.
    progress(f, [], 0)
    clear_projects(f)
    home(f, "member")
    f.wait("document.documentElement.hasAttribute('data-game-fresh')", what="a first visit is fresh")
    assert f.js(f"!({hi})"), "no STAGE or HI before a first song"
    f.shot("home-first")
    f.run("localStorage.removeItem('stackapella.gameEffects')")


if __name__ == "__main__":
    run("game_home", journey)
