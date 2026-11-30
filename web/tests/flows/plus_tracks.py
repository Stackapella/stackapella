"""Practice tracks (docs/plus-sales-plan.md, section 2; behind tracks_plus, auth.config tracksPlus and tracks; Hillel,
2026-11-28: the first song free with an account, then Plus), against the mock. A member's first library song's practice
track is free: the export says this download makes it the free song, and the MP3 is made only after tracks.claim keeps
it. That song again is theirs. Another song's track is the track sheet's: "Take your part with you", Get Plus with its
price as the one primary, and "Play it here instead". A guest meets the account ask for WAV too, and an own song's
locked mix shows the Plus sheet in place, never only a jump to /plus (section 6). With tracks_plus off,
tests/flows/take_tracks.py is the free track as before.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects  # noqa: E402

CATCH = """window.downloads = [];
HTMLAnchorElement.prototype.click = function () { if (this.download) window.downloads.push(this.download); };"""
EXPORT = "document.querySelector('[data-export]')"
SHEET = "document.querySelector('[data-track-sheet]')"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def on_track(f):
    f.wait(f"{EXPORT} && {EXPORT}.querySelector('input[name=what][value=track]')?.checked", timeout=30, what="the export, on the practice track")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    clear_projects(f)
    f.run("sessionStorage.setItem('stackapella.mockTracksPlus', '1'); sessionStorage.removeItem('stackapella.mockTracks');")

    # A guest: the account ask, for WAV as well as MP3 while tracks are sold.
    f.go("/?api=mock&scenario=&as=signedOut&song=amazing-grace&take=louder&part=alto", "location.pathname.startsWith('/p/')")
    on_track(f)
    f.run(f"[...{EXPORT}.querySelectorAll('[role=radio]')].find((b) => b.textContent.trim().startsWith('WAV')).click()")
    f.wait("document.querySelector('[data-export-account]')", what="the account ask for a WAV track")

    # A member's first song: said to be the free one, kept by tracks.claim, then the MP3 made.
    f.go("/?api=mock&scenario=&as=member&song=amazing-grace&take=louder&part=alto", "location.pathname.startsWith('/p/')")
    on_track(f)
    f.wait("document.querySelector('[data-export-free-song]')", what="this download makes it the free song")
    assert not f.js("document.querySelector('[data-export-plus], [data-export-account]')"), "an ask on the free song"
    f.shot("free-song")
    f.run(CATCH + " globalThis.mockBodies = [];")
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait("window.downloads.length === 1", timeout=90, what="the free song's MP3")
    claim = f.js("JSON.parse(JSON.stringify((globalThis.mockBodies ?? []).find((b) => b.operation === 'tracks.claim')?.body ?? null))")
    assert claim == {"templateId": "amazing-grace"}, claim
    # The same song again: theirs, no line, no lock.
    studio = f.js("location.pathname")
    f.go(f"{studio}?take=without&part=soprano", "document.querySelector('[data-export]')")
    on_track(f)
    assert not f.js("document.querySelector('[data-export-free-song], [data-export-plus]')"), "the free song asked for again"
    # Said by name, as What's free says it (docs/next-batch-2026-11-30.md item 3).
    f.wait("document.querySelector('[data-export-tracks-owned]')", what="your free song, named")
    assert f.js("document.querySelector('[data-export-tracks-owned]').textContent.trim()") == t(f, "tracks.yourFree", {"song": "Amazing Grace"})
    f.run("document.querySelector('[data-export-tracks-owned]').scrollIntoView({ block: 'center' })")
    f.shot("your-free-song")

    # Another song: the track sheet, Get Plus with its price as the one primary, and Play it here instead.
    f.go("/?api=mock&scenario=&as=member&song=michael-row&take=louder&part=tenor", "location.pathname.startsWith('/p/')")
    on_track(f)
    f.wait("document.querySelector('[data-export-plus]')", what="another song's track, locked")
    assert t(f, "tracks.locked") in f.js("document.querySelector('[data-export-plus]').textContent")
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait(f"{SHEET} && /\\$/.test(document.querySelector('[data-track-plus]').textContent)", what="the track sheet, Plus with its price")
    assert f.js("document.querySelectorAll('[data-track-sheet] .btn-primary').length") == 1, "one primary"
    assert f.js("[...document.querySelectorAll('[data-track-sheet] button')].length") == 2, "only Get Plus and Play it here instead"
    f.no_sideways("the track sheet")
    f.shot("track-sheet")
    f.run("document.querySelector('[data-track-plus]').click()")
    f.wait("location.pathname === '/plus' && location.search.includes('from=track')", what="the Plus page, from the track")

    # Play it here instead closes the sheet.
    f.go("/?api=mock&scenario=&as=member&song=michael-row&take=without&part=tenor", "location.pathname.startsWith('/p/')")
    on_track(f)
    f.wait("document.querySelector('[data-export-plus]')", what="locked again")
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait(SHEET, what="the track sheet")
    f.run("document.querySelector('[data-track-play]').click()")
    f.wait(f"!{SHEET}", what="the sheet closed")

    # Every part's learning tracks of another song: the track sheet as the pack's (its words, its surface), counted.
    f.go(f"{f.js('location.pathname')}?take=without&part=tenor", "document.querySelector('[data-export]')")
    f.run(f"{EXPORT}.querySelector('input[value=pack]').click()")
    f.wait("document.querySelector('[data-export-plus]')", what="another song's pack, locked")
    assert t(f, "tracks.locked") in f.js("document.querySelector('[data-export-plus]').textContent")
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait("document.querySelector('[data-track-sheet][data-moment=pack]')", what="the track sheet, for the pack")
    assert t(f, "tracks.sheet.packText") in f.js(f"{SHEET}.textContent")
    sent = f.js("(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()")
    assert "pack_plus_shown" in sent and "plus_sheet_shown:pack" in sent, sent
    f.shot("pack-sheet")
    f.run("document.querySelector('[data-track-plus]').click()")
    f.wait("location.pathname === '/plus' && location.search.includes('from=pack')", what="the Plus page, from the pack")
    f.wait_text(t(f, "plus.moment.pack"))
    f.go(f"/?api=mock&scenario=&as=member&song=michael-row&take=without&part=tenor", "location.pathname.startsWith('/p/')")
    on_track(f)

    # The whole song's mix with the 3 free downloads used on other songs: the Plus sheet in place, never a jump to /plus.
    f.run("sessionStorage.setItem('stackapella.mockMixes', JSON.stringify({ used: 3, limit: 3, projects: ['a', 'b', 'c'] }))")
    f.go(f"{f.js('location.pathname')}?take=without&part=tenor", "document.querySelector('[data-export]')")
    f.run(f"{EXPORT}.querySelector('input[value=song]').click()")
    f.wait("document.querySelector('[data-export-plus]')", what="the whole song's mix, Plus")
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait("document.querySelector('[data-plus-moment][data-moment=mix_download]')", what="the Plus sheet for a mix, in place")
    assert f.js("location.pathname.startsWith('/p/')"), "left the studio"
    f.shot("mix-sheet")
    f.run("sessionStorage.removeItem('stackapella.mockTracksPlus'); sessionStorage.removeItem('stackapella.mockTracks'); sessionStorage.removeItem('stackapella.mockMixes');")
    clear_projects(f)


if __name__ == "__main__":
    run("plus_tracks", journey)
