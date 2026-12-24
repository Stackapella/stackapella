"""What's free (the UX review's ★5), against the mock: Settings > Plan and storage lists the free plan's allowances as
usage.show says them (learning tracks' free song by its title, mixes, your songs, the AI choir's free song, private
arrangements), with the storage meter below; a Plus sheet's quiet "What's free" opens it; a Plus account has no list.
Accessibility: first_week_a11y's check under reduced motion, on Settings with the list.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_a11y import check  # noqa: E402
from help_shots import clear_projects  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
LIST = "document.querySelector('[data-free-plan]')"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def row(f, key):
    return f.js(f"document.querySelector('[data-free-row={key}] dd')?.textContent.trim() ?? ''")


def journey(f):
    # A free member: the list, each allowance as the example says (contract/examples/usage.show.200.json).
    f.go("/settings?api=mock&scenario=&as=member", f"{LIST} && document.querySelector('[data-free-row=tracks]')")
    a = f.js("(async () => (await fetch('/contract/examples/usage.show.200.json')).json())()")["data"]["allowances"]
    f.wait("!document.querySelector('[data-free-row=tracks] dd').textContent.includes('silent-night')", what="the free song by its title")
    assert row(f, "tracks") == t(f, "settings.free.tracksSong", {"song": "Silent Night"}), row(f, "tracks")
    of = lambda x: t(f, "settings.free.used", {"used": x["used"], "limit": x["limit"]})  # noqa: E731
    assert row(f, "mixes") == of(a["mixes"]), row(f, "mixes")
    assert row(f, "flightVideo") == of(a["flightVideo"]), row(f, "flightVideo")
    # Your songs only once song_limit is in (ai-voice, 2026-11-29: allowances land first with songs null).
    if a.get("songs") and a["songs"].get("limit") is not None:
        assert row(f, "songs") == of(a["songs"]), row(f, "songs")
    else:
        assert not f.js("!!document.querySelector('[data-free-row=songs]')"), "a songs row with no limit"
    assert row(f, "private") == of(a["privateSongs"]), row(f, "private")
    assert row(f, "choir") == t(f, "settings.free.choirUsed"), row(f, "choir")
    # Parts on your own songs, 2 on each, while part_limit is on.
    if a.get("parts") and a["parts"].get("limit") is not None:
        assert row(f, "parts") == t(f, "settings.free.partsEach", {"limit": a["parts"]["limit"]}), row(f, "parts")
    expected = 5 + (1 if a.get("songs") and a["songs"].get("limit") is not None else 0) + (1 if a.get("parts") and a["parts"].get("limit") is not None else 0)
    assert f.js("document.querySelectorAll('[data-free-row]').length") == expected
    assert f.js("!!document.querySelector('#plan [role=meter]')"), "the storage meter"
    # No "Checking your account." under the list, where it reads as the list still loading (the UX check).
    assert t(f, "cloud.status.starting") not in f.js("document.querySelector('#plan').innerText"), "the sync's start line in What's free"
    f.run(f"{LIST}.scrollIntoView({{ block: 'center' }})")
    f.shot("settings")
    failures = []
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        check(f, "free-plan", failures)
    finally:
        f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})
    assert not failures, "\n".join(failures)

    # A Plus sheet (each part on its own, from Export): What's free, quietly, to Settings' plan.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    clear_projects(f)
    grace = f.js("""(async () => {
        const { startFromTemplate } = await import('/js/stores/projects.js');
        const { loadTemplate } = await import('/js/templates.js');
        return (await startFromTemplate(await loadTemplate('amazing-grace'), { singers: 4 })).id;
    })()""")
    f.go(f"/p/{grace}?api=mock&scenario=&as=member&take=without&part=soprano", "document.querySelector('[data-export]')")
    f.run("document.querySelector('[data-export] input[value=stems]').click()")
    f.wait("document.querySelector('[data-export-plus]')", what="each part on its own, Plus")
    f.run("document.querySelector('[data-export]').requestSubmit()")
    f.wait("document.querySelector('[data-plus-moment] [data-whats-free]')", what="the Plus sheet's What's free")
    assert f.js("document.querySelector('[data-whats-free]').textContent.trim()") == t(f, "plus.whatsFree")
    f.shot("plus-sheet")
    f.run("document.querySelector('[data-whats-free]').click()")
    f.wait(f"location.pathname === '/settings' && {LIST}", what="Settings' free plan list")
    clear_projects(f)

    # Plus: no list.
    f.go("/settings?api=mock&scenario=&as=plus", "document.querySelector('#plan')")
    f.js("new Promise((r) => setTimeout(r, 600))")
    assert not f.js(f"!!{LIST}"), "a free list on Plus"


if __name__ == "__main__":
    run("free_plan", journey)
