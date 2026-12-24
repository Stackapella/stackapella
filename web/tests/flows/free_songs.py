"""Row, Row, Row Your Boat is sung and flown whole by a guest (config templates.free, 2026-12-23), like the other songs the app
carries: with every song refused by the server (templates.show answers account_required), its sheet starts it with all its notes, on
the part asked for, and Fly the Song flies it to its end by its link, the take kept on the device, with no account asked for on the way.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402

SONG = "row-row-row"
FILE = Path(__file__).resolve().parents[2] / "templates" / f"{SONG}.json"  # server/tool/content.sh link puts it there
GUEST = "api=mock&scenario=templates.show:account_required&as=signedOut"


def journey(f):
    song = json.loads(FILE.read_text())
    sung = len([n for p in song["parts"] if p["key"] == "alto" for n in p["guide"]["notes"] if n.get("pitch") is not None])
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})

    # Sung: from its part page's link, Start makes the song, and nothing sends them to sign up.
    f.go(f"/?{GUEST}&song={SONG}&part=alto&ref=part-page", "document.querySelector('#app header')")
    f.wait("(await import('/js/stores/account.js')).account.loaded", what="known to be a guest")
    f.wait("document.querySelector('[role=dialog] [data-song-start]:not([disabled])')", what="Start on its sheet")
    f.no_sideways("the song's sheet")
    f.shot("sheet")
    f.run("document.querySelector('[role=dialog] [data-song-start]').click()")
    f.wait("/^\\/p\\/[^/]+\\/sing$/.test(location.pathname)", timeout=20, what="the song started, no account asked for")
    made = f.js("""(async () => { const { project, parts } = await (await import('/js/stores/projects.js')).openProject(location.pathname.split('/')[2]);
        const yours = parts.find((p) => p.id === project.practice.focus);
        return { song: project.template?.id, part: yours?.templatePartKey, parts: parts.map((p) => p.templatePartKey), notes: project.template?.parts.find((p) => p.key === 'alto').guide.notes.filter((n) => n.pitch != null).length }; })()""")
    assert made["song"] == SONG and made["part"] == "alto" and made["notes"] == sung, f"the whole song on the part asked for: {made}, its file has {sung} notes"
    f.shot("sing")

    # Flown: by its link, to its end, and the take is on this device.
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
    f.wait("(await (await import('/js/db.js')).all('parts')).some((p) => p.flight && p.takeId === p.flight.takeId)", timeout=30, what="the take kept")
    f.no_sideways("the end card")
    f.shot("flown")


if __name__ == "__main__":
    run("free_songs", journey)
