"""The director's way in and its words (the whole-app UX review, item 11, Hillel's OK 2026-11-29), against the mock: Home's
one quiet line, "Lead a choir? Start a choir group", for an adult account with no choir group (never a card, never for a
guest or someone in a group), opening Start a group; and a director's song card in two lines, who's covered and how far
they've got. Both skins (FLOW_SKINS=game,serious), phone and desktop.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

LINE = "document.querySelector('[data-home-choir-way]')"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    # An adult account (the mock's member is under 18 unless a flow says otherwise).
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockAccount', JSON.stringify({ isAdult: true }))")
    # Someone in a group: no line (the mock member directs and sings in two).
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-lead]') && document.querySelector('#band-groups, [aria-labelledby=band-groups], [data-your-choir]')")
    assert not f.js(f"!!{LINE}"), "the director line for someone already in a group"

    # An adult with no group: one quiet line, never a card; it opens Start a group.
    f.run("""const { api } = await import('/js/api.js'); api.groups.list = async () => ({ data: [] });
        (await import('/js/router.js')).navigate('/settings'); """)
    f.wait("location.pathname === '/settings'", what="away from Home")
    f.run("(await import('/js/router.js')).navigate('/')")
    # Past week one Explore's Lead a choir tile says it, never the line as well (the Home redesign); in week one, the line.
    TILE = "[...document.querySelectorAll('[data-explore-tile=lead_choir] a')].find((a) => a.getClientRects().length)"
    f.wait(f"{LINE} || {TILE}", what="Lead a choir: the line, or Explore's tile")
    if f.js(f"!!{TILE}"):
        assert not f.js(f"!!{LINE}"), "the line beside Explore's Lead a choir tile"
        assert f.js(f"{TILE}.getAttribute('href')") == "/groups?start=1", "the tile doesn't open Start a group"
        f.run(f"{TILE}.scrollIntoView({{ block: 'center' }})")
        f.shot("home-line")
        f.run(f"{TILE}.click()")
        f.wait("location.pathname === '/groups' && new URLSearchParams(location.search).get('start') === '1'", what="Start a group")
    else:
        f.wait(LINE, what="Lead a choir? Start a choir group")
        assert f.js(f"{LINE}.tagName") == "P" and not f.js(f"!!{LINE}.closest('.card')"), "a card, not one line"
        assert f.js(f"{LINE}.textContent.replace(/\\s+/g, ' ').trim()") == f"{t(f, 'home.choirWay.ask')} {t(f, 'home.choirWay.go')}"
        # The library below draws in after Home's first frame and can push the line down: scrolled to once it has settled.
        f.wait("document.querySelector('#home-songs [data-song-card]')", what="the library drawn")
        f.js("new Promise((r) => setTimeout(r, 600))")
        f.run(f"{LINE}.scrollIntoView({{ block: 'center' }})")
        f.js("new Promise((r) => setTimeout(r, 300))")
        f.shot("home-line")
        f.run(f"{LINE}.querySelector('a').click()")
        f.wait("location.pathname === '/groups' && new URLSearchParams(location.search).get('start') === '1'", what="Start a group")

    # Under 18: never the line.
    f.run("sessionStorage.setItem('stackapella.mockAccount', JSON.stringify({ isAdult: false }))")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-lead]')")
    f.run("const { api } = await import('/js/api.js'); api.groups.list = async () => ({ data: [] }); (await import('/js/router.js')).navigate('/settings');")
    f.wait("location.pathname === '/settings'", what="away from Home")
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("document.querySelector('[data-lead]')", what="Home again")
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert not f.js(f"!!{LINE}"), "the director line for someone under 18"
    f.run("sessionStorage.removeItem('stackapella.mockAccount')")

    # A guest: never the line.
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('[data-lead]')")
    assert not f.js(f"!!{LINE}"), "the director line for a guest"

    # A director's song card: who's covered on one line, how far they've got on the next.
    # The card's lines fill in after it's drawn (and can be drawn again as the group loads): waited for until they say what
    # they should, and a timeout says what they said.
    f.go("/groups/Gp4rQs?api=mock&as=member", "document.querySelector('[data-song-cover]')")
    covered = t(f, "groups.covered", {"count": 2, "total": 4})
    recorded = t(f, "groups.recordedCount", {"count": 1}).split(" ")[0]
    learning = t(f, "groups.learningCount", {"count": 0}).split(" ", 1)[1]
    cover = "(document.querySelector('[data-song-cover]')?.textContent ?? '')"
    progress = "(document.querySelector('[data-song-progress]')?.textContent ?? '')"
    said = f"JSON.stringify([{cover}, {progress}])"
    f.wait(f"{cover}.includes({json.dumps(covered)}) && !{cover}.toLowerCase().includes('recorded') && {progress}.startsWith({json.dumps(recorded)}) && {progress}.includes({json.dumps(learning)})",
           what=f"the song card's cover and progress lines (they said {f.js(said)})")
    f.run("document.querySelector('[data-song-cover]').scrollIntoView({ block: 'center' })")
    f.shot("song-card")


if __name__ == "__main__":
    run("director_way", journey)
