"""Your first song's day 1, inside lesson 1 (docs/first-song-plan.md), previewed with ?yoursong=1: the note found, the first line of
Amazing Grace comes in around it with nothing to tap, its words lit; at its end their part is made from the note they held, and
lesson 1 ends by itself on "You're 1 of 4 parts". A guest's one primary keeps it (the wall); signed in, it's the next lesson.
Hear yourself in it plays and stops. Stopped early, their part is still kept. Sing my note again opens the held note's own
lesson: sung, it replaces the made part. A note that can't make a part ends on Sing your note, the same lesson. Off, lesson
1 is as it was.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
# The lesson view, found in the page.
VIEW = """(() => { const find = (v) => { const p = v?.component?.proxy; if (p?.firstSong?.heldPart) return p;
    for (const c of [v?.component?.subTree, ...(Array.isArray(v?.children) ? v.children : [])]) { const got = c && find(c); if (got) return got; } };
    return find(document.querySelector('#app').__vue_app__._container._vnode); })()"""
SING = "[...document.querySelectorAll('main button.group')].find((b) => !b.disabled && b.offsetParent)"
TAKE = "JSON.parse(JSON.stringify((await (await import('/js/db.js')).all('parts')).filter((p) => p.yourSong).map((p) => ({ part: p.yourSong, made: !!p.made, frames: p.frames / p.sampleRate }))))"
KEPT = "JSON.parse(JSON.stringify(await (await import('/js/your-song.js')).yourSong()))"


def sing_note(f, as_, on=True):
    """Lesson 1 from its start, to the note found: a steady tone, a little flat of A3, over loopback."""
    f.go(f"/?api=mock&scenario=&as={as_}", "document.querySelector('#app header')")
    f.run("""const db = await import('/js/db.js'); for (const store of ['projects', 'parts', 'learning']) for (const key of await (async () => { const all = await db.all(store).catch(() => []); return all.map((x) => x.id).filter(Boolean); })()) await db.remove?.(store, key);
        await db.remove?.('learning', 'progress'); sessionStorage.clear(); localStorage.removeItem('stackapella.funnel');""")
    f.go(f"/learn/1-comfortable?api=mock&scenario=&as={as_}&yoursong={1 if on else 0}", "document.querySelector('[data-go-on]')")
    if on:
        # Lesson 1 opens on hearing the chord first, with no reading screen, for everyone.
        f.wait("document.querySelector('[data-hear-first]')", what="hear it first")
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.go_on()
    f.wait("['listening', 'hearing', 'holding'].includes(document.querySelector('[data-listening]')?.dataset.phase)", what="listening")
    f.run(f"""const {{ engine }} = {AUDIO}; const {{ sing }} = await import('/tests/fixtures.js'); const sr = engine.sampleRate;
        engine.preview(sing(sr, {{ notes: [{{ beat: 0, length: 6, pitch: 57 }}], bpm: 60, cents: -30, vibrato: {{ hz: 5.2, cents: 12 }} }}), sr);""")


def song_plays(f):
    f.wait("document.querySelector('[data-song-line]')", timeout=20, what="the song, on the same breath")
    assert not f.js("!!document.querySelector('[data-go-on], [data-voice-capture]')"), "something to tap while it plays"
    f.wait("document.querySelectorAll('[data-song-words] [data-lit]').length >= 4", timeout=8, what="its words lit")
    f.no_sideways("the song")
    f.shot("song")


def ends(f, label):
    f.wait("document.querySelector('[data-song-end][data-sung=\"1\"]')", timeout=15, what="day 1's end, by itself")
    kept = f.js(KEPT)
    assert kept["sung"] == ["held"] and kept["home"] == 57 and kept["next"] == "tune", kept
    take = f.js("(await (await import('/js/your-song.js')).yourTakes()).map((x) => ({ part: x.part, seconds: x.samples.length / x.sampleRate }))")
    assert len(take) == 1 and take[0]["part"] == "held" and abs(take[0]["seconds"] - 9) < 0.05, take
    assert f.js("document.querySelectorAll('[data-song-end] .btn-primary').length") == 1, "not one primary"
    assert f.js("document.activeElement?.tagName") == "H1", "the heading isn't focused"
    f.no_sideways(label)
    f.js("new Promise((r) => setTimeout(r, 1500))")
    f.js("window.scrollTo(0, 0)")
    f.shot(label)


def sing_held(f, label):
    """The held note's own lesson: the line heard, then the note held to its end, and it's kept as sung."""
    f.wait("location.pathname === '/learn/first-song-held'", what="the held note's lesson")
    f.mic_checked()
    f.wait(SING, what="Sing it")
    f.no_sideways("the held note's lesson")
    f.shot(f"{label}-lesson")
    f.run(f"{SING}.click()")
    f.wait(f"{AUDIO}.engine.positionSeconds() > 10.4", timeout=30, what="your turn, the line heard")
    f.run(f"""const {{ engine }} = {AUDIO}; const {{ sing }} = await import('/tests/fixtures.js'); const sr = engine.sampleRate;
        engine.preview(sing(sr, {{ notes: [{{ beat: 0, length: 8, pitch: 57 }}], bpm: 60, cents: -10, vibrato: {{ hz: 5.2, cents: 12 }} }}), sr);""")
    f.wait("document.querySelector('[data-take-result][data-heard]')", timeout=45, what="We heard you")
    f.go_on()
    f.wait("document.querySelector('[data-song-end][data-sung=\"1\"]')", what="1 of 4, sung")
    kept = f.js(KEPT)
    assert kept["sung"] == ["held"] and kept["home"] == 57, kept
    take = f.js(TAKE)
    assert len(take) == 1 and take[0]["made"] is False and abs(take[0]["frames"] - 9) < 0.05, f"sung, in place of the made part: {take}"
    # Hear yourself in it: their note inside the song, to its end.
    f.run("window.__heard = []; const { engine } = (await import('/js/audio.js')); const make = engine.ctx.createBufferSource.bind(engine.ctx); engine.ctx.createBufferSource = () => { const s = make(); window.__heard.push(s); return s; }; document.querySelector('[data-song-hear]').click();")
    f.wait("window.__heard.some((s) => s.buffer?.duration > 9.4)", what="their note inside the song, not alone")
    f.run("const { engine } = (await import('/js/audio.js')); delete engine.ctx.createBufferSource;")
    f.wait(f"document.querySelector('[data-song-hear]').textContent.includes({json.dumps(t(f, 'yourSong.stop'))})", what="playing")
    f.run("document.querySelector('[data-song-hear]').click()")
    f.no_sideways(label)
    f.shot(label)


def journey(f):
    # A guest, the song heard to its end.
    sing_note(f, "signedOut")
    song_plays(f)
    ends(f, "day1-guest")
    assert f.js("JSON.parse(localStorage.getItem('stackapella.funnel')).firsts.f_chord") is True, "harmony heard isn't counted"
    playing = "(await import('/js/audio.js')).engine.ctx.state === 'running' && document.querySelector('[data-song-hear]').textContent"
    f.run("document.querySelector('[data-song-hear]').click()")
    f.wait(f"({playing}).includes({json.dumps(t(f, 'yourSong.stop'))})", what="hear yourself in it")
    f.run("document.querySelector('[data-song-hear]').click()")
    f.wait(f"({playing}).includes({json.dumps(t(f, 'yourSong.first.hear'))})", what="stopped")
    f.run("document.querySelector('[data-song-keep]').click()")
    f.wait("location.pathname === '/learn/1-match' && document.querySelector('[data-needs-account]')", what="the wall")
    # Signed in, stopped early: the part is kept all the same, and the next lesson is the way on.
    sing_note(f, "member")
    f.wait("document.querySelector('[data-song-line-stop]')", timeout=20, what="the song")
    f.run("document.querySelector('[data-song-line-stop]').click()")
    ends(f, "day1-signed-in")
    # Email me when my next part is ready: one tap, and it says so.
    f.wait("document.querySelector('[data-song-email], [data-song-email-on]')", what="the email's line")
    if f.js("!!document.querySelector('[data-song-email]')"):
        assert f.js("document.querySelector('[data-song-email-privacy]')?.href.endsWith('/legal/privacy#emails-we-send')"), "the line links the privacy policy's emails"
        f.run("document.querySelector('[data-song-email]').click()")
    f.wait("document.querySelector('[data-song-email-on]')", what="we'll email you")
    # Sing my note again: sung all the way through, it's their part in place of the made one.
    assert f.js(TAKE)[0]["made"] is True, "day 1's part is made"
    f.run("document.querySelector('[data-song-again]').click()")
    sing_held(f, "sung-again")
    f.run("document.querySelector('[data-song-end] .btn-primary').click()")
    f.wait("location.pathname === '/learn/1-match'", what="the next lesson")
    # A note that can't make a part: they're asked to sing it, with nothing kept until they do.
    sing_note(f, "signedOut")
    f.wait("document.querySelector('[data-song-line-stop]')", timeout=20, what="the song")
    f.run(f"{VIEW}.firstSong.heldPart = () => null; document.querySelector('[data-song-line-stop]').click()")
    f.wait("document.querySelector('[data-note-result] [data-song-ask-sing]')", what="Sing your note")
    assert f.js(KEPT) is None and not f.js("!!document.querySelector('[data-live-chord], [data-chord-moment]')"), "a part kept, or the chord too"
    f.no_sideways("sing your note")
    f.js("window.scrollTo(0, 0)")
    f.shot("sing-your-note")
    f.run("document.querySelector('[data-song-ask-sing]').click()")
    sing_held(f, "sung-first")
    # Can't sing right now: Listen through it plays the whole line, then says one of the parts is theirs; nothing is kept.
    f.go("/learn/1-comfortable?api=mock&scenario=&as=signedOut&yoursong=1", "document.querySelector('[data-cant-sing-open]')")
    f.run("document.querySelector('[data-cant-sing-open]').click()")
    f.wait("document.querySelector('[data-cant-sing-listen]')", what="Listen through it")
    f.run("document.querySelector('[data-cant-sing-listen]').click()")
    f.wait("document.querySelector('[data-song-line=whole]')", what="the whole line")
    f.wait(f"document.querySelector('[data-song-line-yours]')?.textContent.trim() === {json.dumps(t(f, 'yourSong.first.yours'))}", timeout=15, what="one of the parts is yours")
    f.no_sideways("listening through it")
    f.shot("listen")
    # Off (only while the switch is: ?yoursong=0 can't turn the launch's constant off): lesson 1 as it was, its note found
    # and Finish to press, nothing kept.
    if not f.js("(await import('/js/your-song-on.js')).YOUR_SONG"):
        sing_note(f, "signedOut", on=False)
        f.wait("document.querySelector('[data-note]')?.textContent === 'A3' && document.querySelector('[data-go-on]:not(:disabled)')", timeout=20, what="the note found, as before")
        assert not f.js("!!document.querySelector('[data-song-line]')"), "the song, switched off"
        f.go_on()
        f.wait("document.querySelector('[data-note-result]')", what="the note's end, as before")
        assert f.js(KEPT) is None, "a part kept, switched off"


if __name__ == "__main__":
    run("first_song_day1", journey)
