"""Hold the notes (behind guided_capture; Hillel, 2026-11-28), against the mock with own_choir on and no voice saved:
- Step 1 offers two equal ways: Sing Amazing Grace (the recommended tune) or Hold the notes, with one Start, and the
  other tunes one quiet link away.
- With no range kept, Hold the notes opens the range check first.
- With a range, six notes from its middle: a note that can't be used is asked for again, plainly. All six held: Hear
  them, Hold the notes again, and Make my choir, which sends one 21 s clip (voice-capture-guided) with the six notes.
- Counted by way and step. In Spanish the ways say so. Switched off, step 1 is the tune cards as before.
The flow can't sing: each note's take is a tone at the note (guidedIO.take swapped in), the first one silent.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402

PAGE = "/t/amazing-grace/choir?api=mock&scenario=&as=member"
# A clean start: the terms agreed, no voice and no songs yet (the example's own failed song would lead the page).
CLEAN = """const shown = (await (await fetch('/contract/examples/ownChoir.show.200.json')).json()).data;
sessionStorage.setItem('stackapella.mockChoir', JSON.stringify({ ...shown, voice: null, requests: [] }));"""
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
# Each take: a voice at the note from 0.5 s, for the 6 s listened; the very first one silent (a note to ask for again).
TAKES = """const { guidedIO } = await import('/js/components/guided-notes.js'); window.guidedTakes = 0;
guidedIO.take = async (note, cue) => { window.guidedTakes += 1; const rate = 48000; const samples = new Float32Array(rate * 6);
    if (window.guidedTakes > 1) { const hz = 440 * 2 ** ((note - 69) / 12); for (let i = rate / 2; i < samples.length - rate; i++) samples[i] = 0.3 * Math.sin((2 * Math.PI * hz * i) / rate); }
    cue(1.0, false); await new Promise((r) => requestAnimationFrame(r)); return { samples, sampleRate: rate }; };"""


def keep_range(f, low, high):
    value = json.dumps({"low": low, "high": high}) if low else "null"
    f.run(f"""const db = await import('/js/db.js'); const {{ emptyProgress }} = await import('/js/course.js');
        const kept = (await db.get('learning', 'progress')) ?? emptyProgress();
        await db.put('learning', {{ ...kept, range: {value} }}, 'progress');""")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    f.run("sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.setItem('stackapella.mockGuided', '1'); sessionStorage.removeItem('stackapella.mockChoirState');")
    f.run(CLEAN)

    # No range kept: Hold the notes opens the range check first.
    keep_range(f, None, None)
    f.go(PAGE, "document.querySelector('[data-capture-ways]')")
    ways = f.js("[...document.querySelectorAll('[data-capture-way]')].map((b) => b.dataset.captureWay + ':' + b.getAttribute('aria-checked'))")
    assert ways == ["song:true", "notes:false"], ways
    f.wait("document.querySelector('[data-capture-way=song]').textContent.includes(" + json.dumps(t(f, "ownChoir.guided.song", {"song": "Amazing Grace"})) + ")", what="the recommended song named")
    assert all(f.js(f"document.querySelector('[data-capture-way={w}]').getBoundingClientRect().height") >= 44 for w in ("song", "notes")), "the ways under 44 px"
    assert not f.js("!!document.querySelector('[data-clip-song]')"), "the other tunes before Or pick another song"
    f.run("document.querySelector('[data-capture-other]').click()")
    f.wait("document.querySelector('[data-clip-song]')", what="the other tunes, one link away")
    f.run("document.querySelector('[data-capture-other]').click()")
    f.no_sideways("the two ways")
    f.shot("ways")
    f.run("document.querySelector('[data-capture-way=notes]').click()")
    f.wait("document.querySelector('[data-capture-range-first]')", what="the range first, said")
    f.run("document.querySelector('[data-choir-start]').click()")
    f.wait("document.querySelector('[data-range]')", what="the range check")
    f.shot("range-first")
    f.press("Escape")
    f.wait("!document.querySelector('[data-range]')", what="the range check closed")

    # With a range: six notes from its middle, one asked for again, then all six.
    keep_range(f, 53, 74)
    f.go(PAGE, "document.querySelector('[data-capture-ways]')")
    f.run("document.querySelector('[data-capture-way=notes]').click()")
    f.run(TAKES)
    f.run("document.querySelector('[data-choir-start]').click()")
    f.wait("document.querySelector('[data-guided-start]')", what="Hold the notes, ready")
    assert f.js("document.querySelectorAll('[data-guided-dot]').length") == 6, "six notes"
    f.shot("notes-ready")
    # Another recording takes the mic mid-note (engine.startCapture rejects with code 'replaced', Sentry JAVASCRIPT-Z,
    # 2026-12-19): the notes stop quietly, Start comes back, and nothing reaches the page as an uncaught error.
    f.run("""const { guidedIO } = await import('/js/components/guided-notes.js'); const kept = guidedIO.take; window.guidedReplaced = false;
        guidedIO.take = async () => { guidedIO.take = kept; window.guidedReplaced = true; throw Object.assign(new Error('Replaced by a new recording'), { code: 'replaced' }); };""")
    f.run("document.querySelector('[data-guided-start]').click()")
    f.wait("window.guidedReplaced && document.querySelector('[data-guided-start]')", what="Start again, after another recording took the mic")
    assert f.js("window.guidedTakes") == 0, "no note taken by the replaced run"
    f.run("document.querySelector('[data-guided-start]').click()")
    f.wait("document.querySelector('[data-guided-done]')", timeout=30, what="all six held")
    assert f.js("window.guidedTakes") == 7, f"the silent note asked for again: {f.js('window.guidedTakes')} takes"
    assert f.js("document.querySelectorAll('[data-guided-dot=done]').length") == 6
    f.shot("notes-done")
    f.run("document.querySelector('[data-guided-hear]').click()")
    f.run("globalThis.mockChoirClip = null; document.querySelector('[data-guided-send]').click()")
    f.wait("globalThis.mockChoirClip", timeout=30, what="the held notes sent")
    clip = f.js("globalThis.mockChoirClip")
    notes = clip["guided"]["notes"]
    assert clip["clipTemplateId"] == "voice-capture-guided" and clip["guided"]["version"] == 1 and len(notes) == 6, clip
    assert all(1 <= b - a <= 12 for a, b in zip(notes, notes[1:])) and 55 <= notes[0] and notes[-1] <= 72, f"six rising notes from the range's middle: {notes}"
    assert abs(clip["frames"] / clip["sampleRate"] - 21.0) < 0.05 and clip["offsetFrames"] == 0 and "clipTranspose" not in clip, clip
    f.wait("!document.querySelector('[data-guided]')", timeout=30, what="sent: the routine gives way to the song on its way")
    kinds = f.js(SENT)
    for kind in ("cap_choice:notes", "cap_guided_started", "cap_part1_done", "cap_sent"):
        assert kind in kinds, (kind, kinds)

    # In Spanish, the two ways (the song just sent cleared, so step 1 shows again).
    f.run(CLEAN)
    f.go(PAGE + "&lang=es", "document.querySelector('[data-capture-ways]')")
    f.wait("document.querySelector('[data-capture-way=notes]').textContent.includes('Mantener las notas')", what="the ways in Spanish")
    f.shot("ways-es")

    # Switched off: the tune cards as before.
    f.run("sessionStorage.removeItem('stackapella.mockGuided')")
    f.go(PAGE + "&lang=en", "document.querySelector('[data-clip-song]')")
    assert not f.js("!!document.querySelector('[data-capture-ways]')"), "the ways with the switch off"


if __name__ == "__main__":
    run("own_choir_guided", journey)
