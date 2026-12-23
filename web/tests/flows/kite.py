"""Fly the Song (docs/kite-game-plan.md; js/views/kite.js; first called Evening Kite), a singing game's prototype at
/fly-the-song, staff only. It starts from the singer's own held note, which sets the song's key. A fake mic
(an oscillator on the page's own AudioContext, standing in for getUserMedia) sings: silent, the kite drifts down and no ring
is flown through; three semitones flat, the side view's word says Higher; singing Amazing Grace's melody on its beats, every ring is, and the end says so, links to the song's page
(counted) and offers Fly again. Anyone not staff goes Home. Counted: kite_start, kite_end, kite_song. Shots at every step.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

ROOT = "document.querySelector('[data-kite]')"
PHASE = f"{ROOT}?.dataset.kite"
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
# The mic, faked before the page asks for it: an oscillator on voices.js's AudioContext (the one live-mic.js reads with),
# silent until the flow schedules notes on it.
FAKE_MIC = r"""(() => {
    navigator.mediaDevices.getUserMedia = async () => {
        const { engine } = await import('/js/audio.js'); // the flight records through the app's own engine
        const c = engine.ctx;
        const osc = c.createOscillator();
        const gain = c.createGain();
        gain.gain.value = 0;
        const out = c.createMediaStreamDestination();
        osc.connect(gain).connect(out);
        osc.start();
        window.fakeSinger = { c, osc, gain, out };
        return out.stream;
    };
})()"""
# Headphones, as the game's question ("headphones or a speaker?", asked once a visit, as Sing asks) would be answered.
HEADPHONES = "(await import('/js/audio.js')).chooseRoute('wired'); sessionStorage.setItem('stackapella.headphones', '1')"
# The singer's own note before the count-in (G4, as the song's own key): held until the flight's count-in starts.
TONE = r"""(() => { const { c, osc, gain } = window.fakeSinger; osc.frequency.cancelScheduledValues(0); gain.gain.cancelScheduledValues(0);
    osc.frequency.setValueAtTime(392, c.currentTime); gain.gain.setValueAtTime(0.3, c.currentTime); })()"""
# Silence from now on.
HUSH = "(() => { const { c, gain } = window.fakeSinger; gain.gain.cancelScheduledValues(0); gain.gain.setValueAtTime(0, c.currentTime); })()"
# The melody sung on its beats from the page's own start: each note's pitch at its beat, a short breath only where the
# tune rests.
SING = r"""(() => {
    const root = document.querySelector('[data-kite]');
    const start = Number(root.dataset.kiteStart);
    const spb = Number(root.dataset.kiteSpb);
    const notes = JSON.parse(root.dataset.kiteNotes);
    const { c, osc, gain } = window.fakeSinger;
    gain.gain.cancelScheduledValues(0);
    gain.gain.setValueAtTime(0, c.currentTime);
    const hz = (m) => 440 * 2 ** ((m - 69) / 12);
    notes.forEach(([beat, length, midi], i) => {
        const at = start + beat * spb;
        osc.frequency.setValueAtTime(hz(midi), at);
        gain.gain.setValueAtTime(0.3, at);
        const next = notes[i + 1];
        if (!next || next[0] > beat + length + 0.01) gain.gain.setValueAtTime(0, start + (beat + length) * spb);
    });
    return notes.length;
})()"""


def lift_off(f, label=None):
    """Start, then the first moment: the plane on the grass until the singer's note (G4) is held; it lifts, a ring draws
    round it, and the song is placed in that note's key (Amazing Grace's own). The note stops as the count-in begins."""
    f.run("document.querySelector('[data-kite-start-button]').click()")
    # A minute: the first page the offline worker looks after fetches three.js from the CDN once more, 21 s once on a busy line.
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the first moment: sing any note")
    assert f.js("document.querySelector('[data-kite-tone]').textContent").strip().startswith("Sing any comfortable note")
    if label:
        f.shot(label)
    f.run(TONE)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=10, what="the held note set the key and the count-in began")
    f.run(HUSH)


def quiet_moment(f, caught, what):
    """Waits for `caught` rings and then for the next ring to be over a second off (a long note held, or a rest): a shot stops
    the page for a moment, and on a busy machine a short note could go by inside it unheard."""
    f.wait(f"""(() => {{ const r = {ROOT}; if (!r || Number(r.dataset.kiteThrough) < {caught}) return false;
        const next = JSON.parse(r.dataset.kiteNotes).find((note) => note[3] === r.dataset.kiteRingStates.indexOf('a')); // its ring
        return !next || Number(r.dataset.kiteStart) + next[0] * Number(r.dataset.kiteSpb) - window.fakeSinger.c.currentTime > 1; }})()""", timeout=120, what=what)


def clear_view(f):
    """Nothing is laid over the picture (Hillel, 2026-12-22): no strip while it's drawn, and the word by the plane, when it shows,
    on the screen, clear of Back, of the words and of the notes to come, which are painted at the picture's left edge."""
    boxes = f.js("""(() => { const box = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? [r.left, r.top, r.right, r.bottom] : null; };
        return { strip: box('[data-flight-height]'), back: box('[data-kite-back]'), way: box('[data-kite-hint]'), words: box('[data-kite-words]'), width: innerWidth, height: innerHeight }; })()""")
    assert not boxes["strip"], f"a strip over the picture: {boxes}"
    if boxes["way"]:
        reach = f.js(f"(await import('/js/flight-notes.js')).reachFor({boxes['width']}, {boxes['height']})")
        assert boxes["way"][0] >= reach, f"the word by the plane over the notes to come (to {reach}): {boxes}"
        assert boxes["way"][1] >= boxes["back"][3] and boxes["way"][0] >= 0 and boxes["way"][2] <= boxes["width"], f"the word by the plane: {boxes}"
        assert not boxes["words"] or boxes["way"][3] <= boxes["words"][1], f"the word over the lyrics: {boxes}"


def simple_start(f):
    """The start is the song's name, one button and the mic (Hillel, 2026-12-22: "simplify the start panel, just song and mic
    choice"), nothing else to choose, and the plane in sight between them."""
    seen = f.js("[...document.querySelectorAll('[data-kite-intro] button')].map((b) => Object.keys(b.dataset).join())")
    assert seen[:2] == ["flightChoose", "kiteStartButton"] and seen[2:] in ([], ["kiteMicChange"]), f"the song, Start and the mic, nothing more: {seen}"
    boxes = f.js("""(() => { const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top / innerHeight, r.bottom / innerHeight]; };
        return { name: box('[data-kite-name]'), foot: box('[data-kite-foot]') }; })()""")
    assert boxes["name"][1] < 0.45 and 0.78 < boxes["foot"][0] and boxes["foot"][1] <= 1, f"the painting between them is covered: {boxes}"
    small = f.js("[...document.querySelectorAll('[data-kite-intro] button')].map((b) => b.getBoundingClientRect()).filter((r) => r.height < 44 || r.width < 44).length")
    assert small == 0, f"{small} buttons under 44 px"


def open_kite(f):
    f.go("/fly-the-song?song=amazing-grace", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run(HEADPHONES)
    assert f.js(PHASE) == "ready", f"the game couldn't be drawn: {f.js(ROOT + '.dataset.kiteError')}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    # Not staff: Home, never the game.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("(await import('/js/router.js')).navigate('/fly-the-song')")
    f.wait("location.pathname === '/' && !document.querySelector('[data-kite]')", what="a singer who isn't staff sent Home")

    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    open_kite(f)
    assert f.js("document.querySelector('meta[name=robots]')?.content") == "noindex", "the game's page isn't noindex"
    assert f.js("JSON.parse(document.querySelector('[data-kite]').dataset.kiteNotes).length") == 35, "Amazing Grace's 35 melody notes aren't all to be sung"
    assert f.js(f"{ROOT}.dataset.kiteRings") == "28", "a word that slides is one ring"
    f.no_sideways("the start")
    f.shot("start")
    simple_start(f)

    # Silence after the first note: the plane drifts down, nothing is flown through.
    # A musician's count, up with the clicks: 1 2 3 in three, never a countdown (Hillel, 2026-12-22).
    f.run("""window.counted = []; const look = () => { const n = document.querySelector('[data-kite-count]')?.dataset.kiteCount; if (n && n !== counted.at(-1)) counted.push(n);
        if (n || !counted.length) requestAnimationFrame(look); else window.countOver = true; }; look();""")
    lift_off(f, "sing-any-note")
    # Measured first and shot later (below): a shot stops the page, and on a busy machine a beat of the count went by inside it.
    f.wait("window.counted.length === 2", what="the count-in's second beat")
    # Over the way, where the first words to sing by were: it never hides the plane, its first ring or the words.
    count, words = f.js("['[data-kite-count] > span', '[data-kite-words]'].map((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.top / innerHeight, r.bottom / innerHeight] : null; })")
    assert count[1] <= 0.36 and (not words or count[1] <= words[0]), f"the count's place: {count}, the words {words}"
    # The first word is waited for, never marked as sung before anyone sings.
    assert f.js("document.querySelector('[data-kite-words] [data-word]')?.textContent") == "Amazing", "the first words, in the count-in"
    assert f.js("window.countOver || !document.querySelector('[data-word=now]')"), "a word marked as sung in the count-in"
    f.wait("window.countOver", timeout=10, what="the count-in's end")
    counted = f.js("window.counted.join(' ')")
    assert counted == "1 2 3", f"the count-in read {counted}"
    high = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)[0][2]") == 62, "the held G set the song's own key: its first note D4"
    f.run("await new Promise((r) => setTimeout(r, 2000))")
    low = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert low < high - 2.5, f"in silence the plane should drift down: {high} then {low}"
    assert f.js(f"{ROOT}.dataset.kiteThrough") == "0", "a ring was flown through in silence"
    clear_view(f)
    assert f.js("document.querySelector('[data-flight-way]')") is None, "silence is never told a way"
    f.shot("silent-drifts-down")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait("!document.querySelector('[data-kite]')", what="Back leaves the game")

    # Sung three semitones under: the word by the plane says higher, with its arrow, clear of Back and the words.
    open_kite(f)
    lift_off(f)
    assert f.js(SING.replace("hz(midi)", "hz(midi - 3)")) == 35
    f.wait("document.querySelector('[data-flight-way=higher]')", timeout=15, what="the way to the note, for a flat voice")
    assert f.js("document.querySelector('[data-kite-hint]').textContent").strip() == "Higher"
    assert f.js("document.querySelector('[data-kite-hint] [data-flight-steps]')?.dataset.flightSteps") == "2", "three semitones is two arrows"
    clear_view(f)
    f.no_sideways("flat")
    f.shot("flat-higher")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait("!document.querySelector('[data-kite]')", what="Back leaves the game")

    # Sung: every ring flown through, over a country of its own.
    open_kite(f)
    lands = {f.js(f"{ROOT}.dataset.kiteLand")}
    lift_off(f)
    f.wait("document.querySelector('[data-kite-count]')", what="the count-in")
    f.shot("count-in")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait("!document.querySelector('[data-kite]')", what="Back leaves the game")
    open_kite(f)
    lands.add(f.js(f"{ROOT}.dataset.kiteLand"))
    assert len(lands) == 2, f"two flights over the same country: {lands}"
    lift_off(f)
    assert f.js(SING) == 35
    # Every word is marked once, in its turn, on a card that never changes size.
    f.run("""window.sung = []; window.cards = new Set(); let was = null; const look = () => { const card = document.querySelector('[data-kite-words] > div'); const now = card?.querySelectorAll('[data-word=now]') ?? [];
        if (now.length > 1) sung.push('two at once'); if (now[0] && now[0] !== was) { was = now[0]; sung.push(was.textContent); }
        if (card?.offsetWidth) cards.add(`${card.offsetWidth} x ${card.offsetHeight}`); if (document.querySelector('[data-kite]')) requestAnimationFrame(look); }; look();""")
    f.run("const won = () => { const r = document.querySelector('[data-kite]'); if (r?.dataset.kite === 'done') window.won ??= performance.now(); const told = r?.querySelector('[data-kite-told]'); if (told && document.activeElement === told) window.told ??= told.textContent.trim(); const tally = r?.querySelector('[data-ring-count]'); if (tally) { const n = Number(tally.dataset.ringCount); if (n !== window.tallied?.at(-1)) (window.tallied ??= []).push(n); const b = tally.getBoundingClientRect(); (window.tallyAt ??= new Set()).add(`${b.x} ${b.y} ${b.width} ${b.height}`); } if (r?.querySelector('[data-kite-end]')) return void (window.carded = performance.now()); if (r) requestAnimationFrame(won); }; won();")
    quiet_moment(f, 5, "the first phrase's rings")
    f.wait("document.querySelector('[data-kite-words] [data-word=now]')", what="the word being sung, under the plane")
    clear_view(f)
    assert f.js("document.querySelector('[data-flight-way]')") is None, "on the notes, nothing tells you a way"
    f.shot("flying")
    f.wait(f"{PHASE} === 'done'", timeout=60, what="the end of the song")
    # The win has the page first, then the card settles in and takes the focus.
    f.wait("document.activeElement?.hasAttribute('data-kite-end')", timeout=10, what="the end card, focus with it")
    waited = f.js("window.carded - window.won")
    assert waited >= 1400, f"the end card came over the win, {waited} ms after it"
    assert f.js("window.told") == "28 of 28 rings", f"a screen reader is told at once: {f.js('window.told')}"
    # The rings are counted as they go up, on a card that never moves, and the end card says the same.
    tallied = f.js("window.tallied ?? []")
    if not f.js("matchMedia('(prefers-reduced-motion: reduce)').matches"):
        assert tallied and tallied == sorted(set(tallied)) and tallied[-1] == 28 and len(tallied) >= 6, f"the rings counted: {tallied}"
        assert f.js("window.tallyAt.size") == 1, f"the count's card moved: {f.js('[...window.tallyAt].join()')}"
    through = f.js(f"{ROOT}.dataset.kiteThrough")
    assert through == "28", f"sung on its beats, every ring should be flown through: {through} of 28, {f.js(ROOT + '.dataset.kiteRingStates')} ({f.js('document.querySelector(\"[data-kite-result]\")?.textContent')})"
    sung = f.js("window.sung.join(' ')")
    assert sung == "Amazing grace, how sweet the sound that saved a wretch like me. I once was lost, but now am found, was blind but now I see.", f"the words marked: {sung}"
    assert f.js("window.cards.size") == 1, f"the words' card changed size: {f.js('[...window.cards].join()')}"
    result = f.js("document.querySelector('[data-kite-result]').textContent")
    assert result.startswith("28 of 28 rings"), result
    assert "Amazing Grace" in f.js("document.querySelector('[data-kite-end]').textContent")
    # One line of rings, the tune's; its harmony is offered at the end, to fly all the way (Hillel, 2026-12-22: "turn the green rings off by default").
    assert f.js(f"{ROOT}.dataset.kiteForks") == "0", "green rings nobody asked for"
    assert f.js("document.querySelector('[data-kite-fly-part]')?.textContent.trim()") == "Fly the Alto", "the harmony to fly next"
    f.run("await new Promise((r) => setTimeout(r, 3200))")
    f.no_sideways("the end")
    f.shot("end-trail")
    sent = f.js(SENT)
    for kind in ("kite_start", "kite_end"):
        assert kind in sent, f"{kind} wasn't counted: {sent}"
    assert sent.count("kite_end") == 1, sent
    assert f.js("document.querySelector('[data-kite-again]')") is not None, "Fly again"
    # The flight is a take of the song's tune, kept as Sing keeps one. Watched again: kite_watch.py.
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=15, what="Watch and listen, once the take is kept")
    # Scored as Sing scores a take, and sent to the tune's board on Sing's terms (the ring score never goes there).
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=30, what="the take's own score")
    percent = f.js("Number(document.querySelector('[data-kite-take-score]').dataset.kiteTakeScore)")
    assert percent > 50, f"the take's own score: {percent}"
    assert f.js("(await import('/js/stores/session.js')).session.parts.some((p) => p.templatePartKey === 'soprano' && p.frames > 0 && p.recordedAt)"), "the tune's take, kept"

    speaker_bleed(f)


def speaker_bleed(f):
    """On a speaker (Sing's rule): only the count-in and the starting note sound, then nothing while they sing, so the mic
    never takes the game's own sound for the singer. Here the fake mic hears everything the engine plays, and the singer
    is silent after the first note: no ring is caught, no boost comes, the plane drifts down."""
    open_kite(f)
    f.run("(await import('/js/audio.js')).chooseRoute('speakers')")
    lift_off(f)
    f.run("const { engine } = await import('/js/audio.js'); engine.playBus.connect(window.fakeSinger.out)")  # the speaker heard by the mic
    f.wait(f"Number({ROOT}.dataset.kiteStart) > 0 && window.fakeSinger.c.currentTime > Number({ROOT}.dataset.kiteStart) + 0.3", timeout=10, what="the song under way")
    high = f.js(f"Number({ROOT}.dataset.kiteY)")
    boosted = False
    for _ in range(10):
        f.run("await new Promise((r) => setTimeout(r, 500))")
        boosted = boosted or f.js(f"{ROOT}.dataset.kiteBoost") in ("small", "full")
    low = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert f.js(f"{ROOT}.dataset.kiteThrough") == "0", "on a speaker, the game's own sound caught a ring"
    assert not boosted, "on a speaker, the game's own sound gave a boost"
    assert low < high - 2.5, f"silent on a speaker, the plane drifts down: {high} then {low}"
    f.shot("speaker-silent-drifts")
    f.run("document.querySelector('[data-kite-back]').click()")


if __name__ == "__main__":
    run("kite", journey)
