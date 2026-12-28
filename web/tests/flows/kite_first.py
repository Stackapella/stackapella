"""A first flight of Fly the Song (docs/fly-easy-plan.md) by someone who has never sung in the app: the game opens on its easy first song, the rings
wide open and the tune softly under them on headphones. Sung over a tone flat, the first line's rings are caught; the second line, sung
wrong, is offered again by its words, flown alone from a bar before it, three times round, and nothing of that is kept. The next song is offered by name, and is what the game
opens on from then on, the rings as the last flight left them. On a speaker the tune is never heard. Once
a real voice has sung it in some key, a flight near that key is flown in it, with that singer's name at the end.
Shots at every step.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, HUSH, PHASE, ROOT, TONE, all_songs, touched  # noqa: E402

SONG = f"{ROOT}?.dataset.kiteSongId"
KEPT = "JSON.parse(localStorage.getItem('stackapella.flight') ?? '{}')"
HEARD = "(async () => { const { session } = await import('/js/stores/session.js'); return { heard: session.guideHeard, on: session.hearing.recordGuide, level: session.hearing.guideLevel }; })()"
TAKE = "(async () => { const { session } = await import('/js/stores/session.js'); const part = session.parts.find((p) => p.flownTakes?.length); return part && [part.takeId, part.frames, part.keptTakes?.length ?? 0].join(); })()"
WAYS = "[...document.querySelectorAll('[data-kite-end] [data-kite-ways] > *')].map((b) => b.textContent.trim())"
NEXT = "[...document.querySelectorAll('[data-kite-end] [data-fly-next]')].map((row) => [row.querySelector('.fly-next-name').textContent.trim(), row.querySelector('.fly-next-what')?.textContent.trim() ?? '', row.querySelector('button, a')?.textContent.trim()])"


def sing(f, off):
    """The tune from the page's own start, each note `off(beat)` semitones away from it (JS); a note whose beat gives null isn't sung."""
    return f.js("""(() => { const root = document.querySelector('[data-kite]'); const start = Number(root.dataset.kiteStart); const spb = Number(root.dataset.kiteSpb);
        const { c, osc, gain } = window.fakeSinger; const off = OFF; gain.gain.cancelScheduledValues(0); osc.frequency.cancelScheduledValues(0); gain.gain.setValueAtTime(0, c.currentTime); let n = 0;
        for (const [beat, length, midi] of JSON.parse(root.dataset.kiteNotes)) { const by = off(beat); if (by === null) continue; n += 1;
            osc.frequency.setValueAtTime(440 * 2 ** ((midi + by - 69) / 12), start + beat * spb); gain.gain.setValueAtTime(0.3, start + beat * spb); gain.gain.setValueAtTime(0, start + (beat + length) * spb - 0.02); }
        return n; })()""".replace("OFF", off))


# Of a line's goes: every number of their counts (`counted`), what was said (`told`), how many seconds from a go's name to its count's first number (`waited`), and the longest a count stood with no frame drawn (`still`).
COUNTS = """window.counted = []; window.told = []; window.waited = []; window.still = 0; let drawn = performance.now(), named = null;
    requestAnimationFrame(function each(now) { if (document.querySelector('[data-kite-count]')) still = Math.max(still, now - drawn); drawn = now; requestAnimationFrame(each); });
    new MutationObserver(() => {
        const said = document.querySelector('[data-flight-said]')?.textContent; if (said && said !== told.at(-1)) { told.push(said); named = performance.now(); }
        const n = document.querySelector('[data-kite-count]')?.dataset.kiteCount; if (!n || n === counted.at(-1)) return;
        counted.push(n); if (named !== null) waited.push((performance.now() - named) / 1000); named = null;
    }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })"""


def soon(f, go):
    """The way back to the line and no more: on 2026-12-28 a second go began at the song's start, eighteen seconds of empty sky before its count, and nothing here said so."""
    waited = f.js("waited")
    assert len(waited) == go and waited[-1] < waited[0] + 4, f"go {go} is counted in as soon as the first was: {[round(one, 1) for one in waited]} s"


def lift_off(f, press="[data-kite-start-button]"):
    f.run(f"document.querySelector('{press}').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="sing any note")
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what="the count-in")
    f.run(HUSH)


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    # Any singer, the game open to all.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    # A page left while Chrome is still making its first database holds up the next page's for seconds, or for good (2026-12-23): made first.
    f.run("await (await import('/js/db.js')).keys('projects')")
    f.run("localStorage.removeItem('stackapella.flight'); sessionStorage.setItem('stackapella.mockFlySong', '1')")
    first, second = f.js("(async () => { const songs = await import('/js/flight-songs.js'); return [songs.FIRST_SONG, songs.NEXT_SONG]; })()")

    f.go("/fly-the-song", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    assert f.js(SONG) == first, f"a first flight opens on {f.js(SONG)}, not {first}"
    assert float(f.js(f"{ROOT}.dataset.kiteOpen")) > 1.4, "a new singer's rings are open"
    said = f.js("document.querySelector('[data-kite]').textContent").lower()
    assert not any(word in said for word in ("easy", "beginner", "practice mode")), said
    f.no_sideways("the start")
    touched(f, "the start")
    f.shot("start")

    # The first lines over a tone flat (at a tone and a half they'd be as far off as can be told, and the first of them offered), the second half a long way off.
    phrases = f.js("(async () => { const { openSong } = await import('/js/flight-songs.js'); const { template } = await openSong(%r); return template.sections.flatMap((s) => s.phrases); })()" % first)
    turn = phrases[len(phrases) // 2][0]
    lift_off(f)
    tune = f.js(HEARD)
    assert tune["heard"] and tune["on"] and 0.1 < tune["level"] <= 0.43, f"the tune softly under them: {tune}"
    sing(f, f"(beat) => (beat < {turn} ? -1.3 : 5)")
    f.wait(f"Number({ROOT}.dataset.kiteThrough) >= 5", timeout=30, what="rings caught, sung flat")
    f.shot("flat-and-caught")
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end")
    states = f.js(f"{ROOT}.dataset.kiteRingStates")
    beats = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes).filter((n, i, all) => !i || all[i - 1][3] !== n[3]).map((n) => n[0])")
    early = [state for state, beat in zip(states, beats) if beat < turn]
    assert early.count("t") >= 0.6 * len(early), f"flat, the first lines' rings are caught: {states}"
    f.wait("document.querySelector('[data-kite-end] [data-kite-fly-line]:not(:disabled)')", timeout=20, what="the end card, open, with the line to fly again")
    ways = f.js(WAYS)
    assert ways == ["Fly again", "Another song"], ways
    # One next step, never two: the line that needs it, and which it is, with its tune since little of it was in tune.
    after = f.js(NEXT)
    assert len(after) == 1 and after[0][0] == "Next: fly a line with the tune" and len(after[0][1]) > 5 and after[0][2] == "Fly that line", after
    assert f.js("document.querySelector('[data-kite-end] [data-kite-delete]').textContent.trim()") == "Delete recording", "the way to be rid of the recording"
    f.no_sideways("the end")
    touched(f, "the end")
    f.shot("end-with-a-line")
    result = f.js("document.querySelector('[data-kite-result]').textContent")
    kept, take = f.js(f"JSON.stringify({KEPT})"), f.js(TAKE)
    assert take, "the flight's take is kept"

    # That line alone, and one tap out of it in the middle: the card as it was, the line still offered.
    start = f"Number({ROOT}.dataset.kiteStart)"
    # Not at a computer: there it's flown straight from the card, as most do, with the whole flight's music only just over (its second go once never came).
    if f.size == "phone":
        f.run("document.querySelector('[data-kite-fly-line]').click()")
        f.wait(f"{PHASE} === 'flying' && {start} > 0", timeout=60, what="the line's count-in, no note to hold first")
        f.run("document.querySelector('[data-flight-bar] [data-kite-back]').click()")
        f.wait("document.querySelector('[data-kite-end] [data-kite-fly-line]:not(:disabled)')", timeout=20, what="one tap, and the end card is back")
        assert f.js("document.querySelector('[data-kite-result]').textContent") == result, "the flight's own card"

    # Three goes by themselves: the tune under the first, softer under the second, gone from the last. Better than the time before is said, and nothing else is.
    f.run(COUNTS)
    f.run("""window.goes = []; window.caught = 0; const root = document.querySelector('[data-kite]');
        new MutationObserver(() => {
            const now = root.dataset.kiteRingStates.split('t').length - 1; if (now < caught) goes.push(caught); caught = now; }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })""")
    f.run("document.querySelector('[data-kite-fly-line]').click()")
    f.wait(f"{PHASE} === 'flying' && {start} > 0 && told.length === 1", timeout=60, what="the first go's count-in")
    f.run("goes.length = 0")  # the whole flight's rings, straight from its card, were no go of the line's
    now = f.js(f"{ROOT}.dataset.kiteRingStates")
    line = [beat for state, beat in zip(now, beats) if state == "a"]
    had = sum(state in "to" for state, beat in zip(states, beats) if beat in line)
    assert 4 <= len(line) < len(beats) and min(line) >= turn, f"only that line's rings: {now}"
    loud = [f.js(HEARD)]
    begun = [f.js(start)]

    def counted_in(go):
        """Counted in as soon as the first go was, and pictured only then: a picture stops the page for a moment, and a number of the count could be gone by."""
        f.wait(f"counted.length >= {4 * go} && !document.querySelector('[data-kite-count]')", timeout=30, what=f"go {go} counted in")
        soon(f, go)
        f.shot(f"line-{go}")

    for miss in (2, 3):  # begun late: worse the second time
        sing(f, f"(beat) => (beat >= {line[miss]} && beat <= {max(line)} ? 0 : null)")
        counted_in(len(begun))
        f.wait(f"!document.querySelector('[data-flight-said]') && Number({ROOT}.dataset.kiteThrough) >= 1", timeout=30, what="its rings, and how far it has come")
        f.shot(f"line-{len(begun)}-sung")
        f.wait(f"{start} > {begun[-1] + 1} && told.length === {len(begun) + 1} && goes.length === {len(begun)}", timeout=60, what="round again by itself, counted in")
        f.no_sideways("a line's next go")
        begun.append(f.js(start))
        loud.append(f.js(HEARD))
    assert all(one["heard"] for one in loud[:2]) and abs(loud[1]["level"] - loud[0]["level"] / 2) < 0.01 and not loud[2]["heard"], f"softer, then gone: {loud}"
    sing(f, f"(beat) => (beat >= {line[1]} && beat <= {max(line)} ? 0 : null)")
    counted_in(3)
    f.wait("document.querySelector('[data-kite-line]')", timeout=60, what="how the line went")
    goes = [*f.js("goes"), f.js("caught")]
    more = goes[0] - had
    assert f.js("told") == ["Go 1 of 3", f"{more} more ring{'s' if more > 1 else ''}!", "Go 3 of 3"] and goes[1] <= goes[0] <= goes[2], f"better is said, and nothing else: {f.js('told')} for {goes} after {had}"
    assert f.js("counted.join(' ')").split() == [str(n % 4 + 1) for n in range(12)], f"a musician's count, three times: {f.js('counted')}, with no frame drawn for {f.js('Math.round(still)')} ms at the most"
    assert f.js("document.querySelector('[data-kite-line-result]').textContent") == f"Your best go: {max(goes)} of {len(line)} rings", goes
    assert f.js("document.querySelector('[data-kite-line-more]').textContent") == f"{max(goes) - had} more than in your flight!"
    assert f.js("[...document.querySelectorAll('[data-kite-line] button')].map((b) => b.textContent.trim())") == ["Now fly the whole song", "Back to your flight"]
    f.no_sideways("a line's end")
    f.shot("line-end")
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    assert f.js(f"JSON.stringify({KEPT})") == kept and f.js(TAKE) == take, "a line flown again changed what was kept"
    f.run("document.querySelector('[data-kite-line-done]').click()")
    f.wait("document.querySelector('[data-kite-end]')", what="the flight's own end card")
    assert f.js("document.querySelector('[data-kite-result]').textContent") == result and f.js("!!document.querySelector('[data-kite-watch]:not(:disabled)')"), "the flight as it was, still to be watched"
    assert not f.js("document.querySelector('[data-kite-fly-line]')"), "it has had its goes: what comes after it is offered"

    # On to another song, by its tile; a speaker is silent.
    f.run("(await import('/js/audio.js')).chooseRoute('speakers')")
    f.run("document.querySelector('[data-kite-another]').click()")
    f.wait("document.querySelector('[data-flight-four]')", what="the four songs")
    f.wait(f"[...document.querySelectorAll('[data-flight-four] [data-flight-rings]')].every((said) => /^[0-9]+ rings . [0-9]:[0-9]{{2}}$/.test(said.textContent))", timeout=20, what="how much there is to fly of each")
    f.run(f"document.querySelector('[data-flight-pick={second}]').click()")
    f.wait(f"!document.querySelector('[data-flight-picker]') && {SONG} === '{second}'", timeout=30, what="the start, with that song")
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'tone' && {SONG} === '{second}'", timeout=60, what="Amazing Grace, waiting for a note")
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what="the count-in")
    f.run(HUSH)
    tune = f.js(HEARD)
    assert not tune["heard"] and not tune["on"], f"the tune played into the mic: {tune}"
    f.go("/fly-the-song", f"{PHASE} === 'ready'")
    assert f.js(SONG) == first, f"for someone who has flown too, the game opens on its first song, not {f.js(SONG)}"
    assert abs(float(f.js(f"{ROOT}.dataset.kiteOpen")) - f.js(f"{KEPT}.open")) < 0.001, "the rings as the last flight left them"

    # A first flight again, its tune sung in A by someone: the note held asks for B flat, and it's flown in A, with that voice. The flight
    # above is taken off this device first: a song keeps the key of the takes it has.
    voice = {"id": "flight-aaa111", "partKey": "soprano", "transpose": -3, "url": f"{f.base}/tests/fixtures/guide-44100.m4a?flight", "sampleRate": 44100, "frames": 132300, "offsetFrames": 0, "credit": "Ada E.", "creditHandle": None}
    f.run(f"localStorage.removeItem('stackapella.flight'); sessionStorage.setItem('stackapella.mockFlightVoices', {json.dumps(json.dumps({first: [voice]}))}); (await import('/js/audio.js')).chooseRoute('wired')")
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("const { projects, loadProjects, deleteProject } = await import('/js/stores/projects.js'); await loadProjects(); for (const { id } of projects.all.filter((one) => one.template?.id === '%s')) await deleteProject(id);" % first)
    f.go("/fly-the-song", f"{PHASE} === 'ready'")
    assert f.js(SONG) == first, f"a first flight: {f.js(SONG)}"
    f.run("document.querySelector('[data-flight-choose]').click()")
    f.wait("document.querySelector('[data-flight-four]')", what="the four songs offered first")
    four = f.js("[...document.querySelectorAll('[data-flight-four] [data-flight-pick]')].map((b) => b.dataset.flightPick)")
    assert four[0] == first and set(four) <= {first, "amazing-grace", "happy-birthday", "row-row-row"}, f"the ones a singer sings in several keys: {four}"
    f.no_sideways("the four songs")
    touched(f, "the four songs")
    f.shot("four-songs")
    all_songs(f)
    assert first in f.js("[...document.querySelectorAll('[data-flight-pick]')].map((b) => b.dataset.flightPick)"), "it's in the list like any song"
    f.run("document.querySelector('[data-flight-close]').click()")
    f.run(HEADPHONES)
    f.run("document.querySelector('[data-kite-start-button]').click()")
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="sing any note")
    f.run(TONE.replace("293.66", "233.08"))  # B flat 3: the tune would start there, in B flat
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=15, what="the count-in")
    f.run(HUSH)
    under = f.js("(async () => { const { session } = await import('/js/stores/session.js'); const part = session.parts.find((p) => p.templatePartKey === 'soprano'); return { shift: session.project.transpose, kind: session.guideVoices[part.id]?.kind, credit: session.guideVoices[part.id]?.credit, loading: !!session.guideVoices[part.id]?.loading, heard: session.guideHeard }; })()")
    assert under == {"shift": -3, "kind": "real", "credit": "Ada E.", "loading": False, "heard": True}, f"the voice under them: {under}"
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end")
    f.run("document.querySelector('[data-kite]').click()")  # a tap brings the card at once
    f.wait("document.querySelector('[data-kite-end]')", timeout=1, what="the end card, by a tap")
    assert "Ada E." in f.js("document.querySelector('[data-kite-voice]')?.textContent ?? ''"), "whose voice it was"
    f.shot("end-with-a-voice")
    # In Sing the same song never has it: there a voice is the song's own, in its own key.
    sing_voice = f.js("(async () => { const s = await import('/js/stores/session.js'); const id = s.session.project.id; await s.openSession(id); await s.prepareGuides(44100); const part = s.session.parts.find((p) => p.templatePartKey === 'soprano'); return s.session.guideVoices[part.id]?.kind; })()")
    assert sing_voice == "synth", f"Sing plays {sing_voice}"


if __name__ == "__main__":
    run("kite_first", journey)
