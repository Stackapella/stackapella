"""The grid video (docs/plus-value-plan.md, feature 4), against the mock: a share sends each part's pitch and which part it
is; Share as a video offers Waveforms or Grid, with a picture of each made from the parts just sent. Free, HD and leaving
out our end card open the Plus sheet (video_hd, video_mark) and change nothing; the video asked for is the free grid. With
Plus both are choices. A server that says Plus has ended brings the same sheet. In Spanish too.
"""
import base64
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects, guides_ready, new_song, sung_takes, t  # noqa: E402
from share_update import open_share  # noqa: E402

PREVIEW = "document.querySelector('[data-video-preview]')"
SHEET = "document.querySelector('[data-plus-moment]')"
HD = "document.querySelector('[data-video-size] input[value=hd]')"
CARD = "document.querySelector('[data-end-card] input')"


def shared(f, song, who="member", lang=""):
    """The open song shared, down to Share as a video."""
    f.go(f"/p/{song}?api=mock&scenario=&as={who}{lang}", "document.querySelectorAll('canvas').length > 3")
    guides_ready(f)
    f.wait("(async () => !!(await import('/js/stores/account.js')).account.me)()", what="signed in")
    # The mock has no account to save to: the project as the account would have it.
    f.run(f"const db = await import('/js/db.js'); const p = await db.get('projects', {json.dumps(song)}); await db.put('projects', {{ ...p, version: Math.max(1, p.version || 0), notSaved: false }});")
    # The mock's bodies, kept by operation, and the video ready at the first look.
    f.run("""globalThis.videoAsked = []; globalThis.mockShareBody = null; const { api } = await import('/js/api.js');
        const create = api.videos.create; api.videos.create = (id, fields) => { globalThis.videoAsked.push(fields); return globalThis.videoRefused ? Promise.reject(globalThis.videoRefused) : create(id, fields); };""")
    open_share(f)
    f.wait("document.querySelector('form[data-share]')", what="the share form")
    f.click_t("share.createLink")
    f.wait("document.querySelector('[data-video-layout]')", timeout=90, what="Share as a video")


def grid(f):
    f.run("document.querySelector('[data-video-layout] input[value=grid]').click()")
    f.wait(f"{PREVIEW}?.dataset.layout === 'grid'", what="the grid's picture")
    f.run(f"{PREVIEW}.scrollIntoView({{ block: 'center' }})")


def not_now(f):
    label = json.dumps(t(f, "common.notNow"))
    f.run(f"[...{SHEET}.querySelectorAll('button')].find((b) => b.textContent.includes({label})).click()")
    f.wait(f"!{SHEET} && {HD}", what="back to the share, on Not now")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    clear_projects(f)
    song = new_song(f, "amazing-grace")
    f.go(f"/p/{song}?api=mock&scenario=&as=member", "document.querySelectorAll('canvas').length > 3")
    sung_takes(f, ["soprano", "alto"])

    # Free. The share carries each part's pitch and id.
    shared(f, song)
    tracks = f.js("globalThis.mockShareBody.tracks")
    assert len(tracks) >= 2 and all(track.get("partId") for track in tracks), [track.keys() for track in tracks]
    pitched = [track for track in tracks if any(base64.b64decode(track.get("contour") or ""))]
    assert len(pitched) >= 2, f"{len(pitched)} of {len(tracks)} parts carry a pitch line"
    assert all(len(base64.b64decode(track["contour"])) == len(base64.b64decode(track["peaks"])) for track in pitched), "the pitch is as long as the outline"

    # Waveforms first, as before; the grid shows a tile a part, and neither runs off the sheet.
    assert f.js(f"{PREVIEW}.dataset.layout") == "strip" and not f.js(f"!!{HD}"), "the video as it was, first"
    f.shot("waveforms")
    grid(f)
    assert f.js(f"{PREVIEW}.querySelectorAll('[data-tile]').length") == len(tracks), "a tile a part"
    f.wait_text(t(f, "share.video.freeNote"))
    f.no_sideways("Share as a video")
    f.shot("grid-free")

    # HD and leaving out our card: the Plus sheet in place, and nothing changed.
    for press, surface, title in ((HD, "video_hd", "plus.sheet.videoHd"), (CARD, "video_mark", "plus.sheet.videoMark")):
        f.run(f"{press}.click()")
        f.wait(f"{SHEET}?.dataset.moment === {json.dumps(surface)}", what=f"the Plus sheet, {surface}")
        f.wait_text(t(f, title))
        f.shot(f"sheet-{surface}")
        not_now(f)
        assert f.js(f"!{HD}.checked && {CARD}.checked"), f"{surface} changed something without Plus"

    # The free grid, asked for and made; then another.
    f.run("document.querySelector('[data-make-video]').click()")
    f.wait("globalThis.videoAsked.length === 1", what="the video asked for")
    asked = f.js("globalThis.videoAsked[0]")
    assert (asked["layout"], asked["quality"], asked["mark"]) == ("grid", "standard", True), asked
    f.wait("document.querySelector('[data-another-video]')", timeout=30, what="the video, made")
    f.shot("made")
    f.run("document.querySelector('[data-another-video]').click()")
    f.wait("document.querySelector('[data-video-layout]')", what="the choices again")

    # The old video sends nothing new.
    f.run("document.querySelector('[data-video-layout] input[value=strip]').click()")
    f.run("document.querySelector('[data-make-video]').click()")
    f.wait("globalThis.videoAsked.length === 2", what="the other video asked for")
    assert "quality" not in f.js("globalThis.videoAsked[1]") and "mark" not in f.js("globalThis.videoAsked[1]"), f.js("globalThis.videoAsked[1]")

    # Plus: both are choices.
    shared(f, song, "plus")
    f.wait("(await import('/js/stores/plan.js')).isPlus()", what="Plus")
    grid(f)
    f.run(f"{HD}.click()")
    f.run(f"{CARD}.click()")
    f.wait_text(t(f, "share.video.hdNote"))
    assert not f.js(f"!!{SHEET}"), "Plus was asked for Plus"
    assert f.js(f"!{PREVIEW}.textContent.includes('Stackapella')"), "the corner mark in HD's picture"
    f.shot("grid-plus")
    # Plus ended since: the server refuses, the free choices are back, and the sheet says why.
    f.expected_errors += ["403 (Forbidden)"]
    f.run("const { ApiError } = await import('/js/api.js'); globalThis.videoRefused = new ApiError({ status: 403, code: 'plus_required', body: { reason: 'video_hd' }, operation: 'videos.create' });")
    f.run("document.querySelector('[data-make-video]').click()")
    f.wait(f"{SHEET}?.dataset.moment === 'video_hd'", what="the sheet, from the server's refusal")
    asked = f.js("globalThis.videoAsked[0]")
    assert (asked["layout"], asked["quality"], asked["mark"]) == ("grid", "hd", False), asked
    not_now(f)
    assert f.js(f"!{HD}.checked && {CARD}.checked"), "back to the free choices"

    # In Spanish.
    shared(f, song, "member", "&lang=es")
    grid(f)
    f.wait_text(t(f, "share.video.freeNote"))
    assert "Cuadrícula" in f.js("document.querySelector('[data-video-layout]').innerText"), "not Spanish"
    f.no_sideways("Share as a video, in Spanish")
    f.shot("es-grid")
    clear_projects(f)


if __name__ == "__main__":
    run("grid_video", journey)
