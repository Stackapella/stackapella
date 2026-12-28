"""The end of a flight is drawn without a stop (docs/kite-game-plan.md, "Performance"; Hillel, 2026-12-25: "a little bit choppy at the end"). What held it up is
each kept out of the frames everybody looks at: the win's bells made a few with each frame, the card made and laid out in frames of their own after the last note's
and once the recording is put together, though before it's first seen (so the count still starts on its sound), and no picture made a file (which waits for the graphics card) until the end has come to rest or Share asks. Told by what happens in which frame, not by the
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
    const kept = window.kept = { frame: 0, over: null, saved: null, card: null, sheet: null, unseen: null, seen: null, counted: null, opened: null, files: [], sounds: [], long: [], copies: [], off: null };
    const tick = () => { kept.frame += 1; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    for (const kind of ['createOscillator', 'createBufferSource']) {
        const real = BaseAudioContext.prototype[kind];
        // Each takes as long as on a slow phone, so a fast computer can't make them all in one frame unseen.
        BaseAudioContext.prototype[kind] = function () { kept.context = () => this.currentTime; kept.sounds.push(kept.frame); const from = performance.now(); while (performance.now() - from < 0.3); return real.call(this); };
    }
    const copy = AudioBuffer.prototype.copyToChannel;
    AudioBuffer.prototype.copyToChannel = function (samples, ...at) { if (samples.length > 5 * this.sampleRate) kept.copies.push(kept.frame); return copy.call(this, samples, ...at); };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...given) { if (kept.over !== null) kept.saved ??= kept.frame; return put.apply(this, given); };
    // What the sheet shows as each frame is drawn: when it's first seen, and when its number is all of them.
    const looks = () => {
        const sheet = kept.sheet !== null && kept.counted === null && document.querySelector('.fly-end');
        if (sheet) {
            if (kept.seen === null && Number(sheet.parentElement.style.opacity) > 0) kept.seen = kept.frame;
            if (kept.seen !== null && sheet.querySelector('[data-tally]').textContent === document.querySelector('[data-kite]').dataset.kiteThrough) Object.assign(kept, { counted: kept.frame, countedAt: kept.context() });
        }
        requestAnimationFrame(looks);
    };
    requestAnimationFrame(looks);
    for (const kind of ['toBlob', 'toDataURL']) {
        const real = HTMLCanvasElement.prototype[kind];
        HTMLCanvasElement.prototype[kind] = function (...given) { if (this.width * this.height > 90000) kept.files.push(kept.frame); return real.apply(this, given); };
    }
    new MutationObserver(() => {
        if (kept.off === null && document.querySelector('[data-kite]')?.dataset.kite === 'flying') kept.off = kept.frame;
        if (kept.over === null && document.querySelector('[data-kite]')?.dataset.kite === 'done') Object.assign(kept, { over: kept.frame, at: performance.now(), overAt: kept.context() });
        if (kept.card === null && document.querySelector('[data-flight-stars]')) Object.assign(kept, { card: kept.frame, waited: performance.now() - kept.at });
        if (kept.sheet === null && document.querySelector('.fly-end')?.style.clipPath) Object.assign(kept, { sheet: kept.frame, unseen: Number(document.querySelector('.fly-end').parentElement.style.opacity) === 0 });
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
    # The start: what plays under them is in the engine before the flight sets off, never copied with its first frame (readyAhead).
    copies, off = f.js("[window.kept.copies, window.kept.off]")
    print(f"  {f.name}: {len(copies)} long sounds copied, the last {off - max(copies)} frames before the flight's first")
    assert copies and not [frame for frame in copies if abs(frame - off) <= 1], f"long sounds copied with the flight's first frame: {copies}, and it set off at {off}"
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    f.wait(CARD, timeout=20, what="the end card, open")
    f.js("new Promise((done) => setTimeout(done, 1500))")
    kept = f.js("JSON.parse(JSON.stringify(window.kept))")
    over = kept["over"]
    sounds = [frame for frame in kept["sounds"] if frame >= over]
    at_once = sum(frame == over for frame in sounds)
    late = [round(ms) for at, ms in kept["long"] if at + ms >= kept["at"]]
    last = f.js("(async () => { const { opensAt } = await import('/js/flight-victory.js'); const n = Number(document.querySelector('[data-kite]').dataset.kiteThrough); return opensAt(n - 1, n); })()")
    behind = round(1000 * (kept["countedAt"] - kept["overAt"] - 0.02 - last))  # the number against the last ring's own note, by the audio clock
    print(f"  {f.name}: the recording kept {kept['saved'] - over} frames after the last note, the card made after {round(kept['waited'])} ms, its sheet seen {kept['seen'] - over} frames after, the count done {behind} ms from its sound")
    print(f"  {f.name}: {at_once} of {len(sounds)} sounds with the last note, the card made {kept['card'] - over} frames after and there {kept['sheet'] - over} after; long tasks {late}")
    assert sounds and at_once < 0.7 * len(sounds), f"the win's sound is made all at once again: {at_once} of {len(sounds)}"
    assert kept["card"] > over, "the end card is made in the last note's own frame"
    assert kept["sheet"] > kept["card"], "the end card is made and laid out in one frame"
    assert kept["card"] > kept["saved"] or kept["waited"] >= 290, f"the end card is made while the recording is put together, {round(kept['waited'])} ms after the last note"
    assert kept["unseen"] and kept["seen"] > kept["sheet"], "the end card is laid out after it's due to be seen: the count starts late"
    early = [frame - over for frame in kept["files"] if over <= frame <= kept["opened"] + 30]
    assert not early, f"a picture is made a file while the end is drawn, {early} frames in"
    # Asked for, it's made at once: Share has their own sky, not only the song's painting.
    f.run("const { account } = await import('/js/stores/account.js'); account.config = { ...account.config, flightShares: true }; document.querySelector('[data-kite-share]').click();")
    f.wait(f"{SHARED}?.src.startsWith('blob:') && {SHARED}.complete", timeout=15, what="the flight's own picture on Share")


if __name__ == "__main__":
    run("kite_smooth", journey)
