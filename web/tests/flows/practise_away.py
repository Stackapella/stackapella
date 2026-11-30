"""Practise away (docs/plus-sales-plan.md 7.1; behind practice_set), against the mock:
- Opened with a song (/away?song=), which adds it to the singer's list and opens the player. The song's sheet has no
  Practise away row (the UX review's ★4: Take it with you's Play it locked opens it next).
- Without Plus, the first song is offered free (the learning tracks' free song, claimed with `for: away`); then their
  part is asked, the set is made (a phone asks first, with its size), and the one-file player plays it, counted.
- A second song on the list is Plus: marked, and a tap opens the Plus sheet in place (moment `away`).
- With Plus every song plays. Remove takes a song off the list.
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

    # Amazing Grace: added to the list, and the player opens on the free song's offer.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    f.run(FREE)
    # Its way in is the address (?song=), until Take it with you's Play it locked opens it (the UX review's ★4).
    f.run("(await import('/js/router.js')).navigate('/away?song=amazing-grace')")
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
    assert not failures, "\n".join(failures)

    # The song's sheet has no Practise away row, switched on or off (★4).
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
