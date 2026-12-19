"""part1 (docs/part1-test-plan.md), each arm previewed (?x=part1-b, ?x=part1-a), a guest against the mock. Arm b: a part page's
link opens Sing straight on that part, guide on, no sheet; Home then leads with the song's card from the first open, nothing
sung: "You came for the tenor. Sing it through with the guide.", "Sing the tenor", and Pick the day under it. Once the
tenor is theirs, the card names the next part. A song page's link (no part) sings the part picked for them, said as such.
Arm a: the song's sheet as today, and no card on Home.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects  # noqa: E402

SESSION = "(await import('/js/stores/session.js'))"
THREAD = "(await import('/js/song-thread.js')).songThread"
CARD = "document.querySelector('[data-your-song]')"
SONG = "michael-row"
GUEST = "/?api=mock&scenario=&as=signedOut"
FOCUS = f"(async () => {{ const s = {SESSION}.session; return s.parts.find((p) => p.id === s.practice?.focus)?.templatePartKey ?? null; }})()"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def fresh(f):
    """A new device: no songs, no arrival kept, Home's card place forgotten."""
    f.go(GUEST, "document.querySelector('#app header')")
    clear_projects(f)
    f.run("for (const k of ['stackapella.arrivalPart', 'stackapella.arrivalSong', 'stackapella.songCard', 'stackapella.experiments']) localStorage.removeItem(k)")


def part_name(f, key):
    """A part's name mid-sentence, as the card says it."""
    return f.js(f"(async () => {{ const {{ loadTemplate, templatePartName }} = await import('/js/templates.js'); const tpl = await loadTemplate({SONG!r}); return templatePartName(tpl.parts.find((p) => p.key === {key!r})).toLocaleLowerCase(); }})()")


def journey(f):
    # Arm b, from a part page.
    fresh(f)
    f.go(f"{GUEST}&x=part1-b&song={SONG}&part=tenor&ref=part-page", "document.querySelector('#app header')")
    f.wait("/^\\/p\\/[^/]+\\/sing$/.test(location.pathname)", timeout=30, what="Sing, straight from the part page")
    f.wait(f"{FOCUS}.then((key) => key === 'tenor')", what="on the tenor")
    f.wait("document.querySelector('[data-arrival-sung]')", timeout=20, what="the arrival's lead")
    assert not f.js("!!document.querySelector('[role=dialog]')"), "no sheet first"
    f.shot("b-sing")
    tenor = part_name(f, "tenor")
    f.go(GUEST, "document.querySelector('#app header')")
    f.wait(f"{CARD} && document.querySelector('[data-song-came]')", timeout=20, what="the song's card, leading Home")
    assert f.js("document.querySelector('[data-song-came]').textContent.trim()") == t(f, "yourSong.card.came", {"part": tenor})
    assert f.js("document.querySelector('[data-song-card-sing]').textContent.trim()") == t(f, "yourSong.card.cameGo", {"part": tenor})
    assert f.js("document.querySelector('[data-your-song] [data-song-card-sing]').classList.contains('btn-primary')"), "the card's button is Home's primary"
    f.wait("document.querySelector('[data-came-for-plan] [data-came-for-pick]')", what="Pick the day, under the card")
    f.no_sideways("the card")
    f.shot("b-home")
    # Its button opens Sing on the tenor.
    f.run("document.querySelector('[data-song-card-sing]').click()")
    f.wait(f"/^\\/p\\/[^/]+\\/sing$/.test(location.pathname) && {FOCUS}.then((key) => key === 'tenor')", timeout=30, what="Sing on the tenor, from the card")
    # Sung through: the card names the next part (the song's thread read again with the tenor theirs).
    f.go(GUEST, "document.querySelector('#app header')")
    f.wait(CARD, timeout=20, what="the card again")
    f.run(f"const s = {THREAD}; s.song = {{ ...s.song, sung: ['tenor'], next: 'bass' }}")
    f.wait("document.querySelector('[data-song-came]')?.textContent.trim() === " + json.dumps(t(f, "yourSong.card.cameDone", {"part": tenor, "next": part_name(f, "bass")})), what="the tenor theirs, the bass next")
    assert f.js("document.querySelector('[data-song-card-sing]').textContent.trim()") == t(f, "yourSong.card.sing")
    f.shot("b-home-next")

    # Arm b, from a song page: the part picked for them, said as such.
    fresh(f)
    f.go(f"{GUEST}&x=part1-b&song={SONG}&ref=song-page", "document.querySelector('#app header')")
    f.wait("/^\\/p\\/[^/]+\\/sing$/.test(location.pathname)", timeout=30, what="Sing, straight from the song page")
    picked = f.js("JSON.parse(localStorage.getItem('stackapella.arrivalPart'))")
    assert picked["song"] == SONG and picked.get("picked") is True, picked
    f.go(GUEST, "document.querySelector('#app header')")
    f.wait("document.querySelector('[data-song-came]')", timeout=20, what="the card, for the picked part")
    assert f.js("document.querySelector('[data-song-came]').textContent.trim()") == t(f, "yourSong.card.picked", {"part": part_name(f, picked["part"])})
    assert not f.js("!!document.querySelector('[data-came-for-plan]')"), "no rehearsal asked for a part they didn't name"

    # Arm a: the sheet as today, and Home as it was.
    fresh(f)
    f.go(f"{GUEST}&x=part1-a&song={SONG}&part=tenor&ref=part-page", "document.querySelector('#app header')")
    f.wait("document.querySelector('[role=dialog] [data-song-start]')", timeout=30, what="the song's sheet")
    f.shot("a-sheet")
    f.go(GUEST, "document.querySelector('#app header')")
    f.wait(f"{THREAD}.read", what="the thread read")
    assert not f.js(f"!!{CARD}"), "a card in arm a"
    assert f.js("JSON.parse(localStorage.getItem('stackapella.experiments') || '{}').part1") is None, "a preview counted as a draw"


if __name__ == "__main__":
    run("part1", journey)
