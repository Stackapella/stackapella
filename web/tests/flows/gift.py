"""Send it to someone (behind gifts; ai-voice's option A, 2026-11-28), against the mock:
- Happy Birthday's sheet has one quiet row, "Send it to someone", which starts the song.
- Once a link is made, Share has the gift: who it's for, the card as it will look (drawn here), and Send.
- A device whose share sheet takes files gets the card and the message ("Happy birthday, <name>! I sang Happy Birthday
  for you." and the link, tagged ?ref=gift).
- A computer downloads the card, copies the message and says so plainly.
- The name never leaves the sheet: not in a request, a count, local or tab storage or the device's database, and it's
  gone when the sheet closes. Counted: the card made by kind, and how it left.
- Switched off, neither the row nor the gift shows.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects, guides_ready, new_song, sung_takes, t  # noqa: E402
from first_week_a11y import check  # noqa: E402

NAME = "Zephyrine"
GIFT = "document.querySelector('[data-gift]')"
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
CAN_SHARE = """window.__shared = []; navigator.canShare = (data) => !!data?.files; navigator.share = (data) => { window.__shared.push({ text: data.text, files: (data.files ?? []).map((f) => f.name + ':' + f.type) }); return Promise.resolve(); };"""
COMPUTER = """window.__copied = []; delete Navigator.prototype.share; navigator.share = undefined; navigator.canShare = undefined;
Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (text) => { window.__copied.push(text); return Promise.resolve(); } } });"""



def checked(f, screen, failures):
    """first_week_a11y's check under prefers-reduced-motion, as new_screens_a11y runs it; then motion as before."""
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        check(f, screen, failures)
    finally:
        f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})

def open_share(f):
    if f.size == "phone":
        f.run("document.querySelector('header details').open = true")
    label = json.dumps(t(f, "share.title"))
    f.wait(f"[...document.querySelectorAll('#app header button')].some((b) => b.getClientRects().length && b.textContent.trim().endsWith({label}))", what="Share")
    f.run(f"[...document.querySelectorAll('#app header button')].find((b) => b.getClientRects().length && b.textContent.trim().endsWith({label})).click()")
    f.wait("document.querySelector('form[data-share]')", what="the share form")


def made_link(f, song):
    """Share's link made for the song (the mock has no account to save to: the project as the account would have it)."""
    f.go(f"/p/{song}?api=mock&scenario=&as=member", "document.querySelectorAll('canvas').length > 3")
    guides_ready(f)
    f.run(f"const db = await import('/js/db.js'); const p = await db.get('projects', {json.dumps(song)}); await db.put('projects', {{ ...p, version: Math.max(1, p.version || 0), notSaved: false }});")
    open_share(f)
    f.click_t("share.createLink")
    f.wait(f"document.querySelector('[data-share-done]') && {GIFT}", timeout=60, what="the link made, and the gift")


def typed(f, value):
    f.run(f"const e = document.querySelector('[data-gift-name]'); e.value = {json.dumps(value)}; e.dispatchEvent(new Event('input'));")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    f.run("sessionStorage.setItem('stackapella.mockGifts', '1')")
    clear_projects(f)

    # Happy Birthday's sheet: one quiet row, which starts the song.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    card = "[...document.querySelectorAll('#home-songs [data-song-card]')].find((c) => c.textContent.includes('Happy Birthday'))"
    f.run("document.querySelector('[data-browse-all]')?.click()")
    f.wait(card, what="Happy Birthday's card")
    f.run(f"{card}.querySelector('button').click()")
    f.wait("document.querySelector('[data-song-gift-go]')", what="Send it to someone on the song's sheet")
    assert f.js("document.querySelector('[data-song-gift-go] .song-more-name').textContent.trim()") == t(f, "gift.offer")
    f.shot("song-sheet")
    f.run("document.querySelector('[data-song-gift-go]').click()")
    f.wait("/^\\/p\\/[\\w-]+(\\/sing)?$/.test(location.pathname)", timeout=30, what="the song started")
    assert f.js("sessionStorage.getItem('stackapella.giftFor')") == "happy-birthday", "the gift waits for Share"

    # Sung, then shared: the gift in Share, the card drawn as the name is typed.
    clear_projects(f)
    song = new_song(f, "happy-birthday")
    f.go(f"/p/{song}?api=mock&scenario=&as=member", "document.querySelectorAll('canvas').length > 3")
    sung_takes(f, [f.js(f"(async () => {{ const db = await import('/js/db.js'); return (await db.allBy('parts', 'projectId', {json.dumps(song)}))[0].templatePartKey; }})()")])
    made_link(f, song)
    f.wait("document.querySelector('[data-gift-card]')?.complete", what="the card's preview")
    typed(f, NAME)
    f.wait(f"document.querySelector('[data-gift-card]').alt.includes({json.dumps(NAME)})", what="the card with the name")
    f.run(f"{GIFT}.scrollIntoView({{ block: 'start' }})")
    f.shot("gift")

    # A device whose share sheet takes files: the card and the message, the link tagged as a gift.
    f.run(CAN_SHARE)
    f.run("document.querySelector('[data-gift-send]').click()")
    f.wait("window.__shared.length === 1", what="the card shared")
    shared = f.js("window.__shared[0]")
    assert shared["files"] == [t(f, "gift.fileName") + ".png:image/png"], shared
    assert shared["text"].startswith(t(f, "gift.message.birthday", {"name": NAME, "song": "Happy Birthday"})), shared["text"]
    assert "ref=gift" in shared["text"].splitlines()[-1] and NAME not in shared["text"].splitlines()[-1], "the link tagged, never the name"

    # A computer: the card downloaded, the message copied, said plainly.
    f.run(COMPUTER)
    f.run("document.querySelector('[data-gift-send]').click()")
    f.wait("document.querySelector('[data-gift-said]')?.textContent.trim()", what="the computer's line")
    assert f.js("document.querySelector('[data-gift-said]').textContent.trim()") == t(f, "gift.computer")
    assert NAME in f.js("window.__copied[0]"), "the message copied"
    f.shot("gift-computer")

    # Counted by kind and way, never with the name.
    kinds = f.js(SENT)
    for kind in ("gift_made:birthday", "gift_sent:share", "gift_sent:download", "gift_sent:copy"):
        assert kind in kinds, (kind, kinds)
    # The name is nowhere it could last or leave: the counts, local and tab storage, the device's database.
    assert NAME not in json.dumps(f.js("globalThis.countsSent ?? []")), "the name in a count"
    assert NAME not in json.dumps(f.js("({ ...localStorage })")) and NAME not in json.dumps(f.js("({ ...sessionStorage })")), "the name in storage"
    stored = f.js(f"(async () => {{ const db = await import('/js/db.js'); return JSON.stringify([await db.all('projects'), await db.all('meta')]); }})()")
    assert NAME not in stored, "the name in the device's database"
    assert NAME not in json.dumps(f.js("globalThis.mockShareBody ?? null")), "the name in the share"
    # Accessibility, the gift in Share (first_week_a11y's check under reduced motion: names, AA contrast in every theme,
    # focus, 44 px, Escape, which closes the sheet).
    failures = []
    checked(f, "gift", failures)
    assert not failures, "\n".join(failures)
    # Closed and opened again: the name is gone.
    if f.js("!!document.querySelector('[role=dialog]')"):
        f.press("Escape")
    f.wait("!document.querySelector('[role=dialog]')", what="the sheet closed")
    open_share(f)
    f.wait("document.querySelector('[data-share-update]') || document.querySelector('form[data-share]')", what="the share sheet again")
    assert NAME not in f.js("document.body.innerHTML"), "the name outlived its sheet"

    # Switched off: no row on the sheet, no gift in Share.
    if f.js("!!document.querySelector('[role=dialog]')"):
        f.press("Escape")
    f.run("sessionStorage.removeItem('stackapella.mockGifts')")
    made_link_off = f"/p/{song}?api=mock&scenario=&as=member"
    f.go(made_link_off, "document.querySelectorAll('canvas').length > 3")
    guides_ready(f)
    open_share(f)
    f.click_t("share.createLink")
    f.wait("document.querySelector('[data-share-done]')", timeout=60, what="the link made")
    assert not f.js(f"!!{GIFT}"), "the gift with the switch off"
    clear_projects(f)


if __name__ == "__main__":
    run("gift", journey)
