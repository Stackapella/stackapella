"""A challenge link (Hillel's 101.png, 2026-11-01), for everyone since one look (docs/one-look-ux.md, section 3): it opens on a plain
page: who challenges you, the song and the part, and the score to beat. Sing it starts the song on that part; Not now goes back.
A guest and someone with stars and badges off open the same page.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from eight_themes import dark, every_theme, light  # noqa: E402
from help_shots import t  # noqa: E402

URL = "/challenge/demo-token?api=mock&scenario=&as=member"


def journey(f):
    f.go(URL, "document.querySelector('[data-challenge-accept]')")
    heading = t(f, "boards.challenge.from", {"name": "Ana Ruiz", "score": 91, "part": "Alto", "song": "Amazing Grace"})
    assert f.js("document.querySelector('[data-challenge] h1').textContent.trim()") == heading, f.js("document.querySelector('[data-challenge] h1').textContent")
    assert f.js("document.querySelector('[data-to-beat]').textContent.trim()") == "91", "the score to beat"
    f.no_sideways("the challenge")
    f.shot("challenge")
    every_theme(f, "the challenge")
    light(f)
    f.shot("challenge-light")
    dark(f)
    # Not now: back.
    f.run("document.querySelector('[data-challenge-later]').click()")
    f.wait("!location.pathname.startsWith('/challenge')", timeout=10, what="Not now goes back")
    # A guest, and someone with stars and badges off: the link still opens.
    f.go(URL.replace("member", "signedOut"), "document.querySelector('[data-challenge-accept]')")
    f.run("localStorage.setItem('stackapella.rewards', JSON.stringify({ on: false, sent: true }))")
    f.go(URL, "document.querySelector('[data-challenge-accept]')")
    f.run("localStorage.removeItem('stackapella.rewards')")
    # Sing it starts the part.
    f.run("document.querySelector('[data-challenge-accept]').click()")
    f.wait("location.pathname.endsWith('/sing')", timeout=20, what="into the song")


if __name__ == "__main__":
    run("challenge_link", journey)
