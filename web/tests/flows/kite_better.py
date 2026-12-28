"""The one thing to do better in Fly the Song (js/flight-advice.js; docs/fly-easy-plan.md): with the high notes sung low and the rest right, the line offered again says to lift
them, whole on the card at 320 px in both languages.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT  # noqa: E402
from kite_first import NEXT, lift_off, sing  # noqa: E402
from kite_saved import END  # noqa: E402


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("await (await import('/js/db.js')).keys('projects')")
    f.run("localStorage.removeItem('stackapella.flight'); sessionStorage.setItem('stackapella.mockFlySong', '1')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77&waits=0", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    # The highest three in ten of the notes, three half steps low.
    high = f"JSON.parse({ROOT}.dataset.kiteNotes)"
    sing(f, f"((notes) => {{ const top = notes.map((n) => n[2]).sort((a, b) => a - b)[Math.floor(notes.length * 0.7)]; return (beat) => (notes.find((n) => n[0] === beat)[2] >= top ? -3 : 0); }})({high})")
    f.wait(f"{PHASE} === 'done'", timeout=120, what="the end")
    f.wait(f"{END} && document.querySelector('[data-kite-end] [data-kite-fly-line]:not(:disabled)')", timeout=40, what="the end card, with a line to fly again")
    rows = f.js(NEXT)
    assert len(rows) == 1 and rows[0][0] == t(f, "kite.next.lineHigh") and rows[0][1] and rows[0][2] == t(f, "kite.next.lineGo"), f"what to do better, over the line's words: {rows}"
    if f.size == "phone":
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 320, "height": 568, "deviceScaleFactor": 2, "mobile": True})
    for lang in ("es", "en"):
        f.run(f"await (await import('/js/i18n.js')).loadLanguage(['{lang}']); await new Promise((r) => setTimeout(r, 900));")
        name = f.js(NEXT)[0][0]
        assert name == t(f, "kite.next.lineHigh"), f"{lang}: {name}"
        cut = f.js("[...document.querySelectorAll('[data-kite-end] [data-fly-next] *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').map((e) => e.className)")
        assert not cut, f"{lang}, cut short: {cut}"
        f.no_sideways(f"the card, {lang}")
        f.shot(f"better-{lang}")


if __name__ == "__main__":
    run("kite_better", journey)
