"""Practice tracks with the real server (docs/plus-sales-plan.md, section 2; API=http://127.0.0.1:8000 tool/flows.sh
tracks_integration): the app's gate and tracks.claim together. Signed in through /dev/login as the seeded admin, with
tracks_plus on (set back as it was at the end), a free member's first library song's practice track is claimed by
the server and made as an MP3; a second song's track is the track sheet's (Get Plus), never a file. The check runs as
a free demo member (sarah@example.com); an earlier run's free song stays theirs. Needs users.free_track_song migrated."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

API = "(await import('/js/api.js')).api"
MEMBER = "sarah@example.com"  # a free, verified demo member on the dev login's list
EXPORT = "document.querySelector('[data-export]')"
CATCH = """window.downloads = [];
HTMLAnchorElement.prototype.click = function () { if (this.download) window.downloads.push(this.download); };"""


def flags(f):
    data = f.js(f"{API}.admin.flags.list().then((r) => JSON.parse(JSON.stringify(r.data)))")
    return {x["name"]: x["value"] for x in (data if isinstance(data, list) else data.get("flags", []))}


def journey(f):
    f.expected_errors.append("401 (Unauthorized)")
    f.go("/dev/login", "document.querySelector('[data-dev-login]')")
    f.run("document.querySelector('[data-dev-login]').click()")
    f.wait("location.pathname !== '/dev/login'", what="signed in as the admin")
    f.go("/settings", "document.querySelector('#app main')")
    before = flags(f)["tracks_plus"]
    try:
        f.js(f"{API}.admin.flags.update('tracks_plus', {{ value: 'on', reason: 'Integration check: tracks on' }}).then(() => true)")
        # A free member from the dev login's list (its free song may be taken by an earlier run: then it's simply theirs).
        f.go("/dev/login", "document.querySelector('[data-dev-login]')")
        f.run(f"document.querySelector('[data-dev-login=\"{MEMBER}\"]').click()")
        f.wait("location.pathname !== '/dev/login'", what="signed in as a free member")
        f.go("/settings", "document.querySelector('#app main')")  # the app's own page (dev login may land elsewhere)
        assert f.js("(await import('/js/stores/account.js')).loadAccount().then((me) => me?.plan)") != "plus", "the member has Plus"
        taken = f.js(f"{API}.auth.config().then((r) => r.data.tracks?.freeSong ?? null)")
        assert taken in (None, "amazing-grace"), taken
        f.go("/?song=amazing-grace&take=louder&part=alto", "location.pathname.startsWith('/p/')")
        f.wait(f"{EXPORT} && {EXPORT}.querySelector('input[name=what][value=track]')?.checked", timeout=30, what="the export, on the practice track")
        if taken is None:
            f.wait("document.querySelector('[data-export-free-song]')", what="the free song, offered")
        assert not f.js("document.querySelector('[data-export-plus]')"), "the free song locked"
        f.run(CATCH)
        f.run(f"{EXPORT}.requestSubmit()")
        f.wait("window.downloads.length === 1", timeout=120, what="the free song's MP3, claimed by the server")
        tracks = f.js(f"{API}.auth.config().then((r) => JSON.parse(JSON.stringify(r.data.tracks)))")
        assert tracks and tracks["freeSong"] == "amazing-grace", tracks
        f.shot("free-song-made")
        # A second song: the sheet, never a file.
        f.go("/?song=michael-row&take=louder&part=tenor", "location.pathname.startsWith('/p/')")
        f.wait("document.querySelector('[data-export-plus]')", timeout=30, what="a second song's track, locked")
        f.run(f"{CATCH} {EXPORT}.requestSubmit()")
        f.wait("document.querySelector('[data-track-sheet]')", what="the track sheet")
        assert f.js("window.downloads.length") == 0, "a file made for the second song"
        f.shot("second-song-sheet")
    finally:
        f.go("/dev/login", "document.querySelector('[data-dev-login]')")
        f.run("document.querySelector('[data-dev-login]').click()")
        f.wait("location.pathname !== '/dev/login'", what="the admin again")
        f.go("/settings", "document.querySelector('#app main')")
        f.js(f"{API}.admin.flags.update('tracks_plus', {{ value: {json.dumps(before)}, reason: 'Integration check: tracks back as they were' }}).then(() => true)")
        assert flags(f)["tracks_plus"] == before, "tracks_plus not put back"


if __name__ == "__main__":
    run("tracks_integration", journey, sizes=("desktop",))
