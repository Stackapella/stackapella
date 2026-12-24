"""Your songs' cards (Hillel: "add a play/preview button here and put delete in a drop toggle with
more actions like share, invite, etc"): each card has Play on its picture (a recording plays its
current mix, a written song its harmony; one at a time, library previews included) and a More menu
with what that card can do, the destructive one last: a recording's Share, Invite someone to sing,
Open in the studio, Rename and Delete; a written song's Edit and Delete; a draft's Resume and
Discard. Escape and a tap outside close the menu. What a card says of its song (a tag, a warning) is
never under its Play, in either skin, in English and Spanish, at 320 px. Shot in Warm light for Hillel's review.
"""
import json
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


def wear(f, skin):
    """The skin from the next page on: this device's choice, and the mock account's."""
    f.run(f"""for (const [kept, key] of [[localStorage, 'stackapella.appearance'], [sessionStorage, 'stackapella.mockAppearance']]) kept.setItem(key, JSON.stringify({{ ...JSON.parse(kept.getItem(key) || '{{}}'), skin: {json.dumps(skin)}, at: Date.now() }}));""")


def library_cards(f):
    """The library's song cards as they are: no fill, padding or edge of their own, and their picture and words the card's whole
    width (on 2026-12-07 another card's styles squashed them)."""
    # The run's skin is pinned on every page (flow.py): lifted here, so each skin worn below is the one the page reads.
    if f.skin == "game" and f.skin_pin:
        f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": f.skin_pin["identifier"]})
        f.skin_pin = None
    for skin in ("serious", "game") if f.skin == "game" else (f.skin,):
        wear(f, skin)
        f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]')")
        f.wait(f"document.documentElement.dataset.skin === {json.dumps(skin)} || ({json.dumps(skin)} !== 'game' && document.documentElement.dataset.skin !== 'game')", what=f"the {skin} skin")
        cards = f.js("""[...document.querySelectorAll('#home-songs [data-song-card]')].map((card) => { const cs = getComputedStyle(card); const width = (el) => Math.round(el.getBoundingClientRect().width);
            return { padding: cs.padding, fill: cs.backgroundColor, picture: cs.backgroundImage, border: cs.borderWidth, shadow: cs.boxShadow, width: width(card), inside: width(card.querySelector('button')) }; })""")
        plain = {"padding": "0px", "fill": "rgba(0, 0, 0, 0)", "picture": "none", "border": "0px", "shadow": "none"}
        for card in cards:
            assert {k: card[k] for k in plain} == plain, f"{skin}: a library card with a look of its own: {card}"
            assert card["inside"] == card["width"] >= 140, f"{skin}: a library card squashed: {card}"
        f.run("document.querySelector('#home-songs').scrollIntoView({ block: 'center' })")
        f.shot(f"library-{skin}")


TAGS = "[...document.querySelectorAll('#app li [data-ui=tag], #app li [data-card-warning]')].filter((el) => el.getClientRects().length && el.closest('li').querySelector('[data-ui=cartridge]'))"
# What a card can say of itself, by the state that says it (yourCards in js/views/projects.js).
SAID = {
    "together.paused.tag": "readOnly: 'plus_ended', shared: { owner: { name: 'Maya' } }",
    "together.private.tag": "readOnly: 'plus_needed', shared: { owner: { name: 'Maya' } }",
    "together.cardGone": "shared: { removed: true, owner: { name: 'Maya' } }",
    "together.cardWith": "shared: { owner: { name: 'Maximiliana Featherstone' } }",
    "home.projects.fromCourse": "course: { id: 'x' }",
}


def warned_cards(f, lang, warned=True):
    """Home with three songs of a free account's: one past the plan, one left read-only, and one from a course beside them."""
    clear_projects(f)
    ids = [new_song(f, song) for song in ("michael-row", "happy-birthday", "amazing-grace")]
    f.run(f"""const db = await import('/js/db.js'); const states = [{{ course: {{ id: 'x' }} }}, {{ readOnly: 'limit', version: 1 }}, {{ notSaved: 'limit' }}];
        for (const [n, id] of {json.dumps(ids)}.entries()) await db.put('projects', {{ ...(await db.get('projects', id)), ...states[n], updatedAt: Date.now() + n * 1000 }});
        await db.get('projects', {json.dumps(ids[0])});""")
    f.go(f"/?api=mock&scenario=&as=member&lang={lang}", f"document.querySelectorAll('{YOURS} [data-kind=project]').length === 3")
    if warned:
        f.wait(f"document.querySelectorAll('{YOURS} [data-card-warning]').length === 2", what="the two warnings")
    f.run(f"document.querySelector('{YOURS}').scrollIntoView({{ block: 'start' }}); await document.fonts.ready;")
    return ids


def in_the_clear(f, where, names=False):
    """Every tag and warning on Home's cards: nothing over it (Play, More), inside its card, and all its words showing (a
    friend's name in a tag may end in dots)."""
    seen = f.js(f"""{TAGS}.map((el) => {{ const li = el.closest('li'), a = el.getBoundingClientRect(), card = li.getBoundingClientRect();
        const over = [...li.querySelectorAll('button')].filter((b) => !b.contains(el)).filter((b) => {{ const r = b.getBoundingClientRect(); return r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top; }});
        return {{ words: el.textContent.trim(), over: over.map((b) => b.getAttribute('aria-label')), out: Math.round(Math.max(a.right - card.right, card.left - a.left)), cut: el.scrollWidth > el.clientWidth + 1 }}; }})""")
    assert seen, f"{where}: no tags to look at"
    for tag in seen:
        assert not tag["over"], f"{where}: a card's words under a button: {tag}"
        assert tag["out"] <= 0, f"{where}: a card's words past its edge: {tag}"
        assert names or not tag["cut"], f"{where}: a card's words cut short: {tag}"
    return seen


def card_tags(f):
    """What a card says of its song is never under Play (measured 2026-12-24: "Not saved to your account" ran 86 px under it): a
    warning has the line under the title, whole, a tag keeps off the button, in both skins, in English and Spanish, and at 320 px."""
    if f.skin == "game" and f.skin_pin:
        f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": f.skin_pin["identifier"]})
        f.skin_pin = None
    if f.size == "phone":
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 320, "height": 568, "deviceScaleFactor": 2, "mobile": True})
    for skin in ("serious", "game") if f.skin == "game" else (f.skin,):
        wear(f, skin)
        for lang in ("en", "es"):
            where = f"{skin}, {lang}"
            ids = warned_cards(f, lang)
            assert f.js("document.documentElement.lang") == lang, where
            in_the_clear(f, where)
            for n, key in ((2, "cloud.notSaved"), (1, "cloud.readOnly")):
                card = f"document.querySelector('[data-card-warning][id=\"says-p-{ids[n]}\"]')"
                assert f.js(f"{card}.textContent.trim()") == t(f, key), f"{where}: {key}"
                # Said to a screen reader too: the card's own name is its title, so the warning describes it.
                assert f.js(f"{card}.closest('button').getAttribute('aria-describedby') === {card}.id"), f"{where}: {key} isn't said"
            tall = f.js(f"[...document.querySelectorAll('{YOURS} [data-kind=project]')].map((li) => Math.round((document.documentElement.dataset.skin === 'game' ? li.querySelector('[data-ui=cartridge]') : li).getBoundingClientRect().height))")
            assert max(tall) - min(tall) <= 1, f"{where}: cards of different heights in a row: {tall}"
            f.shot(f"warnings-{skin}-{lang}")
            for key, state in SAID.items():
                f.run(f"""const {{ projects }} = await import('/js/stores/projects.js'); const {{ teams }} = await import('/js/teams.js'); teams.on = teams.private = true;
                    const p = projects.list.find((q) => q.id === {json.dumps(ids[0])}); for (const k of ['readOnly', 'shared', 'course']) delete p[k]; Object.assign(p, {{ {state} }}); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));""")
                words = t(f, key, {"owner": "Maximiliana Featherstone"})
                assert words in [tag["words"] for tag in in_the_clear(f, f"{where}, {key}", names=key == "together.cardWith")], f"{where}: no card says {words}"
                if key == "together.cardWith":
                    f.run(f"document.querySelector('[id=\"says-p-{ids[0]}\"]').scrollIntoView({{ block: 'center', inline: 'center' }})")
                    f.shot(f"long-name-{skin}-{lang}")
            # The songs you wrote, the sheets you brought and your drafts.
            f.run("""const { mine } = await import('/js/stores/templates.js'); const { loadTemplate } = await import('/js/templates.js'); const tpl = await loadTemplate('happy-birthday'); const at = Date.now() + 9e6;
                mine.list.push({ id: 'tag-written', state: 'device', updatedAt: at, template: { ...tpl, id: 'tag-written' } }, { id: 'tag-sheet', imported: true, state: 'device', updatedAt: at, template: { ...tpl, id: 'tag-sheet' } });
                mine.drafts.push({ id: 'tag-draft', updatedAt: at, template: { title: 'Evening Song' } });""")
            f.wait(f"document.querySelectorAll('{YOURS} [data-kind=draft], {YOURS} [data-kind=written]').length === 3", what="the written songs and the draft")
            said = [tag["words"] for tag in in_the_clear(f, f"{where}, your own")]
            for key in ("home.yours.written", "home.yours.sheet", "home.yours.draftTag"):
                assert t(f, key) in said, f"{where}: no card says {t(f, key)}: {said}"
            f.shot(f"your-own-{skin}-{lang}")
            # The library's own, each put on a card it can be on.
            for key in ("home.songs.realVoices", "home.songs.news.carols", "projects.draft"):
                f.run(f"const tag = document.querySelector('#home-songs [data-ui=tag]'); tag.dataset.said ??= tag.textContent; tag.textContent = {json.dumps(t(f, key))};")
                in_the_clear(f, f"{where}, the library's {key}")
            f.run("const tag = document.querySelector('#home-songs [data-said]'); tag.textContent = tag.dataset.said;")
            f.run("const { mine } = await import('/js/stores/templates.js'); mine.list.splice(0); mine.drafts.splice(0);")
    # A warning is the card's own words: a tap on it opens the song, as anywhere on the card.
    f.wait(f"document.querySelectorAll('{YOURS} [data-card-warning]').length === 2", what="the warnings again")
    at = f.js(f"(() => {{ const el = document.querySelector('{YOURS} [data-card-warning]'); el.scrollIntoView({{ block: 'center' }}); const r = el.getBoundingClientRect(); return [r.left + 8, r.top + r.height / 2]; }})()")
    assert f.js(f"!!document.elementFromPoint({at[0]}, {at[1]})?.closest('[data-card-warning]')"), "something lies over the warning"
    f.run(f"document.elementFromPoint({at[0]}, {at[1]}).click()")
    f.wait(f"location.pathname === '/p/{ids[2]}'", what="the song open from its warning")
    if f.size == "phone":
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 2, "mobile": True})
    f.go("/?api=mock&scenario=&as=member&lang=en", "document.querySelector('[data-new-song]')")
    clear_projects(f)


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
    # Past the first week, Songs (Home v2) shows New song and the three latest, and each row has its own See all (Hillel,
    # 2026-12-03: "change from one see all button to two, one for your songs and one for all songs"), only where there's more.
    lib = "document.querySelector('section[aria-labelledby=band-songs] [data-songs-toggle]')"
    yours = "document.querySelector('[data-yours-toggle]')"
    cards = f"document.querySelectorAll('{YOURS} [data-card-menu]').length"
    f.wait(f"{cards} === 3 && {lib}?.hasAttribute('data-browse-all')", what="the three latest, and the library's own See all")
    assert not f.js(f"!!{yours}"), "Your songs' See all with nothing more to see"
    assert not f.js("!!document.querySelector('[data-home-songs] [data-songs-toggle]')"), "a See all in Songs' heading beside the rows' own"
    # A fourth of your own: Your songs' See all 4 opens in place, and See less goes back to three, focus kept.
    f.run("(await import('/js/stores/templates.js')).mine.drafts.push({ id: 'cards-draft-2', updatedAt: Date.now() - 9000e3, template: { title: 'Night Song' } })")
    f.wait(f"{yours} && {yours}.textContent.trim() === {json.dumps(t(f, 'home.seeAllCount', {'count': 4}))}", what="Your songs' See all 4")
    f.run(f"{yours}.click()")
    f.wait(f"{cards} === 4 && {yours}.getAttribute('aria-expanded') === 'true' && {yours}.textContent.trim() === {json.dumps(t(f, 'home.yours.showFewer'))}", what="all four, See less")
    f.run(f"{yours}.click()")
    f.wait(f"{cards} === 3 && {yours}.getAttribute('aria-expanded') === 'false' && document.activeElement === {yours}", what="three again, focus kept")
    f.run("const { mine } = await import('/js/stores/templates.js'); mine.drafts.splice(mine.drafts.findIndex((d) => d.id === 'cards-draft-2'), 1)")
    f.wait(f"{cards} === 3 && !{yours}", what="three of your own, no See all")
    # The library's See all: open, it reads See less (Hillel: "an expander that shows more can always show less"), the
    # only one (Hillel, 2026-12-06: "remove the extra 'see less' at the end of the songs"); focus stays, the row's top in view.
    f.run(f"{lib}.click()")
    f.wait(f"{lib}.getAttribute('aria-expanded') === 'true' && {lib}.textContent.trim() === {json.dumps(t(f, 'home.songs.showFewer'))}", what="the library open, See less")
    opened = f.js("document.querySelectorAll('#home-songs > li').length")
    assert f.js("document.querySelectorAll('button[aria-controls=home-songs]').length") == 1, "a second See less"
    f.run("document.querySelector('#home-songs').scrollIntoView({ block: 'end' })")
    f.run(f"{lib}.click()")
    f.wait(f"{lib}.hasAttribute('data-browse-all') && {lib}.getAttribute('aria-expanded') === 'false' && document.querySelectorAll('#home-songs > li').length < {opened}", what="back to the first few")
    f.wait(f"document.activeElement === {lib} && document.querySelector('section[aria-labelledby=band-songs]').getBoundingClientRect().top >= -1", what="focus on See all, the row's top in view")
    assert f.js(f"{lib}.textContent.trim()").startswith(t(f, "home.seeAllCount", {"count": "~"}).split("~")[0]), "See all again"
    f.run(f"{lib}.click()")
    f.wait(f"{lib}.getAttribute('aria-expanded') === 'true'", what="open again")
    f.run(f"{lib}.click()")
    f.wait(f"{lib}.getAttribute('aria-expanded') === 'false' && document.activeElement === {lib}", what="See less, focus kept")
    f.run(f"document.querySelector('{YOURS}').scrollIntoView({{ block: 'start' }})")
    f.shot("see-alls")
    light_first(f)
    title = f.js(f"{SESSION}.session.project?.title || (await import('/js/stores/projects.js')).projects.list.find((p) => p.id === '{song}').title")
    f.js(f"document.querySelector('{YOURS}').scrollIntoView({{ block: 'start' }})")
    f.shot("cards")
    # One link standard (Hillel, 2026-12-04: "some links have >, some have -> and some none", "it looks odd to me that the >
    # or -> had an underline"): no link or button on Home types an arrow or ›, and no drawn arrow sits in underlined words.
    typed = f.js("[...document.querySelectorAll('#app a, #app button')].filter((el) => el.getClientRects().length && /[→›]/.test(el.textContent)).map((el) => el.textContent.trim().slice(0, 40))")
    assert not typed, f"a typed arrow in a Home link: {typed}"
    under = f.js("""[...document.querySelectorAll('#app a svg, #app button svg')].filter((svg) => svg.getClientRects().length && (() => { for (let el = svg.parentElement; el && el.id !== 'app'; el = el.parentElement) { if (getComputedStyle(el).textDecorationLine.includes('underline')) return true; } return false; })()).map((svg) => svg.closest('a, button').textContent.trim().slice(0, 40))""")
    assert not under, f"an arrow inside underlined words: {under}"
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
    card_tags(f)
    library_cards(f)


if __name__ == "__main__":
    run("home_cards", journey)
