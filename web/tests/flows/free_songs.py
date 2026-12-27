"""Row, Row, Row Your Boat and Los pollitos dicen are sung and flown whole by a guest (config templates.free, 2026-12-23 and 27), like the other songs the app
carries: with every song refused by the server (templates.show answers account_required), its sheet starts it with all its notes, on
the part asked for, and Fly the Song flies it to its end by its link, the take kept on the device, with no account asked for on the way. In an app in Spanish Los pollitos dicen is the fifth song offered first, after the four, and the first one is the same.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402

SONGS = ("row-row-row", "los-pollitos-dicen")
FILES = Path(__file__).resolve().parents[2] / "templates"  # server/tool/content.sh link puts them there
KEPT = "(await (await import('/js/db.js')).all('parts')).filter((p) => p.flight && p.takeId === p.flight.takeId).length"
GUEST = "api=mock&scenario=templates.show:account_required&as=signedOut"


def whole(f, SONG):
    song = json.loads((FILES / f"{SONG}.json").read_text())
    sung = len([n for p in song["parts"] if p["key"] == "alto" for n in p["guide"]["notes"] if n.get("pitch") is not None])

    # Sung: from its part page's link, Start makes the song, and nothing sends them to sign up.
    f.go(f"/?{GUEST}&song={SONG}&part=alto&ref=part-page", "document.querySelector('#app header')")
    f.wait("(await import('/js/stores/account.js')).account.loaded", what="known to be a guest")
    f.wait("document.querySelector('[role=dialog] [data-song-start]:not([disabled])')", what="Start on its sheet")
    f.no_sideways("the song's sheet")
    f.shot(f"{SONG}-sheet")
    f.run("document.querySelector('[role=dialog] [data-song-start]').click()")
    f.wait("/^\\/p\\/[^/]+\\/sing$/.test(location.pathname)", timeout=20, what="the song started, no account asked for")
    made = f.js("""(async () => { const { project, parts } = await (await import('/js/stores/projects.js')).openProject(location.pathname.split('/')[2]);
        const yours = parts.find((p) => p.id === project.practice.focus);
        return { song: project.template?.id, part: yours?.templatePartKey, parts: parts.map((p) => p.templatePartKey), notes: project.template?.parts.find((p) => p.key === 'alto').guide.notes.filter((n) => n.pitch != null).length }; })()""")
    assert made["song"] == SONG and made["part"] == "alto" and made["notes"] == sung, f"the whole song on the part asked for: {made}, its file has {sung} notes"
    f.shot(f"{SONG}-sing")

    # Flown: by its link, to its end, and the take is on this device.
    before = f.js(KEPT)
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1')")
    f.go(f"/fly-the-song?song={SONG}&land=77", f"['ready', 'noDrawing'].includes({PHASE})")
    assert f.js(PHASE) == "ready", f"the game couldn't be drawn: {f.js(ROOT + '.dataset.kiteError')}"
    assert f.js(f"{ROOT}.dataset.kiteSongId") == SONG, f"another song: {f.js(ROOT + '.dataset.kiteSongId')}"
    f.run(HEADPHONES)
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=150, what="its end")
    rings, through = (int(f.js(f"{ROOT}.dataset.{name}")) for name in ("kiteRings", "kiteThrough"))
    assert rings > 10 and through == rings, f"{through} of {rings}: {f.js(ROOT + '.dataset.kiteRingStates')}"
    f.wait(f"{KEPT} > {before}", timeout=30, what="the take kept")
    f.no_sideways("the end card")
    f.shot(f"{SONG}-flown")


def offered(f, lang):
    """The songs the game offers first, in an app in `lang`."""
    f.go(f"/fly-the-song?lang={lang}", f"['ready', 'noDrawing'].includes({PHASE})")
    assert f.js(f"{ROOT}.dataset.kiteSongId") == "twinkle-twinkle-little-star", f"{lang}: it opens on {f.js(ROOT + '.dataset.kiteSongId')}"
    f.run("document.querySelector('[data-flight-choose]').click()")
    f.wait("document.querySelector('[data-flight-four]')", what="the songs offered first")
    f.wait("[...document.querySelectorAll('[data-flight-four] [data-flight-rings]')].every((said) => /[0-9]/.test(said.textContent))", timeout=30, what="how much there is to fly of each")
    f.no_sideways("the songs offered first")
    f.shot(f"offered-{lang}")
    return f.js("[...document.querySelectorAll('[data-flight-four] [data-flight-pick]')].map((b) => b.dataset.flightPick)")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    for song in SONGS:
        whole(f, song)
    four = offered(f, "en")
    assert len(four) == 4 and SONGS[1] not in four, f"in English: {four}"
    five = offered(f, "es")
    assert five == [*four, SONGS[1]], f"in Spanish: {five}"
    f.run(f"document.querySelector('[data-flight-pick={SONGS[1]}]').click()")
    f.wait(f"!document.querySelector('[data-flight-picker]') && {ROOT}.dataset.kiteSongId === '{SONGS[1]}'", timeout=30, what="the start, with that song")
    f.shot("chosen-es")


if __name__ == "__main__":
    run("free_songs", journey)
