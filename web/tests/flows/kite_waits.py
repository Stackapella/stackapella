"""The song waits for a late singer (docs/fly-easy-plan.md, 6; js/flight-waits.js), against the mock, on a speaker: a page that never asked for it flies as ever, and
one opened once with `?waits` has the song stop at each line until they come in. What's kept is as long as the song, with every line in its place, to watch and to
share; a second voice sung over it, late in other places, is in time with it; and it's still on after Fly again, another song and Back.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, PHASE, ROOT, all_songs, lift_off  # noqa: E402
from kite_birds import SPEAKER  # noqa: E402
from kite_layers import CARD, OVER  # noqa: E402
from kite_watch import FIND, WATCH  # noqa: E402

# Each line whole, at the song's own tempo, begun later than its breath by so many seconds each time: the seconds each is sung from. "[1.2], 2": from the third line on.
SINGS = r"""((late, first = 0) => {
    const { c, osc, gain } = window.fakeSinger;
    const { secondsPerBeat: spb, phrases } = game.course();
    const notes = JSON.parse(document.querySelector('[data-kite]').dataset.kiteNotes);
    const zero = game.start();
    gain.gain.cancelScheduledValues(0);
    gain.gain.setValueAtTime(0, c.currentTime);
    let behind = 0;
    return phrases.map(([from, to], i) => {
        if (i < first) return null;
        behind += late[(i - first) %% late.length];
        const line = notes.filter(([beat]) => beat >= from - 0.01 && beat < to - 0.01);
        for (const [beat, length, midi] of line) {
            const at = zero + behind + beat * spb;
            osc.frequency.setValueAtTime(440 * 2 ** ((midi - 69) / 12), at);
            gain.gain.setValueAtTime(0.3, at);
            gain.gain.setValueAtTime(0, at + length * spb - 0.03);
        }
        return behind + line[0][0] * spb;
    });
})(%s)"""
# Every take kept here, the oldest first: how long it is, and where in it a voice begins after half a second of silence.
TAKES = r"""(async () => { const db = await import('/js/db.js');
    const sung = (await db.all('parts')).filter((p) => p.takeId).sort((a, b) => a.recordedAt - b.recordedAt);
    return Promise.all(sung.map(async (p) => { const s = await db.getAudio(p.id); const from = []; let quiet = p.sampleRate;
        for (let i = 0; i < s.length; i += 1) if (Math.abs(s[i]) > 0.05) { if (quiet > p.sampleRate / 2) from.push(i / p.sampleRate + p.offsetSeconds); quiet = 0; } else quiet += 1;
        return { seconds: s.length / p.sampleRate, from }; })); })()"""
# From the count's end, every frame from 0.6 s on (its number goes softly): whether a number is still to be seen.
COUNTED = """(() => { const from = performance.now(); const log = window.__counted = { frames: 0, late: 0 };
    const every = () => { const past = performance.now() - from; const el = document.querySelector('[data-kite-count]');
        if (past > 600) { log.frames += 1; if (el && Number(getComputedStyle(el).opacity) > 0.05) log.late += 1; } if (past < 2000) requestAnimationFrame(every); }; every(); })()"""
CAUGHT = f"[...{ROOT}.dataset.kiteRingStates].filter((s) => s === 't').length"
TRYING = "(await import('/js/flight-trials.js')).tried('waits') === true"
LINES = [0, 9, 18, 27]  # Amazing Grace's, seconds: twelve beats each at 80
ALTO = [0.75, 9, 18, 27]  # and its alto's, which comes in on the second syllable


def near(got, wanted, by, what):
    assert len(got) == len(wanted) and all(abs(a - b) <= by for a, b in zip(got, wanted)), f"{what}: {got}, not {wanted}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run("await (await import('/js/db.js')).keys('projects')")
    f.run("sessionStorage.setItem('stackapella.mockFlySong', '1'); sessionStorage.setItem('stackapella.mockFlightShares', '1')")

    # The switch off, and never asked for: as it always was. The song goes on without them, and the take is what was sung, when it was sung.
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(SPEAKER)
    f.js(FIND)
    lift_off(f)
    assert f.js("game.waiting()") is None, "the song waits with nobody having asked"
    late = f.js(SINGS % "[0.75]")
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song, whoever sings")
    assert f.js(CAUGHT) < 16, f"so late, and {f.js(CAUGHT)} of 24 rings"
    f.wait(CARD, timeout=30, what="the first one kept")
    (plain,) = f.js(TAKES)
    near([a - plain["from"][0] for a in plain["from"][:5]], [a - late[0] for a in late[:5]], 0.1, "as they sang it")

    # Asked for once, in the address.
    f.go("/fly-the-song?song=amazing-grace&land=77&waits", f"{PHASE} === 'ready'")
    f.run(SPEAKER)
    f.js(FIND)
    lift_off(f)
    f.js(SINGS % "[1.2]")
    f.wait("document.querySelector('[data-kite-count]')", timeout=20, what="the count")  # to 3: the song is in three
    f.wait("game.waiting().now", timeout=10, what="the first note waited for")
    f.run(COUNTED)
    f.wait("game.waiting().cuts.length === 1", timeout=10, what="and sung")
    f.run("await new Promise((r) => setTimeout(r, 500))")
    seen = f.js("window.__counted")
    assert seen["frames"] > 5 and not seen["late"], f"the count's number was still there while the song waited, or came back: {seen}"
    f.wait("game.waiting().cuts.length === 1 && game.waiting().now", timeout=40, what="the second line waited for")
    f.run("await new Promise((r) => setTimeout(r, 500))")
    f.shot("waiting")
    f.wait(f"{PHASE} === 'done'", timeout=90, what="the end of the song")
    cuts = f.js("game.waiting().cuts.map(({ seconds }) => seconds)")
    near(cuts, [1.2] * 4, 0.25, "how long it waited")
    assert f.js(CAUGHT) >= 26, f"{f.js(CAUGHT)} of 28 rings, each line sung as it should be"
    f.wait(CARD, timeout=30, what="kept")
    first = f.js(TAKES)[-1]
    near(first["from"], LINES, 0.2, "every line where the song has it")
    assert 35 < first["seconds"] < 38, f"as long as the song: {first}"

    # Watched to its end, and the share sheet.
    f.run("document.querySelector('[data-kite-watch]').click()")
    f.wait(f"{WATCH} === 'playing' && game.measure().song > 10", timeout=60, what="watched, into the second line")
    f.shot("watched")
    f.wait(CARD, timeout=60, what="watched to its end")
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = null; await db.put('projects', JSON.parse(JSON.stringify(session.project)));")
    f.run("const { account } = await import('/js/stores/account.js'); account.config = { ...account.config, flightShares: true };")
    f.run("document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('form[data-share]')", what="the share sheet")
    f.no_sideways("the share sheet")
    f.shot("shared")
    f.press("Escape")
    f.wait(f"!document.querySelector('form[data-share]') && {CARD}", what="the card again")

    # Fly again: a second voice over it, late in other places. On a speaker the first is a plane with no sound, and waits with the song.
    f.run("document.querySelector('[data-kite-again]').click()")
    f.wait(f"{PHASE} === 'ready' && {OVER}", timeout=30, what="over their last flight")
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="painted")
    f.run("document.querySelector('[data-kite-start-button=rings]').click()")
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=60, what="the count-in")
    f.js(SINGS % "[0.6, 2, 0.05, 1.5]")
    f.wait("game.waiting().cuts.length === 1 && game.waiting().now", timeout=40, what="the second voice waited for")
    f.run("await new Promise((r) => setTimeout(r, 1200))")
    f.shot("waiting-two")
    f.wait(f"{WATCH} === 'playing' && game.measure().song > 10", timeout=90, what="both together, by themselves")
    f.shot("watched-two")
    f.press("Escape")
    f.wait(f"{CARD} && document.querySelector('[data-kite-layers=\"2\"]')", timeout=60, what="the card with both")
    second = f.js(TAKES)[-1]
    print("two voices:", json.dumps([first, second]))
    near(second["from"], ALTO, 0.15, "the second voice's lines where the song has them, as the first's are")

    # Another song, and Back: still on, though the address no longer says it.
    f.run("document.querySelector('[data-kite-keep-all=false]').click()")  # with both kept, a third voice is offered in its place
    f.wait("document.querySelector('[data-kite-another]')", what="gone back to one, and another song offered")
    f.run("document.querySelector('[data-kite-another]').click()")
    all_songs(f)
    f.wait("document.querySelector('[data-flight-list] button')", what="the songs")
    f.run("[...document.querySelectorAll('[data-flight-list] [data-flight-pick]')].find((b) => b.textContent.includes('Michael')).click()")
    f.wait(f"{PHASE} === 'ready' && new URLSearchParams(location.search).get('song').startsWith('michael')", timeout=60, what="Michael")
    lift_off(f)
    f.wait("game.waiting()?.now", timeout=40, what="nobody singing yet, waited for in another song")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} !== 'flying'", timeout=30, what="gone back")
    assert f.js(f"(async () => {TRYING})()"), "off after Back"
    f.go("/", "document.querySelector('#app header')")
    f.go("/fly-the-song", f"{PHASE} === 'ready'")
    assert f.js(f"(async () => {TRYING})()"), "off on the game's page opened again"
    f.go("/fly-the-song?waits=0", f"{PHASE} === 'ready'")
    assert not f.js(f"(async () => {TRYING})()"), "said off, and still on"


if __name__ == "__main__":
    run("kite_waits", journey)
