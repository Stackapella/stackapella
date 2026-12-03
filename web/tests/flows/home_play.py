"""A song card's Play on Home is heard (Hillel, 2026-12-03: "when i click play for the songs on the app home page i'm not
hearing anything"): the engine plays and its output carries sound, measured on the play bus. A guest's Play on a song that
needs an account plays from its notes when it has no short clip (It Came Upon the Midnight Clear in the examples; the
server sends none) or when its clip won't load (Silent Night's, an address nothing answers here); a free song too.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

# The engine's output over two seconds: its peak on the play bus, read by an analyser (no sound, no peak).
HEARD = """(async () => { const { engine } = await import('/js/audio.js');
    if (!engine.ctx || !engine.playing) return 0;
    const a = engine.ctx.createAnalyser(); a.fftSize = 2048; engine.playBus.connect(a);
    let peak = 0; const buf = new Float32Array(a.fftSize);
    for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 100)); a.getFloatTimeDomainData(buf); for (const v of buf) peak = Math.max(peak, Math.abs(v)); }
    engine.playBus.disconnect(a);
    return peak;
})()"""


def card(title):
    return f"[...document.querySelectorAll('[data-song-play]')].find((b) => b.getAttribute('aria-label').includes({title!r}))"


def heard(f, title):
    f.wait(f"{card(title)}", what=f"{title}'s card")
    f.run(f"{card(title)}.click()")
    f.wait(f"{card(title)}.getAttribute('aria-pressed') === 'true' && (await import('/js/audio.js')).engine.playing", timeout=30, what=f"{title} playing")
    peak = f.js(HEARD)
    assert peak > 0.01, f"{title}'s Play is silent (peak {peak})"
    f.run(f"{card(title)}.click()")
    f.wait(f"{card(title)}.getAttribute('aria-pressed') === 'false'", what=f"{title} stopped")


def journey(f):
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('[data-song-play]')")
    f.run("document.querySelector('[data-browse-all]')?.click()")
    heard(f, "It Came Upon")  # needs an account to start, no clip: a guest still hears it
    heard(f, "Silent Night")  # its clip won't load: from its notes instead
    heard(f, "Amazing Grace")


if __name__ == "__main__":
    run("home_play", journey)
