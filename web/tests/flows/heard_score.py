"""A lesson step that only listens for a voice (`score: "heard"`, Your first song's part lessons), against the mock, in the
cool-down's place (an unscored lesson): nothing sung, it says so and the way on stays shut; sung nowhere near the note, "We
heard you.", the take to listen to, and no percent, stars or chart; then the way on, and the lesson's own last line."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
LESSON = {"id": "cool-down", "version": 1, "title": {"en": "Parts"}, "units": [{"id": "cool-down", "title": {"en": "Parts"}, "lessons": [{"id": "cool-down-1", "title": {"en": "The low part"}, "unscored": True, "endLine": {"en": "Two of four parts are you."}, "steps": [
    {"kind": "play", "text": {"en": "Sing the low part."}, "exercise": {"score": "heard", "turn": False, "tempo": 120, "keyRange": {"down": 0, "up": 0}, "with": [{"notes": [{"beat": 0, "length": 8, "step": 4}]}], "notes": [{"beat": 0, "length": 4, "step": 0}, {"beat": 4, "length": 4, "step": -5}]}}]}]}]}
SWAP = f"const real = window.fetch; window.fetch = (url, ...rest) => (String(url?.url ?? url).includes('/course/cooldown.json') ? Promise.resolve(new Response({json.dumps(json.dumps(LESSON))}, {{ headers: {{ 'Content-Type': 'application/json' }} }})) : real(url, ...rest));"
SING = "[...document.querySelectorAll('main button.group')].find((b) => !b.disabled && b.offsetParent)"
GO = "document.querySelector('[data-go-on]')"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": SWAP})
    f.go("/cooldown?api=mock&scenario=&as=member", "document.querySelector('main h1')")
    f.wait_text("Sing the low part.")
    f.mic_checked()
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    # Its key is fixed, so nothing asks about it; another part sounds under it, and nobody's asked about headphones.
    assert not f.js("!!document.querySelector('[data-key-control]')"), "the key asked about, where it can't move"
    f.run("['stackapella.headphones', 'stackapella.speaker'].forEach((k) => sessionStorage.removeItem(k)); localStorage.removeItem('stackapella.headphones.never')")
    # Nothing sung.
    f.run(f"{SING}.click()")
    f.js("new Promise((r) => setTimeout(r, 600))")
    assert not f.js("!!document.querySelector('[role=dialog]')"), "headphones asked about"
    f.wait(f"document.body.innerText.includes({json.dumps(t(f, 'course.notHeard'))})", timeout=30, what="not heard, said")
    assert f.js(f"{GO}.disabled"), "the way on, with nothing heard"
    # Sung a sixth away from the note: heard is all it asks.
    f.run(f"{SING}.click()")
    f.run(f"const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js'); engine.preview(renderPart([{{ beat: 0, length: 8, pitch: 62 }}], {{ bpm: 60, sampleRate: engine.sampleRate }}), engine.sampleRate);")
    f.wait("document.querySelector('[data-take-result][data-heard]')", timeout=30, what="We heard you")
    said = f.js("document.querySelector('[data-take-result]').innerText")
    assert t(f, "results.heardYou") in said, said
    assert "%" not in f.js("document.querySelector('main').innerText"), "a percent"
    assert not f.js("document.querySelector('[data-take-result] svg[role=img], [data-take-result] [data-ui=result-stats]')"), "a chart or figures"
    assert f.js("!!document.querySelector('[data-take-result] [data-disc=play]')"), "the take to listen to"
    f.no_sideways("We heard you")
    f.shot("heard")
    f.go_on()
    f.wait("document.querySelector('[data-unscored-end]')", what="the lesson's own end")
    f.wait_text("Two of four parts are you.")


if __name__ == "__main__":
    run("heard_score", journey)
