"""Nobody heard in a whole line (js/flight-unheard.js; round 2 of the strict look, 2026-12-27): the flight stands still as a pause does, once, and says so, with the mic's
name and a way to another. One tap goes on, from that line's start, and who only listens isn't asked again.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, lift_off  # noqa: E402
from kite_mic import MICS  # noqa: E402
from kite_pause import BEAT, HELD, SIGN  # noqa: E402
from kite_watch import FIND  # noqa: E402

CARD = "document.querySelector('[data-flight-paused]')"


def fits(f, what):
    out = f.js("(() => { const s = document.querySelector('.fly-sheet'), r = s.getBoundingClientRect(); return [s.scrollHeight - s.clientHeight, Math.round(r.top), Math.round(innerHeight - r.bottom), s.scrollWidth - s.clientWidth]; })()")
    print(f"  {f.size}: {what}: {out}")
    assert out[0] <= 1 and out[1] >= 0 and out[2] >= 0 and out[3] <= 1, f"{what}: whole on the screen: {out}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "window.asksUnheard = true;" + FAKE_MIC + ";" + MICS})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.js(FIND)
    lift_off(f)
    lines = f.js(f"(() => {{ const notes = JSON.parse({ROOT}.dataset.kiteNotes); return game.course().phrases.map(([a]) => notes.find(([beat]) => beat >= a - 0.01)[0]); }})()")
    f.wait(f"{HELD} === 'held' && {CARD}", timeout=40, what="held by itself, nobody heard in the first line")
    said = f.js(f"{CARD}.innerText")
    assert t(f, "kite.air.unheard") in said and t(f, "kite.air.unheardHow") in said and "Laptop Mic" in said and t(f, "kite.air.paused") not in said, said
    f.wait(f"document.activeElement === {SIGN}", timeout=5, what="going on has the focus")
    f.shot("unheard")
    for width, height in [(320, 568), (844, 390), (568, 320), (390, 844)] if f.size == "phone" else []:
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2, "mobile": True})
        for lang in ("es", "en"):
            f.run(f"await (await import('/js/i18n.js')).loadLanguage(['{lang}']); await new Promise((r) => setTimeout(r, 700));")
            f.shot(f"unheard-{width}-{lang}")
            fits(f, f"{width} {lang}")
            if width > height:  # on a side the mic's name has the room: it's what the sheet is about
                row = f.js("(() => { const rows = [...document.querySelectorAll('.fly-lines > .fly-line')], boxes = rows.map((r) => [...r.children].filter((c) => c.offsetWidth > 2).map((c) => c.getBoundingClientRect())); const name = rows[0].querySelector('[translate=no]'); return { cut: name.scrollWidth - name.clientWidth, apart: boxes.slice(1).map((b, i) => Math.round(Math.min(...b.map((r) => r.left)) - Math.max(...boxes[i].map((r) => r.right)))), past: Math.max(...boxes.at(-1).map((r) => r.right)) - document.querySelector('.fly-lines').getBoundingClientRect().right }; })()")
                assert row["cut"] <= 0 and min(row["apart"]) >= 8 and row["past"] <= 0.5, f"{width} {lang}: the mic's name, and what's beside it: {row}"
    f.no_sideways("nobody heard")

    # Another mic, over the flight that stands still; done, and it's still held, the other one named.
    f.run("document.querySelector('[data-flight-mic]').click()")
    f.wait("document.querySelectorAll('[data-kite-mic-pick]').length === 2", what="both mics")
    f.shot("which-mic")
    f.run("document.querySelector('[data-kite-mic-pick=mic-2]').click()")
    f.wait("document.querySelector('[data-kite-mic-pick][aria-checked=true]')?.dataset.kiteMicPick === 'mic-2'", what="the one picked is open")
    f.run("document.querySelector('[data-kite-mic-done]').click()")
    f.wait(f"{HELD} === 'held' && {CARD}?.innerText.includes('USB Studio Microphone')", what="still held, by the other mic's name")
    f.wait("window.fakeSinger.out.stream.getTracks().every((track) => track.readyState === 'ended')", what="its light out")

    # They only listen: one tap, that line from its start, and not asked again.
    counted = "((await import('/js/stores/learning.js')).learning.progress.counts?.parts ?? 0)"
    had = f.js(counted)
    f.run(f"{SIGN}.click()")
    f.wait(f"{HELD} === null && {BEAT} < {lines[0]}", timeout=20, what="counted in again, from the line's start")
    f.wait(f"{BEAT} > {lines[2]} + 1 || {HELD} === 'held'", timeout=60, what="two lines later")
    assert f.js(HELD) is None, "asked a second time"

    # A fan in the room: the recording isn't silent, so it's kept, but it's no part sung: nothing counted, no badge on the card that says nobody was heard.
    f.run("(() => { const { c, out } = window.fakeSinger; const air = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), s = air.getChannelData(0); for (let i = 0; i < s.length; i++) s[i] = (Math.random() - 0.5) * 0.02; const fan = Object.assign(c.createBufferSource(), { buffer: air, loop: true }); fan.connect(out); fan.start(); })()")
    f.wait("document.querySelector('[data-kite-end] [data-kite-unheard]')", timeout=90, what="the end card: nobody was heard")
    f.wait("(await import('/js/stores/session.js')).session.parts.some((p) => p.takeId)", timeout=20, what="its recording kept, with the fan in it")
    f.run("await new Promise((r) => setTimeout(r, 2500))")
    f.shot("fan")
    assert f.js(counted) == had and not f.js("document.querySelector('[data-kite-end]').innerText.includes('New badge')"), "no part is counted till they're heard"
    assert "USB Studio Microphone" in f.js("document.querySelector('[data-kite-unheard-mic]').innerText"), "the card names the mic"


if __name__ == "__main__":
    run("kite_unheard", journey)
