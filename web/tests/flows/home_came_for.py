"""Home leads with what you came for (the whole-app UX review's ★1, Hillel, 2026-11-29), against the mock: a brand-new
guest's Home is as it was (no came-for slot, "no account needed" said); a member's own row moves above the course, which
goes to its compact form: a rehearsal plan, a choir part given in a group, or the song a song link brought them to and
they kept; the Install card sits below a member's own songs; and a member who hasn't started the course is never told
"no account needed". Both skins (FLOW_SKINS=game,serious), phone and desktop.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

LEARNING = "(await import('/js/stores/learning.js'))"
SLOT = "document.querySelector('[data-came-for]')"
LEAD = "document.querySelector('[data-lead]')"
# HOME_LANG=es: the same walk in Spanish, for shots.
Q = f"&lang={os.environ['HOME_LANG']}" if os.environ.get("HOME_LANG") else ""


def before(f, a, b):
    """Whether the element `a` comes before `b` in the page."""
    return f.js(f"(() => {{ const x = {a}, y = {b}; return !!x && !!y && !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING); }})()")


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def leads(f, row):
    """What they came for leads: its button the one primary on Home's top, the course one slim line under it."""
    f.wait(f"{LEAD}.querySelector('[data-lead-slim]')", what="the course as one slim line")
    assert not f.js(f"!!{LEAD}.querySelector('.btn-primary, [data-lead-lanes]')"), "a primary or the path in the slim course card"
    # The row read in one go, waited for: a choir group's date makes its plan as Home draws, so the choir row can give way to
    # the plan's row between two reads (the flake, 2026-11-30).
    f.wait(f"(() => {{ const r = {row}; return !!r && !!r.querySelector('.btn-primary'); }})()", what="the lead row's button the primary")
    # The game skin's pink frame is the lead row's, not the slim course card's (the UX check, 2026-11-29).
    f.wait(f"(() => {{ const r = {row}; return !!r && (r.matches('[data-came-for-lead]') || !!r.querySelector('[data-came-for-lead]')); }})()", what="the lead row marked as Home's lead")


def home(f, who="member"):
    f.go(f"/?api=mock&scenario=&as={who}{Q}", f"{LEAD} && !{LEAD}.querySelector('.skeleton')")


def journey(f):
    # A brand-new guest: Home as it was (mic2 measures it), nothing moved above the course.
    f.go(f"/?api=mock&scenario=&as=signedOut{Q}", "document.querySelector('#app header')")
    f.run("localStorage.clear(); sessionStorage.clear();")
    home(f, "signedOut")
    assert not f.js(f"{SLOT}?.children.length"), "something above a new guest's course"
    assert not f.js(f"!!{LEAD}.querySelector('[data-lead-slim]')"), "a new guest's course card slimmed"
    assert t(f, "home.lead.free") in f.js(f"{LEAD}.innerText"), "a guest is told no account is needed"

    # A member who hasn't started the course: never "no account needed".
    home(f)
    f.js(f"(async () => {{ const s = {LEARNING}; await s.setRehearsals([]); s.learning.progress.lessons = {{}}; return true; }})()")
    f.wait(f"{LEAD}.innerText.includes({json.dumps(t(f, 'home.lead.freeMember'))})", what="the member's free line")
    assert t(f, "home.lead.free") not in f.js(f"{LEAD}.innerText"), "no account needed, to a member"

    # A rehearsal plan: its row first, the course compact under it, the Install card below the member's own songs.
    f.run(f"const s = {LEARNING}; s.learning.progress.lessons = {{ l0: {{ stars: 2 }}, l1: {{ stars: 2 }} }};")
    date = f.js("(() => { const d = new Date(); d.setDate(d.getDate() + 4); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()")
    f.run(f"await (await import('/js/stores/rehearsals.js')).startPlan({{ songId: 'amazing-grace', partKey: 'tenor', date: {json.dumps(date)} }})")
    home(f)
    f.wait("document.querySelector('[data-rehearsal-plans] [data-rehearsal-plan]')", what="the plan's row")
    assert before(f, "document.querySelector('[data-rehearsal-plans]')", LEAD), "the plan isn't above the course"
    assert f.js("document.querySelectorAll('[data-rehearsal-plans]').length") == 1, "the plan's row twice"
    leads(f, "document.querySelector('[data-rehearsal-plans]')")
    # Its line says the day's part is today's: "4 days to rehearsal · Today: phrase 1" (the UX check, 2026-11-29).
    today = t(f, "rehearse.homeTodayWhole").split(" ")[0]  # "Today:", "Hoy:": each of the day's three lines starts with it
    line = f.js("document.querySelector('[data-rehearsal-plan]').innerText")
    assert f" · {today} " in line, line
    install = "document.querySelector('[data-install-card], [data-install]')"
    if f.js(f"!!{install}"):
        assert before(f, "document.querySelector('[data-home-songs], #band-projects, section[aria-labelledby=band-projects]')", install), "Install above a member's own songs"
    f.no_sideways("Home with a rehearsal first")
    f.shot("rehearsal-first")
    f.js(f"(async () => {{ const s = {LEARNING}; await s.setRehearsals([]); return true; }})()")

    # A choir part given in a group: its plan's row first when the group has a date (it makes one), else the parts row.
    f.run("sessionStorage.setItem('stackapella.mockChoirMember', '1')")
    home(f)
    f.wait(f"{SLOT}?.querySelector('[data-choir-part]') || document.querySelector('[data-rehearsal-plans] [data-rehearsal-plan]')", what="the choir part or its plan above the course")
    first = f"({SLOT}?.querySelector('[data-choir-part]') ? {SLOT} : document.querySelector('[data-rehearsal-plans]'))"
    # Waited for, not read once: the group's date makes its plan as Home draws, so the choir row can give way to the plan's.
    f.wait(f"(() => {{ const x = {first}, y = {LEAD}; return !!x && !!y && !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING); }})()", what="the choir's row above the course")
    leads(f, first)
    # Each song once (the UX check, 2026-11-29): a part whose plan has its row isn't in the choir band too.
    f.wait("document.querySelector('[data-rehearsal-plans] [data-rehearsal-plan]') || !document.querySelector('[data-rehearsal-plans]')", what="the plans drawn")
    twice = f.js("(() => { const plans = new Set([...document.querySelectorAll('[data-rehearsal-plan]')].map((r) => r.dataset.rehearsalPlan)); return [...document.querySelectorAll('[data-choir-part]')].map((r) => r.dataset.choirPart).filter((k) => plans.has(k)); })()")
    assert not twice, f"a song on Home twice: {twice}"
    f.shot("choir-first")
    f.run("sessionStorage.removeItem('stackapella.mockChoirMember')")
    # The group's parts made their own plans (Ready by rehearsal from the group's date): cleared, so only the kept song is left.
    f.js(f"(async () => {{ const s = {LEARNING}; await s.setRehearsals([]); return true; }})()")

    # A member who came by a song link and kept the song: Your songs above the course.
    f.run("localStorage.setItem('stackapella.arrivalPart', JSON.stringify({ song: 'amazing-grace', part: 'alto' }))")
    assert f.js("(async () => { const { loadTemplate } = await import('/js/templates.js'); const { startFromTemplate } = await import('/js/stores/projects.js'); return (await startFromTemplate(await loadTemplate('amazing-grace'), { keyChosen: true, focusKey: 'alto' })).id; })()"), "the kept song's project"
    home(f)
    f.wait(f"{SLOT}?.querySelector('#band-projects, [aria-labelledby=band-projects]')", what="Your songs above the course")
    f.wait(f"{LEAD}.querySelector('[data-lead-slim]')", what="the course as one slim line")
    assert f.js("!!document.querySelector('[data-ui=cartridge][data-came-for-lead]')"), "the kept song's card isn't marked as Home's lead"
    # Their songs first, New song the last card (the UX check, 2026-11-29).
    cards = "[...document.querySelector('section[aria-labelledby=band-projects] ul').children]"
    assert f.js(f"{cards}.at(-1).contains(document.querySelector('[data-new-song]'))"), "New song isn't the last card"
    assert f.js(f"{cards}[0].dataset.kind !== undefined"), "the first card isn't one of their songs"
    f.shot("song-first")

    # Your concert date, at the start (retention batch 2026-11-30, item 2): the lead song's one quiet line asks the day,
    # opening Ready by rehearsal's date for the part they came for; once a plan exists, the plan leads and the line is gone.
    line = "document.querySelector('[data-ui=cartridge][data-came-for-lead]')?.closest('li')?.querySelector('[data-came-for-plan]')"
    pick = f"{line}?.querySelector('[data-came-for-pick]')"
    f.wait(f"!!{pick}", what="When do you sing it? under the song you came for")
    said = " ".join(f.js(f"{line}.textContent").split())
    part = f.js("(await import('/js/templates.js')).templatePartName({ key: 'alto', name: '' }).toLocaleLowerCase()")
    assert said == f'{t(f, "rehearse.leadAsk", {"part": part})} {t(f, "rehearse.leadPick")} {t(f, "rehearse.leadThen")}', said
    assert f.js(f"{pick}.textContent.trim()") == t(f, "rehearse.leadPick"), "only Pick the day is the link"
    assert f.js("document.querySelectorAll('[data-came-for-plan]').length") == 1, "the line on more than the lead card"
    f.run(f"{pick}.scrollIntoView({{ block: 'center' }})")
    f.shot("song-pick-day")
    f.run(f"{pick}.click()")
    f.wait("location.pathname === '/rehearse/amazing-grace/alto' && !!document.querySelector('[data-rehearse-date]')", what="Ready by rehearsal's date, for the alto")
    date = f.js("(() => { const d = new Date(); d.setDate(d.getDate() + 10); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()")
    f.run(f"await (await import('/js/stores/rehearsals.js')).startPlan({{ songId: 'amazing-grace', partKey: 'alto', date: {json.dumps(date)} }})")
    home(f)
    f.wait("document.querySelector('[data-rehearsal-plans] [data-rehearsal-plan]')", what="the plan leading Home")
    assert not f.js("!!document.querySelector('[data-came-for-plan]')"), "Pick the day still offered with a plan"
    f.js(f"(async () => {{ const s = {LEARNING}; await s.setRehearsals([]); return true; }})()")

    # One name per kind of choir (the review's ★2): Settings' Choir groups and AI voices, two sections, the same rows.
    # A saved voice (the mock's choir state keeps one), so AI voices has a row: it shows only with one.
    f.run("sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.removeItem('stackapella.mockChoirState'); sessionStorage.removeItem('stackapella.mockNoVoice');")
    f.go(f"/settings?api=mock&scenario=&as=member{Q}", "document.querySelector('#choir') && document.querySelector('#ai [data-saved-voice]')")
    headings = f.js("[...document.querySelectorAll('#choir-heading, #ai-heading')].map((h) => h.textContent.trim())")
    assert headings == [t(f, "settings.nav.choir"), t(f, "settings.nav.ai")], headings
    assert f.js("!!document.querySelector('#choir a[href=\"/groups\"]')"), "the groups row under Choir groups"
    assert not f.js("!!document.querySelector('#choir [data-ai-features], #choir [data-saved-voice], #choir [data-lend-voice]')"), "an AI row under Choir groups"
    f.run("document.querySelector('#choir').scrollIntoView({ block: 'start' })")
    f.shot("settings-split")


if __name__ == "__main__":
    run("home_came_for", journey)
