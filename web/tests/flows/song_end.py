"""Lesson 1 ends inside a song (experiment song1, arm b, previewed with ?x=song1-b): the promise says a song; the note
found (A3, a tone over loopback) is held again, and the first line of Michael, Row comes in round it, keyed so the
tenor's held C is their A3, the tune's words lit as they go; then "you were the tenor", day one's figure, and once more.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
AUDIO = "(await import('/js/audio.js'))"
TONE = f"const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js'); engine.preview(renderPart([{{ beat: 0, length: 4, pitch: 57 }}], {{ bpm: 60, sampleRate: engine.sampleRate }}), engine.sampleRate);"
SONG = "document.querySelector('[data-song-moment]')"


def t(f, key, values=None):
    import json
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    f.go("/?api=mock&scenario=&as=signedOut&x=song1-b", "document.querySelector('#app header')")
    f.wait_text(t(f, "course.start"))
    f.click_t("course.start")
    f.wait("location.pathname === '/learn/1-comfortable'", what="the first lesson")
    # Arm b promises a song, not a chord.
    f.wait_text(t(f, "chordMoment.song.promise"))
    assert t(f, "chordMoment.promise") not in f.js("document.body.innerText"), "the chord's promise in arm b"
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.go_on()
    f.wait("['listening', 'hearing', 'holding'].includes(document.querySelector('[data-listening]')?.dataset.phase)", what="listening")
    f.run(TONE.replace("length: 4", "length: 6"))
    f.wait("document.querySelector('[data-note]')?.textContent === 'A3'", timeout=20, what="the note found")
    f.click_t("course.finish")
    f.wait("document.querySelector('[data-note-result]')", what="the note result")
    # The song, not the chord, under the note: ready once Michael, Row has loaded, its first line's words shown dim.
    f.wait(f"{SONG}?.dataset.phase === 'ready'", what="the song ready")
    assert not f.js("!!document.querySelector('[data-live-chord]')"), "the chord shows in arm b"
    assert f.js(f"{SONG}.dataset.part") == "tenor", "A3 is nearer the tenor's held C"
    words = f.js("document.querySelector('[data-song-words]').innerText.replace(/\\s+/g, ' ').trim()")
    assert words.startswith("Mi-chael, row the boat a-shore,") and words.endswith("jah!"), f"the first line's words: {words!r}"
    assert t(f, "chordMoment.song.ask") in f.js(f"{SONG}.innerText"), "the ask"
    f.run(f"{SONG}.scrollIntoView({{ block: 'center' }})")
    f.shot("song-ask")
    f.run("document.querySelector('[data-song-moment-go]').click()")
    f.wait(f"{SONG}?.dataset.phase === 'listening'", what="listening for the held note")
    f.run(TONE)
    f.wait(f"{SONG}?.dataset.phase === 'sounding'", timeout=15, what="the song coming in round the held note")
    # The words light as the tune goes, on the audio clock.
    f.wait("document.querySelectorAll('[data-song-words] [data-lit]').length >= 4", timeout=8, what="the words lit as they're sung")
    f.run(f"{SONG}.scrollIntoView({{ block: 'center' }})")
    f.shot("song-sounding")
    f.wait(f"{SONG}?.dataset.phase === 'heard'", timeout=17, what="the line sung through (about 10 s)")
    assert f.js("document.querySelector('[data-chord-line]').textContent.trim()") == t(f, "chordMoment.song.lineTenor"), "you were the tenor"
    assert f.js("JSON.parse(localStorage.getItem('stackapella.funnel')).firsts.f_chord") is True, "lesson 1's harmony moment isn't counted"
    figure = f.js("document.querySelector('[data-chord-figure]')?.textContent.trim() ?? ''")
    assert figure.startswith(t(f, "chordMoment.song.figure", {"seconds": "~"}).split("~")[0]), f"day one's figure: {figure!r}"
    f.run(f"{SONG}.scrollIntoView({{ block: 'center' }})")
    f.shot("song-heard")
    # Once more, by itself.
    f.run("document.querySelector('[data-chord-once-more]').click()")
    f.wait(f"{SONG}?.dataset.phase === 'listening'", what="listening again")
    f.run(TONE)
    f.wait(f"{SONG}?.dataset.phase === 'sounding'", timeout=15, what="the song again")
    f.wait(f"{SONG}?.dataset.phase === 'heard'", timeout=17, what="the second time heard")
    assert not f.js("!!document.querySelector('[data-chord-once-more]')"), "once more offered a third time"


if __name__ == "__main__":
    run("song_end", journey)
