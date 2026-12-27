"""No endless waits (docs/decisions.md, 2026-12-27): on a connection that takes a request and never answers, a song brought by
its first phrase alone still opens, and Play still sings, on the practice voice, when a voice's file never comes. The limit is
15 s of silence (js/silence.js), shortened here; that it's 15 s, and that a slow answer is never cut, is in tests/silence.test.js.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

# From here on the server never answers `operations`, nor a file whose address matches `files`.
SILENT = """(async () => {
    const { useTransport } = await import('/js/api.js');
    const { mockFetch } = await import('/js/api-mock.js');
    const { QUIET } = await import('/js/silence.js');
    QUIET.question = %(limit)d;
    window.__held = [];
    const hold = (what) => { window.__held.push(what); return new Promise(() => {}); };
    useTransport((url, init) => (%(operations)s.includes(init.operation) ? hold(init.operation) : mockFetch(url, init)));
    const real = (window.__realFetch ??= window.fetch);
    window.fetch = (url, init) => (%(files)s.test(String(url?.url ?? url)) ? hold('file') : real(url, init));
})()"""
MAKE = """(async () => {
    const { loadTemplate } = await import('/js/templates.js');
    const { startFromTemplate } = await import('/js/stores/projects.js');
    return (await startFromTemplate(await loadTemplate('%s'), %s)).id;
})()"""
GO = "(async () => (await import('/js/router.js')).navigate('%s'))()"
PLAYING = "(await import('/js/stores/session.js')).session.playing"


def journey(f):
    f.go("/settings?api=mock&scenario=&as=member", "document.querySelector('#main h1')")

    # The first phrase alone is here, and the rest of the song never comes: it opens with what there is.
    song = f.js(MAKE % ("silent-night", "{ taste: true, renderGuides: false }"))
    f.run(SILENT % {"limit": 1500, "operations": "['templates.show']", "files": "/^nothing$/"})
    f.run(GO % f"/p/{song}/sing")
    f.wait("window.__held.includes('templates.show')", timeout=30, what="the rest of the song asked for")
    f.wait("document.querySelector('#main h1') && !document.querySelector('[data-screen-loading]')", timeout=30, what="the song, open")
    f.shot("first-phrase")

    # A voice's file never comes: Play is busy only so long, then sings on the practice voice.
    f.go("/settings?api=mock&scenario=&as=member", "document.querySelector('#main h1')")
    song = f.js(MAKE % ("amazing-grace", "{ renderGuides: false, focusKey: 'alto' }"))
    f.run(SILENT % {"limit": 1500, "operations": "[]", "files": "/guide-48000|\\/guides\\//"})
    f.run(GO % f"/p/{song}")
    f.wait("window.__held.includes('file')", timeout=30, what="the voice's file asked for")
    press = "[...document.querySelectorAll('#main button, footer button, button')].find((b) => b.getClientRects().length && !b.disabled && /^play/i.test(b.getAttribute('aria-label') || b.innerText))"
    f.wait(press, timeout=10, what="Play")
    f.run(f"{press}.click()")
    f.wait(PLAYING, timeout=30, what="the song playing")
    f.shot("practice-voice")


if __name__ == "__main__":
    run("no_endless_waits", journey)
