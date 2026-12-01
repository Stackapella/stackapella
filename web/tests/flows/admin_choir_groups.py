"""Admin > Choir groups (admin.groups.list; docs/choir-tracks-plan.md, "How we'll know"): every group in the server's
order (most singers in the last two weeks first), its director, members and songs, its last 8 weeks as a small bar of
singers, this week's singers and the 8 weeks' takes and scored runs. A table on wider screens, a card a group on
phones; totals only, never which member. Reached from the People group of the admin's nav. Against the mock.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

# The rows in view: the table's on wider screens, the cards' on phones.
ROWS = "[...document.querySelectorAll('[data-choir-groups-table] tbody tr, [data-choir-groups-cards] li')].filter((r) => r.offsetParent)"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def row(f, group):
    return f"{ROWS}.find((r) => r.dataset.group === {json.dumps(group)})"


def journey(f):
    # From the admin's nav: People, then Choir groups.
    f.go("/admin/people?api=mock&as=admin", "document.querySelector('h1')")
    f.click(t(f, "admin.nav.choirGroups"), "a, button")
    f.wait(f"location.pathname === '/admin/groups' && {ROWS}.length", what="the choir groups")

    # The server's order, kept: the group with singers first.
    assert f.js(f"{ROWS}.map((r) => r.dataset.group).join(',')") == "Gp4rQs,Hq5sTu", f.js(f"{ROWS}.map((r) => r.dataset.group).join(',')")
    text = f.js(f"{row(f, 'Gp4rQs')}.innerText")
    for bit in ("Thursday Singers", "Ana Ruiz", "14", "9", "23", "58"):
        assert bit in text, f"{bit} in {text!r}"
    assert t(f, "admin.choirGroups.intro", {"shown": 2, "total": 2, "zone": "UTC"}).split(" (")[0] in f.js("document.querySelector('[data-choir-groups]').innerText")

    # The 8 weeks: a bar a week, oldest first, the last week's 9 singers of 14 the tallest; a quiet week a sliver.
    bars = f"{row(f, 'Gp4rQs')}.querySelectorAll('[data-group-weeks] [data-week]')"
    assert f.js(f"{bars}.length") == 8, "eight weeks"
    assert f.js(f"[...{bars}].map((b) => b.dataset.singers).join(',')") == "0,0,0,0,0,0,6,9"
    heights = f.js(f"[...{bars}].map((b) => Math.round(b.getBoundingClientRect().height))")
    assert heights[7] > heights[6] > heights[0] > 0, heights
    assert all(w >= 8 for w in f.js(f"[...{bars}].map((b) => b.getBoundingClientRect().width)")), "each bar is drawn (its classes are in the stylesheet)"
    assert "6, 9" in f.js(f"{row(f, 'Gp4rQs')}.querySelector('[data-group-weeks]').getAttribute('aria-label')"), "the bar says its numbers"

    # A group nobody has sung in yet: zeros, every week a sliver.
    quiet = f.js(f"{row(f, 'Hq5sTu')}.innerText")
    assert "Riverside Chorale" in quiet and "Sam Okafor" in quiet, quiet
    f.no_sideways("the choir groups")
    f.shot("choir-groups")

    # A group's plan for staff (admin.groups.plan.show): where it stands, the director's one trial, and a larger choir's
    # plan set by hand in sudo with a reason.
    f.run(f"{row(f, 'Gp4rQs')}.querySelector('[data-admin-plan-open]').click()")
    f.wait("document.querySelector('[data-admin-plan-status]')", what="the group's plan")
    sheet = f.js("document.querySelector('[data-admin-plan]').innerText")
    assert "Thursday Singers" in f.js("document.querySelector('[data-admin-plan-trial]').innerText"), sheet
    assert f.js("document.querySelector('[data-admin-plan-status]').dataset.adminPlanStatus") == "trial"
    f.shot("plan")
    f.run("window.mockCalls = []; document.querySelector('[data-admin-plan-set]').click()")
    last = "[...document.querySelectorAll('[role=dialog]')].at(-1)"
    f.wait(f"{last}?.querySelector('[data-admin-plan-limit]')", what="the plan set by hand")
    f.run(f"const r = {last}.querySelector('textarea'); r.value = 'A 120-voice chorus asked by email'; r.dispatchEvent(new Event('input'));")
    f.shot("plan-set")
    f.run(f"{last}.querySelector('button[type=submit]').click()")
    f.wait("window.mockCalls.includes('admin.groups.plan.update')", what="the plan set")
    f.wait_text(t(f, "admin.choirGroups.plan.saved"))
    f.wait("document.querySelector('[data-admin-plan-override]')", what="the plan set by hand, said")

    # The founding season's invoice (admin.groups.founding.create), in sudo: who's billed and where, the confirm naming
    # the amount, then its state and Stripe's page for it.
    f.run("window.mockCalls = []; document.querySelector('[data-admin-plan-founding-send]').click()")
    f.wait(f"{last}?.querySelector('[data-admin-founding-email]')", what="the founding invoice's sheet")
    f.run(f"""const s = {last};
        const set = (sel, v) => {{ const el = s.querySelector(sel); el.value = v; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input')); }};
        set('[data-admin-founding-email]', 'office@choir.example.com'); set('[data-admin-founding-organisation]', "St Paul's Church");
        set('[data-admin-founding-country]', 'US'); set('[data-admin-founding-postal]', '02139');
        const r = s.querySelector('textarea'); r.value = 'Hillel emailed them'; r.dispatchEvent(new Event('input'));""")
    f.wait(f"{last}.querySelector('[data-admin-founding-summary]').innerText.includes('office@choir.example.com')", what="the summary naming the email")
    go = f.js(f"{last}.querySelector('button[type=submit]').innerText")
    assert "$99" in go and "$99.00" not in go, f"the confirm names the whole amount: {go!r}"
    f.shot("founding")
    f.run(f"{last}.querySelector('button[type=submit]').click()")
    f.wait("window.mockCalls.includes('admin.groups.founding.create')", what="the founding invoice sent")
    f.wait_text(t(f, "admin.choirGroups.plan.founding.sent"))
    f.wait("document.querySelector('[data-admin-plan-founding=open] [data-admin-plan-founding-link]')", what="its state and Stripe's page")
    # One a choir: no second while it's open.
    assert not f.js("document.querySelector('[data-admin-plan-founding-send]')"), "the send button goes while one is open"
    f.shot("founding-sent")
    f.press("Escape")
    f.wait("!document.querySelector('[data-admin-plan]')", what="the plan closed")

    # No groups yet: said plainly.
    f.go("/admin/people?api=mock&as=admin", "document.querySelector('h1')")
    f.run("const { api } = await import('/js/api.js'); api.admin.groups.list = async () => ({ data: { groups: [], total: 0, timezone: 'UTC' } });")
    f.run("(await import('/js/router.js')).navigate('/admin/groups')")
    f.wait("document.querySelector('[data-choir-groups-none]')", what="no groups yet")
    f.shot("choir-groups-none")


if __name__ == "__main__":
    run("admin_choir_groups", journey, sizes=("desktop", "phone"))
