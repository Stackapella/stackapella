"""Home's song covers (Hillel: "Can we make the bars match the actual structure of the song parts?"; then his drawing of
2026-12-25, "each tile draws its own song"): the song's opening, a lane per real part, the tune's tall with the words on its
notes. Are You Sleeping, a round: the second voice comes in after the first, its entry in sight.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

CARD = "[...document.querySelectorAll('[data-song-card]')].find((c) => c.textContent.includes('Are You Sleeping'))"


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-song-card]')")
    f.run("localStorage.setItem('stackapella.asks', JSON.stringify({ stopped: ['install'] }));")
    f.wait(CARD, what="Are You Sleeping's card")
    f.run("document.querySelector('[data-song-card]').closest('section').scrollIntoView({ block: 'start' }); window.scrollBy(0, -16)")
    f.shot("song-grid")
    cover = f"{CARD}.querySelector('[data-cover]')"
    f.wait(f"{cover}.dataset.cover === 'lanes' && {cover}.dataset.songLanes === 'song'", what="a cover from the song's own opening")
    rows = f.js(f"[...{cover}.querySelectorAll('[data-part]')].map((r) => r.dataset.part)")
    assert rows == ["soprano", "alto", "tenor", "bass"], f"a lane a part: {rows}"
    words = f.js(f"[...{cover}.querySelectorAll('[data-tall] i')].map((i) => i.textContent).filter(Boolean)")
    assert words[:2] == ["Are", "you"], f"the tune's words on its notes: {words}"
    # The second voice comes in once the first is under way, inside the tile.
    starts = f.js(f"[...{cover}.querySelectorAll('[data-part]')].slice(0, 2).map((r) => r.querySelector('i').getBoundingClientRect().left)")
    edge = f.js(f"{cover}.getBoundingClientRect().right")
    assert starts[0] + 4 < starts[1] < edge, f"its entry in sight: {starts}, the tile's edge {edge}"
    assert f.js(f"{cover}.getAttribute('aria-hidden')") == "true", "the cover is hidden from screen readers"
    f.no_sideways("Home's song grid")


if __name__ == "__main__":
    run("song_covers", journey)
