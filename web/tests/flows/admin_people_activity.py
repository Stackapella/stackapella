"""Admin > People's Activity column with realistic rows (Hillel, 2026-11-28: "i cant read the activity column on admin /
people"): eight people with every kind of use, big and small numbers, and status chips, at a laptop's width as well as
a desktop's and a phone's. Each row's activity reads whole: nothing in the column is cut off.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

PEOPLE = [
    ("Ada Lovelace", "ada@example.com", {"choirs": 3, "flights": 9, "lessonsDone": 57, "coursesStarted": 4, "songs": 12, "takes": 214, "shares": 6, "streakWeeks": 5}, {"plan": {"plus": True, "endsAt": None}}),
    ("Bo", "x7k2p9@privaterelay.appleid.com", {"lessonsDone": 5, "coursesStarted": 1, "songs": 3, "takes": 0, "lastActivity": {"kind": "practice", "at": "2026-11-27T10:00:00Z"}}, {"emailVerified": False}),
    ("Chiamaka Okonkwo-Fairweather", "chiamaka.okonkwo.fairweather@example.com", {"choirs": 12, "lessonsDone": 0, "songs": 41, "takes": 1380, "shares": 22, "lastActivity": {"kind": "choir", "at": "2026-11-28T08:00:00Z"}}, {"staff": "editor", "plan": {"plus": True, "endsAt": "2027-01-08T12:00:00Z"}}),
    ("Dmitri", "dmitri@example.com", {"lessonsDone": 1, "lastActivity": {"kind": "sign_in", "at": "2026-11-20T08:00:00Z"}}, {}),
    ("Eun-ji Park", "eunji@example.com", {"flights": 14, "songs": 2, "shares": 1, "lastActivity": {"kind": "flight", "at": "2026-11-26T19:00:00Z"}}, {"betaSinger": True, "storeTesterSince": "2026-11-01T00:00:00Z"}),
    ("Fatima", "fatima@example.com", {}, {"adult": False, "plan": {"plus": True, "choir": True, "endsAt": None}}),
    ("Gus Vale", "gus@example.com", {"choirs": 1, "lessonsDone": 18, "coursesStarted": 2, "songs": 5, "takes": 33, "shares": 0, "streakWeeks": 2}, {"plan": {"plus": True, "endsAt": "2027-12-01T12:00:00Z"}}),
    ("Hana Ito", "hana@example.com", {"lessonsDone": 3, "coursesStarted": 1, "lastActivity": {"kind": "practice", "at": "2026-11-28T07:00:00Z"}}, {"suspendedAt": "2026-11-27T00:00:00Z"}),
]


def seed(f):
    people = json.dumps([{"name": n, "email": e, "stats": s, **extra} for n, e, s, extra in PEOPLE])
    f.run(f"""const {{ api }} = await import('/js/api.js'); const fx = await (await fetch('/contract/examples/admin.people.list.200.json')).json();
        const base = fx.data[0]; const rows = {people};
        const people = rows.map((r, i) => ({{ ...base, id: 'Pp' + i, handle: null, name: r.name, email: r.email, staff: r.staff ?? null, emailVerified: r.emailVerified ?? true,
            adult: r.adult ?? true, betaSinger: !!r.betaSinger, storeTesterSince: r.storeTesterSince ?? null, suspendedAt: r.suspendedAt ?? null, plan: r.plan ?? {{ plus: false, endsAt: null }},
            createdAt: '2026-1' + (i % 2) + '-0' + (i + 1) + 'T09:00:00Z', lastActiveAt: i === 5 ? null : '2026-11-2' + i + 'T09:00:00Z',
            stats: {{ songs: 0, lessonsDone: 0, choirs: 0, flights: 0, coursesStarted: 0, shares: 0, takes: 0, streakWeeks: 0, lastActivity: null, ...r.stats }} }}));
        api.admin.people.list = async () => ({{ data: people, meta: {{ ...(fx.meta ?? {{}}), nextCursor: null }} }});""")


def journey(f):
    f.go("/admin/people?api=mock&as=admin", "document.querySelector('h1')")
    seed(f)
    f.run("(await import('/js/router.js')).navigate('/admin/groups'); (await import('/js/router.js')).navigate('/admin/people')")
    f.wait("document.querySelectorAll('[data-people] li').length === 8", what="eight people")
    # Nothing in the Activity column cut off: every piece of it shows whole.
    cut = f.js("[...document.querySelectorAll('[data-person-activity], [data-person-activity] *')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim())")
    assert not cut, f"activity cut off: {cut}"
    # Every count above zero shows, in the one order, so a kind sits in the same place on every row.
    first = f.js("[...document.querySelectorAll('[data-person-activity]')[0].querySelectorAll('[data-activity]')].map((a) => a.textContent.replace(/\\s+/g, ' ').trim())")
    assert first == ["3 AI choirs", "9 flights", "57 lessons", "4 courses", "12 songs", "214 takes", "6 shares", "5-week streak"], first
    assert "Flew a song" in f.js("document.querySelectorAll('[data-people] li')[4].textContent"), "what they did last: a flight"
    assert f.js("document.querySelectorAll('[data-person-activity]')[5].textContent.trim()") == "Nothing yet"
    # The plan (Hillel, 2026-12-08: someone who pays for Plus read Free): Plus, or Plus until its last day, never cut off.
    plans = f.js("[...document.querySelectorAll('[data-person-plan]')].map((e) => e.textContent.replaceAll('\\u00a0', ' ').trim())")
    assert plans == ["Plus", "Free", "Plus until Jan 8", "Free", "Free", "Plus", "Plus until Dec 1, 2027", "Free"], plans
    assert f.js("[...document.querySelectorAll('[data-people] li')].map((li) => !!li.querySelector('[data-person-choir-plan]')).indexOf(true)") == 5, "a choir's director says it's the choir's plan"
    cut = f.js("[...document.querySelectorAll('[data-person-plan], [data-person-choir-plan]')].filter((e) => e.parentElement.scrollWidth > e.parentElement.clientWidth + 1).map((e) => e.textContent.trim())")
    assert not cut, f"a plan cut off: {cut}"
    f.wait("document.querySelector('[data-countries] button')", what="the countries, above the list")
    f.run("const row = document.querySelector('[data-people]'); window.scrollTo(0, row.getBoundingClientRect().top + window.scrollY - (document.querySelector('#app header')?.offsetHeight ?? 0) - 12)")
    f.shot("list")


if __name__ == "__main__":
    run("admin_people_activity", journey, sizes=("desktop", "laptop", "phone"))
