"""The singing path with a screen reader (the accessibility statement's untested path; the
coordinator's ARIA pass): lesson 1's note finder says its state calmly (a phase once it has held,
not every flicker of a wavering voice) and the note found as one line; lesson 2's turns say Listen,
Your turn, Scoring and the result in one polite line, and after each go the focus is on the result's
heading (on the button again when nothing was heard).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from turns import sung  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
AUDIO = "(await import('/js/audio.js'))"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    # Signed in: from lesson 2 a guest is asked for a free account (Hillel, 2026-11-06: "after lesson 1 of any course").
    f.go("/?api=mock&as=member", "document.querySelector('#app header')")
    f.wait_text(t(f, "course.start"))
    f.click_t("course.start")
    f.wait("location.pathname === '/learn/1-comfortable'", what="the first lesson")
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.go_on()
    # The note finder: its spoken line is the phase, once it holds (never empty for long, never every flicker).
    spoken = "document.querySelector('[data-listening] p.sr-only[aria-live=polite]')?.textContent.trim() ?? ''"
    f.wait(f"{spoken} === {json.dumps(t(f, 'listening.listening'))}", what="Listening, said")
    f.run(f"""window.__spoken = []; const line = document.querySelector('[data-listening] p.sr-only[aria-live=polite]');
        new MutationObserver(() => window.__spoken.push(line.textContent.trim())).observe(line, {{ childList: true, characterData: true, subtree: true }});""")
    f.run(f"const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js'); engine.preview(renderPart([{{ beat: 0, length: 6, pitch: 57 }}], {{ bpm: 60, sampleRate: engine.sampleRate }}), engine.sampleRate);")
    f.wait("document.querySelector('[data-note]')?.textContent === 'A3'", timeout=20, what="the note found")
    said = f.js("window.__spoken")
    assert len(said) <= 4, f"the note finder said too much: {said}"
    # Found: said once in the same polite line, the note and what it suits (the words carry it: before
    # it's found the screen shows no letters, and nothing spoken names one either).
    f.wait(f"{spoken}.startsWith({json.dumps(t(f, 'capture.found') + ': A3.')})", timeout=5, what="the note found, said as one line")
    early = [line for line in f.js("window.__spoken") if "A3" in line and not line.startswith(t(f, "capture.found"))]
    assert not early, f"a note named before it was found: {early}"

    # Lesson 2.
    f.click_t("course.finish")
    f.wait("document.querySelector('[data-note-result]')", what="the note result")
    f.click_t("course.next")
    f.wait("location.pathname === '/learn/1-match'", what="the next lesson")
    # Lesson 2 opens by singing (Hillel, 2026-12-10): the note waits until it's found, and that's said.
    f.click_t("course.tap.try")
    # Headphones are asked once a visit, and not on every path: answered when asked.
    f.wait(f"document.body.innerText.includes({json.dumps(t(f, 'headphones.title'))}) || document.querySelector('[data-wait-done]')", timeout=30, what="the headphones question or the note found")
    if t(f, "headphones.title") in f.js("document.body.innerText"):
        f.click_t("headphones.on")
    f.wait("document.querySelector('[data-wait-done][role=status]')", timeout=30, what="the note found, said")
    f.click_t("course.continue")

    # Then three notes, heard and sung in turns, by the keyboard alone. One polite line says each part of it and then the
    # result; then the result's heading takes the focus, so nobody is dropped at the top of the page (the button rests
    # while a go is scored, and a resting button can't hold it).
    line = "document.querySelector('[data-lane-status][aria-live=polite]')"
    go = "document.querySelector('[data-turn-go]')"
    stage = "document.querySelector('[data-turns]')?.dataset.turns"
    f.wait(f"{stage} === 'idle' && {line} && {go}", what="the notes to hear, in turns")
    f.run(f"""window.__lane = []; new MutationObserver(() => window.__lane.push({line}.textContent.trim())).observe({line}, {{ childList: true, characterData: true, subtree: true }});
        {go}.focus();""")
    f.press("Enter")
    f.wait(f"{stage} === 'ready'", timeout=30, what="heard, and waiting for them")
    f.press("Enter")
    f.wait(f"{AUDIO}.engine.playing?.recording", timeout=30, what="recording the turn")
    sung(f, [57, 59, 54])
    f.wait(f"{stage} === 'done' && !{go}.disabled", timeout=60, what="the turn scored")
    result = t(f, "course.turns.all", {"count": 3})
    f.wait(f"{line}.textContent.trim() === {json.dumps(result)}", timeout=5, what="the result, in the polite line")
    said = [words for words in f.js("window.__lane") if words]
    expected = [t(f, key) for key in ("course.phase.listen", "course.turns.ready", "course.phase.turn", "course.scoring")] + [result]
    assert [w for i, w in enumerate(said) if i == 0 or w != said[i - 1]] == expected, f"the polite line said {said}, not {expected}"
    heading = "document.activeElement?.matches('[data-result-heading]')"
    f.wait(heading, timeout=5, what="the first go's result, focused")

    # A second go by the keyboard ends the same way: its result is said and focused too.
    f.run(f"window.__lane.length = 0; {go}.focus();")
    f.press("Enter")
    f.wait(f"{AUDIO}.engine.playing?.recording", timeout=30, what="recording the second go")
    assert f.js(f"document.activeElement === {go}"), "the button lost the focus while the second go was sung"
    sung(f, [57, 59, 54])
    f.wait(f"{stage} === 'done' && !{go}.disabled", timeout=60, what="the second go scored")
    f.wait(f"window.__lane.at(-1) === {json.dumps(result)}", timeout=5, what="the second result, in the polite line")
    at = "document.activeElement?.outerHTML.slice(0, 120)"
    try:
        f.wait(heading, timeout=5, what="the second go's result, focused")
    except Exception as error:
        raise AssertionError(f"after a second go the focus is on {f.js(at)}") from error
    f.shot("result")

    # A go nobody sings has no result to go to: the focus is back on the button, to go again.
    f.run(f"{go}.focus();")
    f.press("Enter")
    f.wait(f"{AUDIO}.engine.playing?.recording", timeout=30, what="recording the quiet go")
    f.wait(f"{stage} === 'done' && !{go}.disabled && document.querySelector('[data-turn-unheard][role=status]')", timeout=60, what="nothing heard, said")
    f.wait(f"document.activeElement === {go}", timeout=5, what="the button focused, to go again")


if __name__ == "__main__":
    run("singing_a11y", journey)
