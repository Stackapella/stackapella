"""The short video of a flight (docs/fly-replay-plan.md, "The short one, ready to send"; js/flight-film.js, `shortOf`): the last line, the rings going up, the landing and our card. It makes
itself once Share is open, holds no button while it does, and is there to send with one tap; the whole song stands under it. The file is looked at: how long it is and how large, that
it's heard from the start, that its picture goes with its sound, and that it ends on a whole picture. On a device that made two badly it isn't offered, and the panel is the whole song's.
FLOW_SLOW=4 slows the page's own thread so many times while it's made (for measuring); FLOW_MARKS=1 puts a tick in the sound and a light in the picture at every second of its clock, and says how far apart they are.
"""
import array
import base64
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import SHOTS, run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, SING, WHOLE_ONLY, lift_off  # noqa: E402
from kite_guest import OPEN  # noqa: E402
from kite_guest_video import FILMING, HERE, SAVE, SHEET, VIDEO, share  # noqa: E402
from kite_saved import END  # noqa: E402
from share_looks import paper_sheet, words_fit  # noqa: E402

SHORT = "document.querySelector('[data-short-video]')"
MAKING = "document.querySelector('[data-short-making]')"
FILE = f"{SHORT}?.querySelector('a[download$=\".mp4\"]')"
WHOLE = "document.querySelector('[data-save-whole]')"
SLOW = float(os.environ.get("FLOW_SLOW", 1))
MARKS = bool(os.environ.get("FLOW_MARKS"))
# When each step of it was, by the page's clock.
WATCH = """window.steps = {};
    new MutationObserver(() => { if (!window.steps.ready && document.querySelector('[data-short-video] video')) window.steps.ready = performance.now(); }).observe(document, { subtree: true, childList: true });
    const start = MediaRecorder.prototype.start; MediaRecorder.prototype.start = function (every) { if (every === 1000) window.steps.recording ??= performance.now(); return start.call(this, every); };"""
# A tick each whole second of the film's own audio clock, and a white square in the picture for the first tenth of it, laid as our name is, the last of every picture.
MARK = """const make = AudioContext.prototype.createMediaStreamDestination; const capture = HTMLCanvasElement.prototype.captureStream; let ctx = null;
    AudioContext.prototype.createMediaStreamDestination = function () { const out = make.call(this); ctx = this; for (let s = Math.ceil(this.currentTime) + 1; s < this.currentTime + 60; s++) { const o = new OscillatorNode(this, { frequency: 7000 }); const g = new GainNode(this, { gain: 0.5 }); o.connect(g).connect(out); o.start(s); o.stop(s + 0.02); } return out; };
    HTMLCanvasElement.prototype.captureStream = function (rate) { const g = this.getContext('2d'); const write = g.fillText; g.fillText = function (...what) { write.apply(this, what); this.fillStyle = ctx.currentTime % 1 < 0.1 ? '#fff' : '#000'; this.fillRect(900, 1700, 160, 160); }; return capture.call(this, rate); };"""


def ff(*args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", *args], capture_output=True, check=False)


def loud(path, start, seconds):
    """How loud the file is from `start` on, dB."""
    said = ff("-ss", str(start), "-t", str(seconds), "-i", str(path), "-af", "volumedetect", "-vn", "-f", "null", "-").stderr.decode()
    return float(re.search(r"mean_volume: (-?[\d.]+|-inf)", said).group(1))


def apart(path):
    """How far the picture's lights are behind the ticks of the same seconds, ms, one by one."""
    raw = ff("-i", str(path), "-vf", "crop=100:100:930:1730,scale=2:2,format=gray,showinfo", "-f", "null", "-").stderr.decode()
    lit = [(float(at), float(mean)) for at, mean in re.findall(r"pts_time:([\d.]+).*?mean:\[(\d+)", raw)]
    seen = [b[0] for a, b in zip(lit, lit[1:]) if a[1] < 120 <= b[1]]
    wave = array.array("h", ff("-i", str(path), "-vn", "-ac", "1", "-ar", "48000", "-af", "highpass=f=6500,highpass=f=6500", "-f", "s16le", "-").stdout)
    heard, last = [], -1.0
    for i in range(0, len(wave), 48):
        if max(map(abs, wave[i:i + 48]), default=0) > 2500:
            if i / 48000 - last > 0.5:
                heard.append(i / 48000)
            last = i / 48000
    return [round(1000 * (min(seen, key=lambda s: abs(s - tick)) - tick)) for tick in heard if seen]


def looked_at(f):
    """The file itself, on this computer's own disk."""
    data = f.js(f"(async () => {{ const blob = await (await fetch({FILE}.href)).blob(); return await new Promise((ok) => {{ const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); }}); }})()")
    path = Path(SHOTS) / f"kite_short-{f.size}-{'marks' if MARKS else 'film'}{'-slow' if SLOW > 1 else ''}.mp4"
    path.write_bytes(base64.b64decode(data))
    said = ff("-i", str(path), "-map", "0:v", "-f", "null", "-").stderr.decode()
    minutes, seconds = re.search(r"Duration: 00:(\d\d):([\d.]+)", said).groups()
    assert "1080x1920" in said, said[-600:]
    return path, 60 * int(minutes) + float(seconds), int(re.findall(r"frame=\s*(\d+)", said)[-1])


def flown(f, who='signedOut'):
    """Amazing Grace sung to its end, its take kept."""
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go(f"/?api=mock&scenario=&as={who}", "document.querySelector('#app header')")
    f.run(OPEN + "localStorage.removeItem('stackapella.flightVideoHere'); localStorage.removeItem('stackapella.flightShort')")
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": SHEET + WATCH + (MARK if MARKS else "")})
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    f.wait(f"{END} && document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=30, what="the take kept")


def journey(f):
    flown(f)
    # It begins by itself, and holds nothing: every button can be pressed, and the sheet closed.
    if SLOW > 1:
        f.chrome.send("Emulation.setCPUThrottlingRate", {"rate": SLOW})
    f.run("window.steps.asked = performance.now(); globalThis.mockBodies = []")
    share(f, "after a flight")
    f.run(f"{VIDEO}.click()")
    f.wait(f"{MAKING} && {WHOLE} && document.querySelector('[data-film-free]')", what="the short one on its way, the first free, the whole song under it")
    assert not f.js("!!document.querySelector('[role=dialog] :is(button, a)[disabled]')") and not f.js(f"!!{SAVE}"), "a button held while it makes itself"
    f.no_sideways("the short video on its way")
    if SLOW == 1:
        paper_sheet(f, "the short video on its way")
        words_fit(f, "the short video on its way")
        f.shot("making")
    began = time.time()
    while not f.js(f"!!{FILE}"):
        assert time.time() - began < 120, f"the short video never came: {f.js('window.steps')}"
        if not f.js(f"!!{SHORT}"):
            print(f"  {f.size}, slowed {SLOW:g}: not offered here {f.js('window.steps')} {f.js('localStorage.getItem(' + chr(39) + 'stackapella.flightShort' + chr(39) + ')')}")
            assert SLOW > 1 and f.js(f"!!{SAVE}"), "not offered on a computer as quick as this one"
            return
        time.sleep(0.25)
    steps = f.js("window.steps")
    path, lasts, frames = looked_at(f)
    made = (steps["ready"] - steps["asked"]) / 1000
    size = path.stat().st_size / 1e6
    print(f"  {f.size}, slowed {SLOW:g}: {lasts:.1f} s, {size:.1f} MB, {frames} pictures ({frames / lasts:.1f} a second); made in {made:.1f} s from Share, {(steps['recording'] - steps['asked']) / 1000:.1f} of them before it began")
    if MARKS:
        off = apart(path)
        print(f"  {f.size}: the picture after the sound, ms, second by second: {off}")
        assert len(off) >= 8 and -80 <= sorted(off)[len(off) // 2] <= 80, off
        return
    assert 12 <= lasts <= 21.5 and 3 < size <= 15, (lasts, size)  # some chat apps refuse one over 16 MB
    if SLOW > 1:
        return
    # Heard from the start, and to the end; the last pictures are one: our card, at rest.
    first, middle, end = loud(path, 0.15, 0.35), loud(path, 2, 3), loud(path, lasts - 1.6, 0.6)
    print(f"  {f.size}: {first} dB as it begins, {middle} in the line, {end} at the end")
    for name, at in (("first", 0.1), ("line", 3), ("rings", lasts - 7.5), ("great", lasts - 3.6), ("wash", lasts - 2.4), ("down", lasts - 1.5), ("last", lasts - 0.12)):
        ff("-y", "-ss", f"{at:.2f}", "-i", str(path), "-frames:v", "1", "-vf", "scale=540:-1", str(Path(SHOTS) / f"kite_short-{f.size}-film-{name}.png"))
    assert first > middle - 25 and end > middle - 35, "a silent start or end"
    same = ff("-ss", f"{lasts - 0.5:.2f}", "-i", str(path), "-vf", "crop=1000:300:40:610,tblend=all_mode=difference,format=gray,blackframe=amount=0:threshold=40", "-an", "-f", "null", "-").stderr.decode()
    still = [int(n) for n in re.findall(r"pblack:(\d+)", same)][1:]
    assert still and min(still) >= 97, f"the last pictures aren't at rest: {still}"

    # Nothing was asked of the server for it; one tap sends it, and that's when the free one is theirs.
    sent = f.js("globalThis.mockBodies.map((one) => one.operation)")
    assert not [name for name in sent if not name.startswith("usage") and name != "live.beat"], f"sent for a short video: {sent}"
    assert f.js(HERE) is None, "made isn't saved"
    f.no_sideways("the short video, ready")
    paper_sheet(f, "the short video, ready")
    words_fit(f, "the short video, ready")
    f.shot("ready")
    label = json.dumps(t(f, "share.video.share"))
    if f.size == "phone":
        f.run(f"[...{SHORT}.querySelectorAll('button')].find((b) => b.textContent.trim() === {label}).click()")
        f.wait("window.handed.length === 1", what="the phone's own sheet")
        assert f.js("window.handed[0][1]") == path.stat().st_size, "the file itself"
    else:
        f.run(f"const a = {FILE}; a.addEventListener('click', (e) => e.preventDefault(), {{ once: true }}); a.click()")
    f.wait(f"{HERE}?.take", what="the free one, saved")

    # Closed and opened again, it's there at once; and the whole song is still there to make.
    f.press("Escape")
    f.wait(f"{END} && !document.querySelector('[data-share-film]')", timeout=20, what="the end card")
    share(f, "again")
    f.run(f"{VIDEO}.click()")
    f.wait(FILE, timeout=3, what="the short one, kept")
    f.run(f"{WHOLE}.click()")
    f.wait(FILMING, timeout=10, what="the whole song's being made")
    f.run("document.querySelector('[data-flight-film-stop]').click()")
    f.wait(f"{FILE} && {WHOLE}", what="stopped, and the short one still there")

    # Where two in a row came out badly it isn't offered that day: the whole song, as it always was.
    f.press("Escape")
    f.wait(f"{END} && !document.querySelector('[data-share-film]')", timeout=20, what="the end card once more")
    f.run(WHOLE_ONLY)
    share(f, "on a slow device")
    f.run(f"{VIDEO}.click()")
    f.wait(f"{SAVE} && !{SHORT} && !{WHOLE}", what="the whole song alone")


if __name__ == "__main__":
    run("kite_short", journey)
