"""Your songs' cards (Hillel: "add a play/preview button here and put delete in a drop toggle with
more actions like share, invite, etc"): each card has Play on its picture (a recording plays its
current mix, a written song its harmony; one at a time, library previews included) and a More menu
with what that card can do, the destructive one last: a recording's Share, Invite someone to sing,
Open in the studio, Rename and Delete; a written song's Edit and Delete; a draft's Resume and
Discard. Escape and a tap outside close the menu. Shot in Warm light for Hillel's review.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, SESSION, clear_projects, light_first, new_song, t  # noqa: E402

YOURS = "section[aria-labelledby=band-projects]"


def t(f, key, values=None):
    import json
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def items(f):
    return f.js("[...document.querySelectorAll('[role=menu] [data-menu-item]')].map((b) => b.dataset.menuItem).join(' ')")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-new-song]')")
    f.run("localStorage.setItem('stackapella.asks', JSON.stringify({ stopped: ['install'] }));")
    # Your choir (the Home redesign, section 3 (d)): the member directs Thursday Singers, so its card leads Home, with the
    # next rehearsal and who has started their part (groups.list progress), Open as its primary and Invite singers.
    f.wait("document.querySelector('[data-your-choir-card]')", what="Your choir's card")
    assert f.js("document.querySelectorAll('[data-your-choir-card]').length") == 1, "a card for a group they only sing in"
    line = f.js("document.querySelector('[data-your-choir-line]').textContent.trim()")
    assert t(f, "home.yourChoir.started", {"started": 6, "singers": 14}) in line and line.startswith(t(f, "home.yourChoir.rehearsal", {"date": "~"}).split("~")[0]), line
    assert f.js("document.querySelector('[data-your-choir]').compareDocumentPosition(document.querySelector('[data-lead]')) & Node.DOCUMENT_POSITION_FOLLOWING"), "Your choir isn't above the course"
    assert f.js("document.querySelector('[data-your-choir-invite]').getAttribute('href')").endswith("?invite=1")
    # One primary with Your choir leading, whichever form the course card takes (the full plan or the compact card).
    primaries = f.js("document.querySelectorAll('[data-your-choir] .btn-primary, [data-lead] .btn-primary').length")
    assert primaries == 1 and f.js("!!document.querySelector('[data-your-choir] .btn-primary')"), f"{primaries} primaries beside Your choir's Open"
    f.run("document.querySelector('[data-your-choir]').scrollIntoView({ block: 'start' })")
    f.shot("your-choir")
    clear_projects(f)
    light_first(f)
    song = new_song(f)
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-new-song]')")
    f.run("""const { mine } = await import('/js/stores/templates.js'); const { loadTemplate } = await import('/js/templates.js');
        const tpl = await loadTemplate('happy-birthday');
        mine.list.push({ id: 'cards-written', state: 'device', updatedAt: Date.now() - 3600e3, template: { ...tpl, id: 'cards-written', title: 'My Birthday' } });
        mine.drafts.push({ id: 'cards-draft', updatedAt: Date.now() - 7200e3, template: { title: 'Evening Song' } });""")
    # Past the first week, Songs (Home v2) shows New song and the three latest, and one See all opens your songs and the library.
    f.wait(f"document.querySelectorAll('{YOURS} [data-card-menu]').length === 3 && document.querySelector('[data-home-songs] [data-yours-all][data-browse-all]')", what="the three latest, and Songs' one See all")
    f.run("document.querySelector('[data-yours-all]').click()")
    f.wait(f"document.querySelectorAll('{YOURS} [data-card-menu]').length === 3 && !document.querySelector('[data-yours-all]')", what="a recording, a written song and a draft, See all spent")
    # Hillel, 2026-12-03: "an expander that shows more can always show less". Open, the toggle reads See less; the list's
    # own See less at its foot closes both too, focus back on the toggle and the section's top in view.
    toggle = "document.querySelector('[data-home-songs] [data-songs-toggle]')"
    assert f.js(f"{toggle}.textContent.trim()") == t(f, "home.songs.showFewer") and f.js(f"{toggle}.getAttribute('aria-expanded')") == "true", "no See less once open"
    opened = f.js("document.querySelectorAll('#home-songs > li').length")
    f.run("document.querySelector('button[aria-controls=home-songs]:not([data-songs-toggle])').scrollIntoView({ block: 'end' })")
    f.run("document.querySelector('button[aria-controls=home-songs]:not([data-songs-toggle])').click()")
    f.wait(f"{toggle}.hasAttribute('data-browse-all') && {toggle}.getAttribute('aria-expanded') === 'false' && document.querySelectorAll('#home-songs > li').length < {opened}", what="back to the first few")
    f.wait(f"document.activeElement === {toggle} && document.querySelector('[data-home-songs]').getBoundingClientRect().top >= -1", what="focus on See all, the section's top in view")
    assert f.js(f"{toggle}.textContent.trim()").startswith(t(f, "home.seeAllCount", {"count": "~"}).split("~")[0]), "See all again"
    # And the toggle itself: open, then See less closes in place.
    f.run(f"{toggle}.click()")
    f.wait(f"{toggle}.getAttribute('aria-expanded') === 'true'", what="open again")
    f.run(f"{toggle}.click()")
    f.wait(f"{toggle}.getAttribute('aria-expanded') === 'false' && document.activeElement === {toggle}", what="See less, focus kept")
    f.run(f"{toggle}.click()")
    f.wait(f"document.querySelectorAll('{YOURS} [data-card-menu]').length === 3 && !document.querySelector('[data-yours-all]')", what="open for the rest")
    light_first(f)
    title = f.js(f"{SESSION}.session.project?.title || (await import('/js/stores/projects.js')).projects.list.find((p) => p.id === '{song}').title")
    f.js(f"document.querySelector('{YOURS}').scrollIntoView({{ block: 'start' }})")
    f.shot("cards")
    # Hillel: on a mouse the tools show on hover (or keyboard focus); a touch screen always shows them.
    tools = f"getComputedStyle(document.querySelector('{YOURS} li:not(:first-child) .card-tools')).opacity"
    if f.size == "desktop":
        f.chrome.send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": 2, "y": 2})
        f.wait(f"{tools} === '0'", what="the library's tools hidden at rest")
        box = f.js(f"(() => {{ const r = document.querySelector('{YOURS} li:not(:first-child)').getBoundingClientRect(); return [r.left + r.width / 2, r.top + 40]; }})()")
        f.chrome.send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": box[0], "y": box[1]})
        f.wait(f"{tools} === '1'", what="the tools shown on hover")
        f.shot("hovered")
        f.chrome.send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": 2, "y": 2})
        f.wait(f"{tools} === '0'", what="hidden again")
        f.run(f"document.querySelector('{YOURS} li:not(:first-child) [data-song-play]').focus()")
        f.wait(f"{tools} === '1'", what="the tools shown with keyboard focus")
        f.run("document.activeElement.blur()")
    else:
        assert f.js(tools) == "1", "the tools are hidden on a touch screen"
    # Play: the recording's mix, then a library preview stops it (one at a time).
    f.js(f"{AUDIO}.unlock()")
    play = f"document.querySelector('{YOURS} [data-song-play]')"
    f.run(f"{play}.click()")
    f.wait(f"{SESSION}.session.playing && {play}.getAttribute('aria-pressed') === 'true'", timeout=20, what="the recording playing")
    # A library song's Play (in its sheet) stops it: one thing at a time. Show fewer first: See all opened the library too.
    f.run("document.querySelector('button[aria-controls=home-songs][aria-expanded=true]')?.click()")
    f.wait("document.querySelectorAll('#home-songs [data-song-card]').length <= 4", what="the library's few again")
    f.run("document.querySelector('#home-songs [data-song-card] button').click()")
    f.wait("document.querySelector('[role=dialog] [data-song-play]')", what="the song's sheet")
    f.run("document.querySelector('[role=dialog] [data-song-play]').click()")
    f.wait(f"{play}.getAttribute('aria-pressed') === 'false' && document.querySelector('[role=dialog] [data-song-play]').getAttribute('aria-pressed') === 'true'", timeout=20, what="the sheet's Play instead")
    f.run("document.querySelector('[role=dialog] [data-song-play]').click()")
    f.press("Escape")
    # The recording's menu: its actions, Delete last; Escape closes and focus returns.
    menu = f"document.querySelector('{YOURS} [data-card-menu]')"
    f.run(f"{menu}.click()")
    f.wait("document.querySelector('[role=menu]')", what="the menu")
    assert items(f) == "share invite studio rename delete", items(f)
    f.shot("menu-open")
    f.press("Escape")
    f.wait(f"!document.querySelector('[role=menu]') && document.activeElement === {menu}", what="Escape closing it, focus back")
    # Rename, in a styled sheet.
    f.run(f"{menu}.click()")
    f.run("document.querySelector('[data-menu-item=rename]').click()")
    f.wait("document.querySelector('[role=dialog] input')", what="the rename sheet")
    f.type("[role=dialog] input", "Our Renamed Song")
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait(f"document.querySelector('{YOURS}').innerText.includes('Our Renamed Song')", what="the new name on the card")
    # A tap outside closes it.
    f.run(f"{menu}.click()")
    f.wait("document.querySelector('[role=menu]')", what="the menu again")
    f.run("document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))")
    f.wait("!document.querySelector('[role=menu]')", what="a tap outside closing it")
    # The written song and the draft: only their own actions.
    menus = f"[...document.querySelectorAll('{YOURS} [data-card-menu]')]"
    f.run(f"{menus}.find((b) => b.getAttribute('aria-label').includes('My Birthday')).click()")
    assert items(f) == "edit delete", items(f)
    f.press("Escape")
    f.run(f"{menus}.find((b) => b.getAttribute('aria-label').includes('Evening Song')).click()")
    assert items(f) == "resume discard", items(f)
    f.press("Escape")
    # Share opens the studio on its sheet.
    f.run(f"{menu}.click()")
    f.run("document.querySelector('[data-menu-item=share]').click()")
    f.wait(f"location.pathname === '/p/{song}' && document.querySelector('[role=dialog]')", timeout=20, what="the studio with Share open")
    f.run("const { mine } = await import('/js/stores/templates.js'); mine.list.splice(0); mine.drafts.splice(0);")
    clear_projects(f)


if __name__ == "__main__":
    run("home_cards", journey)
