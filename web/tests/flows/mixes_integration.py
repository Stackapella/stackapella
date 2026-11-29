"""Mix downloads with the real server (docs/plus-sales-plan.md 7.4; API=http://127.0.0.1:8000 tool/flows.sh
mixes_integration): the app's gate and mixes.claim together, as a free demo member (sarah@example.com) whose free
downloads start unused (the run's wrapper clears users.free_mix_projects first, or an earlier run's 3 stay used and the
first step is skipped). A new song's mix is claimed by the server and made; the same song again is free; once 3 songs
are claimed the next is refused (403 plus_required, mix_limit, with the count) and the app shows the Plus sheet, never a
file. Needs users.free_mix_projects migrated."""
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
SONG = """(async () => {
    const store = await import('/js/stores/projects.js');
    const { peaks } = await import('/js/dsp.js');
    const project = await store.createProject({ title: 'Mix check', bpm: 120 });
    const samples = new Float32Array(48000).map((_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / 48000));
    await store.savePart({ id: crypto.randomUUID(), projectId: project.id, name: 'Lead', color: '#f2a06b', order: 0, volume: 1, pan: 0, muted: false, solo: false, createdAt: Date.now(),
        offsetSeconds: 0, nudgeSeconds: 0, sampleRate: 48000, frames: samples.length, framesPerPeak: 512, peaks: peaks(samples, 512) }, samples);
    return project.id;
})()"""


def mixes(f):
    return f.js(f"{API}.auth.config().then((r) => JSON.parse(JSON.stringify(r.data.mixes)))")


def open_export(f, project_id):
    f.go(f"/p/{project_id}", "document.querySelector('#app')")
    f.wait("(await import('/js/stores/session.js')).session.parts.length === 1 && document.querySelector('header')", what="the studio")
    f.wait("(await import('/js/stores/account.js')).account.config?.mixes", what="the count, from the server")
    f.click_t("studio.export")
    f.wait(f"{EXPORT} && {EXPORT}.querySelector('[type=submit]')", what="the export")


def journey(f):
    f.expected_errors.append("401 (Unauthorized)")
    f.expected_errors.append("403 (Forbidden)")
    f.go("/dev/login", "document.querySelector('[data-dev-login]')")
    f.run(f"document.querySelector('[data-dev-login=\"{MEMBER}\"]').click()")
    f.wait("location.pathname !== '/dev/login'", what="signed in as a free member")
    f.go("/settings", "document.querySelector('#app main')")
    assert f.js("(await import('/js/stores/account.js')).loadAccount().then((me) => me?.plan)") != "plus", "the member has Plus"
    start = mixes(f)
    assert start and start["limit"] == 3, start

    if start["used"] < start["limit"]:
        # A new song: free download n of 3, claimed by the server, then the file.
        first = f.js(SONG)
        open_export(f, first)
        f.wait("document.querySelector('[data-export-free-mix]')", what="a free download, offered")
        f.run(CATCH)
        f.run(f"{EXPORT}.requestSubmit()")
        f.wait("window.downloads.length === 1", timeout=120, what="the song's mix, claimed by the server")
        now = mixes(f)
        assert first in now["projects"] and now["used"] == start["used"] + 1, now
        f.shot("free-download-made")
        # The same song again: free, nothing said, the count the same.
        open_export(f, first)
        assert not f.js("document.querySelector('[data-export-free-mix], [data-export-plus]')"), "the same song counted again"
        again = f.js(f"{API}.mixes.claim({json.dumps(first)}).then((r) => JSON.parse(JSON.stringify(r.data)))")
        assert again["used"] == now["used"], again
        # The rest of the 3, straight to the server.
        while mixes(f)["used"] < 3:
            f.js(f"{API}.mixes.claim(crypto.randomUUID()).then(() => true)")

    # A fourth song: the server refuses with the count, and the app shows the Plus sheet, never a file.
    refused = f.js(f"{API}.mixes.claim(crypto.randomUUID()).then(() => null, (e) => JSON.parse(JSON.stringify({{ status: e.status, code: e.code, body: e.body }})))")
    assert refused and refused["status"] == 403 and refused["code"] == "plus_required", refused
    assert refused["body"]["reason"] == "mix_limit" and refused["body"]["mixes"]["used"] == 3, refused
    fourth = f.js(SONG)
    open_export(f, fourth)
    f.wait("document.querySelector('[data-export-plus]')", what="a fourth song, Plus")
    f.run(CATCH)
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait("document.querySelector('[data-plus-moment][data-moment=mix_download]')", what="the Plus sheet")
    assert f.js("window.downloads.length") == 0, "a file made past the free 3"
    f.shot("fourth-song-sheet")


if __name__ == "__main__":
    run("mixes_integration", journey, sizes=("desktop",))
