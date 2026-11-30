"""Mix downloads (docs/plus-sales-plan.md 7.4, Hillel 2026-11-28): a song's mix as MP3 or WAV, the first 3 songs free per
account, then Plus, against the mock. A member's first song: the export says which free download this is, claims it
(mixes.claim with the song's id) and then makes the file; the same song again says nothing. With the 3 used on other
songs: a line says so, the button is Get Plus, and the Plus sheet opens in place (mix_download) with Share a link
instead, which opens Share. Offline, the claim can't be made: said, and no file. A guest exports as before, uncounted
(their songs are on the device only; the count starts with an account). Plus: no line, no claim.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects  # noqa: E402

CATCH = """window.downloads = [];
HTMLAnchorElement.prototype.click = function () { if (this.download) window.downloads.push(this.download); };"""
EXPORT = "document.querySelector('[data-export]')"
SONG = """(async () => {
    const store = await import('/js/stores/projects.js');
    const { peaks } = await import('/js/dsp.js');
    const project = await store.createProject({ title: 'Mix test', bpm: 120 });
    const samples = new Float32Array(48000).map((_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / 48000));
    await store.savePart({ id: crypto.randomUUID(), projectId: project.id, name: 'Lead', color: '#f2a06b', order: 0, volume: 1, pan: 0, muted: false, solo: false, createdAt: Date.now(),
        offsetSeconds: 0, nudgeSeconds: 0, sampleRate: 48000, frames: samples.length, framesPerPeak: 512, peaks: peaks(samples, 512) }, samples);
    return project.id;
})()"""


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def mixes(f, value):
    f.run(f"sessionStorage.setItem('stackapella.mockMixes', {json.dumps(json.dumps(value))})")


def open_export(f, project_id, who="member"):
    f.go(f"/p/{project_id}?api=mock&as={who}", "document.querySelector('#app')")
    f.wait("(await import('/js/stores/session.js')).session.parts.length === 1 && document.querySelector('header')", what="the studio")
    if f.size == "phone":
        f.run("document.querySelector('header details').open = true")
    f.click_t("studio.export")
    f.wait(EXPORT, what="the export")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    clear_projects(f)
    f.run("sessionStorage.removeItem('stackapella.mockMixes')")
    project_id = f.js(SONG)

    # The first song: free download 1 of 3, claimed with the song's id before the file is made.
    open_export(f, project_id)
    f.wait("document.querySelector('[data-export-free-mix]')", what="the free mixes left")
    # What's left, in What's free's words (docs/next-batch-2026-11-30.md item 3), before the tap.
    assert f.js("document.querySelector('[data-export-free-mix]').textContent.trim()") == t(f, "export.mixAll", {"limit": 3})
    assert not f.js("document.querySelector('[data-export-plus], [data-export-account]')"), "an ask on a free download"
    # MP3 is no longer Plus on its own: no Plus chip on it.
    assert not f.js(f"[...{EXPORT}.querySelectorAll('[role=radio]')].some((b) => b.textContent.includes({json.dumps(t(f, 'home.plus'))}))"), "a Plus chip on MP3"
    f.run(f"[...{EXPORT}.querySelectorAll('[role=radio]')].find((b) => b.textContent.trim().startsWith('MP3')).click()")
    f.shot("free-download")
    f.run(CATCH + " globalThis.mockBodies = [];")
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait("window.downloads.length === 1", timeout=90, what="the free download's MP3")
    assert f.js("window.downloads[0]").endswith(".mp3"), f.js("window.downloads[0]")
    claim = f.js("JSON.parse(JSON.stringify((globalThis.mockBodies ?? []).find((b) => b.operation === 'mixes.claim')?.body ?? null))")
    assert claim == {"projectId": project_id}, claim

    # The same song again: already one of the 3, so nothing is said.
    open_export(f, project_id)
    f.wait(f"{EXPORT}.querySelector('[type=submit]')", what="the export again")
    assert not f.js("document.querySelector('[data-export-free-mix], [data-export-plus]')"), "the same song counted again"

    # One used on another song: what's left, before the tap.
    mixes(f, {"used": 1, "limit": 3, "projects": ["a"]})
    open_export(f, project_id)
    f.wait("document.querySelector('[data-export-free-mix]')", what="2 of 3 left")
    assert f.js("document.querySelector('[data-export-free-mix]').textContent.trim()") == t(f, "export.mixLeft", {"count": 2, "limit": 3})
    assert not f.js("document.querySelector('[data-export-free-mix] [data-whats-free]')"), "What's free before the last one"
    # Two used on other songs: this is the last free one, said so, with What's free.
    mixes(f, {"used": 2, "limit": 3, "projects": ["a", "b"]})
    open_export(f, project_id)
    f.wait("document.querySelector('[data-export-free-mix] [data-whats-free]')", what="the last free mix, with What's free")
    line = f.js("document.querySelector('[data-export-free-mix]').textContent.trim()")
    assert line.startswith(t(f, "export.mixLast")) and line.endswith(t(f, "plus.whatsFree")), line
    assert not f.js("document.querySelector('[data-export-plus]')"), "a Plus line on a free download"
    f.run("document.querySelector('[data-export-free-mix]').scrollIntoView({ block: 'center' })")
    f.shot("last-free")
    f.run("document.querySelector('[data-export-free-mix] [data-whats-free]').click()")
    f.wait("location.pathname === '/settings' && document.querySelector('[data-free-plan]')", what="What's free in Settings")

    # The 3 used on other songs: the line, Get Plus, and the Plus sheet in place with Share a link instead.
    mixes(f, {"used": 3, "limit": 3, "projects": ["a", "b", "c"]})
    open_export(f, project_id)
    f.wait("document.querySelector('[data-export-plus]')", what="a fourth song, Plus")
    assert f.js("document.querySelector('[data-export-plus]').textContent.trim()") == t(f, "plus.moment.mixDownload")
    assert f.js(f"{EXPORT}.querySelector('[type=submit]').textContent.trim()") == t(f, "plus.subscribe"), "the button isn't Get Plus"
    f.run(CATCH)
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait("document.querySelector('[data-plus-moment][data-moment=mix_download]')", what="the Plus sheet for a mix, in place")
    assert f.js("location.pathname.startsWith('/p/')"), "left the studio"
    assert f.js("window.downloads.length") == 0, "a file made past the free 3"
    assert f.js("document.querySelectorAll('[data-plus-moment] .btn-primary').length") == 1, "one primary"
    f.no_sideways("the Plus sheet")
    f.shot("plus-sheet")
    f.click_t("export.shareInstead")
    f.wait(f"[...document.querySelectorAll('[role=dialog]')].some((d) => d.textContent.includes({json.dumps(t(f, 'share.titleOf', {'title': 'Mix test'}))}))", what="Share, instead")
    assert not f.js("document.querySelector('[data-plus-moment]')"), "the Plus sheet still open"

    # Offline, the claim can't be made: said, and no file.
    f.run("sessionStorage.removeItem('stackapella.mockMixes')")
    second = f.js(SONG)
    open_export(f, second)
    f.wait("document.querySelector('[data-export-free-mix]')", what="a free download")
    f.run("const { api, ApiError } = await import('/js/api.js'); api.mixes.claim = async () => { throw new ApiError({ status: 0, code: 'offline', operation: 'mixes.claim' }); };")
    f.run(CATCH)
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait_text(t(f, "export.mixOffline"))
    assert f.js("window.downloads.length") == 0, "a file made without the claim"
    f.shot("offline")

    # A guest: Export as always, no line, no claim.
    open_export(f, second, who="signedOut")
    f.wait(f"{EXPORT}.querySelector('[type=submit]')", what="the export")
    assert not f.js("document.querySelector('[data-export-free-mix], [data-export-plus], [data-export-account]')"), "an ask of a guest"
    f.run(CATCH + " globalThis.mockBodies = [];")
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait("window.downloads.length === 1", timeout=90, what="a guest's file")
    assert not f.js("(globalThis.mockBodies ?? []).some((b) => b.operation === 'mixes.claim')"), "a guest's claim"

    # Plus: no line, no claim.
    open_export(f, second, who="plus")
    f.wait("(await import('/js/stores/account.js')).account.me?.plan === 'plus'", what="on Plus")
    f.wait(f"{EXPORT}.querySelector('[type=submit]')", what="the export")
    assert not f.js("document.querySelector('[data-export-free-mix], [data-export-plus], [data-export-account]')"), "an ask with Plus"
    f.run(CATCH + " globalThis.mockBodies = [];")
    f.run(f"{EXPORT}.requestSubmit()")
    f.wait("window.downloads.length === 1", timeout=90, what="Plus's file")
    assert not f.js("(globalThis.mockBodies ?? []).some((b) => b.operation === 'mixes.claim')"), "a claim with Plus"
    f.run("sessionStorage.removeItem('stackapella.mockMixes')")
    clear_projects(f)


if __name__ == "__main__":
    run("mix_download", journey)
