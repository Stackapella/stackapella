"""Your first song's thread (docs/first-song-plan.md, days 2 to 4), in a preview (?yoursong=1), against the mock. A guest back
on day 2: the song leads Home with the next part, the one primary, before any wall, and the plan under it steps back. Too low?
Move it up takes a higher note only, and the song is in its key. The wall is in the song's words, with the tune under Not now;
before part 3 it has no tune. Signed in: where a lesson of unit 1 ends, the next part is offered; all four sung are shared
from their end, and Home is as it was. With no part sung, the card asks for the first. Off, Home has no card."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from lesson_complete import lesson_end  # noqa: E402
from song_part import HOME, STORE, keep  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
CARD = "document.querySelector('[data-your-song]')"
WALL = "document.querySelector('[data-needs-account]')"
MOVE = "document.querySelector('[data-song-move]')"
QUERY = "api=mock&scenario=&yoursong=1&as="


def home(f, who):
    f.go(f"/?{QUERY}{who}", "document.querySelector('#app header')")


def titled(f, where, title="Amazing Grace"):
    """The card names its song (a project's id once named it: ai-design's walk, 2026-12-09)."""
    said = f.js(f"{CARD}.querySelector('h2').textContent.trim()")
    assert said == title, f"{where}: the card is titled {said!r}"


def sang(f, *parts, days=1):
    """Lesson 1 sung `days` ago with the note found, and `parts` of the song kept."""
    f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const db = await import('/js/db.js'); const at = Date.now() - {days} * 86400000;
        await db.put('learning', {{ ...emptyProgress(), startedAt: at, home: {HOME}, lessons: {{ '1-comfortable': {{ stars: 3, bestPercent: 90, at }} }} }}, 'progress');
        localStorage.setItem('stackapella.weekSongAsked', '1');""")
    keep(f, *parts)


def sing(f, pitch):
    """A held note, over loopback, for the note finder."""
    f.wait("['listening', 'hearing', 'holding'].includes(document.querySelector('[data-song-move] [data-listening]')?.dataset.phase)", what="listening")
    f.run(f"""const {{ engine }} = {AUDIO}; const {{ sing }} = await import('/tests/fixtures.js'); const sr = engine.sampleRate;
        engine.preview(sing(sr, {{ notes: [{{ beat: 0, length: 5, pitch: {pitch} }}], bpm: 60, vibrato: {{ hz: 5.2, cents: 12 }} }}), sr);""")


def journey(f):
    # A guest, back on day 2 with the held note.
    home(f, "signedOut")
    sang(f, "held")
    home(f, "signedOut")
    f.wait(f"{CARD} && document.querySelector('[data-plan]')", what="the song's card over the plan")
    titled(f, "day 2")
    assert f.js(f"{CARD}.compareDocumentPosition(document.querySelector('[data-lead]')) & 4"), "the card isn't over the plan"
    assert f.js("document.querySelector('[data-plan-title]').textContent.trim()") == t(f, "yourSong.after"), "the plan's title"
    assert f.js(f"{CARD}.querySelectorAll('.btn-primary').length") == 1 and not f.js("!!document.querySelector('[data-lead] .btn-primary')"), "not one primary"
    assert not f.js(f"!!{WALL}") and not f.js("!!document.querySelector('[data-chord-again]')"), "a wall, or the chord again, beside the song"
    f.no_sideways("Home with the song")
    f.shot("home")
    f.run(f"{CARD}.querySelector('[data-song-card-sing]').click()")
    f.wait("location.pathname === '/learn/first-song-tune' && document.querySelector('[data-song-low]')", what="the tune, and Too low?")
    f.shot("too-low")

    # Too low? Move it up: a lower note is asked for again, a higher one moves the song.
    f.mic_checked()
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run("document.querySelector('[data-song-move-up]').click()")
    f.wait(MOVE, what="their first note again")
    assert f.js("document.activeElement?.id") == "song-move-title", "the heading isn't focused"
    f.no_sideways("Move it up")
    f.shot("move-up")
    sing(f, HOME - 2)
    f.wait(f"document.querySelector('[data-song-move-said]')?.textContent.trim() === {json.dumps(t(f, 'yourSong.move.higher'))}", timeout=25, what="not higher, said")
    assert f.js(f"{STORE}.yourSong().then((s) => s.home)") == HOME, "moved by a lower note"
    f.js("new Promise((r) => setTimeout(r, 4000))")  # the note's own end, before the next
    sing(f, HOME + 4)
    f.wait(f"!{MOVE} && document.querySelector('[data-song-low]')", timeout=30, what="back to the tune")
    assert f.js(f"{STORE}.yourSong().then((s) => [s.home, s.sung.join()].join())") == f"{HOME + 4},held", "the song isn't in the higher key"
    f.run("document.querySelector('[data-song-move-up]').click()")
    f.wait(MOVE, what="Move it up, again")
    f.run("document.querySelector('[data-song-move-cancel]').click()")
    f.wait(f"!{MOVE} && document.querySelector('[data-song-low]')", what="left as it was")

    # The wall, in the song's words: the tune under Not now.
    f.go(f"/learn/1-match?{QUERY}signedOut", WALL)
    assert f.js("!!document.querySelector('[data-wall-your-song]')"), "the wall isn't in the song's words"
    f.run("document.querySelector('[data-wall-not-now]').click()")
    f.wait("document.querySelector('[data-wall-tune]')", what="Sing the tune first")
    f.no_sideways("the wall")
    f.shot("wall")
    f.run("document.querySelector('[data-wall-tune]').click()")
    f.wait("location.pathname === '/learn/first-song-tune' && document.querySelector('[data-go-on]')", what="the tune")

    # Two parts sung: part 3 asks for the account, with no song under Not now.
    home(f, "signedOut")
    sang(f, "held", "tune")
    home(f, "signedOut")
    f.wait(f"{CARD}?.querySelector('[data-song-card-sing]')", what="the next part, the low one")
    titled(f, "day 3")
    f.run(f"{CARD}.querySelector('[data-song-card-sing]').click()")
    f.wait(f"location.pathname === '/learn/first-song-low' && {WALL}", what="the wall, before part 3")
    f.run("document.querySelector('[data-wall-not-now]').click()")
    f.wait("document.querySelector('[data-wall-later]')", what="Not now")
    assert not f.js("!!document.querySelector('[data-wall-tune], [data-wall-song]')"), "a song under Not now, before part 3"

    # Nothing sung yet, once lesson 1 has told them of it: the first part.
    f.run("const db = await import('/js/db.js'); const { deleteProject } = await import('/js/stores/projects.js'); for (const p of await db.all('projects')) if (p.yourSong) await deleteProject(p.id); localStorage.setItem('stackapella.songOffered', String(Date.now()));")
    home(f, "signedOut")
    f.wait(f"{CARD}?.innerText.includes({json.dumps(t(f, 'yourSong.sing.held'))})", what="Sing your note")
    titled(f, "day 1, nothing sung yet")

    # Signed in: a lesson of unit 1 ends, and the next part is offered.
    home(f, "member")
    sang(f, "held", "tune")
    lesson_end(f, None, 0, 1)
    f.wait("document.querySelector('[data-part-next-sing=low]')", what="the low part, at the lesson's end")
    f.run("document.querySelector('[data-part-next]').scrollIntoView({ block: 'center' })")
    f.no_sideways("a lesson's end with the next part")
    f.shot("lesson-end")
    f.run("document.querySelector('[data-part-next-sing]').click()")
    f.wait("location.pathname === '/learn/first-song-low' && document.querySelector('[data-go-on]')", what="the low part's lesson")

    # Three sung, the high part next (day 4): the song's own name, in Spanish too.
    home(f, "member")
    sang(f, "held", "tune", "low")
    home(f, "member")
    f.wait(f"{CARD}?.querySelector('[data-song-card-sing]')", what="the last part, the high one")
    titled(f, "day 4")
    f.go(f"/?{QUERY}member&lang=es", "document.querySelector('#app header')")
    f.wait(CARD, what="day 4, in Spanish")
    titled(f, "day 4, in Spanish")
    f.go(f"/?{QUERY}member&lang=en", "document.querySelector('#app header')")

    # All four: shared from their end, and Home is as it was.
    home(f, "member")
    sang(f, "held", "tune", "low", "high")
    home(f, "member")
    f.wait(f"document.querySelector('[data-plan-title]')?.textContent.trim() === {json.dumps(t(f, 'home.plan.title'))} && !{CARD}", what="Home as it was, all sung")
    f.go(f"/learn/first-song-high?{QUERY}member", "document.querySelector('[data-go-on]')")
    f.go_on()
    for _ in range(2):
        f.run("document.querySelector('[data-skip]').click()")
        f.js("new Promise((r) => setTimeout(r, 300))")
    f.wait("document.querySelector('[data-song-share]')", what="Share, with all four")
    assert not f.js("!!document.querySelector('[data-song-none]')"), "the end for nothing sung, under all four"
    f.shot("all-four")
    f.run("document.querySelector('[data-song-share]').click()")
    f.wait("document.querySelector('[data-share]')", what="the share sheet")
    f.no_sideways("the share sheet")
    f.shot("share")

    # Off (only while the switch is; Hillel, 2026-12-14, "Turn first song off now"): a song already begun carries on, its card
    # on Home; a device with nothing begun has Home as it was, and no song read.
    if not f.js("(await import('/js/your-song-on.js')).YOUR_SONG"):
        sang(f, "held")
        f.go("/?api=mock&scenario=&as=member&yoursong=0", "document.querySelector('[data-plan]')")
        f.wait(CARD, what="the song begun, carried on with the switch off")
        f.run("""const db = await import('/js/db.js'); for (const store of ['projects', 'parts']) for (const x of await db.all(store).catch(() => [])) await db.remove(store, x.id);
            localStorage.removeItem('stackapella.songCard');""")
        f.go("/?api=mock&scenario=&as=member&yoursong=0", "document.querySelector('[data-plan]')")
        f.wait("(async () => (await import('/js/song-thread.js')).songThread.read)()", what="the thread read")
        title = f.js("document.querySelector('[data-plan-title]')?.textContent.trim()")
        assert not f.js(f"!!{CARD}") and title == t(f, "home.plan.title"), f"a song on Home with it off and nothing begun: {title}"


if __name__ == "__main__":
    run("song_thread", journey)
