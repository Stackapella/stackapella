"""The song comes to a singer who has lost its key (js/flight-key.js, docs/kite-game-plan.md), behind the fly_key switch (auth.config `flyKey`): on a speaker, a fourth low from the first line on, the rings are missed till
the rest after it. There the picture is hung for the new key, with no word due and nothing said, the plane is carried up, and from the next line on the rings are caught. Watched again it moves at
the same moment. A guest's flight, whole, in Twinkle
and in Row, Row, Row Your Boat, whose lines are so short that two of them say it. Stopped after the move and gone on with, the note to begin on is in their key too. With the switch off nothing moves.
After such a flight a guest is asked for an account; after "Not now", and for somebody signed in straight away, the card offers headphones, where they'd hear the key, till that was asked on this device; and never a harmony.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HUSH, PHASE, ROOT, TONE, listen_on  # noqa: E402
from kite_first import NEXT, sing  # noqa: E402
from kite_saved import END  # noqa: E402
from kite_watch import FIND  # noqa: E402

SONG = "twinkle-twinkle-little-star"
ROW = "row-row-row"
MOVES = "window.game.measure().moves"
# Each frame: the beat, where the picture has the song's highest note (px: its lowest stays at the foot in every key), the plane's own height (semitones), and what's said over the notes.
LOOKS = f"""(() => {{ window.seen = []; const spb = Number({ROOT}.dataset.kiteSpb); const looks = () => {{ if ({PHASE} !== 'flying') return; const at = window.game.measure();
    if (at.song !== null) seen.push([at.song / spb, at.hung, at.plane, document.querySelector('[data-kite-hint]')?.textContent ?? '']); requestAnimationFrame(looks); }}; looks(); }})()"""


# The last sound of some length that began, and the pitch it's at.
STARTED = """(() => { const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...at) { if (this.buffer?.duration > 0.5 && this.buffer.duration < 5) window.started = this.buffer; return start.apply(this, at); }; })()"""
PITCH = """await (async () => { const { trackInWorker } = await import('/js/pitchtrack.js'); const track = await trackInWorker(started.getChannelData(0).slice(), started.sampleRate);
    const heard = [...track.hz].filter((hz) => hz > 0).sort((a, b) => a - b); return 69 + 12 * Math.log2(heard[heard.length >> 1] / 440); })()"""


def fly(f, on, song=SONG):
    f.run(f"sessionStorage.setItem('stackapella.mockFlyKey', '{int(on)}')")
    f.run("localStorage.removeItem('stackapella.flight'); sessionStorage.removeItem('stackapella.headphones'); localStorage.removeItem('stackapella.flight.sound')")
    f.go(f"/fly-the-song?song={song}&land=77&waits=0", f"{PHASE} === 'ready'")
    f.wait("getComputedStyle(document.querySelector('[data-kite-intro]')).opacity === '1'", what="the start")
    f.js(FIND)
    f.run("(document.querySelector('[data-kite-alone]') ?? document.querySelector('[data-kite-start-button]')).click()")  # a song flown before: on their own, not over that flight
    listen_on(f, "speakers")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the note to hum")
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what="the count")
    f.run(HUSH)
    sing(f, "() => -5")


def caught(f):
    """How many of the rings, once the end card says so; and nothing on it that goes by the key they had lost."""
    f.wait(f"{END} && document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=40, what="the end card")
    rings = [int(n) for n in f.js("document.querySelector('[data-told=rings] dd').textContent").split(" of ")]
    assert not f.js("!!document.querySelector('[data-kite-end] [data-kite-fly-line]')"), "no line to fly again: those missed were sung right, in another key"
    print(f"  {f.name}: {rings[0]} of {rings[1]} rings; the card leads to {f.js(NEXT)}")
    return rings


def offers(f, first, why):
    """What the card leads to, by the row's own mark (none: nothing but its buttons); and never a harmony, after a flight whose key moved."""
    found = f.js("[...document.querySelectorAll('[data-kite-end] [data-fly-next]')].map((row) => row.outerHTML)")
    assert len(found) == (1 if first else 0) and (not first or first in found[0]), f"{why}: {f.js(NEXT)}"
    assert not f.js("!!document.querySelector('[data-kite-end] :is([data-kite-fly-part], [data-kite-fly-alone], [data-kite-first-round], [data-kite-song])')"), f"no harmony, {why}"


def row_whole(f):
    """Row, Row, Row Your Boat, a fourth low to its end; what was caught."""
    fly(f, True, ROW)
    moves_once(f)
    f.wait(f"{PHASE} === 'done'", timeout=120, what="the end of the round")
    return caught(f)


def moves_once(f):
    f.wait(f"{MOVES}.length === 1", timeout=60, what="the song on its way to their key")
    move = f.js(f"{MOVES}[0]")
    notes = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)")
    assert move["by"] == -5, f"all of it at once: {move}"
    due = [note for note in notes if note[0] < move["to"] and note[0] + note[1] > move["from"] + 0.01]
    assert not due, f"in the rest, with no word due: {move}, {due}"
    return move


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": STARTED})
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1')")
    fly(f, True)
    f.js(LOOKS)
    move = moves_once(f)
    f.shot("way")
    f.wait(f"window.game.measure().song > {move['to'] + 2} * Number({ROOT}.dataset.kiteSpb)", timeout=20, what="the next line")
    f.shot("there")
    seen = f.js("window.seen")
    before, way, after = [[one for one in seen if a <= one[0] < b] for a, b in ((0, move["from"]), (move["from"], move["to"]), (move["to"], 999))]
    assert max(one[1] for one in before) - min(one[1] for one in before) < 1, "the picture holds still till then"
    assert max(one[1] for one in after) - min(one[1] for one in after) < 1, "and from there on"
    assert abs(after[0][1] - before[0][1]) > 4, f"hung for the new key: {before[0][1]}, {after[0][1]}"
    assert len(way) > 5 and max(abs(b[1] - a[1]) for a, b in zip(way, way[1:])) < 40, f"a glide between them, never a jump: {[round(one[1]) for one in way]}"
    f.wait(f"{PHASE} === 'done'", timeout=120, what="the end")
    assert f.js(f"{MOVES}.length") == 1, "once"
    print(f"  {f.name}: {move}, on its way {[round(one[1]) for one in way]}")
    rings = caught(f)
    assert rings[0] >= 18, f"caught again from the next line on: {rings}"
    offers(f, "data-kite-invite", "a guest: an account first")
    f.shot("end")
    f.run("document.querySelector('[data-kite-invite-later]').click()")
    f.wait("document.querySelector('[data-kite-end] [data-kite-try-phones]')", timeout=10, what="headphones, after Not now")
    offers(f, "data-kite-try-phones", "a guest, after Not now")
    f.shot("not-now")
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{PHASE} === 'watching' && {MOVES}.length === 1", timeout=60, what="the same move, watched")
    again = f.js(f"{MOVES}[0]")
    assert again["by"] == move["by"] and abs(again["from"] - move["from"]) < 0.05, f"at the same moment: {move}, {again}"
    f.shot("watched")
    # Signed in, on the same device.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    rings = row_whole(f)
    left = f.js(f"(({{ since, to }}) => game.course().notes.filter(({{ beat }}) => beat >= to - 0.01).length)({MOVES}[0])")
    assert rings[0] >= left - 1 and left >= 8, f"caught from the third line on, where {left} were left: {rings}"
    offers(f, "data-kite-try-phones", "signed in: straight away, since it was only looked at before")
    f.shot("row")
    # Asked: the question comes, and it isn't offered on this device again.
    f.run("document.querySelector('[data-kite-try-phones]').click()")
    f.wait("document.querySelector('[data-kite-route-choice=speakers]')", timeout=30, what="how are you listening?")
    row_whole(f)
    offers(f, None, "asked once on this device: nothing but Fly again and Another song")
    f.shot("nothing-more")
    # Stopped in the line after the move, and gone on with.
    fly(f, True, "amazing-grace")
    move = moves_once(f)
    f.wait(f"window.game.measure().song > {move['to'] + 1.5} * Number({ROOT}.dataset.kiteSpb)", timeout=20, what="the line after it")
    f.press(" ")
    f.wait(f"{ROOT}.dataset.kiteHeld === 'held'", timeout=10, what="stopped")
    f.run("await new Promise((done) => setTimeout(done, 700)); window.started = null")
    f.press(" ")
    f.wait("window.started", timeout=15, what="the note to begin on")
    word = f.js("(() => { const from = game.goesFrom(); return game.course().notes.flatMap((ring) => ring.sung ?? [ring]).find(({ beat }) => beat >= from - 0.01).midi; })()")
    pitch = f.js(PITCH)
    assert abs((pitch - word - move["by"] + 6) % 12 - 6) < 0.4, f"the note to begin on is in their key: {pitch:.1f}, for {word} moved by {move['by']}"
    fly(f, False, "amazing-grace")
    f.wait(f"window.game.measure().song > 14 * Number({ROOT}.dataset.kiteSpb)", timeout=60, what="past where it would have moved")
    assert f.js(f"{MOVES}.length") == 0, "and with the switch off, nothing moves"


if __name__ == "__main__":
    run("kite_follows", journey)
