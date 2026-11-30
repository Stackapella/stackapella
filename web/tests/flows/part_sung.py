"""A part page's Learn after its Sing it (docs/next-batch-2026-11-30.md item 1, ref=part-sung): the app opens straight on
that part's Record with the other parts playing (the whole song's way), saying what it's for ("Record your Tenor with the
other parts playing, then hear yourself in the harmony."), never the song's sheet first. The arrival is kept as the part
page's, and the same link again opens the same song, never a second copy.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

SESSION = "(await import('/js/stores/session.js'))"
LINK = "/?api=mock&scenario=&song=michael-row&part=tenor&ref=part-sung"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    f.go("/?api=mock&scenario=", "document.querySelector('#app header')")
    f.run("localStorage.removeItem('stackapella.arrivalPart')")
    f.go(LINK, "document.querySelector('#app header')")
    f.wait("/^\\/p\\/[^/]+\\/sing$/.test(location.pathname)", timeout=30, what="Sing, straight from the link")
    first = f.js("location.pathname.split('/')[2]")
    f.wait("document.querySelector('[data-arrival-sung]')", timeout=20, what="the arrival's lead")
    lead = f.js("document.querySelector('[data-arrival-sung]').textContent.trim()")
    assert lead == t(f, "sing.arrival.sung", {"part": t(f, "parts.tenor")}), lead
    assert f.js(f"{SESSION}.session.practice?.sing?.way") == "whole", "not the whole song's way, with the others playing"
    assert f.js(f"{SESSION}.session.practice?.mode") in ("singAlong", "own"), "Listen only, not singing with the others"
    focus = f.js(f"(async () => {{ const s = {SESSION}.session; return s.parts.find((p) => p.id === s.practice.focus)?.templatePartKey ?? null; }})()")
    assert focus == "tenor", f"not the part page's part: {focus}"
    assert f.js("!document.querySelector('[role=dialog] [data-song-start]')"), "the song's sheet before Sing"
    assert f.js("!location.search.includes('arrival=')"), "the arrival left in the address"
    assert json.loads(f.js("localStorage.getItem('stackapella.arrivalPart')") or "null") == {"song": "michael-row", "part": "tenor"}, "the arrival part isn't kept"
    f.no_sideways("Sing from a part page")
    f.shot("arrived")
    # The same link again: the same song, Sing on it again, no second copy.
    f.go(LINK, "document.querySelector('#app header')")
    f.wait("/^\\/p\\/[^/]+\\/sing$/.test(location.pathname)", timeout=30, what="Sing again")
    assert f.js("location.pathname.split('/')[2]") == first, "a second copy of the song"
    count = f.js("(async () => (await (await import('/js/stores/projects.js')).loadProjects(), (await import('/js/stores/projects.js')).projects.list.filter((p) => p.template?.id === 'michael-row').length))()")
    assert count == 1, f"{count} copies of the song"


if __name__ == "__main__":
    run("part_sung", journey)
