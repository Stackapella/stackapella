"""Practise away (docs/plus-sales-plan.md 7.1; behind practice_set), against the mock:
- Play it locked, in a library song's Take it with you (Export; the UX review's ★4), adds it to the singer's list and
  opens the player (/away?song=). The song's sheet has no row of its own.
- Without Plus, the first song is offered free (the learning tracks' free song, claimed with `for: away`); then their
  part is asked, the set is made (a phone asks first, with its size), and the one-file player plays it, counted.
- A second song on the list is Plus: marked, and a tap opens the Plus sheet in place (moment `away`).
- With Plus every song plays. Remove takes a song off the list. An empty list adds a song in place, from the library.
The claim is the mock's stand-in (tracks.claim lands with the learning tracks' gate).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from first_week_a11y import check  # noqa: E402

SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
# The learning tracks' free song, none yet, and its claim (the server's, stood in): the first song asked for becomes it.
FREE = """const { account } = await import('/js/stores/account.js'); const { api } = await import('/js/api.js');
account.config = { ...account.config, tracks: { ...(account.config?.tracks ?? {}), freeSong: sessionStorage.getItem('stackapella.flowAwayFree') } };
window.awayClaims = window.awayClaims ?? [];
api.tracks = { ...(api.tracks ?? {}), claim: async (templateId, use) => { window.awayClaims.push({ templateId, for: use }); sessionStorage.setItem('stackapella.flowAwayFree', templateId); return { data: { freeSong: templateId, songs: [] } }; } };"""



def checked(f, screen, failures):
    """first_week_a11y's check under prefers-reduced-motion, as new_screens_a11y runs it; then motion as before."""
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        check(f, screen, failures)
    finally:
        f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})

def away(f, who="member"):
    """The page opened with the free song stood in, waiting for what it asks first."""
    f.run(FREE)
    f.run("(await import('/js/router.js')).navigate('/away')")
    f.wait("document.querySelector('[data-practise-away]')?.dataset.awayPhase !== 'loading'", timeout=30, what="Practise away, loaded")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    f.run("sessionStorage.setItem('stackapella.mockPracticeSet', '1'); localStorage.removeItem('stackapella.away.list'); sessionStorage.removeItem('stackapella.flowAwayFree');")

    # From Take it with you (the song's Export): Play it locked adds Amazing Grace to the list, and the player opens on the
    # free song's offer (the UX review's ★4).
    f.go("/?api=mock&scenario=&as=member&song=amazing-grace&take=louder&part=alto", "location.pathname.startsWith('/p/') && document.querySelector('[data-export-away] button')")
    assert f.js("document.querySelector('[data-export-away] button').textContent.trim()") == t(f, "export.playLocked")
    assert f.js("document.querySelector('[data-export] input[name=what][value=track]')?.checked"), "Learning track chosen"
    f.js("new Promise((r) => setTimeout(r, 600))")  # Export opened from Take it with you scrolls to its foot first
    f.run("document.querySelector('[data-export-away]').scrollIntoView({ block: 'center' })")
    f.wait("(() => { const r = document.querySelector('[data-export-away]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()", what="the link in view")
    f.shot("export-way-in")
    f.run(FREE)
    f.run("document.querySelector('[data-export-away] button').click()")
    f.wait("location.pathname === '/away' && document.querySelector('[data-away-claim]')", timeout=30, what="the first song offered free")
    assert f.js("location.search") == "", "the address made plain"
    f.shot("free-offer")
    failures = []  # accessibility (first_week_a11y's check: names, AA contrast in every theme, focus, 44 px, reduced motion, reflow)
    checked(f, "away-free-offer", failures)
    f.run("document.querySelector('[data-away-claim-go]').focus(); document.querySelector('[data-away-claim-go]').click()")  # as the keyboard would
    f.wait("window.awayClaims.length === 1 && document.querySelector('[data-away-pick]')", what="claimed, then their part asked")
    f.wait("document.activeElement?.id === 'away-part'", what="focus on the part's question, the claim's button gone")
    assert f.js("window.awayClaims[0]") == {"templateId": "amazing-grace", "for": "away"}, f.js("window.awayClaims[0]")
    f.run("document.querySelector('[data-away-part]').click()")
    if f.size == "phone":
        f.wait("document.querySelector('[data-away-confirm]')", what="the set's size first, on a phone")
        f.run("document.querySelector('[data-away-go]').click()")
    f.wait("document.querySelector('[data-set-player]')", timeout=90, what="the set made, in the player")
    f.wait("document.querySelector('[data-set-audio]').readyState >= 1", timeout=30, what="the file loaded")
    f.run("document.querySelector('[data-set-play]').click()")
    f.wait("!document.querySelector('[data-set-audio]').paused", what="playing")
    assert "away_play" in f.js(SENT), "Practise away's start counted"
    f.run("document.querySelector('[data-set-play]').click()")
    f.run("document.querySelector('[data-set-player]').scrollIntoView({ block: 'center' })")
    # One list (the UX check, 2026-11-30): the player keeps none of its own here, and each song says its part.
    assert not f.js("!!document.querySelector('#set-songs')"), "the set's own list beside Your list"
    assert f.js("!!document.querySelector('[data-away-list] [data-away-part]')"), "a song's part under its title"
    f.shot("player")
    checked(f, "away-player", failures)

    # A second song: on the list, Plus's, marked; a tap opens the Plus sheet in place.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    f.run(FREE)
    f.run("(await import('/js/router.js')).navigate('/away?song=silent-night')")
    f.wait("document.querySelector('[data-away-locked=\"silent-night\"]')", timeout=60, what="the second song, with Plus")
    assert f.js("JSON.parse(localStorage.getItem('stackapella.away.list')).map((s) => s.templateId)") == ["silent-night", "amazing-grace"], "the newest first"
    f.run("document.querySelector('[data-away-locked=\"silent-night\"]').click()")
    f.wait("document.querySelector('[data-plus-moment][data-moment=away]')", what="the Plus sheet, in place")
    f.shot("plus")
    checked(f, "away-plus", failures)  # its Escape closes the sheet
    f.wait("!document.querySelector('[data-plus-moment]')", what="the Plus sheet closed")
    # Removed: off the list, and focus on the next song's Remove.
    f.run("document.querySelector('[data-away-remove=\"silent-night\"]').click()")
    f.wait("!document.querySelector('[data-away-song=\"silent-night\"]')", what="the song removed")
    f.wait("document.activeElement?.dataset.awayRemove === 'amazing-grace'", what="focus on the next song's Remove")

    # An empty list (the UX review's item 16): Add a song, in place, from the library's picker.
    f.run("localStorage.removeItem('stackapella.away.list')")
    f.go("/away?api=mock&scenario=&as=member", "document.querySelector('[data-practise-away]')")  # a fresh page: the list read again
    f.wait("document.querySelector('[data-away-empty] [data-away-add]')", timeout=30, what="the empty list's Add a song")
    f.run("document.querySelector('[data-away-empty] [data-away-add]').click()")
    f.wait("document.querySelectorAll('[data-away-pick-song] option').length > 2", what="the library's songs to pick from")
    f.shot("add-song")
    checked(f, "away-add-song", failures)  # its Escape closes the picker
    f.run("document.querySelector('[data-away-empty] [data-away-add]').click()")
    f.wait("document.querySelectorAll('[data-away-pick-song] option').length > 2", what="the picker again")
    f.run("const s = document.querySelector('[data-away-pick-song]'); s.value = 'silent-night'; s.dispatchEvent(new Event('change'));")
    f.run("document.querySelector('[data-away-picker]').requestSubmit()")
    f.wait("!document.querySelector('[data-away-picker]') && JSON.parse(localStorage.getItem('stackapella.away.list') || '[]').some((x) => x.templateId === 'silent-night')", what="Silent Night added to the list")
    assert not failures, "\n".join(failures)

    # The song's sheet has no Practise away row, switched on or off (★4).
    # The song sheet's way in (★4, inside Take it with you, no new row): under Take it with you's line, it opens the page.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    sheet_card = "[...document.querySelectorAll('#home-songs [data-song-card]')].find((c) => c.textContent.includes('Amazing Grace'))"
    f.run("document.querySelector('[data-browse-all]')?.click()")
    f.wait(sheet_card, what="Amazing Grace's card")
    f.run(f"{sheet_card}.querySelector('button').click()")
    f.wait("document.querySelector('[data-song-away]')", what="Play it locked under Take it with you")
    assert f.js("document.querySelector('[data-song-away]').textContent.trim()") == t(f, "templates.more.takeLocked")
    f.run("document.querySelector('[data-song-away]').scrollIntoView({ block: 'center' })")
    f.shot("sheet-way-in")
    f.run("document.querySelector('[data-song-away]').click()")
    f.wait("location.pathname === '/away'", what="the page, from the sheet")
    f.run("sessionStorage.removeItem('stackapella.mockPracticeSet')")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    card = "[...document.querySelectorAll('#home-songs [data-song-card]')].find((c) => c.textContent.includes('Amazing Grace'))"
    f.run("document.querySelector('[data-browse-all]')?.click()")
    f.wait(card, what="Amazing Grace's card")
    f.run(f"{card}.querySelector('button').click()")
    f.wait("document.querySelector('[data-song-start]')", what="the song's sheet")
    assert not f.js("!!document.querySelector('[data-song-away]')"), "Practise away with the switch off"


if __name__ == "__main__":
    run("practise_away", journey)
