"""The end of a flight is drawn without a stop (docs/kite-game-plan.md, "Performance"; Hillel, 2026-12-25: "a little bit choppy at the end"). What held it up is
each kept out of the frames everybody looks at: the win's bells made a few with each frame, the card made and laid out in frames of their own after the last note's,
and no picture made a file (which waits for the graphics card) until the end has come to rest or Share asks. Told by what happens in which frame, not by the
clock, so a busy machine says the same; the longest frames are printed.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, SING, lift_off  # noqa: E402

CARD = "document.querySelector('[data-kite-end]')"
SHARED = "document.querySelector('[data-share-card] img, [data-share-seen] img')"
# Every frame has a number; what happens is kept with the number of the frame it's in.
WATCHED = """(() => {
    const kept = window.kept = { frame: 0, over: null, card: null, sheet: null, opened: null, files: [], sounds: [], long: [] };
    const tick = () => { kept.frame += 1; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    for (const kind of ['createOscillator', 'createBufferSource']) {
        const real = BaseAudioContext.prototype[kind];
        // Each takes as long as on a slow phone, so a fast computer can't make them all in one frame unseen.
        BaseAudioContext.prototype[kind] = function () { kept.sounds.push(kept.frame); const from = performance.now(); while (performance.now() - from < 0.3); return real.call(this); };
    }
    for (const kind of ['toBlob', 'toDataURL']) {
        const real = HTMLCanvasElement.prototype[kind];
        HTMLCanvasElement.prototype[kind] = function (...given) { if (this.width * this.height > 90000) kept.files.push(kept.frame); return real.apply(this, given); };
    }
    new MutationObserver(() => {
        if (kept.over === null && document.querySelector('[data-kite]')?.dataset.kite === 'done') Object.assign(kept, { over: kept.frame, at: performance.now() });
        if (kept.card === null && document.querySelector('[data-flight-stars]')) kept.card = kept.frame;
        if (kept.sheet === null && document.querySelector('.fly-end')?.style.clipPath) kept.sheet = kept.frame;
        if (kept.opened === null && document.querySelector('[data-kite-end]')) kept.opened = kept.frame;
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-kite', 'data-kite-end', 'style'] });
    new PerformanceObserver((list) => list.getEntries().forEach((one) => kept.long.push([one.startTime, one.duration]))).observe({ type: 'longtask' });
})()"""


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": WATCHED})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    f.wait(CARD, timeout=20, what="the end card, open")
    f.js("new Promise((done) => setTimeout(done, 1500))")
    kept = f.js("JSON.parse(JSON.stringify(window.kept))")
    over = kept["over"]
    sounds = [frame for frame in kept["sounds"] if frame >= over]
    at_once = sum(frame == over for frame in sounds)
    late = [round(ms) for at, ms in kept["long"] if at + ms >= kept["at"]]
    print(f"  {f.name}: {at_once} of {len(sounds)} sounds with the last note, the card made {kept['card'] - over} frames after and there {kept['sheet'] - over} after; long tasks {late}")
    assert sounds and at_once < 0.7 * len(sounds), f"the win's sound is made all at once again: {at_once} of {len(sounds)}"
    assert kept["card"] > over, "the end card is made in the last note's own frame"
    assert kept["sheet"] > kept["card"], "the end card is made and laid out in one frame"
    early = [frame - over for frame in kept["files"] if over <= frame <= kept["opened"] + 30]
    assert not early, f"a picture is made a file while the end is drawn, {early} frames in"
    # Asked for, it's made at once: Share has their own sky, not only the song's painting.
    f.run("const { account } = await import('/js/stores/account.js'); account.config = { ...account.config, flightShares: true }; document.querySelector('[data-kite-share]').click();")
    f.wait(f"{SHARED}?.src.startsWith('blob:') && {SHARED}.complete", timeout=15, what="the flight's own picture on Share")


if __name__ == "__main__":
    run("kite_smooth", journey)
