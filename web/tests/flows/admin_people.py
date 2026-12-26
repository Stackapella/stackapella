"""People (admin.people.*): an admin finds the accounts, opens one with what the API says about it,
suspends it through a sheet titled with exactly that and a reason, then unsuspends it. Against the
mock (its examples).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def change(f, button, sheet_title, call):
    """A change through its sheet: the button, the sheet named for it, a reason, Confirm."""
    f.click(t(f, button), "button")
    f.wait(f"document.querySelector('[role=dialog]')?.innerText.includes({json.dumps(sheet_title)})", what=sheet_title)
    f.shot(button.split(".")[-1])
    f.type("[role=dialog] textarea", "Checked with them by email")
    f.run("window.mockCalls = [];")
    f.click(t(f, "admin.confirmChange"), "[role=dialog] button")
    f.wait(f"window.mockCalls.includes({json.dumps(call)}) && !document.querySelector('[role=dialog]')", what=call)


def journey(f):
    f.go("/admin/people?api=mock&as=admin", "document.querySelector('[data-people] a')")
    f.wait_text("ada@example.com")
    f.wait("document.querySelector('[data-people] li')?.innerText.includes('lessons')", what="the activity column")
    # The columns line up: every row's cells start where the header's do, whatever chips a row has.
    if f.size == "desktop":
        lined = f.js("""(() => { const head = [...document.querySelector('[data-people] > div').children].map((c) => Math.round(c.getBoundingClientRect().left));
            return [...document.querySelectorAll('[data-people] li a')].every((row) => [...row.children].map((c) => Math.round(c.getBoundingClientRect().left)).join() === head.join()); })()""")
        assert lined, "every row lines up with the header"
        # Activity at a glance (Hillel: "easy to glance/parse", then "i cant read the activity column"): every count above
        # zero in one fixed order, AI choir first, the number and its word; it wraps, never cut off.
        kinds = f.js("[...document.querySelectorAll('[data-person-activity]')[0].querySelectorAll('[data-activity]')].map((a) => a.dataset.activity)")
        assert kinds[0] == "choirs" and kinds == [k for k in ("choirs", "flights", "lessonsDone", "coursesStarted", "songs", "takes", "shares", "streak") if k in kinds], kinds
        assert f.js("document.querySelector('[data-person-activity] [data-activity=takes]').textContent.replace(/\\s+/g, ' ').trim()") == "12 takes"
    nav = json.dumps(t(f, "admin.nav.people"))
    assert f.js(f"[...document.querySelectorAll('nav a')].some((a) => a.textContent.trim() === {nav} && a.getAttribute('aria-current') === 'page')"), "People in the nav, current"
    f.shot("list")
    # The filters and sort reach the API as its query.
    f.run("const { api } = await import('/js/api.js'); const list = api.admin.people.list; api.admin.people.list = (query) => { window.peopleQuery = query; return list(query); };")
    f.run("const s = [...document.querySelectorAll('form[role=search] select')]; s[2].value = '0'; s[2].dispatchEvent(new Event('change')); s.at(-1).value = 'active'; s.at(-1).dispatchEvent(new Event('change'));")
    f.wait("window.peopleQuery?.adult === '0' && window.peopleQuery?.sort === 'active'", what="under 18 and last active asked")
    # Uses Fly the Song: who has flown a song (admin.people.list ?uses=flight).
    f.run("const uses = [...document.querySelectorAll('form[role=search] select')].find((s) => [...s.options].some((o) => o.value === 'flight')); uses.value = 'flight'; uses.dispatchEvent(new Event('change'));")
    f.wait("window.peopleQuery?.uses === 'flight'", what="who has flown, asked")
    # Uses AI choir, most AI choirs first (admin.people.list ?uses=choir&sort=choirs).
    f.run("const uses = document.querySelector('form[role=search] select[name=uses], form[role=search] [data-filter=uses] select') ?? [...document.querySelectorAll('form[role=search] select')].find((s) => [...s.options].some((o) => o.value === 'choir')); uses.value = 'choir'; uses.dispatchEvent(new Event('change')); const s = [...document.querySelectorAll('form[role=search] select')].at(-1); s.value = 'choirs'; s.dispatchEvent(new Event('change'));")
    f.wait("window.peopleQuery?.uses === 'choir' && window.peopleQuery?.sort === 'choirs'", what="AI choir users, most choirs first, asked")
    f.wait("document.querySelector('[data-people] a')", what="the list again")
    f.wait("document.querySelector('[data-people] a')", what="the list again")
    # People by country: the top countries with their flags and counts, and Not known; a country narrows the list.
    uk = f.js("new Intl.DisplayNames(['en'], { type: 'region' }).of('GB')")
    f.wait(f"document.querySelector('[data-countries]')?.innerText.includes({json.dumps(uk)})", what="the countries summary")
    f.wait("document.querySelector('[data-news-people]')?.textContent.trim() === '14 people want news by email.'", what="how many want news by email")
    f.wait_text(t(f, "admin.people.countryUnknown"))
    assert f.js(f"document.querySelector('[data-people] li')?.innerText.includes({json.dumps(uk)})"), "each row says where they joined from"
    f.run(f"[...document.querySelectorAll('[data-countries] button')].find((b) => b.textContent.includes({json.dumps(uk)})).click()")
    f.wait("window.peopleQuery?.country === 'GB'", what="the list narrowed to the UK")
    f.wait("document.querySelector('[data-countries] button[aria-pressed=true]')", what="the country shown as chosen")
    f.shot("filtered")
    f.run("document.querySelector('[data-people] a').click()")
    f.wait("location.pathname.startsWith('/admin/people/') && document.querySelector('[data-person]')", what="the person's page")
    f.wait_text(t(f, "admin.people.verified"))
    f.wait_text(t(f, "admin.people.events"))
    f.wait_text(t(f, "admin.people.adult"))
    f.wait_text(t(f, "admin.people.country"))
    f.wait_text(t(f, "admin.people.audit"))
    f.wait("document.querySelector('[data-person-audit] li')", what="what was done about them")
    f.wait("document.querySelectorAll('[data-person-stat]').length >= 8", what="their activity: songs, takes, lessons, stars, level, streak, practice, storage")
    # By area (Hillel: "easy to glance/parse"): Learning, Singing, AI choir, Groups, none with a zero in it.
    areas = f.js("[...document.querySelectorAll('[data-person-area]')].map((a) => a.dataset.personArea)")
    assert areas == ["learning", "singing", "choir", "groups"], areas
    assert f.js("document.querySelector('[data-person-area=choir] [data-person-stat=choirMade] b').textContent.trim()") == "3"
    # A flight is said once: apart from the takes, and those shared as a part of the shares.
    said = f.js("[...document.querySelectorAll('[data-person-area=singing] [data-person-stat]')].map((e) => e.textContent.replace(/\\s+/g, ' ').trim())")
    assert "5 flights" in said and said[said.index("3 shares") + 1] == "1 of them a flight", said
    # A strip an area (the coordinator's review): the numbers inline, a yes as a chip, the page short enough to glance.
    assert f.js("document.querySelector('[data-person-stat=savedVoice]').classList.contains('chip-tag')"), "a yes isn't a chip"
    assert f.js("document.querySelector('[data-person-stats]').getBoundingClientRect().height") < 420, "the activity is too tall to glance"
    assert not f.js("document.querySelector('[data-person-stat=groupsLed], [data-person-stat=lendsVoice]')"), "a zero or a no shown"
    assert f.js("!!document.querySelector('[data-person-last]')"), "what they did last isn't said"
    f.run("document.querySelector('[data-person-stats]').scrollIntoView({ block: 'start' })")
    f.shot("person-areas")
    f.run("window.scrollTo(0, 0)")
    text = f.js("document.querySelector('main').innerText")
    assert "audio" not in text.lower() and "recording" not in text.lower(), "no recordings shown"
    f.shot("person")
    change(f, "admin.people.suspend", t(f, "admin.people.sheet.suspend", {"name": "Ada Lovelace"}), "admin.people.suspend")
    f.wait_text(t(f, "admin.people.chip.suspended"))
    f.wait_text(t(f, "admin.people.unsuspend"))
    change(f, "admin.people.unsuspend", t(f, "admin.people.sheet.unsuspend", {"name": "Ada Lovelace"}), "admin.people.unsuspend")
    f.wait_text(t(f, "admin.people.suspend"))
    # Give a song (docs/partner-songs.md): the arranger's file, the rights as the partner confirmed them, in sudo.
    f.run("document.querySelector('[data-give-song]').click()")
    f.wait(f"document.querySelector('[role=dialog]')?.innerText.includes({json.dumps(t(f, 'admin.people.sheet.song', {'name': 'Ada Lovelace'}))})", what="the give-a-song sheet")
    f.run("""const json = await (await fetch('/templates/amazing-grace.json')).text();
        const input = document.querySelector('[data-song-file]'); const dt = new DataTransfer();
        dt.items.add(new File([json], 'amazing-grace.json', { type: 'application/json' })); input.files = dt.files;
        input.dispatchEvent(new Event('change'));""")
    f.wait(f"document.querySelector('[role=dialog]').innerText.includes('amazing-grace.json')", what="the file read")
    f.type("[data-rights-by]", "Jo Park, director")
    f.type("[data-rights-wording]", "I arranged this and our choir may use it privately.")
    f.type("[data-rights-source]", "Jo's email of 2 November 2026")
    f.shot("give-song")
    f.run("window.mockCalls = [];")
    f.click(t(f, "admin.confirmChange"), "[role=dialog] button")
    f.wait("window.mockCalls.includes('admin.people.songs.create') && !document.querySelector('[role=dialog]')", what="the song given")
    # Songs given (admin.people.show `given`): the new one first, each with its
    # link to send them (the "your tracks are ready" email): the app's /t/<id>, with Copy.
    f.wait("document.querySelector('[data-given-song]')?.innerText.includes('Shenandoah')", what="the new song at the top of Songs given")
    link = f.js("document.querySelector('[data-given-song] [data-given-link]')?.value")
    assert link and link.startswith(f.js("location.origin") + "/t/"), f"the given song's link: {link}"
    assert f.js("document.activeElement === document.querySelector('[data-given-link]')"), "the new link isn't focused"
    f.run("navigator.clipboard.writeText = async (text) => { window.copiedText = text; };")
    f.run("document.querySelector('[data-copy-given]').click()")
    f.wait(f"window.copiedText === {json.dumps(link)}", what="the link copied")
    f.shot("song-given")
    f.click(t(f, "admin.people.title"), "main a")
    f.wait("location.pathname === '/admin/people' && document.querySelector('[data-people]')", what="back to the list")


if __name__ == "__main__":
    run("admin_people", journey, sizes=("desktop", "phone"))
