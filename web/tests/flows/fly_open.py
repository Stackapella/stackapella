"""The way into Fly the Song, the fly_song switch (js/fly-song.js; docs/kite-game-plan.md, "The way in"). On: a guest goes from
Home's one card, straight under their first lesson, into the game's start; a song's or a part's page opens on that song and part, or on one they can
fly now when the song needs a free account, whose link comes back to that song; the song sheet's More ways has one row for it. Off: no card and no row, for staff either, and a member is still sent Home.
"""
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import HEADPHONES, PHASE, ROOT  # noqa: E402

GUEST = "signedOut"
LOCKED = "it-came-upon-the-midnight-clear"  # open, and its notes only with an account
CARD = "document.querySelector('[data-fly-card]')"
ROW = "document.querySelector('[data-song-fly]')"
# In light the day's painting; in dark the night's, on the frame, and the day's never loads.
PICTURE = "(document.documentElement.dataset.theme.endsWith('-dark') ? getComputedStyle(document.querySelector('[data-fly-picture]')?.closest('.pa-fly-in') ?? document.body).backgroundImage.includes('/fly-night') : document.querySelector('[data-fly-picture]')?.naturalWidth > 0)"
SETTLED = "new Promise((r) => setTimeout(() => r(true), 1500))"
TOP = "(el) => el.getBoundingClientRect().top + scrollY"


def home(f, who):
    f.go(f"/?api=mock&scenario=&as={who}", "document.querySelector('#app header')")
    f.wait("import('/js/stores/account.js').then((m) => m.account.loaded && !!m.account.config)", what="who is here, and the switches")
    signed_in = f.js("(await import('/js/stores/account.js')).account.me !== null")
    assert signed_in == (who != GUEST), f"{who}: signed in is {signed_in}"


def switch(f, on):
    f.run(f"sessionStorage.setItem('stackapella.mockFlySong', '{'1' if on else ''}')")


def on_the_start(f, song):
    f.wait(f"['ready', 'noDrawing'].includes({PHASE})", timeout=60, what=f"the game's start with {song}")
    assert f.js(PHASE) == "ready", f"the game couldn't be drawn: {f.js(ROOT + '.dataset.kiteError')}"
    assert f.js(f"{ROOT}.dataset.kiteSongId") == song, f.js(f"{ROOT}.dataset.kiteSongId")
    assert not f.js("!!document.querySelector('[data-flight-picker]')"), "straight to the song, not to a list"


def sheet(f, who):
    """Amazing Grace's sheet on Home, its More ways open."""
    f.go(f"/?api=mock&scenario=&as={who}&song=amazing-grace", "document.querySelector('[role=dialog]')")
    f.wait("document.querySelector('[data-song-more]')", what="the sheet's More ways")
    f.js(SETTLED)


def journey(f):
    f.expected_errors += ["/api/counts"]  # the mock's server keeps no counts
    home(f, GUEST)

    # On, in someone's first minutes: one card, under the lesson that leads and over the rest, its picture loaded.
    switch(f, True)
    home(f, GUEST)
    f.wait(CARD, what="the card")
    f.wait("document.querySelector('#home-songs [data-song-card]')", what="Home's songs")
    f.js(SETTLED)
    f.shot("home-first-visit")
    f.run(f"{CARD}.scrollIntoView({{ block: 'center' }})")
    f.wait(PICTURE, what="its picture")
    f.shot("home-first-visit-card")

    # A first lesson finished: the same card, the same place.
    f.run("await (await import('/js/stores/learning.js')).finishLesson('lesson-1', { percent: 90, stars: 3 })")
    home(f, GUEST)
    f.wait(CARD, what="the card")
    f.wait("document.querySelector('#home-songs [data-song-card]')", what="Home's songs")
    f.run(f"{CARD}.scrollIntoView({{ block: 'center' }})")
    f.wait(PICTURE, what="its picture")
    assert f.js("document.querySelectorAll('[data-fly-card]').length") == 1
    above = f.js(f"""(() => {{ const top = {TOP}; const card = top({CARD}); const under = [...document.querySelectorAll('#home-songs, #home-yours')];
        return [...document.querySelectorAll('section[aria-labelledby=band-course], [data-home-lead], [data-up-next]')].every((e) => top(e) < card) && under.length && under.every((e) => top(e) > card); }})()""")
    assert above, "the card is under the lesson and over the songs"
    assert f.js("(() => { const r = document.querySelector('[data-fly-go]').getBoundingClientRect(); return r.height >= 40 && r.width < innerWidth * 0.8; })()"), "its button"
    f.no_sideways("Home with the card")
    words = f.js("(() => { const r = document.querySelector('#fly-card-line').getBoundingClientRect(); return [r.width, r.height]; })()")
    assert words[0] > 260 and words[1] < 30, f"its words are one line, with room beside the picture: {words}"
    f.shot("home-card")
    f.run(f"{CARD}.click()")
    on_the_start(f, "twinkle-twinkle-little-star")  # a first flight's (kite_first.py)
    f.run(HEADPHONES)
    f.shot("start-from-home")

    # A song page's links, as the server writes them (App\\Support\\Templates\\FlySong): a song a guest can fly, then one that
    # needs the free account: they fly a free one now, and the account's link comes back to theirs.
    f.go("/fly-the-song?song=michael-row&ref=song-fly", PHASE)
    on_the_start(f, "michael-row")
    f.shot("start-from-a-song")
    f.go(f"/fly-the-song?song={LOCKED}&ref=song-fly", PHASE)
    on_the_start(f, "twinkle-twinkle-little-star")
    f.wait("document.querySelector('[data-kite-locked]')", what="the line about the song they came for")
    f.no_sideways("a song that needs an account")
    f.shot("start-for-a-locked-song")
    f.run("document.querySelector('[data-kite-locked-account]').click()")
    f.wait("location.pathname === '/signin'", what="the free account's page")
    back = parse_qs(urlparse(f.js("location.href")).query)
    assert back["mode"] == ["signup"] and back["next"][0].startswith(f"/fly-the-song?song={LOCKED}"), back
    f.wait("document.querySelector('h1')", what="the free account's page")
    f.no_sideways("the free account")
    f.shot("needs-an-account")

    # A song's page and a part's, for a guest and for a member: that song, that part, its own country on the opening paper, whatever they chose before.
    under = "performance.getEntriesByType('resource').map((r) => r.name.match(/fly\\/under\\/([a-z]+)-/)?.[1]).filter(Boolean)"
    for who in (GUEST, "member"):
        home(f, who)
        f.go("/fly-the-song?song=happy-birthday", PHASE)
        on_the_start(f, "happy-birthday")
        for link, song, part, land in (("song=amazing-grace", "amazing-grace", None, "valley"), ("song=amazing-grace&part=alto", "amazing-grace", "alto", "valley"), ("song=michael-row&part=bass", "michael-row", "bass", "river"), ("song=amazing-grace&part=soprano", "amazing-grace", "soprano", "valley")):
            f.go(f"/fly-the-song?{link}", PHASE)
            on_the_start(f, song)
            got = f.js(f"{ROOT}.dataset.kitePart")
            assert part is None or got == part, f"{who}, {link}: opened on the {got}"
            assert set(f.js(under)) == {land}, f"{who}, {link}: painted first as {f.js(under)}"
            print(f"  {f.name}: {who}, {link}: {song}, {got}, {land}")

    # The song sheet's one row, and into the game on that song.
    sheet(f, "member")
    assert f.js("document.querySelectorAll('[data-song-fly]').length") == 1, "one row"
    f.run(f"{ROW}.scrollIntoView({{ block: 'center' }})")
    f.no_sideways("the sheet")
    f.shot("song-sheet")
    f.run(f"{ROW}.click()")
    on_the_start(f, "amazing-grace")

    # A server too busy to say whether the game is open: asked again, then said, and never Home; Try again opens it.
    home(f, GUEST)
    f.run("localStorage.removeItem('stackapella.flySong'); sessionStorage.setItem('stackapella.mockConfigDown', '429')")
    f.go("/fly-the-song", "document.querySelector('[data-kite-unreachable]')")
    assert f.js("location.pathname") == "/fly-the-song", "sent away without a word"
    f.no_sideways("the game's server busy")
    f.shot("unreachable")
    f.run("sessionStorage.removeItem('stackapella.mockConfigDown'); document.querySelector('[data-kite-ask-again]').click()")
    on_the_start(f, "twinkle-twinkle-little-star")

    # Off: nothing leads there, for staff either, and a member is sent Home.
    switch(f, False)
    for who in ("member", "admin"):
        home(f, who)
        f.js(SETTLED)
        assert not f.js(f"!!{CARD}"), f"{who}: the card with the switch off"
        sheet(f, who)
        assert not f.js(f"!!{ROW}"), f"{who}: the row with the switch off"
    home(f, "member")
    f.run("(await import('/js/router.js')).navigate('/fly-the-song')")
    f.wait("location.pathname === '/' && !document.querySelector('[data-kite]')", what="a member sent Home")
    home(f, "admin")
    f.run("(await import('/js/router.js')).navigate('/fly-the-song')")
    on_the_start(f, "twinkle-twinkle-little-star")


if __name__ == "__main__":
    run("fly_open", journey)
